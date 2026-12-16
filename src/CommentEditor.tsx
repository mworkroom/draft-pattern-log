import { useEffect, useState } from 'react'
import { ArrowDown, ArrowUp, Copy, GripVertical, Plus, Star } from 'lucide-react'
import AppDialog from './AppDialog'
import { CommentPresetForm, CommentPresetPicker } from './CommentPresets'
import {
  allowsMultipleBlocks,
  applyPreset,
  blankTemplate,
  block,
  copyComment,
  categoryGroups,
  fillPendingDefaults,
  defaultId,
  eligible,
  isPreset,
  newComment,
  parts,
  partNames,
  type Block,
  type CommentDraft,
  type Library,
  type Part,
  type Template,
} from './commentModel'
import { change, equalItems } from './workspaceData'
import type { LibraryActions } from './CommentWorkspace'

export const draftKey = (account: string) => 'sop-workspace:comment:' + account
function initialDraft(account: string, lib: Library): CommentDraft {
  try {
    const value = JSON.parse(sessionStorage.getItem(draftKey(account)) ?? 'null')
    if (
      value &&
      typeof value.headings === 'boolean' &&
      Array.isArray(value.blocks) &&
      value.blocks.every(
        (b: Block) =>
          b &&
          typeof b.id === 'string' &&
          parts.includes(b.part) &&
          typeof b.content === 'string' &&
          typeof b.heading === 'string' &&
          (b.presetLink === undefined || typeof b.presetLink === 'boolean') &&
          (b.personalNote === undefined || typeof b.personalNote === 'string'),
      )
    )
      return fillPendingDefaults({
        ...value,
        loadedPreset: isPreset(value.loadedPreset) ? value.loadedPreset : undefined,
        pendingDefaults: Array.isArray(value.pendingDefaults)
          ? value.pendingDefaults.filter((p: Part) => parts.includes(p))
          : value.blocks.length ? [] : [...parts],
      }, lib)
  } catch {
    /* An unavailable tab cache should not prevent editing. */
  }
  return newComment(lib)
}
const changed = (b: Block) => b.content !== (b.source?.content ?? '') || b.heading !== (b.source?.heading ?? '')
export default function CommentEditor({
  account,
  library,
  actions,
  manage,
}: {
  account: string
  library: Library
  actions: LibraryActions
  manage: () => void
}) {
  const [draft, setDraft] = useState(() => initialDraft(account, library))
  const [picker, setPicker] = useState<{ part: Part; id?: string } | null>(null)
  const [update, setUpdate] = useState<Block | null>(null)
  const [drag, setDrag] = useState('')
  const [notice, setNotice] = useState('')
  const [problemCategory, setProblemCategory] = useState<string | undefined>()
  const [presetDialog, setPresetDialog] = useState<'save' | 'update' | 'load' | null>(null)
  const loadedPreset = draft.loadedPreset
  const currentPreset = library.problemPresets?.find(preset => preset.id === loadedPreset?.id)
  const canUpdatePreset = !!currentPreset && !currentPreset.archived && equalItems(currentPreset, loadedPreset)
  useEffect(() => {
    setDraft(prev => fillPendingDefaults(prev, library))
  }, [library])
  useEffect(() => {
    try {
      sessionStorage.setItem(draftKey(account), JSON.stringify(draft))
    } catch {
      setNotice('현재 탭에는 편집 내용이 남아 있습니다. 새로고침 전 복사해 주세요.')
    }
  }, [account, draft])
  function patch(id: string, edits: Partial<Block>) {
    setDraft((prev) => ({ ...prev, blocks: prev.blocks.map((b) => (b.id === id ? { ...b, ...edits } : b)) }))
  }
  function move(id: string, target: string) {
    setDraft((prev) => {
      const items = [...prev.blocks],
        from = items.findIndex((b) => b.id === id),
        to = items.findIndex((b) => b.id === target)
      if (from < 0 || to < 0 || items[from].part !== items[to].part) return prev
      items.splice(to, 0, items.splice(from, 1)[0])
      return { ...prev, blocks: items }
    })
  }
  function insert(source: Template | null) {
    if (!picker) return
    const old = draft.blocks.find((b) => b.id === picker.id)
    if (old && changed(old) && !window.confirm('수정한 블록을 교체할까요?')) return
    const fresh = block(picker.part, source)
    if (old) patch(old.id, { ...fresh, id: old.id, personalNote: undefined, presetLink: undefined })
    else setDraft((prev) => ({
      ...prev, blocks: [...prev.blocks, fresh],
      pendingDefaults: prev.pendingDefaults?.filter(p => p !== fresh.part),
    }))
    setPicker(null)
    if (source)
      void actions.run(() =>
        actions.commit([change('sop_templates', source, { ...source, uses: source.uses + 1 } as Template)]),
      )
  }
  function requestCopy(value: CommentDraft) {
    void actions.run(async () => {
      await copyComment(value)
      setNotice('Word 서식으로 복사했습니다.')
    })
  }
  const updateOriginal = update && library.templates.find((t) => t.id === update.source?.id)
  return (
    <section className="ws-page" aria-label="Comment editor">
      <div className="ws-heading">
        <h2>Comment Builder</h2>
        <div className="ws-tools">
          <button onClick={() => setPresetDialog('load')}>프리셋 불러오기</button>
          <button disabled={!draft.blocks.length} onClick={() => setPresetDialog('save')}>프리셋으로 저장</button>
          {loadedPreset && (
            <button disabled={!canUpdatePreset || !draft.blocks.some(b => 'headings' in loadedPreset || b.part === 'problems')}
              onClick={() => setPresetDialog('update')}>프리셋 변경사항 저장</button>
          )}
          <button
            onClick={() => {
              if (
                !draft.blocks.some((b) => b.content.trim()) ||
                window.confirm('현재 코멘트를 비우고 새 코멘트를 시작할까요?')
              ) {
                setDraft(newComment(library))
                setNotice('')
              }
            }}
          >
            새 코멘트
          </button>
          <button className="ws-primary" onClick={() => requestCopy(draft)}>
            <Copy size={16} /> Copy All
          </button>
        </div>
      </div>
      {loadedPreset && (
        <p className="ws-muted ws-pre">
          현재 프리셋 <strong>{loadedPreset.title}</strong>
          {!canUpdatePreset && ' · 저장된 프리셋이 변경되었습니다. 다시 불러오면 업데이트할 수 있어요.'}
        </p>
      )}
      {notice && (
        <div role="status" className="ws-status">
          {notice}
        </div>
      )}
      {parts.map((part) => {
        const items = draft.blocks.filter((b) => b.part === part)
        const multiple = allowsMultipleBlocks(part)
        return (
          <section key={part} className="ws-section" aria-label={partNames[part]}>
            <div className="ws-heading">
              <h3>{partNames[part]}</h3>
              {part === 'problems' && (
                <label className="ws-check">
                  <input
                    type="checkbox"
                    checked={draft.headings}
                    onChange={(e) => setDraft({ ...draft, headings: e.target.checked })}
                  />
                  문제 소제목 표시
                </label>
              )}
            </div>
            {items.map((b, index) => {
              const original = library.templates.find((t) => t.id === b.source?.id)
              return (
                <article
                  className="ws-block"
                  key={b.id}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault()
                    move(drag, b.id)
                    setDrag('')
                  }}
                >
                  <div className="ws-block-head">
                    <strong>{b.source?.title || (b.personalNote === undefined ? '직접 작성' : '학생별 작성')}</strong>
                    <div className="ws-tools">
                      {multiple && (
                        <>
                          <span
                            draggable
                            onDragStart={(e) => {
                              setDrag(b.id)
                              e.dataTransfer.setData('text/plain', b.id)
                            }}
                            aria-label="드래그 이동"
                          >
                            <GripVertical size={18} />
                          </span>
                          <button
                            aria-label="위로"
                            disabled={index === 0}
                            onClick={() => move(b.id, items[index - 1].id)}
                          >
                            <ArrowUp size={15} />
                          </button>
                          <button
                            aria-label="아래로"
                            disabled={index === items.length - 1}
                            onClick={() => move(b.id, items[index + 1].id)}
                          >
                            <ArrowDown size={15} />
                          </button>
                        </>
                      )}
                      <button aria-label="블록 복사" onClick={() => requestCopy({ ...draft, blocks: [b] })}>
                        <Copy size={15} />
                      </button>
                    </div>
                  </div>
                  {b.personalNote && <p className="ws-muted ws-pre">{b.personalNote}</p>}
                  {part === 'problems' && draft.headings && (
                    <label>
                      출력용 소제목
                      <input value={b.heading} onChange={(e) => patch(b.id, { heading: e.target.value })} />
                    </label>
                  )}
                  <textarea
                    aria-label={partNames[part] + ' 본문'}
                    rows={3}
                    value={b.content}
                    onChange={(e) => patch(b.id, { content: e.target.value })}
                  />
                  <div className="ws-tools">
                    <button onClick={() => setPicker({ part, id: b.id })}>교체</button>
                    {part === 'structure' && original && !original.archived &&
                      library.categories.some(c => c.id === original.category && c.part === part) &&
                      <button aria-pressed={defaultId(library,part) === original.id}
                        onClick={() => actions.toggleDefault(original)}>기본 SOP Structure</button>}
                    {part === 'praise' && (
                      <button
                        onClick={() => {
                          const pool = eligible(library, part).filter((t) => t.id !== b.source?.id)
                          if (!pool.length) {
                            setNotice('선택할 다른 칭찬 템플릿이 없습니다.')
                            return
                          }
                          if (!changed(b) || window.confirm('편집한 칭찬 문구를 교체할까요?'))
                            patch(b.id, {
                              ...block(part, pool[Math.floor(Math.random() * pool.length)]),
                              id: b.id,
                              personalNote: undefined,
                              presetLink: undefined,
                            })
                        }}
                      >
                        다시 랜덤 선택
                      </button>
                    )}
                    {b.source && (
                      <button
                        disabled={!changed(b)}
                        onClick={() => {
                          if (window.confirm('삽입 당시 문구로 복원할까요?'))
                            patch(b.id, { content: b.source!.content, heading: b.source!.heading })
                        }}
                      >
                        원래 문구로 복원
                      </button>
                    )}
                    {original && (
                      <button disabled={!b.content.trim()} onClick={() => setUpdate(b)}>
                        원본 업데이트
                      </button>
                    )}
                    <button
                      disabled={!b.content.trim()}
                      onClick={() =>
                        actions.edit({
                          original: null,
                          value: {
                            ...blankTemplate(
                              original?.category ??
                                library.categories.find((c) => c.part === part)?.id ??
                                library.categories[0].id,
                            ),
                            content: b.content,
                            heading: b.heading,
                          },
                          onSaved: (saved) => patch(b.id, { source: saved, personalNote: undefined, presetLink: undefined }),
                        })
                      }
                    >
                      새 템플릿으로 저장
                    </button>
                    <button
                      onClick={() => {
                        if (!changed(b) || window.confirm('편집한 블록을 삭제할까요?'))
                          setDraft((prev) => ({ ...prev, blocks: prev.blocks.filter((item) => item.id !== b.id) }))
                      }}
                    >
                      삭제
                    </button>
                  </div>
                </article>
              )
            })}
            {(multiple || !items.length) && (
              <button className="ws-slot" onClick={() => setPicker({ part })}>
                <Plus size={16} />
                {multiple ? '블록 추가' : '문구 선택'}
              </button>
            )}
            {part === 'praise' && !items.length && eligible(library, part).length > 0 && (
              <button onClick={() => setDraft(prev => fillPendingDefaults({
                ...prev, pendingDefaults: [...new Set([...(prev.pendingDefaults ?? []), part])],
              }, library))}>랜덤 칭찬 넣기</button>
            )}
          </section>
        )
      })}
      {(presetDialog === 'save' || presetDialog === 'update') && (
        <CommentPresetForm library={library} actions={actions} draft={draft}
          original={presetDialog === 'update' ? loadedPreset : null}
          onClose={() => setPresetDialog(null)} onSaved={(preset, savedDraft) => {
            if (savedDraft) setDraft(savedDraft)
            setNotice(`‘${preset.title}’ 프리셋을 저장했습니다.`)
          }} />
      )}
      {presetDialog === 'load' && (
        <CommentPresetPicker library={library} draft={draft}
          onClose={() => setPresetDialog(null)} onApply={preset => {
            const next = applyPreset(draft, library, preset)
            if (!next) return
            setDraft(next)
            setPresetDialog(null)
            setNotice(`‘${preset.title}’ 프리셋을 불러왔습니다.`)
          }} />
      )}
      {picker && (
        <Picker
          library={library}
          part={picker.part}
          preferredCategory={draft.blocks.find(b => b.id === picker.id)?.source?.category ?? problemCategory}
          rememberCategory={setProblemCategory}
          close={() => setPicker(null)}
          insert={insert}
          actions={actions}
          manage={() => {
            setPicker(null)
            manage()
          }}
        />
      )}
      {update && updateOriginal && (
        <AppDialog
          title={'원본 업데이트 · ' + updateOriginal.title}
          error={actions.error}
          onClose={() => setUpdate(null)}
        >
          {!equalItems(update.source?.content, updateOriginal.content) && <p>삽입한 후 원본이 변경되었습니다.</p>}
          <h3>현재 원본</h3>
          <p className="ws-pre">
            {updateOriginal.heading && updateOriginal.heading + '\n'}
            {updateOriginal.content}
          </p>
          <h3>변경할 문구</h3>
          <p className="ws-pre">
            {update.heading && update.heading + '\n'}
            {update.content}
          </p>
          <button
            className="tool-button"
            onClick={() =>
              void actions.run(async () => {
                await actions.saveContent(updateOriginal, {
                  ...updateOriginal,
                  content: update.content,
                  heading: update.heading,
                })
                setUpdate(null)
              })
            }
          >
            원본에 반영
          </button>
        </AppDialog>
      )}
    </section>
  )
}
function Picker({
  library,
  part,
  close,
  insert,
  actions,
  manage,
  preferredCategory,
  rememberCategory,
}: {
  library: Library
  part: Part
  close: () => void
  insert: (t: Template | null) => void
  actions: LibraryActions
  manage: () => void
  preferredCategory?: string
  rememberCategory: (id: string) => void
}) {
  const [search, setSearch] = useState(''),
    [more, setMore] = useState(false),
    [full, setFull] = useState('')
  const pool = eligible(library, part)
  const categories = categoryGroups(library.categories.filter(c => c.part === 'problems')).flatMap(g => g.items)
  const [category, setCategory] = useState(() => {
    if (preferredCategory === '' || categories.some(c => c.id === preferredCategory)) return preferredCategory ?? ''
    return categories.find(c => pool.some(t => t.category === c.id))?.id ?? categories[0]?.id ?? ''
  })
  const matches = pool.filter(t =>
    (part !== 'problems' || !category || t.category === category) &&
    (t.title + ' ' + t.content).toLowerCase().includes(search.toLowerCase()))
  return (
    <AppDialog title={partNames[part] + ' · 문구 선택'} onClose={close}>
      <div className="ws-picker">
        {part === 'problems' && <label>문제 카테고리
          <select value={category} onChange={e => {
            setCategory(e.target.value); rememberCategory(e.target.value); setMore(false); setFull('')
          }}>
            {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            <option value="">전체 카테고리</option>
          </select>
        </label>}
        <input
          aria-label="템플릿 검색"
          placeholder="제목 또는 본문 검색"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <div className="ws-cards">
          {(more || search ? matches : matches.slice(0, 6)).map((t) => (
            <article key={t.id}>
              <button className="ws-card-select" onClick={() => insert(t)}>
                <strong>{t.title}</strong>
                <span>{full === t.id ? t.content : t.preview || t.content.slice(0, 180)}</span>
              </button>
              <div className="ws-tools">
                <button onClick={() => setFull(full === t.id ? '' : t.id)}>
                  {full === t.id ? '접기' : '전문 보기'}
                </button>
                <button
                  aria-label={'즐겨찾기 ' + t.title}
                  aria-pressed={t.favorite}
                  onClick={() =>
                    void actions.run(() =>
                      actions.commit([change('sop_templates', t, { ...t, favorite: !t.favorite } as Template)]),
                    )
                  }
                >
                  <Star size={16} fill={t.favorite ? 'currentColor' : 'none'} />
                </button>
                {part === 'structure' && <button aria-pressed={defaultId(library,part) === t.id}
                  onClick={() => actions.toggleDefault(t)}>기본 SOP Structure</button>}
              </div>
            </article>
          ))}
        </div>
        {!matches.length && <p>선택할 템플릿이 없습니다.</p>}
        <div className="ws-tools">
          {!search && !more && matches.length > 6 && <button onClick={() => setMore(true)}>더 보기</button>}
          <button onClick={() => insert(null)}>직접 작성</button>
          <button onClick={manage}>Template Manager</button>
        </div>
      </div>
    </AppDialog>
  )
}
