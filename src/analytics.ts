import {
  REWORK_KEYS, REVISION_KEYS, REVISION_LEVELS, STRUCTURE_KEYS, TIME_OPTIONS, TYPE_KEYS, MBTI_OPTIONS,
  REVISION_ROUNDS, NARRATIVE_SUBTYPES, NARRATIVE_LABELS, ORIGINAL_TEXT_PRESERVATION_LEVELS, type NarrativeSubtype, type ReviewRecordV1, type RevisionKey, type StructureKey, type TypeKey,
} from './model'

export interface Filters {
  from: string
  to: string
  language: string
  level: string
  field: string
  careerStage: string
  sector: string
  revisionRound: string
  mbti: string
  tier: string
  type: string
  narrativeSubtype: string
}

export const EMPTY_FILTERS: Filters = {
  from: '', to: '', language: '', level: '', field: '', careerStage: '', sector: '', revisionRound: '', mbti: '', tier: '', type: '', narrativeSubtype: '',
}

export function filterReviews(records: ReviewRecordV1[], filters: Filters): ReviewRecordV1[] {
  return records.filter(record =>
    (!filters.from || record.reviewDate >= filters.from) &&
    (!filters.to || record.reviewDate <= filters.to) &&
    (!filters.language || record.draftLanguage === filters.language) &&
    (!filters.level || (record.level ?? '__missing') === filters.level) &&
    (!filters.field || (record.field || '__missing').toLocaleLowerCase() === filters.field.toLocaleLowerCase()) &&
    (!filters.careerStage || (record.careerStage || '__missing') === filters.careerStage) &&
    (!filters.sector || (record.sector || '__missing') === filters.sector) &&
    (!filters.revisionRound || record.revisionRound === Number(filters.revisionRound)) &&
    (!filters.mbti || (record.mbti || '__missing') === filters.mbti) &&
    (!filters.tier || (record.schoolTier ?? '__missing') === filters.tier) &&
    (!filters.narrativeSubtype || (record.problemTypes.includes('type4') && (filters.narrativeSubtype === '__missing'
      ? record.narrativeSubtypes.length === 0 : record.narrativeSubtypes.includes(filters.narrativeSubtype as NarrativeSubtype)))) &&
    (!filters.type || record.problemTypes.includes(filters.type as TypeKey)),
  )
}

export function median(values: number[]): number | null {
  if (!values.length) return null
  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2
}

export function mbtiDistribution(records: ReviewRecordV1[]) {
  const classified = records.filter(record => record.mbti !== '')
  return {
    classifiedCount: classified.length,
    groups: MBTI_OPTIONS.map(key => {
      const count = classified.filter(record => record.mbti === key).length
      return { key, count, percent: classified.length ? count / classified.length * 100 : 0 }
    }),
  }
}

export function medianTime(records: ReviewRecordV1[]): string {
  if (!records.length) return 'No data'
  const ordered = records.map(record => TIME_OPTIONS.indexOf(record.timeSpent)).sort((a, b) => a - b)
  const mid = Math.floor(ordered.length / 2)
  if (ordered.length % 2) return TIME_OPTIONS[ordered[mid]]
  const left = TIME_OPTIONS[ordered[mid - 1]]
  const right = TIME_OPTIONS[ordered[mid]]
  return left === right ? left : left + '–' + right
}

export function formatMedian(value: number | null): string {
  return value === null ? 'No data' : Number.isInteger(value) ? String(value) : value.toFixed(1)
}

export function averageStructure(records: ReviewRecordV1[], key: StructureKey): string {
  if (!records.length) return '—'
  return (records.reduce((sum, record) => sum + record.structure[key], 0) / records.length).toFixed(1)
}

export function revisionRebuildPercent(records: ReviewRecordV1[], key: RevisionKey): { percent: number; count: number; total: number } {
  const count = records.filter(record => record[key] === 'rebuild').length
  return { count, total: records.length, percent: records.length ? Math.round(count / records.length * 100) : 0 }
}

