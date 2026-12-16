import { useState } from 'react'
import { ArrowDown, ArrowUp } from 'lucide-react'
import AppDialog from './AppDialog'
import {
  allowsMultipleBlocks,
  applyPreset,
  eligible,
  findPresetTemplate,
  newPresetId,
  partNames,
  parts,
  presetEntries,
  type Block,
  type CommentDraft,
  type CommentPresetEntry,
  type Library,
  type Part,
  type Preset,
  type PresetText,
  type ProblemPresetEntry,
} from './commentModel'
import type { LibraryActions } from './CommentWorkspace'
import { change } from './workspaceData'

type FormRow = { id: string; entry: CommentPresetEntry; text?: PresetText; draftBlock?: Block }
const formRow = (entry: CommentPresetEntry): FormRow => ({ id: crypto.randomUUID(), entry })
const personal = (part: Part, note = ''): CommentPresetEntry => ({ part, kind: 'personal', note })
const blockText = (content = '', heading = ''): PresetText => ({ kind: 'text', content, heading })

export function CommentPresetForm({
  library, actions, original = null, initial = original, draft, onClose, onSaved,
}: {
  library: Library
  actions: LibraryActions
  original?: Preset | null
  initial?: Preset | null
  draft?: CommentDraft
  onClose: () => void
  onSaved: (preset: Preset, savedDraft?: CommentDraft) => void
}) {
  const wholeComment = !initial || 'headings' in initial
  const [title, setTitle] = useState(initial?.title ?? '')
  const [headings, setHeadings] = useState(draft?.headings ?? (initial && 'headings' in initial ? initial.headings : false))
  const [rows, setRows] = useState(() => {
    if (!draft) return initial ? presetEntries(initial).map(formRow) : []
    return draft.blocks.filter(b => wholeComment || b.part === 'problems').map(b => {
      const text = blockText(b.content, b.heading)
      const entry: CommentPresetEntry = b.personalNote !== undefined ? personal(b.part, b.personalNote)
        : b.presetLink && b.source?.content === b.content && b.source.heading === b.heading &&
          findPresetTemplate(library, b.part, b.source.id)
          ? { part: b.part, kind: 'template', templateId: b.source.id }
          : { part: b.part, ...text }
      return { ...formRow(entry), text, draftBlock: b }
    })
  })
  const canSave = !!title.trim() && rows.length > 0 && rows.every(({ entry }) =>
    entry.kind !== 'template' || findPresetTemplate(library, entry.part, entry.templateId),
  )

  function updateRow(id: string, entry: CommentPresetEntry) {
    setRows(prev => prev.map(row => row.id === id
      ? { ...row, entry, text: row.entry.kind === 'text' ? blockText(row.entry.content, row.entry.heading) : row.text }
      : row,
    ))
  }

  function moveRow(id: string, otherId: string) {
    setRows(prev => {
      const next = [...prev]
      const from = next.findIndex(row => row.id === id)
      const to = next.findIndex(row => row.id === otherId)
      const [moved] = next.splice(from, 1)
      next.splice(to, 0, moved)
      return next
    })
  }

  return (
    <AppDialog title={original ? '코멘트 프리셋 편집' : '코멘트 프리셋 저장'}
      error={actions.error} onClose={() => { if (!actions.busy) onClose() }}>
      <form className="ws-form" onSubmit={event => {
        event.preventDefault()
        if (!canSave || actions.busy) return
        const meta = {
          id: original?.id ?? newPresetId(),
          archived: original?.archived ?? false,
          title: title.trim(),
        }
        const entries = rows.map(({ entry }) => entry.kind === 'personal' ? personal(entry.part, entry.note.trim()) : entry)
        const preset: Preset = wholeComment
          ? { ...meta, headings, entries }
          : { ...meta, entries: entries.map<ProblemPresetEntry>(({ part, ...entry }) => entry) }
        const savedDraft = draft ? applyPreset(draft, library, preset) : undefined
        if (savedDraft) {
          savedDraft.pendingDefaults = draft?.pendingDefaults?.filter(part => !savedDraft.blocks.some(b => b.part === part))
          const offset = savedDraft.blocks.length - rows.length
          savedDraft.blocks = savedDraft.blocks.map((b, index) => {
            const previous = rows[index - offset]?.draftBlock
            if (!previous) return b
            if (b.personalNote !== undefined) return {
              ...b, id: previous.id, content: previous.content, heading: previous.heading,
            }
            return { ...b, id: previous.id, source: b.presetLink ? b.source : previous.source }
          })
        }
        void actions.run(async () => {
          await actions.commit([change('sop_preferences', original, preset)])
          onSaved(preset, savedDraft ?? undefined)
          onClose()
        })
      }}>
        <label>
          프리셋 이름
          <input required autoFocus value={title} onChange={event => setTitle(event.target.value)} />
        </label>
        <p className="ws-muted">{wholeComment
          ? '현재 문구를 저장합니다. 학생별로 새로 쓸 블록은 학생별 작성으로 바꾸면 메모와 빈칸으로 불러옵니다.'
          : '이 프리셋은 Problems 블록에 적용됩니다.'}</p>
        {wholeComment && (
          <label className="ws-check">
            <input type="checkbox" checked={headings} onChange={event => setHeadings(event.target.checked)} />
            문제 소제목 표시
          </label>
        )}
        {(wholeComment ? parts : ['problems'] as const).map(part => {
          const group = rows.filter(row => row.entry.part === part)
          const templates = eligible(library, part)
          const multiple = allowsMultipleBlocks(part)
          return (
            <fieldset key={part} className="ws-preset-part">
              <legend>{partNames[part]}</legend>
              <ol className="ws-preset-rows">
                {group.map((row, index) => {
                  const { id, entry } = row
                  const linked = entry.kind === 'template' ? templates.find(t => t.id === entry.templateId) : undefined
                  const editableText = entry.kind === 'text' ? entry : linked && blockText(linked.content, linked.heading)
                  return (
                    <li key={id} className="ws-preset-row">
                      <div className="ws-block-head">
                        {multiple && <strong>블록 {index + 1}</strong>}
                        <div className="ws-tools">
                          {multiple && <>
                            <button type="button" aria-label={`블록 ${index + 1} 위로`} disabled={index === 0}
                              onClick={() => moveRow(id, group[index - 1].id)}><ArrowUp size={16} /></button>
                            <button type="button" aria-label={`블록 ${index + 1} 아래로`} disabled={index === group.length - 1}
                              onClick={() => moveRow(id, group[index + 1].id)}><ArrowDown size={16} /></button>
                          </>}
                          <button type="button" aria-label={multiple ? `블록 ${index + 1} 빼기` : `${partNames[part]} 블록 빼기`}
                            onClick={() => setRows(prev => prev.filter(item => item.id !== id))}>빼기</button>
                        </div>
                      </div>
                      <label>
                        저장할 내용
                        <select value={entry.kind === 'template' ? 'template:' + entry.templateId : entry.kind} onChange={event => {
                          const value = event.target.value
                          if (value === 'personal') updateRow(id, personal(part))
                          else if (value === 'text') updateRow(id, { part, ...(row.text ?? blockText(linked?.content, linked?.heading)) })
                          else updateRow(id, { part, kind: 'template', templateId: value.slice('template:'.length) })
                        }}>
                          <option value="text">문구 그대로 저장</option>
                          <option value="personal">학생별 작성</option>
                          {entry.kind === 'template' && !linked &&
                            <option value={'template:' + entry.templateId} disabled>사용할 수 없는 템플릿</option>}
                          {!!templates.length && (
                            <optgroup label="최신 문구를 불러오는 템플릿">
                              {templates.map(t => <option key={t.id} value={'template:' + t.id}>{t.title}</option>)}
                            </optgroup>
                          )}
                        </select>
                      </label>
                      {editableText && <>
                        {part === 'problems' && (headings || !wholeComment) && (
                          <label>출력용 소제목
                            <input value={editableText.heading} onChange={event =>
                              updateRow(id, { ...editableText, part, heading: event.target.value })} />
                          </label>
                        )}
                        <label>본문
                          <textarea rows={2} value={editableText.content} onChange={event =>
                            updateRow(id, { ...editableText, part, content: event.target.value })} />
                        </label>
                        {linked && <p className="ws-muted">본문을 편집하면 이 프리셋의 문구로 저장됩니다.</p>}
                      </>}
                      {entry.kind === 'personal' && (
                        <label>작성 메모 (선택)
                          <textarea rows={2} value={entry.note} onChange={event => updateRow(id, personal(part, event.target.value))} />
                        </label>
                      )}
                      {entry.kind === 'template' && !linked &&
                        <p className="ws-muted">이 블록에 사용할 문구나 학생별 작성을 다시 선택하세요.</p>}
                    </li>
                  )
                })}
              </ol>
              {(multiple || !group.length) && (
                <button type="button" onClick={() => setRows(prev => [...prev, formRow({ part, ...blockText() })])}>
                  블록 추가
                </button>
              )}
            </fieldset>
          )
        })}
        <div className="ws-preset-submit">
          <button className="ws-primary" disabled={!canSave || actions.busy}>프리셋 저장</button>
        </div>
      </form>
    </AppDialog>
  )
}

