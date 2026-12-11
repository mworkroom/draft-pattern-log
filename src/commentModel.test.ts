import { describe, expect, it } from 'vitest'
import {
  blankTemplate,
  block,
  defaultCategories,
  eligible,
  libraryDiff,
  libraryFile,
  newComment,
  parseLibrary,
  wordClipboard,
  type Library,
} from './commentModel'

const empty: Library = { categories: defaultCategories, templates: [], versions: [], closing: '' }
const example = (title: string, category: string) => ({
  ...blankTemplate(category),
  title,
  content: 'Example ' + title,
})
describe('comment workspace', () => {
  it('starts in a blank library and selects active praise and the designated closing once', () => {
    expect(newComment(empty).blocks).toEqual([])
    const start = example('Start', 'praise'),
      end = example('End', 'closing')
    const library = {
      ...empty,
      templates: [{ ...start, id: 'archived', archived: true }, start, end],
      closing: end.id,
    }
    const draft = newComment(library)
    expect(draft.blocks.map((b) => b.source?.id)).toEqual([start.id, end.id])
    draft.blocks[0].content = 'Edited copy'
    expect(start.content).toBe('Example Start')
    expect(newComment({ ...library, templates: [{ ...end, archived: true }] }).blocks).toEqual([])
  })
  it('filters the picker by section, then orders favorite and usage within it', () => {
    const low = example('A', 'academic-plan'),
      high = { ...example('B', 'academic-plan'), uses: 10 },
      favorite = { ...example('C', 'academic-plan'), favorite: true }
    expect(
      eligible({ ...empty, templates: [low, high, favorite, example('D', 'praise')] }, 'problems').map(
        (t) => t.title,
      ),
    ).toEqual(['C', 'B', 'A'])
  })
  it('keeps the numbered outline and escapes pasted content with both heading options', () => {
    const outline = { ...block('structure', null), content: '\tOverview\n1. One\n2. Two' }
    const problem = {
      ...block('problems', null),
      heading: 'Public heading',
      content: '\tA < B & C\n\nNext paragraph',
    }
    const blocks = [problem, block('solutions', null), outline]
    const plain = wordClipboard({ blocks, headings: false })
    expect(plain.text).toBe('Overview\n1. One\n2. Two\n\nA < B & C\n\nNext paragraph')
    expect(plain.html).toContain('A &lt; B &amp; C')
    expect(plain.html).not.toContain('Public heading')
    expect(wordClipboard({ blocks, headings: true }).text).toContain('Public heading\n\nA < B')
  })
  it('round-trips categories, history and the default closing and previews distinct conflicts', () => {
    const t = example('End', 'closing')
    const library = {
      ...empty,
      templates: [t],
      closing: t.id,
      versions: [{ id: 'v1', templateId: t.id, savedAt: t.updatedAt, snapshot: t }],
    }
    const parsed = parseLibrary(JSON.parse(libraryFile(library)))
    expect(parsed.closing).toBe(t.id)
    expect(libraryDiff(library, parsed)).toMatchObject({ added: [], conflicts: [] })
    expect(
      libraryDiff(library, {
        ...parsed,
        closing: '',
        templates: [{ ...t, content: 'Another version' }],
      }).conflicts.map((c) => c.table),
    ).toEqual(['sop_templates', 'sop_preferences'])
    expect(() => parseLibrary({ ...JSON.parse(libraryFile(library)), templates: [] })).toThrow()
  })
})
