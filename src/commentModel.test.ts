import { describe, expect, it } from 'vitest'
import {
  applyPreset,
  blankTemplate,
  block,
  categoryGroups,
  defaultCategories,
  eligible,
  libraryDiff,
  libraryFile,
  newComment,
  newPresetId,
  parseLibrary,
  wordClipboard,
  type Library,
  type CommentPreset,
  type ProblemPreset,
} from './commentModel'

const empty: Library = { categories: defaultCategories, templates: [], versions: [], closing: '' }
const example = (title: string, category: string) => ({
  ...blankTemplate(category),
  title,
  content: 'Example ' + title,
})
describe('comment workspace', () => {
  it('orders existing, renamed and reassigned categories by their current section', () => {
    const categories = [...defaultCategories].reverse().map(c => ({...c, name: c.id === 'ai-patterns' ? 'Renamed' : c.name}))
    categories.push({id:'custom', name:'Additional', part:'problems'})
    const field = categories.find(c => c.id === 'field-specific')!
    field.part = 'solutions'
    const groups = categoryGroups(categories)
    expect(groups.map(g => g.label)).toEqual(['Opening', 'SOP Structure', 'Problems', 'Solutions', 'Closing'])
    expect(groups[2].items.map(c => c.name)).toEqual(['Renamed', 'Word Count', 'Paragraph Structure', 'Academic Plan', 'Additional'])
    expect(groups[3].items.map(c => c.id)).toEqual(['solutions', 'field-specific'])
  })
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
  it('restores a structure default from JSON and keeps it when importing a legacy backup', () => {
    const t = example('Outline','structure')
    const legacy = {...empty,templates:[t]}
    const current = {...legacy,structureDefault:t.id}
    const parsed = parseLibrary(JSON.parse(libraryFile(current)))
    expect(newComment(parsed).blocks.map(b => b.source?.id)).toEqual([t.id])
    expect(libraryDiff(current,legacy).conflicts).toEqual([])
    expect(libraryDiff(legacy,parsed).added).toMatchObject([{table:'sop_preferences',id:'structure'}])
  })
  it('restores saved preset entries and rejects student body text in preset backups', () => {
    const template = example('Reusable', 'ai-patterns')
    const preset: ProblemPreset = {
      id: newPresetId(),
      title: 'Outline',
      archived: false,
      entries: [{ kind: 'template', templateId: template.id }, { kind: 'personal', note: 'Add an example' }],
    }
    const legacy = { ...empty, templates: [template] }
    const backup = JSON.parse(libraryFile({ ...legacy, problemPresets: [preset] }))
    const restored = parseLibrary(backup)
    expect(restored.problemPresets).toEqual([preset])
    expect(libraryDiff(legacy, restored).added).toEqual([
      { table: 'sop_preferences', id: preset.id, before: null, after: preset },
    ])
    expect(libraryDiff(restored, legacy)).toMatchObject({ added: [], conflicts: [] })
    backup.problemPresets[0].entries[1].content = 'Student draft'
    expect(() => parseLibrary(backup)).toThrow()
  })
  it('round-trips all comment sections and keeps the scope of earlier Problems presets', () => {
    const structure = example('Default', 'structure')
    const library = { ...empty, templates: [structure], structureDefault: structure.id }
    const draft = newComment(library)
    const personal = { kind: 'personal', note: 'Add a student example' } as const
    const whole: CommentPreset = {
      id: newPresetId(),
      title: 'Full comment',
      headings: true,
      archived: false,
      entries: [
        { part: 'praise', kind: 'text', content: 'Saved opening', heading: '' },
        { part: 'problems', ...personal },
      ],
    }
    const legacy: ProblemPreset = {
      id: newPresetId(),
      title: 'Problems only',
      archived: false,
      entries: [personal],
    }
    const json = JSON.parse(libraryFile({ ...library, problemPresets: [whole, legacy] }))
    const restored = parseLibrary(json).problemPresets!
    expect(restored).toEqual([whole, legacy])
    const applied = applyPreset(draft, library, restored[0])!
    expect(applied).toMatchObject({
      headings: true,
      pendingDefaults: [],
      blocks: [
        { part: 'praise', content: 'Saved opening' },
        { part: 'problems', content: '', heading: '', personalNote: personal.note },
      ],
    })
    expect(applyPreset(draft, library, restored[1])).toMatchObject({
      headings: false,
      blocks: [draft.blocks[0], { part: 'problems', personalNote: personal.note }],
    })
    json.problemPresets[0].entries.push(whole.entries[0])
    expect(() => parseLibrary(json)).toThrow()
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
