import { useState } from 'react'
import { ArrowDown, ArrowUp } from 'lucide-react'
import AppDialog from './AppDialog'
import {
  eligible,
  newProblemPresetId,
  type Block,
  type Library,
  type ProblemPreset,
  type ProblemPresetEntry,
} from './commentModel'
import type { LibraryActions } from './CommentWorkspace'
import { change } from './workspaceData'

type FormRow = { id: string; entry: ProblemPresetEntry; draft?: Block }
const formRow = (entry: ProblemPresetEntry, draft?: Block): FormRow => ({ id: crypto.randomUUID(), entry, draft })
const personal = (note = ''): ProblemPresetEntry => ({ kind: 'personal', note })

export function ProblemPresetForm({
  library, actions, original = null, initial = original, draftBlocks, onClose, onSaved,
}: {
  library: Library
  actions: LibraryActions
  original?: ProblemPreset | null
  initial?: ProblemPreset | null
  draftBlocks?: Block[]
  onClose: () => void
  onSaved: (preset: ProblemPreset) => void
}) {
  const templates = eligible(library, 'problems')
  const [title, setTitle] = useState(initial?.title ?? '')
  const [rows, setRows] = useState(() => initial?.entries.map(entry => formRow(entry)) ?? draftBlocks?.map(draft => {
    const current = templates.find(t => t.id === draft.source?.id)
    // A block edited for a student should start as a blank slot in the preset.
    const entry: ProblemPresetEntry = draft.personalNote === undefined && current &&
      current.content === draft.content && current.heading === draft.heading
      ? { kind: 'template', templateId: current.id }
      : personal(draft.personalNote)
    return formRow(entry, draft)
  }) ?? [formRow(personal())])
  const canSave = !!title.trim() && rows.length > 0 && rows.every(({ entry }) =>
    entry.kind === 'personal' || templates.some(t => t.id === entry.templateId),
  )

  function updateRow(id: string, entry: ProblemPresetEntry) {
    setRows(prev => prev.map(row => row.id === id ? { ...row, entry } : row))
  }

  function moveRow(index: number, offset: number) {
    setRows(prev => {
      const next = [...prev]
      const [moved] = next.splice(index, 1)
      next.splice(index + offset, 0, moved)
      return next
    })
  }

  return (
    <AppDialog title={original ? 'Problems 프리셋 편집' : 'Problems 프리셋 저장'}
      error={actions.error} onClose={() => { if (!actions.busy) onClose() }}>
      <form className="ws-form" onSubmit={event => {
        event.preventDefault()
        if (!canSave) return
        const preset: ProblemPreset = {
          id: original?.id ?? newProblemPresetId(),
          archived: original?.archived ?? false,
          title: title.trim(),
          entries: rows.map(({ entry }) => entry.kind === 'personal' ? personal(entry.note.trim()) : entry),
        }
        void actions.run(async () => {
          await actions.commit([change('sop_preferences', original, preset)])
          onSaved(preset)
          onClose()
        })
      }}>
        <label>
          프리셋 이름
          <input required autoFocus value={title} onChange={event => setTitle(event.target.value)} />
        </label>
        <p className="ws-muted">공통 문구는 템플릿을 선택하세요. 학생별 작성 블록에는 메모만 저장됩니다.</p>
        <ol className="ws-preset-rows">
          {rows.map(({ id, entry, draft }, index) => {
            const missing = entry.kind === 'template' && !templates.some(t => t.id === entry.templateId)
            const excerpt = draft?.content.trim() ?? ''
            return (
              <li key={id} className="ws-preset-row">
                <div className="ws-block-head">
                  <strong>블록 {index + 1}</strong>
                  <div className="ws-tools">
                    <button type="button" aria-label={`블록 ${index + 1} 위로`} disabled={index === 0}
                      onClick={() => moveRow(index, -1)}><ArrowUp size={16} /></button>
                    <button type="button" aria-label={`블록 ${index + 1} 아래로`} disabled={index === rows.length - 1}
                      onClick={() => moveRow(index, 1)}><ArrowDown size={16} /></button>
                    <button type="button" aria-label={`블록 ${index + 1} 빼기`}
                      onClick={() => setRows(prev => prev.filter(row => row.id !== id))}>빼기</button>
                  </div>
                </div>
                {excerpt && <p className="ws-muted">{excerpt.slice(0, 120)}{excerpt.length > 120 && '…'}</p>}
                <label>
                  저장할 내용
                  <select value={entry.kind === 'personal' ? '' : entry.templateId} onChange={event => {
                    const templateId = event.target.value
                    updateRow(id, templateId ? { kind: 'template', templateId } : personal())
                  }}>
                    <option value="">학생별 작성</option>
                    {missing && <option value={entry.templateId} disabled>사용할 수 없는 템플릿</option>}
                    {!!templates.length && (
                      <optgroup label="공통 템플릿">
                        {templates.map(t => <option key={t.id} value={t.id}>{t.title}</option>)}
                      </optgroup>
                    )}
                  </select>
                </label>
                {entry.kind === 'personal' && (
                  <label>
                    작성 메모 (선택)
                    <textarea rows={2} value={entry.note} onChange={event => updateRow(id, personal(event.target.value))} />
                  </label>
                )}
                {missing && <p className="ws-muted">이 블록에 사용할 템플릿이나 학생별 작성을 다시 선택하세요.</p>}
              </li>
            )
          })}
        </ol>
        <div className="ws-tools">
          <button type="button" onClick={() => setRows(prev => [...prev, formRow(personal())])}>블록 추가</button>
          <button className="ws-primary" disabled={!canSave || actions.busy}>프리셋 저장</button>
        </div>
      </form>
    </AppDialog>
  )
}

