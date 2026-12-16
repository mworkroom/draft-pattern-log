import { useEffect, useRef, useState } from 'react'
import AppDialog from './AppDialog'
import CommentEditor from './CommentEditor'
import TemplateManager, { TemplateForm } from './TemplateManager'
import { applyChanges, change, errorText, readItems, type Change } from './workspaceData'
import {
  defaultCategories,
  configurableParts,
  defaultId,
  defaultChange,
  isProblemPreset,
  parseLibrary,
  type Category,
  type Library,
  type ProblemPreset,
  type Template,
  type Version,
} from './commentModel'
import { supabase } from './supabase'

export type TemplateEdit = { value: Template; original: Template | null; onSaved?: (saved: Template) => void }
export interface LibraryActions {
  busy: boolean
  error: string
  edit: (request: TemplateEdit) => void
  run: (work: () => Promise<void>) => Promise<void>
  commit: (changes: Change[]) => Promise<void>
  toggleDefault: (t: Template) => void
  exportLibrary: () => Promise<Library>
  versionsFor: (id: string) => Promise<Version[]>
  saveContent: (old: Template | null, value: Template) => Promise<Template>
}
export default function CommentWorkspace({
  account,
  manager,
  setManager,
}: {
  account: string
  manager: boolean
  setManager: (v: boolean) => void
}) {
  const [library, setLibrary] = useState<Library | null>(null)
  const [loadKey, retry] = useState(0)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const lock = useRef(false)
  const [editing, setEditing] = useState<TemplateEdit | null>(null)
  useEffect(() => {
    let active = true
    async function load() {
      const [stored, templates, prefs] = await Promise.all([
        readItems<Category>(account, 'sop_categories'),
        readItems<Template>(account, 'sop_templates'),
        readItems<{ id: string; template?: string }>(account, 'sop_preferences'),
      ])
      const categories = [...stored]
      const missing = defaultCategories.filter((c) => !stored.some((row) => row.id === c.id))
      await applyChanges(
        account,
        missing.map((c) => change('sop_categories', null, c)),
      )
      categories.push(...missing)
      if (active) {
        setLibrary({
          categories,
          templates,
          closing: prefs.find((p) => p.id === 'closing')?.template ?? '',
          structureDefault: prefs.find(p => p.id === 'structure')?.template ?? '',
          problemPresets: prefs.filter(isProblemPreset),
          versions: [],
        })
        setError('')
      }
    }
    void load().catch((e) => {
      if (active) setError(errorText(e))
    })
    return () => {
      active = false
    }
  }, [account, loadKey])

  async function run(work: () => Promise<void>) {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    setError('')
    try {
      await work()
    } catch (err) {
      setError(errorText(err))
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  async function commit(changes: Change[]) {
    if (!library) return
    // Moving, archiving or deleting an item also clears its old section preference.
    for (const part of configurableParts) {
      const id = defaultId(library, part)
      if (!id) continue
      const templateEdit = changes.find(c => c.table === 'sop_templates' && c.id === id)
      const template = templateEdit ? templateEdit.after as Template | null : library.templates.find(t => t.id === id)
      const categoryEdit = changes.find(c => c.table === 'sop_categories' && c.id === template?.category)
      const category = categoryEdit ? categoryEdit.after as Category | null : library.categories.find(c => c.id === template?.category)
      if (template && !template.archived && category?.part === part) continue
      const clear = defaultChange(library, part, '')
      if (!changes.some(c => c.table === clear.table && c.id === clear.id)) changes.push(clear)
    }
    await applyChanges(account, changes)
    setLibrary((prev) => {
      if (!prev) return prev
      const next = { ...prev }
      for (const c of changes) {
        if (c.table === 'sop_preferences' && c.id === 'closing')
          next.closing = (c.after as { template?: string } | null)?.template ?? ''
        if (c.table === 'sop_preferences' && c.id === 'structure')
          next.structureDefault = (c.after as {template?:string} | null)?.template ?? ''
        const replace = <T extends Category | Template | Version | ProblemPreset>(rows: T[]): T[] => {
          const others = rows.filter((row) => row.id !== c.id)
          return c.after ? [...others, c.after as T] : others
        }
        if (c.table === 'sop_categories') next.categories = replace(next.categories)
        if (c.table === 'sop_templates') next.templates = replace(next.templates)
        if (c.table === 'sop_preferences' && (isProblemPreset(c.after) || isProblemPreset(c.before)))
          next.problemPresets = replace(next.problemPresets ?? [])
      }
      return next
    })
  }
  async function saveContent(old: Template | null, value: Template) {
    const saved = { ...value, updatedAt: new Date().toISOString() }
    const edits = [change('sop_templates', old, saved)]
    if (old) {
      const version: Version = {
        id: crypto.randomUUID(),
        templateId: old.id,
        snapshot: old,
        savedAt: saved.updatedAt,
      }
      edits.push(change('sop_versions', null, version))
    }
    await commit(edits)
    return saved
  }
  const actions: LibraryActions = {
    busy,
    error,
    run,
    commit,
    toggleDefault: t => {
      const part = library?.categories.find(c => c.id === t.category)?.part
      if (!library || (part !== 'structure' && part !== 'closing') || t.archived) return
      void run(() => commit([defaultChange(library, part, defaultId(library, part) === t.id ? '' : t.id)]))
    },
    edit: setEditing,
    saveContent,
    versionsFor: (id) => readItems<Version>(account, 'sop_versions', { column: 'template_id', value: id }),
    exportLibrary: async () => {
      const { data, error } = await supabase!.rpc('sop_export_library', { account })
      if (error) throw new Error(error.message)
      return parseLibrary(data)
    },
  }
  return (
    <div className="comment-space">
      {error && (
        <div className="ws-error" role="alert">
          {error} <button onClick={() => retry((v) => v + 1)}>다시 불러오기</button>
        </div>
      )}
      {library ? (
        <fieldset className="ws-fieldset" disabled={busy}>
          <div hidden={manager}>
            <CommentEditor account={account} library={library} actions={actions} manage={() => setManager(true)} />
          </div>
          {manager && <TemplateManager library={library} actions={actions} />}
          {editing && (
            <AppDialog
              title={editing.original ? 'Edit Template' : 'New Template'}
              onClose={() => {
                if (!busy) setEditing(null)
              }}
            >
              <TemplateForm
                initial={editing.value}
                library={library}
                busy={busy}
                error={error}
                onSave={(value) =>
                  void run(async () => {
                    const saved = await saveContent(editing.original, value)
                    editing.onSaved?.(saved)
                    setEditing(null)
                  })
                }
              />
            </AppDialog>
          )}
        </fieldset>
      ) : (
        !error && <p role="status">템플릿을 불러오는 중입니다.</p>
      )}
    </div>
  )
}