function PresetOutline({ preset, library }: { preset: Preset; library: Library }) {
  const entries = presetEntries(preset)
  return (
    <div className="ws-preset-preview">
      {parts.filter(part => entries.some(entry => entry.part === part)).map(part => (
        <section key={part} aria-label={partNames[part]}>
          <h3>{partNames[part]}</h3>
          <ol className="ws-preset-outline">
            {entries.filter(entry => entry.part === part).map((entry, index) => {
              const linked = entry.kind === 'template' ? findPresetTemplate(library, part, entry.templateId) : undefined
              return (
                <li key={index}>
                  {entry.kind === 'personal' && (
                    <><strong>학생별 작성</strong>{entry.note && <p className="ws-pre">{entry.note}</p>}</>
                  )}
                  {entry.kind === 'text' && (
                    <>
                      {part === 'problems' && 'headings' in preset && preset.headings && entry.heading && <strong>{entry.heading}</strong>}
                      <div className="ws-pre">{entry.content || '빈 블록'}</div>
                    </>
                  )}
                  {linked && <>
                    <strong>{linked.title}</strong>
                    {part === 'problems' && 'headings' in preset && preset.headings && linked.heading &&
                      <div className="ws-pre">{linked.heading}</div>}
                    <div className="ws-pre">{linked.content}</div>
                  </>}
                  {entry.kind === 'template' && !linked && (
                    <span className="ws-muted">
                      {library.templates.find(t => t.id === entry.templateId)?.title ?? '삭제된 템플릿'} (사용 불가)
                    </span>
                  )}
                </li>
              )
            })}
          </ol>
        </section>
      ))}
    </div>
  )
}