export function typeCounts(records: ReviewRecordV1[]) {
  return TYPE_KEYS.map(key => ({ key, count: records.filter(record => record.problemTypes.includes(key)).length }))
}

export function narrativeSubtypeCounts(records: ReviewRecordV1[]) {
  const selected = records.filter(record => record.problemTypes.includes('type4'))
  const options = [...NARRATIVE_SUBTYPES.map(key => ({ key, label: NARRATIVE_LABELS[key] })), { key: '__missing', label: 'Not specified (Type 4)' }]
  return {
    total: selected.length,
    items: options.map(({ key, label }) => {
      const count = selected.filter(record => key === '__missing' ? record.narrativeSubtypes.length === 0 : record.narrativeSubtypes.includes(key as NarrativeSubtype)).length
      return { key, label, count, percent: selected.length ? Math.round(count / selected.length * 100) : 0 }
    }),
  }
}

export function reworkCounts(records: ReviewRecordV1[]) {
  return REWORK_KEYS.map(key => ({ key, count: records.filter(record => record.rework.includes(key)).length }))
    .sort((a, b) => b.count - a.count)
}

export function revisionFocusCounts(records: ReviewRecordV1[]) {
  return REVISION_KEYS.map(key => ({
    key,
    levels: REVISION_LEVELS.map(level => {
      const count = records.filter(record => record[key] === level).length
      return { level, count, percent: records.length ? Math.round(count / records.length * 100) : 0 }
    }),
  }))
}

export function sortRecent(records: ReviewRecordV1[]): ReviewRecordV1[] {
  return [...records].sort((a, b) => b.reviewDate.localeCompare(a.reviewDate) || b.createdAt.localeCompare(a.createdAt))
}

export function groupLanguage(records: ReviewRecordV1[], language: 'English' | 'Korean'): ReviewRecordV1[] {
  return records.filter(record => record.draftLanguage === language)
}

export function scoreMedian(records: ReviewRecordV1[]): number | null {
  return median(records.map(record => STRUCTURE_KEYS.reduce((sum, key) => sum + record.structure[key], 0)))
}

export function originalTextPreservationStats(records: ReviewRecordV1[]) {
  return ORIGINAL_TEXT_PRESERVATION_LEVELS.map(level => {
    const group = records.filter(record => record.originalTextPreservation === level)
    const count = group.length
    return {
      level, count,
      medianTime: count ? medianTime(group) : null,
      medianStructure: scoreMedian(group),
      within60Percent: count ? Math.round(group.filter(record => TIME_OPTIONS.indexOf(record.timeSpent) <= TIME_OPTIONS.indexOf('60m')).length / count * 100) : null,
      atLeast120Percent: count ? Math.round(group.filter(record => record.timeSpent === '120m+').length / count * 100) : null,
    }
  })
}

export function reworkMedian(records: ReviewRecordV1[]): number | null {
  return median(records.map(record => record.rework.length))
}

/** Descriptive patterns in an already selected set; never an action recommendation. */
export function explorePatterns(records: ReviewRecordV1[], selectedType: TypeKey | '' = '') {
  const total = records.length
  const withRate = <T extends { count: number }>(item: T) => ({
    ...item, total, percent: total ? Math.round(item.count / total * 100) : 0,
  })
  return {
    total,
    types: typeCounts(records)
      .filter(item => item.key !== selectedType && item.count > 0)
      .sort((a, b) => b.count - a.count)
      .slice(0, 3).map(withRate),
    weakStructure: STRUCTURE_KEYS.map(key => ({
      key, count: records.filter(record => record.structure[key] <= 1).length,
    })).filter(item => item.count > 0)
      .sort((a, b) => b.count - a.count)
      .slice(0, 3).map(withRate),
    rework: reworkCounts(records).filter(item => item.count > 0).slice(0, 3).map(withRate),
    revisionFocus: revisionFocusCounts(records),
    medianTime: medianTime(records),
    rounds: REVISION_ROUNDS.map(round => {
      const reviews = records.filter(record => record.revisionRound === round)
      return { round, count: reviews.length, medianTime: reviews.length ? medianTime(reviews) : '—' }
    }),
  }
}