function PresetOutline({ preset, library }: { preset: ProblemPreset; library: Library }) {
  const available = eligible(library, 'problems')
  return (
    <ol className="ws-preset-outline">
      {preset.entries.map((entry, index) => (
        <li key={index}>
          {entry.kind === 'personal' ? (
            <><strong>학생별 작성</strong>{entry.note && <p className="ws-pre">{entry.note}</p>}</>
          ) : available.find(t => t.id === entry.templateId)?.title ?? (
            <span className="ws-muted">
              {library.templates.find(t => t.id === entry.templateId)?.title ?? '삭제된 템플릿'} (사용 불가)
            </span>
          )}
        </li>
      ))}
    </ol>
  )
}

export function ProblemPresetPicker({
  library, hasProblems, onApply, onClose,
}: {
  library: Library
  hasProblems: boolean
  onApply: (preset: ProblemPreset) => void
  onClose: () => void
}) {
  const [id, setId] = useState('')
  const presets = (library.problemPresets ?? []).filter(preset => !preset.archived)
    .sort((a, b) => a.title.localeCompare(b.title, 'ko'))
  const selected = presets.find(preset => preset.id === id) ?? presets[0]
  const templates = eligible(library, 'problems')
  const missing = selected?.entries.some(entry =>
    entry.kind === 'template' && !templates.some(t => t.id === entry.templateId),
  )
  return (
    <AppDialog title="Problems 프리셋 불러오기" onClose={onClose}>
      {selected ? (
        <div className="ws-form">
          <label>
            프리셋 선택
            <select autoFocus value={selected.id} onChange={event => setId(event.target.value)}>
              {presets.map(preset => <option key={preset.id} value={preset.id}>{preset.title}</option>)}
            </select>
          </label>
          <PresetOutline preset={selected} library={library} />
          {missing && <p>Template Manager에서 사용할 수 없는 문구를 교체하거나 보관 해제해 주세요.</p>}
          <button className="ws-primary" disabled={missing} onClick={() => {
            if (hasProblems && !window.confirm('현재 Problems 블록을 선택한 프리셋으로 교체할까요?')) return
            onApply(selected)
          }}>프리셋 적용</button>
        </div>
      ) : <p>사용할 수 있는 프리셋이 없습니다. Problems에 블록을 추가한 뒤 프리셋으로 저장할 수 있어요.</p>}
    </AppDialog>
  )
}

export function ProblemPresetManager({ library, actions }: { library: Library; actions: LibraryActions }) {
  const [archived, setArchived] = useState(false)
  const [id, setId] = useState('')
  const [editing, setEditing] = useState<{ original: ProblemPreset | null; initial: ProblemPreset | null } | null>(null)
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
          ) : <p>{archived ? '보관한 프리셋이 여기에 표시됩니다.' : 'Problems에서 저장하거나 새 프리셋을 만들 수 있어요.'}</p>}
        </section>
      </div>
      {editing && (
        <ProblemPresetForm {...editing} library={library} actions={actions} onClose={() => setEditing(null)}
          onSaved={preset => { setArchived(preset.archived); setId(preset.id) }} />
      )}
    </>
  )
}
