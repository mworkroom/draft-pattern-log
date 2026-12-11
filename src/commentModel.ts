import { equalItems, type Change, change } from './workspaceData'

export const parts = ['praise', 'openingIssue', 'structure', 'problems', 'solutions', 'closing'] as const
export type Part = (typeof parts)[number]
export const partNames: Record<Part, string> = {
  praise: 'Opening · 칭찬',
  openingIssue: 'Opening · 다만',
  structure: 'SOP Structure',
  problems: 'Problems',
  solutions: 'Solutions',
  closing: 'Closing',
}
export interface Category {
  id: string
  name: string
  part: Part
}
export interface Template {
  id: string
  title: string
  category: string
  content: string
  preview: string
  heading: string
  favorite: boolean
  archived: boolean
  uses: number
  createdAt: string
  updatedAt: string
}
export interface Version {
  id: string
  templateId: string
  savedAt: string
  snapshot: Template
}
export interface Library {
  categories: Category[]
  templates: Template[]
  versions: Version[]
  closing: string
}
export const defaultCategories: Category[] = [
  ...parts.filter((part) => part !== 'problems').map((part) => ({ id: part, name: partNames[part], part })),
  ...['Word Count', 'Paragraph Structure', 'Academic Plan', 'AI Patterns', 'Field-specific'].map((name) => ({
    id: name.toLowerCase().replaceAll(' ', '-'),
    name,
    part: 'problems' as const,
  })),
]
export function blankTemplate(category: string): Template {
  const date = new Date().toISOString()
  return {
    id: crypto.randomUUID(),
    title: '',
    category,
    content: '',
    preview: '',
    heading: '',
    favorite: false,
    archived: false,
    uses: 0,
    createdAt: date,
    updatedAt: date,
  }
}
export interface Block {
  id: string
  part: Part
  source: Template | null
  content: string
  heading: string
}
export interface CommentDraft {
  blocks: Block[]
  headings: boolean
}
export function block(part: Part, source: Template | null): Block {
  return { id: crypto.randomUUID(), part, source, content: source?.content ?? '', heading: source?.heading ?? '' }
}
export function eligible(library: Library, part: Part) {
  return library.templates
    .filter((t) => !t.archived && library.categories.some((c) => c.id === t.category && c.part === part))
    .sort((a, b) => Number(b.favorite) - Number(a.favorite) || b.uses - a.uses || a.title.localeCompare(b.title))
}
export function newComment(lib: Library): CommentDraft {
  const praise = eligible(lib, 'praise')
  const closing = eligible(lib, 'closing').find((t) => t.id === lib.closing)
  const blocks: Block[] = []
  if (praise.length) blocks.push(block('praise', praise[Math.floor(Math.random() * praise.length)]))
  if (closing) blocks.push(block('closing', closing))
  return { blocks, headings: false }
}
export function paragraphs(draft: CommentDraft): string[] {
  const result: string[] = []
  const opening = draft.blocks
    .filter((b) => b.part === 'praise' || b.part === 'openingIssue')
    .sort((a, b) => parts.indexOf(a.part) - parts.indexOf(b.part))
    .map((b) => b.content.trim())
    .filter(Boolean)
    .join(' ')
  if (opening) result.push(opening)
  for (const part of parts.slice(2)) {
    for (const b of draft.blocks.filter((b) => b.part === part && b.content.trim())) {
      if (part === 'problems' && draft.headings && b.heading.trim()) result.push(b.heading.trim())
      result.push(b.content.trim())
    }
  }
  return result.flatMap((p) => p.replace(/\r\n?/g, '\n').split(/\n[ \t]*\n+/)).filter(Boolean)
}

const escapeHtml = (s: string) =>
  s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
