import { useRef, useState } from 'react'
import AppDialog from './AppDialog'
import { ProblemPresetManager } from './ProblemPresets'
import {
  blankTemplate,
  categoryGroups,
  defaultCategories,
  defaultId,
  libraryDiff,
  libraryFile,
  parseLibrary,
  partNames,
  parts,
  type Library,
  type Part,
  type Template,
  type Version,
} from './commentModel'
import type { LibraryActions } from './CommentWorkspace'
import { change } from './workspaceData'
import { downloadText } from './storage'

export function TemplateForm({
  initial,
  library,
  busy,
  error,
  onSave,
}: {
  initial: Template
  library: Library
  busy: boolean
  error: string
  onSave: (t: Template) => void
}) {
  const [t, set] = useState(initial)
  return (
    <form
      className="ws-form"
      onSubmit={(e) => {
        e.preventDefault()
        if (t.title.trim() && t.content.trim()) onSave({ ...t, title: t.title.trim() })
      }}
    >
      <label>
        제목
        <input required autoFocus value={t.title} onChange={(e) => set({ ...t, title: e.target.value })} />
      </label>
      <label>
        카테고리
        <select value={t.category} onChange={(e) => set({ ...t, category: e.target.value })}>
          {categoryGroups(library.categories).map(({label, items}) => (
            <optgroup key={label} label={label}>
              {items.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </optgroup>
          ))}
        </select>
      </label>
      <label>
        카드 미리보기
        <textarea rows={2} value={t.preview} onChange={(e) => set({ ...t, preview: e.target.value })} />
      </label>
      {library.categories.find((c) => c.id === t.category)?.part === 'problems' && (
        <label>
          출력용 소제목
          <input value={t.heading} onChange={(e) => set({ ...t, heading: e.target.value })} />
        </label>
      )}
      <label>
        본문
        <textarea rows={8} required value={t.content} onChange={(e) => set({ ...t, content: e.target.value })} />
      </label>
      {error && <p role="alert">{error}</p>}
      <button className="ws-primary" disabled={busy || !t.title.trim() || !t.content.trim()}>
        템플릿 저장
      </button>
    </form>
  )
}
export default function TemplateManager({ library, actions }: { library: Library; actions: LibraryActions }) {
  const [tab, setTab] = useState<'templates' | 'presets'>('templates')
  const [category, selectCategory] = useState(''),
    [query, setQuery] = useState(''),
    [archived, setArchived] = useState(false)
  const [selection, select] = useState(''),
    [history, setHistory] = useState<Version[] | null>(null)
  const [categoryEdit, setCategoryEdit] = useState<{ id: string; name: string; part: Part } | null>(null)
  const [incoming, setIncoming] = useState<Library | null>(null),
    [replace, setReplace] = useState(false)
  const [importBase, setImportBase] = useState<Library | null>(null)
  const [notice, setNotice] = useState('')
  const file = useRef<HTMLInputElement>(null)
  const groups = categoryGroups(library.categories)
  const rows = library.templates
    .filter(
      (t) =>
        (!category || category === t.category) &&
        t.archived === archived &&
        (t.title + ' ' + t.content).toLowerCase().includes(query.toLowerCase()),
    )
    .sort((a, b) => a.title.localeCompare(b.title))
  const selected = rows.find((t) => t.id === selection) ?? rows[0]
  const cat = library.categories.find((c) => c.id === category)
  const categoryInUse = library.templates.some(t => t.category === category)
  const selectedPart = library.categories.find(c => c.id === selected?.category)?.part
  const diff = incoming && importBase && libraryDiff(importBase, incoming)
  const setMeta = (t: Template, edits: Partial<Template>) => {
    const changes = [change('sop_templates', t, { ...t, ...edits } as Template)]
    void actions.run(() => actions.commit(changes))
  }
  return (
    <section className="ws-page" aria-label="Template library">
      <div className="ws-heading">
        <h2>Template Manager</h2>
        <div className="ws-tools">
          <button
            onClick={() =>
              void actions.run(async () =>
                downloadText(
                  'sop-template-library-' + new Date().toISOString().slice(0, 10) + '.json',
                  libraryFile(await actions.exportLibrary()),
                  'application/json',
                ),
              )
            }
          >
            JSON 내보내기
          </button>
          <button onClick={() => file.current?.click()}>JSON 가져오기</button>
          {tab === 'templates' && <button
            className="ws-primary"
            onClick={() =>
              actions.edit({
                original: null,
                value: blankTemplate(category || groups[0].items[0].id),
                onSaved: (t) => {
                  select(t.id)
                  setArchived(false)
                  setQuery('')
                },
              })
            }
          >
            새 템플릿
          </button>}
        </div>
      </div>
      <div className="ws-manager-tabs" role="tablist" aria-label="Template Manager"
        onKeyDown={event => {
          if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
          event.preventDefault()
          const nextTab = event.key === 'Home' || (event.key !== 'End' && tab === 'presets')
            ? 'templates' : 'presets'
          setTab(nextTab)
          event.currentTarget.querySelector<HTMLButtonElement>('#ws-tab-' + nextTab)?.focus()
        }}>
        {(['templates', 'presets'] as const).map(key => (
          <button key={key} id={'ws-tab-' + key} role="tab" aria-selected={tab === key}
            aria-controls={'ws-panel-' + key} tabIndex={tab === key ? 0 : -1} onClick={() => setTab(key)}>
            {key === 'templates' ? '문구 템플릿' : 'Problems 프리셋'}
          </button>
        ))}
      </div>
      <input
        ref={file}
        hidden
        type="file"
        accept=".json"
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (f)
            void actions.run(async () => {
              const data = parseLibrary(JSON.parse(await f.text()))
              setImportBase(await actions.exportLibrary())
              setIncoming(data)
              setReplace(false)
            })
        }}
      />
      {notice && <p role="status">{notice}</p>}
      <div role="tabpanel" id="ws-panel-presets" aria-labelledby="ws-tab-presets" hidden={tab !== 'presets'}>
        {tab === 'presets' && <ProblemPresetManager library={library} actions={actions} />}
      </div>
      <div role="tabpanel" id="ws-panel-templates" aria-labelledby="ws-tab-templates" hidden={tab !== 'templates'}>
      <div className="ws-library">
        <aside>
          <h3>카테고리</h3>
          <button aria-pressed={!category} onClick={() => selectCategory('')}>
            전체
          </button>
          {groups.map(({label, items}) => (
            <div key={label} role="group" aria-label={label} className="ws-category-group">
              {items.map((c) => (
                <button key={c.id} aria-pressed={category === c.id} onClick={() => selectCategory(c.id)}>
                  {c.name}
                </button>
              ))}
            </div>
          ))}
          <button onClick={() => setCategoryEdit({ id: '', name: '', part: cat?.part ?? 'problems' })}>
            + 카테고리 추가
          </button>
          {cat && <button onClick={() => setCategoryEdit({ ...cat })}>카테고리 수정</button>}
          {cat && !defaultCategories.some(c => c.id === cat.id) && <>
            <button disabled={categoryInUse} onClick={() => void actions.run(async () => {
              if (!window.confirm('‘' + cat.name + '’ 카테고리를 삭제할까요?')) return
              await actions.commit([change('sop_categories', cat, null)])
              selectCategory('')
              setNotice('카테고리를 삭제했습니다.')
            })}>카테고리 삭제</button>
            {categoryInUse && <p>보관함을 포함해 이 카테고리의 템플릿을 다른 카테고리로 옮기면 삭제할 수 있습니다.</p>}
          </>}
        </aside>
        <section className="ws-list">
          <h3>템플릿 목록</h3>
          <input
            aria-label="라이브러리 검색"
            placeholder="제목 또는 본문 검색"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <label className="ws-check">
            <input type="checkbox" checked={archived} onChange={(e) => setArchived(e.target.checked)} />
            보관함 보기
          </label>
          {rows.map((t) => (
            <button key={t.id} aria-pressed={selected?.id === t.id} onClick={() => select(t.id)}>
              {t.favorite ? '★ ' : ''}
              {t.title}
            </button>
          ))}
          {!rows.length && <p>등록된 템플릿이 없습니다.</p>}
        </section>
        <section className="ws-detail">
          {selected ? (
            <>
              <div className="ws-heading">
                <h3>{selected.title}</h3>
                <button onClick={() => actions.edit({ original: selected, value: selected })}>편집</button>
              </div>
              <p className="ws-muted">
                {library.categories.find((c) => c.id === selected.category)?.name} · 사용 {selected.uses}회
              </p>
              {selected.preview && (
                <p>
                  <strong>카드 미리보기</strong>
                  <br />
                  {selected.preview}
                </p>
              )}
              <p className="ws-pre">{selected.content}</p>
              <div className="ws-tools">
                <button
                  aria-pressed={selected.favorite}
                  onClick={() => setMeta(selected, { favorite: !selected.favorite })}
                >
                  즐겨찾기
                </button>
                <button onClick={() => setMeta(selected, { archived: !selected.archived })}>
                  {selected.archived ? '보관 해제' : '보관'}
                </button>
                <button
                  onClick={() =>
                    actions.edit({
                      original: null,
                      value: {
                        ...selected,
                        ...blankTemplate(selected.category),
                        title: selected.title + ' (복사)',
                        content: selected.content,
                        preview: selected.preview,
                        heading: selected.heading,
                      },
                      onSaved: (t) => select(t.id),
                    })
                  }
                >
                  복제
                </button>
                {!selected.archived && (selectedPart === 'structure' || selectedPart === 'closing') && (
                    <button
                      aria-pressed={defaultId(library,selectedPart) === selected.id}
                      onClick={() => actions.toggleDefault(selected)}
                    >
                      {selectedPart === 'closing' ? '기본 Closing' : '기본 SOP Structure'}
                    </button>
                  )}
                <button
                  onClick={() =>
                    void actions.run(async () =>
                      setHistory(
                        (await actions.versionsFor(selected.id)).sort((a, b) =>
                          b.savedAt.localeCompare(a.savedAt),
                        ),
                      ),
                    )
                  }
                >
                  버전 이력
                </button>
                <button
                  onClick={() =>
                    void actions.run(async () => {
                      if (
                        !window.confirm(
                          '이 템플릿과 해당 버전 이력을 삭제할까요? 작성 중인 코멘트의 복사본은 유지됩니다.',
                        )
                      )
                        return
                      const related = await actions.versionsFor(selected.id)
                      const changes = related.map((v) => change('sop_versions', v, null))
                      changes.push(change('sop_templates', selected, null))
                      await actions.commit(changes)
                    })
                  }
                >
                  삭제
                </button>
              </div>
            </>
          ) : (
            <p>새 템플릿을 등록하거나 다른 카테고리를 선택해 주세요.</p>
          )}
        </section>
      </div>
      {history && selected && (
        <AppDialog title={'버전 이력 · ' + selected.title} error={actions.error} onClose={() => setHistory(null)}>
          {!history.length && <p>이전 버전이 없습니다.</p>}
          {history.map((v) => (
            <article key={v.id}>
              <h3>
                {v.snapshot.title} · {new Date(v.savedAt).toLocaleString()}
              </h3>
              <p className="ws-pre">{v.snapshot.content}</p>
              <button
                className="tool-button"
                onClick={() =>
                  void actions.run(async () => {
                    const category = library.categories.some(c => c.id === v.snapshot.category) ? v.snapshot.category : selected.category
                    await actions.saveContent(selected, { ...v.snapshot, category, uses: selected.uses })
                    setHistory(null)
                  })
                }
              >
                이 버전 복원
              </button>
            </article>
          ))}
        </AppDialog>
      )}
      {categoryEdit && (
        <AppDialog title="카테고리 관리" error={actions.error} onClose={() => setCategoryEdit(null)}>
          <form
            className="ws-form"
            onSubmit={(e) => {
              e.preventDefault()
              void actions.run(async () => {
                const old = library.categories.find((c) => c.id === categoryEdit.id) ?? null
                const updated = {
                  ...categoryEdit,
                  id: old?.id ?? crypto.randomUUID(),
                  name: categoryEdit.name.trim(),
                }
                if (!updated.name) return
                const edits = [change('sop_categories', old, updated)]
                await actions.commit(edits)
                selectCategory(updated.id)
                setCategoryEdit(null)
              })
            }}
          >
            <label>
              이름
              <input
                required
                value={categoryEdit.name}
                onChange={(e) => setCategoryEdit({ ...categoryEdit, name: e.target.value })}
              />
            </label>
            <label>
              출력 섹션
              <select
                value={categoryEdit.part}
                onChange={(e) => setCategoryEdit({ ...categoryEdit, part: e.target.value as Part })}
              >
                {parts.map((p) => (
                  <option key={p} value={p}>
                    {partNames[p]}
                  </option>
                ))}
              </select>
            </label>
            <button className="ws-primary">카테고리 저장</button>
          </form>
        </AppDialog>
      )}
      </div>
      {incoming && diff && (
        <AppDialog title="라이브러리 가져오기" error={actions.error} onClose={() => setIncoming(null)}>
          <p>
            신규 {diff.added.length} · 동일 {diff.identical} · 충돌 {diff.conflicts.length}
          </p>
          {diff.conflicts.length > 0 && (
            <>
              <ul>
                {diff.conflicts.map((c) => (
                  <li key={c.table + c.id}>
                    {(c.after as Template)?.title ||
                      (c.after as { name?: string })?.name ||
                      (c.after as Version)?.snapshot?.title ||
                      (c.id === 'structure' ? '기본 SOP Structure' : '기본 Closing')}
                  </li>
                ))}
              </ul>
              <label>
                <input type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} />
                충돌 항목에 파일 버전 사용
              </label>
            </>
          )}
          <button
            className="tool-button"
            onClick={() =>
              void actions.run(async () => {
                const edits = [...diff.added, ...(replace ? diff.conflicts : [])]
                for (const c of replace ? diff.conflicts : [])
                  if (c.table === 'sop_templates' && c.before) {
                    const old = c.before as Template
                    edits.push(
                      change('sop_versions', null, {
                        id: crypto.randomUUID(),
                        templateId: old.id,
                        savedAt: new Date().toISOString(),
                        snapshot: old,
                      } as Version),
                    )
                  }
                await actions.commit(edits)
                setIncoming(null)
                setNotice('라이브러리 가져오기를 완료했습니다.')
              })
            }
          >
            가져오기 적용
          </button>
        </AppDialog>
      )}
    </section>
  )
}
