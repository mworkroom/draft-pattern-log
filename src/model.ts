export const STRUCTURE_KEYS = [
  'overallStructure',
  'paragraphFunction',
  'experienceSelection',
  'logicConnection',
  'academicPlan',
  'moduleConnection',
  'shortTermPlan',
  'readerContext',
] as const

export const REWORK_KEYS = [
  'mergeParagraphs',
  'moveContent',
  'compressExperience',
  'inferHiddenLogic',
  'developMissingExamples',
  'reconstructSentences',
] as const

export const TYPE_KEYS = ['type1', 'type2', 'type3', 'type4', 'type5', 'type6', 'type7', 'type8', 'unclassified'] as const
export const GENRE_MISMATCH_SUBTYPES = ['researchProposal', 'promptResponse'] as const
// Keep questionDrivenNarrative as the saved key for Question-Driven Argument.
export const NARRATIVE_SUBTYPES = ['delayedPointNarrative', 'questionDrivenNarrative', 'claimDrivenArgument'] as const
export const REVISION_KEYS = ['revision_experience_closing', 'revision_academic_plan', 'revision_conclusion'] as const
export const REVISION_LEVELS = ['none', 'refine', 'rebuild'] as const
export const ORIGINAL_TEXT_PRESERVATION_LEVELS = ['high', 'partial', 'minimal'] as const
export const REVISION_ROUNDS = [1, 2, 3] as const
export const MBTI_OPTIONS = [
  'INTJ', 'INTP', 'INFJ', 'INFP', 'ISFJ',
  'ENTJ', 'ENTP', 'ENFJ', 'ENFP', 'ESFJ',
  'xSTJ', 'xSFP', 'xSTP',
] as const
export const TIME_OPTIONS = ['20m', '30m', '45m', '60m', '90m', '120m+'] as const
export const LANGUAGES = ['English', 'Korean'] as const
export const APPLICATION_TYPES = ["Master's", "Bachelor's", 'UCAS', 'Foundation'] as const
export const TIERS = ['Top', 'Mid', 'Other'] as const
export const AI_USAGE = ['Yes', 'No', 'Unsure'] as const
export const ENGLISH_QUALITY = ['Good', 'Average', 'Poor'] as const
// Add or reorder Field dropdown choices here; existing free-text records remain readable.
export const FIELD_OPTIONS = [
  'Business',
  'STEM',
  'Sport',
  'Development Studies',
  'International Relations',  
  'Public Policy',
  'Helping Professions',  
  'Social Sciences',
  'Arts & Media',
  'Other',
] as const
// Guidance only: current students / 0–2 years, 3–5 years, and 6+ years.
export const CAREER_STAGE_OPTIONS = ['Student / Fresh Graduate', 'Early Career', 'Experienced Professional'] as const
export const SECTOR_OPTIONS = ['Corporate', 'Public Sector', 'NGO / Nonprofit', 'Other'] as const

export type StructureKey = typeof STRUCTURE_KEYS[number]
export type ReworkKey = typeof REWORK_KEYS[number]
export type TypeKey = typeof TYPE_KEYS[number]
export type GenreMismatchSubtype = typeof GENRE_MISMATCH_SUBTYPES[number]
export type NarrativeSubtype = typeof NARRATIVE_SUBTYPES[number]
export type RevisionKey = typeof REVISION_KEYS[number]
export type RevisionLevel = typeof REVISION_LEVELS[number]
export type OriginalTextPreservation = typeof ORIGINAL_TEXT_PRESERVATION_LEVELS[number]
export type RevisionRound = typeof REVISION_ROUNDS[number]
export type Mbti = typeof MBTI_OPTIONS[number] | ''
export type TimeOption = typeof TIME_OPTIONS[number]
export type Language = typeof LANGUAGES[number]
export type ApplicationType = typeof APPLICATION_TYPES[number]
export type Tier = typeof TIERS[number]
export type AiUsage = typeof AI_USAGE[number]
export type EnglishQuality = typeof ENGLISH_QUALITY[number]
export type CareerStage = typeof CAREER_STAGE_OPTIONS[number] | ''
export type Sector = typeof SECTOR_OPTIONS[number] | ''
export type StructureScores = Record<StructureKey, 0 | 1 | 2 | null>