export function wordClipboard(draft: CommentDraft) {
  const groups = paragraphs(draft)
  const html = groups
    .flatMap((group) => {
      // Consecutive numbered lines form a single paragraph with manual line breaks.
      const runs: { list: boolean; lines: string[] }[] = []
      for (const line of group.split('\n')) {
        const clean = line.replace(/^[\t]+/, '')
        const list = /^\s*\d+[.)]\s/.test(clean)
        const last = runs.at(-1)
        if (last && last.list === list) last.lines.push(clean)
        else runs.push({ list, lines: [clean] })
      }
      return runs.map((run) => {
        const text = run.lines
          .map((line) => escapeHtml(line).replace(/^(\s*\d+[.)])\s+/, '$1&nbsp;&nbsp;'))
          .join('<br>')
        const font =
          "font-family:'맑은 고딕','Malgun Gothic',sans-serif;mso-fareast-font-family:'맑은 고딕';font-size:10pt"
        return (
          '<p style="margin:0 0 10pt;line-height:115%;mso-line-height-rule:auto;text-indent:' +
          (run.list ? '0' : '1.27cm') +
          ';' +
          font +
          '"><span lang="ko" style="' +
          font +
          '">' +
          text +
          '</span></p>'
        )
      })
    })
    .join('')
  return {
    text: groups.join('\n\n'),
    html: '<html lang="ko"><body><!--StartFragment-->' + html + '<!--EndFragment--></body></html>',
  }
}
export async function copyComment(draft: CommentDraft) {
  const { text, html } = wordClipboard(draft)
  if (!text) throw new Error('복사할 본문이 없습니다.')
  await navigator.clipboard.write([
    new ClipboardItem({
      'text/plain': new Blob([text], { type: 'text/plain' }),
      'text/html': new Blob([html], { type: 'text/html' }),
    }),
  ])
}

export function libraryFile(library: Library) {
  return JSON.stringify({ format: 'sop-template-library', schemaVersion: 1, ...library }, null, 2)
}
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const nonempty = (v: unknown): v is string => typeof v === 'string' && !!v.trim()
const date = (v: unknown) => typeof v === 'string' && Number.isFinite(Date.parse(v))
function isTemplate(v: unknown): v is Template {
  return (
    isObj(v) &&
    [v.id, v.title, v.category, v.content].every(nonempty) &&
    typeof v.preview === 'string' &&
    typeof v.heading === 'string' &&
    typeof v.archived === 'boolean' &&
    typeof v.favorite === 'boolean' &&
    typeof v.uses === 'number' &&
    Number.isSafeInteger(v.uses) &&
    v.uses >= 0 &&
    date(v.createdAt) &&
    date(v.updatedAt)
  )
}
export function parseLibrary(raw: unknown): Library {
  if (
    !isObj(raw) ||
    raw.format !== 'sop-template-library' ||
    raw.schemaVersion !== 1 ||
    !Array.isArray(raw.categories) ||
    !Array.isArray(raw.templates) ||
    !Array.isArray(raw.versions) ||
    typeof raw.closing !== 'string' ||
    !raw.categories.every(
      (c) => isObj(c) && nonempty(c.id) && nonempty(c.name) && parts.includes(c.part as Part),
    ) ||
    !raw.templates.every(isTemplate) ||
    !raw.versions.every(
      (v) =>
        isObj(v) &&
        nonempty(v.id) &&
        nonempty(v.templateId) &&
        date(v.savedAt) &&
        isTemplate(v.snapshot) &&
        v.snapshot.id === v.templateId,
    )
  )
    throw new Error('유효한 템플릿 라이브러리 JSON을 선택해 주세요.')
  const lib = raw as unknown as Library
  if (
    [lib.categories, lib.templates, lib.versions].some(
      (rows) => new Set(rows.map((r) => r.id)).size !== rows.length,
    ) ||
    lib.templates.some((t) => !lib.categories.some((c) => c.id === t.category)) ||
    lib.versions.some((v) => !lib.templates.some((t) => t.id === v.templateId)) ||
    (lib.closing && !eligible(lib, 'closing').some((t) => t.id === lib.closing))
  )
    throw new Error('중복 ID 또는 잘못된 라이브러리 참조가 있습니다.')
  return lib
}
export function libraryDiff(current: Library, incoming: Library) {
  const added: Change[] = [],
    conflicts: Change[] = []
  let identical = 0
  for (const [key, table] of [
    ['categories', 'sop_categories'],
    ['templates', 'sop_templates'],
    ['versions', 'sop_versions'],
  ] as const) {
    for (const item of incoming[key]) {
      const old = current[key].find((row) => row.id === item.id)
      if (!old) added.push(change(table, null, item))
      else if (!equalItems(old, item)) conflicts.push(change(table, old, item))
      else identical++
    }
  }
  if (current.closing !== incoming.closing) {
    const preference = (template: string) => (template ? { id: 'closing', template } : null)
    const edit = change('sop_preferences', preference(current.closing), preference(incoming.closing))
    if (current.closing) conflicts.push(edit)
    else added.push(edit)
  }
  return { added, conflicts, identical }
}