export function CommentPresetPicker({
  library, draft, onApply, onClose,
}: {
  library: Library
  draft: CommentDraft
  onApply: (preset: Preset) => void
  onClose: () => void
}) {
  const [id, setId] = useState('')
  const presets = (library.problemPresets ?? []).filter(preset => !preset.archived)
    .sort((a, b) => a.title.localeCompare(b.title, 'ko'))
  const selected = presets.find(preset => preset.id === id) ?? presets[0]
  const missing = selected && presetEntries(selected).some(entry =>
    entry.kind === 'template' && !findPresetTemplate(library, entry.part, entry.templateId),
  )
  const wholeComment = selected && 'headings' in selected
  return (
    <AppDialog title="코멘트 프리셋 불러오기" onClose={onClose}>
      {selected ? (
        <div className="ws-form">
          <label>
            프리셋 선택
            <select autoFocus value={selected.id} onChange={event => setId(event.target.value)}>
              {presets.map(preset => <option key={preset.id} value={preset.id}>
                {preset.title}{!('headings' in preset) && ' (Problems)'}
              </option>)}
            </select>
          </label>
          {!wholeComment && <p className="ws-muted">Problems 블록에 적용되는 프리셋입니다.</p>}
          <PresetOutline preset={selected} library={library} />
          {missing && <p>Template Manager에서 사용할 수 없는 문구를 교체하거나 보관 해제해 주세요.</p>}
          <div className="ws-preset-submit">
            <button className="ws-primary" disabled={missing} onClick={() => {
              const hasDraft = draft.blocks.some(b => wholeComment || b.part === 'problems')
              const message = wholeComment
                ? '현재 코멘트의 모든 섹션을 선택한 프리셋으로 교체할까요?'
                : '현재 Problems 블록을 선택한 프리셋으로 교체할까요?'
              if (hasDraft && !window.confirm(message)) return
              onApply(selected)
            }}>프리셋 적용</button>
          </div>
        </div>
      ) : <p>사용할 수 있는 프리셋이 없습니다. Comment Builder에서 작성한 코멘트를 프리셋으로 저장할 수 있어요.</p>}
    </AppDialog>
  )
}