export interface ReviewRecordV1 {
  id: string
  reviewDate: string
  createdAt: string
  updatedAt: string
  studentName: string
  revisionRound: RevisionRound
  mbti: Mbti
  draftLanguage: Language
  // Keep the v1 backup key and accept the retired value for existing reviews.
  level: ApplicationType | 'Other' | null
  field: string
  careerStage: CareerStage
  sector: Sector
  schoolTier: Tier | null
  wordLimit: number | null
  draftLength: number | null
  aiUsage: AiUsage | null
  structure: Record<StructureKey, 0 | 1 | 2>
  rework: ReworkKey[]
  problemTypes: TypeKey[]
  genreMismatchSubtypes: GenreMismatchSubtype[]
  narrativeSubtypes: NarrativeSubtype[]
  unclassifiedNote: string
  revision_academic_plan: RevisionLevel
  revision_conclusion: RevisionLevel
  revision_experience_closing: RevisionLevel
  originalTextPreservation: OriginalTextPreservation | null
  timeSpent: TimeOption
  surfaceEnglishQuality: EnglishQuality | null
  notes: string
}

export interface ReviewDraft extends Omit<ReviewRecordV1, 'id' | 'createdAt' | 'updatedAt' | 'structure' | 'wordLimit' | 'draftLength'> {
  structure: StructureScores
  wordLimit: string
  draftLength: string
}

export interface BackupV1 {
  schemaVersion: 1
  exportedAt: string
  records: ReviewRecordV1[]
}

export const STRUCTURE_LABELS: Record<StructureKey, { label: string; help: string }> = {
  overallStructure: { label: 'Overall Structure', help: '서론, 경험, 학업 계획, 결론이 기능적으로 이어지나요?' },
  paragraphFunction: { label: 'Paragraph Function', help: '각 단락이 하나의 명확한 역할을 하나요?' },
  experienceSelection: { label: 'Experience Selection', help: '필요한 경험을 선별하고 불필요한 나열을 줄였나요?' },
  logicConnection: { label: 'Logic Connection', help: '경험과 의미, 지원 동기 사이의 논리가 글에 드러나나요?' },
  academicPlan: { label: 'Academic Plan Exists', help: '지원 과정에서 공부할 내용이 별도로 있나요?' },
  moduleConnection: { label: 'Module Connection', help: '모듈,연구,프로젝트가 경험 또는 목표와 연결되나요?' },
  shortTermPlan: { label: 'Short-term Plan', help: '졸업 직후 약 1–3년의 방향이 구체적인가요?' },
  readerContext: { label: 'Reader Context', help: '외부 심사위원이 배경과 중간 논리를 이해할 수 있나요?' },
}

export const REWORK_LABELS: Record<ReworkKey, string> = {
  mergeParagraphs: 'Merge Paragraphs',
  moveContent: 'Move Content',
  compressExperience: 'Compress Experience',
  inferHiddenLogic: 'Infer Hidden Logic',
  developMissingExamples: 'Develop Missing Examples',
  reconstructSentences: 'Reconstruct Sentences',
}

const TYPE_4_NAME = 'Narrative / Argument-led Structure'
export const NARRATIVE_SUBTYPE_LABEL = `${TYPE_4_NAME} subtype`

export const TYPE_LABELS: Record<TypeKey, string> = {
  type1: 'Type 1 — Length + Structure',
  type2: 'Type 2 — Structure',
  type3: 'Type 3 — Experience / Plan',
  type4: `Type 4 — ${TYPE_4_NAME}`,
  type5: 'Type 5 — Career-summary / CV-style',
  type6: 'Type 6 — Genre Mismatch',
  type7: 'Type 7 · Weak English Writing',
  type8: 'Type 8 — Abstract / No Concrete Evidence',
  unclassified: 'Unclassified / New Pattern',
}

export const TYPE_HELP: Record<TypeKey, string> = {
  type1: '분량 초과와 구조 문제가 함께 발생',
  type2: '분량보다 단락 역할, 배치가 주요 문제',
  type3: '과거 경험과 학업 계획의 분량 불균형',
  type4: '지원 동기, 경험, 학업 계획을 각각의 기능에 따라 구성하지 않고 하나의 서사, 질문 또는 주장을 중심으로 전체 내용을 전개함',
  type5: '경력 전체를 CV처럼 요약해 구체적 사례와 학업 동기가 드러나지 않음',
  type6: 'SOP가 아닌 다른 종류의 문서에서 사용하는 구성 방식과 서술 목적을 따름',
  type7: '직접 영작하거나 AI/번역 결과를 수정하여 문법, 표현, 의미 전달이 크게 저하된 경우',
  type8: '구체적인 행동, 관찰, 사례 없이 깨달음과 지원 동기만 반복',
  unclassified: '기존 Type으로 충분히 설명되지 않는 문제',
}

