import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { ClipboardList, Download, Settings, BookOpenText } from 'lucide-react'
import type { Session } from '@supabase/supabase-js'
import type { DashboardView } from './Dashboard'
import ReviewForm from './ReviewForm'
import AppDialog from './AppDialog'
import ReviewTransfer from './ReviewTransfer'
import { focusReviewForm } from './reviewNavigation'
import { supabase } from './supabase'
import { applyChanges, change, equalItems, errorText, readItems, type Item } from './workspaceData'
import { blankDraft, recordToDraft, toRecord, validateDraft, type ReviewDraft, type ReviewRecordV1 } from './model'
import { backupJson, downloadText, exportCsv, parseBackup } from './storage'
import './workspace.css'

const CommentWorkspace = lazy(() => import('./CommentWorkspace'))
const Dashboard = lazy(() => import('./Dashboard'))
const emptyRecords: ReviewRecordV1[] = []
export default function App() {
  const [session, setSession] = useState<Session | null>(null),
    [ready, setReady] = useState(!supabase),
    [error, setError] = useState('')
  useEffect(() => {
    if (!supabase) return
    let previous: string | undefined
    const { data } = supabase.auth.onAuthStateChange((_event, next) => {
      const account = next?.user.id
      if (previous && previous !== account) sessionStorage.removeItem('sop-workspace:comment:' + previous)
      // Also clear drafts after logout in another tab while this page was closed.
      for (let i = sessionStorage.length - 1; i >= 0; i--) {
        const key = sessionStorage.key(i)
        if (key?.startsWith('sop-workspace:comment:') && key !== 'sop-workspace:comment:' + account)
          sessionStorage.removeItem(key)
      }
      previous = account
      setSession(next)
      setReady(true)
    })
    return () => data.subscription.unsubscribe()
  }, [])
  if (!session || session.user.is_anonymous)
    return (
      <div className="app-shell">
        <header className="app-header">
          <Brand />
        </header>
        <main className="ws-login">
          <div className="ws-login-icon">
            <BookOpenText size={32} />
          </div>
          <h2>SOP Workspace</h2>
          <p>로그인해 주세요.</p>
          <button
            className="ws-primary"
            disabled={!ready || !supabase}
            onClick={() =>
              void (async () => {
                try {
                  const { error } = await supabase!.auth.signInWithOAuth({
                    provider: 'google',
                    options: {
                      redirectTo:
                        location.origin + (import.meta as ImportMeta & { env: { BASE_URL: string } }).env.BASE_URL,
                    },
                  })
                  if (error) throw error
                } catch (e) {
                  setError(errorText(e))
                }
              })()
            }
          >
            {ready ? 'Google로 연결' : '계정 확인 중'}
          </button>
          {(!supabase || error) && <p role="alert">{error || 'Supabase 연결 설정이 필요합니다.'}</p>}
        </main>
      </div>
    )
  return <Workspace key={session.user.id} session={session} />
}
function Brand() {
  return (
    <div className="brand">
      <div className="brand-mark">
        <ClipboardList size={25} />
      </div>
      <h1>SOP Workspace</h1>
    </div>
  )
}
function Workspace({ session }: { session: Session }) {
  const account = session.user.id
  const [area, setArea] = useState<'tracker' | 'comments'>('tracker'),
    [opened, setOpened] = useState(false),
    [manager, setManager] = useState(false)
  const [settings, setSettings] = useState(false),
    [transfer, setTransfer] = useState(false)
  const [records, setRecords] = useState<ReviewRecordV1[]>(emptyRecords),
    [state, setState] = useState<'loading' | 'migration' | 'ready' | 'error'>('loading')
  const [view, setView] = useState<DashboardView>('overview'),
    [draft, setDraft] = useState(blankDraft)
  const [editing, setEditing] = useState<ReviewRecordV1 | null>(null),
    [viewing, setViewing] = useState<ReviewRecordV1 | null>(null)
  const pristine = useRef(JSON.stringify(draft))
  const [error, setError] = useState(''),
    [notice, setNotice] = useState(''),
    [saveNotice, setSaveNotice] = useState(''),
    [busy, setBusy] = useState(false),
    [reload, retry] = useState(0)
  const lock = useRef(false)
  const pending = useRef<{ input: string; record: ReviewRecordV1; before: Item | null } | null>(null)
  // Preserve the exact persisted JSON for optimistic concurrency checks.
  const reviewBaselines = useRef(new WeakMap<ReviewRecordV1, Item>())
  function setCloudRecords(rows: Item[]) {
    const valid = parseBackup({ schemaVersion: 1, exportedAt: new Date().toISOString(), records: rows }).records
    valid.forEach((record, index) => reviewBaselines.current.set(record, rows[index]))
    setRecords(valid)
  }
  useEffect(() => {
    let live = true
    Promise.all([readItems<Item>(account, 'sop_reviews'), readItems(account, 'sop_preferences')])
      .then(([rows, prefs]) => {
        if (!live) return
        setCloudRecords(rows)
        setState(prefs.some((p) => p.id === 'reviews-migrated') ? 'ready' : 'migration')
        setError('')
      })
      .catch((e) => {
        if (live) {
          setError(errorText(e))
          setState('error')
        }
      })
    return () => {
      live = false
    }
  }, [account, reload])
  function reset(value: ReviewDraft) {
    setViewing(null)
    setDraft(value)
    pristine.current = JSON.stringify(value)
    pending.current = null
    setError('')
    setSaveNotice('')
  }
  async function run(work: () => Promise<void>) {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    setError('')
    setNotice('')
    setSaveNotice('')
    try {
      await work()
    } catch (e) {
      setError(errorText(e))
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  function edit(r: ReviewRecordV1) {
    if (
      JSON.stringify(draft) !== pristine.current &&
      !window.confirm('작성 중인 변경 사항을 버리고 이 Review를 편집할까요?')
    )
      return
    reset(recordToDraft(r))
    setEditing(r)
    focusReviewForm()
  }
  function save() {
    const invalid = validateDraft(draft)
    if (invalid) {
      setSaveNotice('')
      setError(invalid)
      return
    }
    void run(async () => {
      const input = JSON.stringify(draft)
      // A network failure may occur after the database commits. Keep the ID and
      // reconcile the previous attempt if the draft was edited before retrying.
      const attempt = pending.current
      let before = attempt ? attempt.before : editing && (reviewBaselines.current.get(editing) ?? editing)
      if (attempt && attempt.input !== input) {
        const [remote] = await readItems<Item>(account, 'sop_reviews', {
          column: 'id',
          value: attempt.record.id,
        })
        if (equalItems(remote, attempt.record)) before = remote
      }
      const record =
        attempt?.input === input ? attempt.record : toRecord(draft, attempt?.record ?? editing ?? undefined)
      pending.current = { input, record, before }
      await applyChanges(account, [change('sop_reviews', before, record)])
      setRecords((prev) => [record, ...prev.filter((r) => r.id !== record.id)])
      reset(blankDraft(draft.reviewDate))
      setEditing(null)
      setSaveNotice(editing ? 'Review updated.' : 'Review saved.')
    })
  }
  function remove(r: ReviewRecordV1) {
    if (!window.confirm(r.studentName + '의 Review를 삭제할까요?')) return
    void run(async () => {
      await applyChanges(account, [change('sop_reviews', reviewBaselines.current.get(r) ?? r, null)])
      setRecords((prev) => prev.filter((row) => row.id !== r.id))
      if (viewing?.id === r.id) setViewing(null)
      if (editing?.id === r.id) {
        setEditing(null)
        reset(blankDraft(draft.reviewDate))
      }
    })
  }
  const transferDone = (rows: Item[]) => {
    setCloudRecords(rows)
    setState('ready')
    setTransfer(false)
    setNotice('리뷰 ' + rows.length + '건 확인 완료')
  }
  function switchView(next: DashboardView) {
    setView(next)
    if (matchMedia('(max-width: 1100px)').matches)
      requestAnimationFrame(() =>
        document.querySelector('.dashboard-panel')?.scrollIntoView({ behavior: 'smooth' }),
      )
  }
  return (
    <div className="app-shell">
      <header className="app-header ws-header">
        <Brand />
        <nav className="ws-switch" aria-label="작업 공간">
          <button aria-pressed={area === 'tracker'} onClick={() => setArea('tracker')}>
            Score Tracker
          </button>
          <button
            aria-pressed={area === 'comments'}
            onClick={() => {
              setArea('comments')
              setOpened(true)
            }}
          >
            Comment Builder
          </button>
        </nav>
        <div className="header-tools">
          <button className="icon-button" aria-label="설정" onClick={() => setSettings(true)}>
            <Settings size={18} />
          </button>
        </div>
      </header>
      <nav className="ws-subnav main-nav" aria-label="작업 메뉴">
        {area === 'tracker' ? (
          <>
            {(
              [
                ['overview', 'Review Overview'],
                ['explorer', 'Pattern Explorer'],
                ['statistics', 'Statistics'],
              ] as const
            ).map(([v, label]) => (
              <button
                className={view === v ? 'active' : ''}
                aria-pressed={view === v}
                key={v}
                onClick={() => switchView(v)}
              >
                {label}
              </button>
            ))}
            {state === 'ready' && (
              <button
                aria-label="Export CSV"
                onClick={() => downloadText('sop-reviews.csv', exportCsv(records), 'text/csv;charset=utf-8')}
              >
                <Download size={16} />
                CSV
              </button>
            )}
          </>
        ) : (
          <>
            <button className={!manager ? 'active' : ''} onClick={() => setManager(false)}>
              코멘트 작성
            </button>
            <button className={manager ? 'active' : ''} onClick={() => setManager(true)}>
              Template Manager
            </button>
          </>
        )}
      </nav>
      {area === 'tracker' && notice && (
        <div className="ws-notice" role="status">
          {notice}
        </div>
      )}
      {state === 'ready' && (
        <main className="workspace" hidden={area !== 'tracker'} inert={busy}>
          <ReviewForm
            draft={viewing ? recordToDraft(viewing) : draft}
            viewing={viewing}
            onCloseView={() => {
              setViewing(null)
              focusReviewForm()
            }}
            onEditViewed={() => {
              if (viewing) edit(viewing)
            }}
            onChange={(v) => {
              setDraft(v)
              setError('')
              setSaveNotice('')
            }}
            onSave={save}
            onCancelEdit={() => {
              setEditing(null)
              reset(blankDraft(draft.reviewDate))
            }}
            editing={editing}
            error={error}
            saveNotice={saveNotice}
          />
          <Suspense fallback={<p>통계 불러오는 중</p>}>
            <Dashboard
              records={records}
              view={view}
              selectedId={viewing?.id ?? editing?.id ?? null}
              onSelect={(r) => {
                setSaveNotice('')
                setViewing(r)
                focusReviewForm('review-details-heading')
              }}
              onGoToInput={() => {
                setViewing(null)
                focusReviewForm()
              }}
              onEdit={edit}
              onDelete={remove}
            />
          </Suspense>
        </main>
      )}
      {state !== 'ready' && (
        <div className="comment-space" hidden={area !== 'tracker'}>
          {state === 'migration' ? (
            <ReviewTransfer account={account} existing={records} baselines={reviewBaselines.current} initial onDone={transferDone} />
          ) : (
            <div className="ws-page">
              {state === 'loading' ? (
                '리뷰 확인 중'
              ) : (
                <p role="alert">
                  {error} <button onClick={() => retry((v) => v + 1)}>다시 불러오기</button>
                </p>
              )}
            </div>
          )}
        </div>
      )}
      {opened && (
        <main className="ws-comment-main" hidden={area !== 'comments'}>
          <Suspense fallback={<p>Comment Builder 여는 중</p>}>
            <CommentWorkspace account={account} manager={manager} setManager={setManager} />
          </Suspense>
        </main>
      )}
      {settings && (
        <AppDialog title="설정" onClose={() => setSettings(false)}>
          <section className="ws-form">
            <h3>계정</h3>
            <p>{session.user.email}</p>
            <button
              onClick={() =>
                void run(async () => {
                  const { error } = await supabase!.auth.signOut({ scope: 'local' })
                  if (error) throw error
                })
              }
            >
              로그아웃
            </button>
            {state === 'ready' && (
              <>
                <h3>리뷰 데이터</h3>
                <button
                  onClick={() =>
                    downloadText(
                      'sop-reviews-' + new Date().toISOString().slice(0, 10) + '.json',
                      backupJson(records),
                      'application/json',
                    )
                  }
                >
                  리뷰 JSON 내보내기
                </button>
                <button
                  onClick={() => {
                    setSettings(false)
                    setTransfer(true)
                  }}
                >
                  리뷰 JSON 및 이전 백업 가져오기
                </button>
              </>
            )}
            {error && <p role="alert">{error}</p>}
          </section>
        </AppDialog>
      )}
      {transfer && (
        <AppDialog title="리뷰 데이터" onClose={() => setTransfer(false)}>
          <ReviewTransfer
            account={account}
            existing={records}
            baselines={reviewBaselines.current}
            initial={false}
            onCancel={() => setTransfer(false)}
            onDone={transferDone}
          />
        </AppDialog>
      )}
    </div>
  )
}