export function CommentPresetManager({ library, actions }: { library: Library; actions: LibraryActions }) {
  const [archived, setArchived] = useState(false)
  const [id, setId] = useState('')
  const [editing, setEditing] = useState<{ original: Preset | null; initial: Preset | null } | null>(null)
  const presets = (library.problemPresets ?? []).filter(preset => preset.archived === archived)
    .sort((a, b) => a.title.localeCompare(b.title, 'ko'))
  const selected = presets.find(preset => preset.id === id) ?? presets[0]
  return (
    <>
      <div className="ws-library ws-preset-library">
        <section className="ws-list" aria-label="프리셋 목록">
          <h3>프리셋 목록</h3>
          <label className="ws-check">
            <input type="checkbox" checked={archived} onChange={event => setArchived(event.target.checked)} />
            보관함 보기
          </label>
          {presets.map(preset => (
            <button key={preset.id} aria-pressed={selected?.id === preset.id} onClick={() => setId(preset.id)}>
              {preset.title}
            </button>
          ))}
          {!presets.length && <p>{archived ? '보관된 프리셋이 없습니다.' : '등록된 프리셋이 없습니다.'}</p>}
          <button onClick={() => setEditing({ original: null, initial: null })}>새 프리셋</button>
        </section>
        <section className="ws-detail" aria-label="프리셋 상세">
          {selected ? (
            <>
              <div className="ws-heading">
                <h3>{selected.title}</h3>
                <div className="ws-tools">
                  <button onClick={() => setEditing({ original: selected, initial: selected })}>편집</button>
                  <button onClick={() => setEditing({
                    original: null, initial: { ...selected, title: selected.title + ' (복사)' },
                  })}>복제</button>
                  <button onClick={() => void actions.run(async () => {
                    const updated = { ...selected, archived: !selected.archived }
                    await actions.commit([change('sop_preferences', selected, updated)])
                  })}>{archived ? '보관 해제' : '보관'}</button>
                </div>
              </div>
              <PresetOutline preset={selected} library={library} />
            </>
          ) : <p>{archived ? '보관한 프리셋이 여기에 표시됩니다.' : 'Comment Builder에서 저장하거나 새 프리셋을 만들 수 있어요.'}</p>}
        </section>
      </div>
      {editing && (
        <CommentPresetForm {...editing} library={library} actions={actions} onClose={() => setEditing(null)}
          onSaved={preset => { setArchived(preset.archived); setId(preset.id) }} />
      )}
    </>
  )
}