export const GENRE_MISMATCH_LABELS: Record<GenreMismatchSubtype, string> = {
  researchProposal: 'Research Proposal Style',
  promptResponse: 'Prompt-Response / Q&A Style',
}

export const NARRATIVE_LABELS: Record<NarrativeSubtype, string> = {
  delayedPointNarrative: 'Delayed-Point Narrative',
  questionDrivenNarrative: 'Question-Driven Argument',
  claimDrivenArgument: 'Claim-Driven Argument',
}

export const NARRATIVE_HELP: Record<NarrativeSubtype, string> = {
  delayedPointNarrative: '경험이나 상황을 먼저 서술하고 핵심 의미를 단락 후반이나 다음 단락에서 뒤늦게 설명함',
  questionDrivenNarrative: '하나의 학문적 질문을 중심으로 경험을 배치하고, 질문의 형성과 발전을 통해 지원 동기와 학업 계획을 설명함',
  claimDrivenArgument: '특정 주장이나 판단을 먼저 제시하고, 과거 경험과 학업 계획을 해당 주장을 입증하는 근거로 배치함',
}

export const GENRE_MISMATCH_HELP: Record<GenreMismatchSubtype, string> = {
  researchProposal: '연구 질문, 방법론, 이론 또는 연구 설계가 중심이 되어 지원자의 경험과 학업 목표에 대한 설명이 부족함',
  promptResponse: '지원 안내 문항을 순서대로 답하는 형식으로 작성하여 각 답변이 하나의 SOP로 연결되지 않음',
}

export const REVISION_LABELS: Record<RevisionKey, string> = {
  revision_experience_closing: 'Experience Closing',
  revision_academic_plan: 'Academic Plan',
  revision_conclusion: 'Conclusion',  
}

export const REVISION_HELP: Record<RevisionKey, Record<RevisionLevel, string>> = {
  revision_academic_plan: {
    none: '학업 계획이 이미 충분히 작동하여 거의 수정할 필요가 없음',
    refine: '모듈 순서, 경험과의 연결, Why This School 등을 정리',
    rebuild: '학업 계획을 새로 작성하거나 대폭 재구성',
  },
  revision_conclusion: {
    none: '성장 목표, 졸업 직후 계획, 장기 비전이 적절하게 구성됨',
    refine: '시간축, 연결, 워딩 등을 정리',
    rebuild: '단기 계획 누락 등으로 결론을 다시 구성',
  },
  revision_experience_closing: {
    none: '경험의 의미와 다음 단계로의 연결이 명확함',
    refine: '단락 마무리 문장이나 의미 연결을 정리',
    rebuild: '경험의 의미와 다음 단계의 연결 논리를 새로 구성',
  },
}

export const ORIGINAL_TEXT_PRESERVATION_LABELS: Record<OriginalTextPreservation, string> = {
  high: 'High',
  partial: 'Partial',
  minimal: 'Minimal',
}

export const ORIGINAL_TEXT_PRESERVATION_HELP: Record<OriginalTextPreservation, string> = {
  high: '기존 문장과 논리를 최대한 유지하면서 필요한 부분만 수정',
  partial: '기존 소재와 논리를 유지하되 문장이나 단락을 상당 부분 재작성',
  minimal: '기존 원문의 제약을 거의 받지 않고 자유롭게 예문을 작성',
}

export function localToday(): string {
  const now = new Date()
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60_000)
  return local.toISOString().slice(0, 10)
}

export function blankDraft(reviewDate = localToday()): ReviewDraft {
  return {
    reviewDate,
    studentName: '',
    revisionRound: 1,
    mbti: '',
    draftLanguage: 'English',
    level: "Master's",
    field: '',
    careerStage: '',
    sector: '',
    schoolTier: 'Mid',
    wordLimit: '500',
    draftLength: '',
    aiUsage: 'Yes',
    structure: Object.fromEntries(STRUCTURE_KEYS.map(key => [key, null])) as StructureScores,
    rework: [],
    problemTypes: [],
    genreMismatchSubtypes: [],
    narrativeSubtypes: [],
    unclassifiedNote: '',
    revision_academic_plan: 'none',
    revision_conclusion: 'none',
    revision_experience_closing: 'none',
    originalTextPreservation: 'partial',
    timeSpent: '60m',
    surfaceEnglishQuality: 'Average',
    notes: '',
  }
}

