import { useEffect, useRef, useState } from 'react'
import { backupJson, loadRecords, parseBackup, downloadText, STORAGE_KEY } from './storage'
import { hasWritePermission, readCurrentBackup, rememberedBackupDirectory } from './fileBackup'
import { cloudRepository, listCloudHistory, readCloudSnapshot, type SnapshotSummary } from './supabase'
import type { ReviewRecordV1 } from './model'
import { applyChanges, change, equalItems, errorText, readItems, type Item } from './workspaceData'

type Sources = Record<string, ReviewRecordV1[]>
const base = '현재 브라우저'
export default function ReviewTransfer({
  account,
  existing,
  baselines,
  initial,
  onDone,
  onCancel,
}: {
  account: string
  existing: ReviewRecordV1[]
  baselines: WeakMap<ReviewRecordV1, Item>
  initial: boolean
  onDone: (records: Item[]) => void
  onCancel?: () => void
}) {
  const [sources, setSources] = useState<Sources | null>(null)
  const [choices, choose] = useState<Record<string, string>>({})
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [warning, setWarning] = useState('')
  const [history, setHistory] = useState<SnapshotSummary[]>([]),
    [revision, setRevision] = useState('')
  const [retry, setRetry] = useState(0)
  const initialBrowserSource = useRef<string | null>(null)
  const [migrationMarker] = useState(() => ({
    id: 'reviews-migrated',
    at: new Date().toISOString(),
    request: crypto.randomUUID(),
  }))
  useEffect(() => {
    let live = true
    async function prepare() {
      const rows: Sources = initial ? { [base]: [] } : { '현재 Workspace': existing }
      if (initial) {
        initialBrowserSource.current = localStorage.getItem(STORAGE_KEY)
        try {
          rows[base] = loadRecords()
        } catch {
          if (live)
            setWarning(
              '브라우저 기록을 해석할 수 없습니다. 원본을 복구용으로 보관하고 JSON 또는 기존 백업에서 가져올 기록을 선택해 주세요.',
            )
        }
        const latest = await cloudRepository.latest()
        if (latest) rows['기존 클라우드'] = latest.backup.records
        let folder
        try {
          folder = await rememberedBackupDirectory()
        } catch {
          if (live) setWarning('기존 폴더 JSON을 직접 선택해 비교해 주세요.')
        }
        if (folder) {
          if ((await hasWritePermission(folder)) === 'granted') {
            try {
              const file = await readCurrentBackup(folder)
              if (file) rows['연결된 폴더 JSON'] = file.records
            } catch {
              if (live) setWarning('기존 폴더 파일을 읽지 못했습니다. 유효한 리뷰 JSON을 선택해 주세요.')
            }
          } else if (live) setWarning('기존 폴더 JSON을 직접 선택해 비교해 주세요.')
        }
        if (existing.length) rows['현재 Workspace'] = existing
      }
      if (live) {
        setSources(rows)
        choose({})
        setError('')
      }
    }
    void prepare().catch((e) => {
      if (live) setError(errorText(e))
    })
    return () => {
      live = false
    }
  }, [account, existing, initial, retry])
  async function action(work: () => Promise<void>) {
    setBusy(true)
    setError('')
    try {
      await work()
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }
  const names = Object.keys(sources ?? {})
  const ids = [...new Set(Object.values(sources ?? {}).flatMap((rows) => rows.map((r) => r.id)))]
  const comparison = ids.map((id) => {
    const candidates = names.flatMap((name) => {
      const record = sources![name].find((r) => r.id === id)
      return record ? [{ name, record }] : []
    })
    const baseline = candidates.find((c) => c.name === names[0])
    return { id, candidates, baseline, selected: choices[id] ?? (baseline ? baseline.name : '') }
  })
  return (
    <section className="ws-page transfer" aria-label="리뷰 이전">
      <h2>{initial ? '기존 리뷰 이전' : '리뷰 가져오기'}</h2>
      <p>
        {initial
          ? '평소 사용하는 브라우저에서 기록을 비교한 후 이 계정으로 가져올 리뷰를 선택해 주세요.'
          : '현재 리뷰와 JSON 또는 과거 백업의 차이를 확인해 주세요.'}
      </p>
      {warning && <p>{warning}</p>}
      {error && (
        <p role="alert">
          {error} <button onClick={() => setRetry((v) => v + 1)}>다시 확인</button>
        </p>
      )}
      {sources && (
        <fieldset className="ws-fieldset" disabled={busy}>
          <div className="ws-tools">
            {!initial && (
              <button
                onClick={() =>
                  void action(async () => {
                    const browser = loadRecords()
                    const folder = await rememberedBackupDirectory()
                    const file =
                      folder && (await hasWritePermission(folder)) === 'granted'
                        ? await readCurrentBackup(folder)
                        : null
                    setSources((prev) => ({
                      ...prev,
                      [base]: browser,
                      ...(file ? { '연결된 폴더 JSON': file.records } : {}),
                    }))
                    choose({})
                  })
                }
              >
                기존 브라우저·폴더 비교
              </button>
            )}
            <label>
              리뷰 JSON 추가{' '}
              <input
                type="file"
                accept=".json"
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  e.target.value = ''
                  if (f)
                    void action(async () => {
                      const records = parseBackup(JSON.parse(await f.text())).records
                      setSources((prev) => ({ ...prev, ['JSON · ' + f.name]: records }))
                      choose({})
                    })
                }}
              />
            </label>
            <button
              onClick={() =>
                void action(async () => {
                  const items = await listCloudHistory()
                  setHistory(items)
                  setRevision(items[0]?.id ?? '')
                  if (!items.length) setWarning('기존 백업 이력이 없습니다.')
                })
              }
            >
              기존 백업 이력
            </button>
            {history.length > 0 && (
              <>
                <select aria-label="기존 백업 선택" value={revision} onChange={(e) => setRevision(e.target.value)}>
                  {history.map((s) => (
                    <option key={s.id} value={s.id}>
                      {new Date(s.createdAt).toLocaleString()} · {s.recordCount}건
                    </option>
                  ))}
                </select>
                <button
                  onClick={() =>
                    void action(async () => {
                      const s = await readCloudSnapshot(revision)
                      setSources((prev) => ({ ...prev, ['백업 · ' + s.createdAt]: s.backup.records }))
                      choose({})
                    })
                  }
                >
                  비교에 추가
                </button>
              </>
            )}
          </div>
          <p>{names.map((n) => n + ' ' + sources[n].length + '건').join(' · ')}</p>
          {comparison
            .filter(
              (row) =>
                row.candidates.length !== names.length ||
                row.candidates.some((c) => !equalItems(c.record, row.baseline?.record)),
            )
            .map((row) => (
              <div className="ws-section" key={row.id}>
                <strong>
                  {row.candidates[0].record.studentName} · {row.candidates[0].record.reviewDate}
                </strong>
                <select
                  aria-label={row.candidates[0].record.studentName + ' 이전 선택'}
                  value={row.selected}
                  onChange={(e) => choose({ ...choices, [row.id]: e.target.value })}
                >
                  <option value="">포함하지 않음</option>
                  {row.candidates.map((c) => (
                    <option key={c.name}>{c.name}</option>
                  ))}
                </select>
                <details>
                  <summary>기록 내용 비교</summary>
                  {row.candidates.map((c) => (
                    <div key={c.name}>
                      <strong>{c.name}</strong>
                      <pre>{JSON.stringify(c.record, null, 2)}</pre>
                    </div>
                  ))}
                </details>
              </div>
            ))}
          <div className="ws-tools">
            <button
              className="ws-primary"
              onClick={() =>
                void action(async () => {
                  const chosen = comparison.flatMap((row) =>
                    row.candidates.filter((c) => c.name === row.selected).map((c) => c.record),
                  )
                  if (
                    initial &&
                    comparison.length > 0 &&
                    !chosen.length &&
                    !window.confirm('비교할 기존 리뷰가 있습니다. 0건으로 시작할까요?')
                  )
                    return
                  if (
                    existing.some((r) => !chosen.some((c) => c.id === r.id)) &&
                    !window.confirm('포함하지 않은 기존 Workspace 리뷰가 제거됩니다. 적용할까요?')
                  )
                    return
                  // Always retain the pre-operation baseline in the existing importable format.
                  const recovery = initial
                    ? (localStorage.getItem(STORAGE_KEY) ?? backupJson(sources[base]))
                    : backupJson(existing)
                  if (initial && localStorage.getItem(STORAGE_KEY) !== initialBrowserSource.current)
                    throw new Error('비교 중 브라우저 리뷰가 변경됐습니다. 다시 확인해 주세요.')
                  downloadText('sop-reviews-before-transfer-' + Date.now() + '.json', recovery, 'application/json')
                  const edits = chosen.flatMap((r) => {
                    const old = existing.find((c) => c.id === r.id) ?? null
                    return equalItems(old, r) ? [] : [change('sop_reviews', old && (baselines.get(old) ?? old), r)]
                  })
                  for (const old of existing)
                    if (!chosen.some((r) => r.id === old.id)) edits.push(change('sop_reviews', baselines.get(old) ?? old, null))
                  if (initial) edits.push(change('sop_preferences', null, migrationMarker))
                  await applyChanges(account, edits)
                  const check = await readItems<Item>(account, 'sop_reviews')
                  const normalized = parseBackup({ schemaVersion: 1, exportedAt: new Date().toISOString(), records: check }).records
                  if (
                    normalized.length !== chosen.length ||
                    !chosen.every((r) =>
                      equalItems(
                        r,
                        normalized.find((c) => c.id === r.id),
                      ),
                    )
                  )
                    throw new Error('이전 결과에 차이가 있습니다. 새로고침하여 저장된 기록을 확인해 주세요.')
                  onDone(check)
                })
              }
            >
              {initial ? '이전 완료 및 시작' : '선택한 리뷰 적용'} · {comparison.filter((r) => r.selected).length}
              건
            </button>
            {onCancel && <button onClick={onCancel}>취소</button>}
          </div>
        </fieldset>
      )}
    </section>
  )
}