export function recordToDraft(record: ReviewRecordV1): ReviewDraft {
  return {
    ...record,
    wordLimit: record.wordLimit?.toString() ?? '',
    draftLength: record.draftLength?.toString() ?? '',
  }
}

export function structureTotal(structure: StructureScores): number {
  return STRUCTURE_KEYS.reduce((sum, key) => sum + (structure[key] ?? 0), 0)
}

export function validateDraft(draft: ReviewDraft): string | null {
  if (!draft.studentName.trim()) return 'Student Name을 입력해 주세요.'
  if (!REVISION_ROUNDS.includes(draft.revisionRound)) return 'Revision Round는 1, 2, 3 중에서 선택해 주세요.'
  if (draft.mbti !== '' && !MBTI_OPTIONS.includes(draft.mbti)) return 'MBTI 분류 값을 확인해 주세요.'
  if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.reviewDate) || Number.isNaN(Date.parse(draft.reviewDate))) return '유효한 Review Date를 선택해 주세요.'
  if (!STRUCTURE_KEYS.every(key => draft.structure[key] !== null)) return 'Structure Score 8개를 모두 선택해 주세요.'
  if (draft.problemTypes.includes('type6') && !draft.genreMismatchSubtypes.length) return 'Type 6의 하위 유형을 하나 이상 선택해 주세요.'
  if (draft.problemTypes.includes('type4') && !draft.narrativeSubtypes.length) return 'Type 4의 하위 유형을 하나 이상 선택해 주세요.'
  if (draft.problemTypes.includes('unclassified') && !draft.unclassifiedNote.trim()) return 'Unclassified의 새 패턴 메모를 입력해 주세요.'
  if (!REVISION_KEYS.every(key => REVISION_LEVELS.includes(draft[key]))) return 'Revision Focus 값을 확인해 주세요.'
  if (draft.originalTextPreservation !== null && !ORIGINAL_TEXT_PRESERVATION_LEVELS.includes(draft.originalTextPreservation)) return 'Original Text Preservation 값을 확인해 주세요.'
  for (const value of [draft.wordLimit, draft.draftLength]) {
    if (value && (!/^\d+$/.test(value) || Number(value) > 100000)) return 'Word Limit과 Draft Length는 0–100000의 정수로 입력해 주세요.'
  }
  return null
}

export function toRecord(draft: ReviewDraft, original?: ReviewRecordV1): ReviewRecordV1 {
  const now = new Date().toISOString()
  return {
    id: original?.id ?? crypto.randomUUID(),
    createdAt: original?.createdAt ?? now,
    updatedAt: now,
    reviewDate: draft.reviewDate,
    studentName: draft.studentName.trim(),
    revisionRound: draft.revisionRound,
    mbti: draft.mbti,
    draftLanguage: draft.draftLanguage,
    level: draft.level,
    field: draft.field.trim(),
    careerStage: draft.careerStage,
    sector: draft.sector,
    schoolTier: draft.schoolTier,
    wordLimit: draft.wordLimit === '' ? null : Number(draft.wordLimit),
    draftLength: draft.draftLength === '' ? null : Number(draft.draftLength),
    aiUsage: draft.aiUsage,
    structure: draft.structure as ReviewRecordV1['structure'],
    rework: [...draft.rework],
    problemTypes: [...draft.problemTypes],
    genreMismatchSubtypes: draft.problemTypes.includes('type6') ? [...draft.genreMismatchSubtypes] : [],
    narrativeSubtypes: draft.problemTypes.includes('type4') ? [...draft.narrativeSubtypes] : [],
    unclassifiedNote: draft.problemTypes.includes('unclassified') ? draft.unclassifiedNote.trim() : '',
    revision_academic_plan: draft.revision_academic_plan,
    revision_conclusion: draft.revision_conclusion,
    revision_experience_closing: draft.revision_experience_closing,
    originalTextPreservation: draft.originalTextPreservation,
    timeSpent: draft.timeSpent,
    surfaceEnglishQuality: draft.draftLanguage === 'English' ? draft.surfaceEnglishQuality : null,
    notes: draft.notes.trim(),
  }
}
