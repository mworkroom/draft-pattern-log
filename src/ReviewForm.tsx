import { useRef, type ReactNode } from 'react'
import { CircleHelp, RotateCcw } from 'lucide-react'
import {
  AI_USAGE, APPLICATION_TYPES, CAREER_STAGE_OPTIONS, SECTOR_OPTIONS, ENGLISH_QUALITY, FIELD_OPTIONS, GENRE_MISMATCH_HELP, GENRE_MISMATCH_LABELS, GENRE_MISMATCH_SUBTYPES, LANGUAGES, REWORK_KEYS, REWORK_LABELS,
  NARRATIVE_SUBTYPES, NARRATIVE_LABELS, NARRATIVE_HELP, NARRATIVE_SUBTYPE_LABEL, REVISION_HELP, REVISION_KEYS, REVISION_LABELS, REVISION_LEVELS, REVISION_ROUNDS, MBTI_OPTIONS,
  ORIGINAL_TEXT_PRESERVATION_LEVELS, ORIGINAL_TEXT_PRESERVATION_LABELS, ORIGINAL_TEXT_PRESERVATION_HELP,
  STRUCTURE_KEYS, STRUCTURE_LABELS, TIERS, TIME_OPTIONS, TYPE_HELP, TYPE_KEYS, TYPE_LABELS,
  structureTotal, type NarrativeSubtype, type GenreMismatchSubtype, type ReviewDraft, type ReviewRecordV1, type ReworkKey, type StructureKey, type TypeKey,
} from './model'

interface Props {
  draft: ReviewDraft
  onChange: (draft: ReviewDraft) => void
  onSave: () => void
  onCancelEdit: () => void
  editing: ReviewRecordV1 | null
  error: string
  saveNotice: string
  viewing: ReviewRecordV1 | null
  onCloseView: () => void
  onEditViewed: () => void
}

function SectionHeading({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return <div className="section-heading"><h3>{children}</h3><span>{aside}</span></div>
}

function Segmented<T extends string | number>({ options, value, onChange, label, labels, help }: {
  options: readonly T[]; value: T | null; onChange: (value: T) => void; label: string
  labels?: Record<T, string>; help?: Record<T, string>
}) {
  return <div className="segmented" role="group" aria-label={label}>
    {options.map(option => <button type="button" key={option} className={value === option ? 'selected' : ''} aria-pressed={value === option} title={help?.[option]} aria-description={help?.[option]} onClick={() => onChange(option)}>{labels?.[option] ?? option}</button>)}
  </div>
}

export default function ReviewForm({ draft, onChange, onSave, onCancelEdit, editing, error, saveNotice, viewing, onCloseView, onEditViewed }: Props) {
  const nameRef = useRef<HTMLInputElement>(null)
  const hasLegacyField = draft.field !== '' && !FIELD_OPTIONS.some(option => option === draft.field)
  const update = <K extends keyof ReviewDraft>(key: K, value: ReviewDraft[K]) => onChange({ ...draft, [key]: value })
  const toggleRework = (key: ReworkKey) => update('rework', draft.rework.includes(key) ? draft.rework.filter(item => item !== key) : [...draft.rework, key])
  const toggleType = (key: TypeKey) => {
    let next = draft.problemTypes.includes(key)
      ? draft.problemTypes.filter(item => item !== key)
      : [...draft.problemTypes, key]
    if (key === 'type1' && next.includes('type1')) next = next.filter(item => item !== 'type2')
    if (key === 'type2' && next.includes('type2')) next = next.filter(item => item !== 'type1')
    onChange({ ...draft, problemTypes: next, genreMismatchSubtypes: next.includes('type6') ? draft.genreMismatchSubtypes : [], narrativeSubtypes: next.includes('type4') ? draft.narrativeSubtypes : [], unclassifiedNote: next.includes('unclassified') ? draft.unclassifiedNote : '' })
  }
  const toggleGenreSubtype = (key: GenreMismatchSubtype) => update('genreMismatchSubtypes', draft.genreMismatchSubtypes.includes(key)
    ? draft.genreMismatchSubtypes.filter(item => item !== key)
    : [...draft.genreMismatchSubtypes, key])
  const toggleNarrativeSubtype = (key: NarrativeSubtype) => update('narrativeSubtypes', draft.narrativeSubtypes.includes(key)
    ? draft.narrativeSubtypes.filter(item => item !== key) : [...draft.narrativeSubtypes, key])
  const selectedTypes = draft.problemTypes.length
    ? draft.problemTypes.map(key => key === 'unclassified' ? 'New Pattern' : key.replace('type', 'Type ')).join(', ')
    : 'None'

  return <section className="form-panel" aria-label="Review editor">
    <div className="form-scroll">
      <div className="panel-intro">
        <div><h2 id={viewing ? 'review-details-heading' : undefined} tabIndex={viewing ? -1 : undefined}>{viewing ? 'Review Details' : editing ? 'Edit Review' : 'New Review'}</h2><p>{viewing ? `${viewing.studentName} · Round ${viewing.revisionRound} · ${viewing.reviewDate}` : editing ? 'Update this SOP review record' : 'Enter a new SOP review record'}</p></div>
        {viewing ? <button className="text-button" type="button" onClick={onCloseView}>Back to input</button> : editing ? <button className="text-button" type="button" onClick={onCancelEdit}><RotateCcw size={15}/> Cancel</button> : null}
      </div>
      <fieldset className="review-fields" disabled={Boolean(viewing)}>
      <section className="form-section" aria-labelledby="review-info-heading">
        <h3 className="form-group-heading" id="review-info-heading">Review Info</h3>
      <div className="form-grid two name-round">
      <div className="field-block">
        <label htmlFor="student-name">Student Name <span className="required">*</span></label>
        <input ref={nameRef} id="student-name" autoComplete="off" placeholder="Student name" value={draft.studentName} onChange={event => update('studentName', event.target.value)} />
      </div>
      <div className="field-block"><label>Revision Round</label><Segmented options={REVISION_ROUNDS} value={draft.revisionRound} label="Revision Round" onChange={value => update('revisionRound', value)} /></div>
      </div>

      <div className="form-grid two">
        <div className="field-block"><label>Draft Language <span className="required">*</span></label>
          <Segmented options={LANGUAGES} value={draft.draftLanguage} label="Draft Language" onChange={value => onChange({ ...draft, draftLanguage: value, surfaceEnglishQuality: value === 'Korean' ? null : draft.surfaceEnglishQuality ?? 'Average' })} />
        </div>
        <div className="field-block application-type">
          <label>Application Type</label>
          <Segmented options={APPLICATION_TYPES} value={draft.level === 'Other' ? null : draft.level} label="Application Type" onChange={value => update('level', value)} />
          {draft.level === 'Other' ? <small className="legacy-application-type">Existing: Other</small> : null}
        </div>
      </div>

      <div className="form-grid two">
        <div className="field-block"><label htmlFor="field">Field</label><select id="field" value={draft.field} onChange={event => update('field', event.target.value)}>
          <option value="">Select a field</option>
          {hasLegacyField ? <option value={draft.field}>Existing: {draft.field}</option> : null}
          {FIELD_OPTIONS.map(option => <option key={option} value={option}>{option}</option>)}
        </select></div>
        <div className="field-block"><label>School Tier</label><Segmented options={TIERS} value={draft.schoolTier} label="School Tier" onChange={value => update('schoolTier', value)} /></div>
      </div>
      <div className="form-grid two">
        <div className="field-block"><label htmlFor="career-stage">Career Stage</label><select id="career-stage" value={draft.careerStage} onChange={event => update('careerStage', event.target.value as ReviewDraft['careerStage'])}>
          <option value="">Not specified</option>
          {CAREER_STAGE_OPTIONS.map(option => <option key={option} value={option}>{option}</option>)}
        </select></div>
        <div className="field-block"><label htmlFor="sector">Sector</label><select id="sector" value={draft.sector} onChange={event => update('sector', event.target.value as ReviewDraft['sector'])}>
          <option value="">Not specified</option>
          {SECTOR_OPTIONS.map(option => <option key={option} value={option}>{option}</option>)}
        </select></div>
      </div>

      <div className="form-grid three">
        <div className="field-block"><label htmlFor="word-limit">Word Limit</label><input id="word-limit" type="number" inputMode="numeric" min="0" max="100000" value={draft.wordLimit} onChange={event => update('wordLimit', event.target.value)} /></div>
        <div className="field-block"><label htmlFor="draft-length">Draft Length</label><input id="draft-length" type="number" inputMode="numeric" min="0" max="100000" placeholder="e.g. 950" value={draft.draftLength} onChange={event => update('draftLength', event.target.value)} /></div>
        <div className="field-block"><label>AI Usage</label><Segmented options={AI_USAGE} value={draft.aiUsage} label="AI Usage" onChange={value => update('aiUsage', value)} /></div>
      </div>

      <div className="form-grid two">
        <div className="field-block"><label htmlFor="review-date">Review Date <span className="required">*</span></label><input id="review-date" type="date" value={draft.reviewDate} onChange={event => update('reviewDate', event.target.value)} /></div>
      </div>
      </section>
      <section className="form-section" aria-labelledby="draft-diagnosis-heading">
        <h3 className="form-group-heading" id="draft-diagnosis-heading">Draft Diagnosis</h3>
      <div className="form-grid two mbti-row">
        <div className="field-block"><label htmlFor="mbti">MBTI</label><select id="mbti" value={draft.mbti} onChange={event => update('mbti', event.target.value as ReviewDraft['mbti'])}>
          <option value="">Not specified</option>
          {MBTI_OPTIONS.map(option => <option key={option} value={option}>{option}</option>)}
        </select></div>
      </div>

      <SectionHeading aside={draft.problemTypes.length + ' selected'}>Problem Types</SectionHeading>
      <div className="type-grid">{TYPE_KEYS.map(key => <label key={key} className={'type-choice ' + (draft.problemTypes.includes(key) ? 'checked' : '')} title={TYPE_HELP[key]}>
        <input type="checkbox" checked={draft.problemTypes.includes(key)} onChange={() => toggleType(key)} />
        <span><strong>{TYPE_LABELS[key]}</strong><small>{TYPE_HELP[key]}</small></span>
      </label>)}</div>
      {draft.problemTypes.includes('type4') ? <div className="genre-subtypes" role="group" aria-label="Type 4 subtypes">
        <h4>{NARRATIVE_SUBTYPE_LABEL} <span className="required">*</span></h4>
        {(viewing || editing) && !draft.narrativeSubtypes.length ? <p className="section-hint">Not specified. Select a subtype before saving this review.</p> : null}
        <div className="type-grid">{NARRATIVE_SUBTYPES.map(key => <label key={key} className={'type-choice ' + (draft.narrativeSubtypes.includes(key) ? 'checked' : '')} title={NARRATIVE_HELP[key]}>
          <input type="checkbox" checked={draft.narrativeSubtypes.includes(key)} onChange={() => toggleNarrativeSubtype(key)} />
          <span><strong>{NARRATIVE_LABELS[key]}</strong><small>{NARRATIVE_HELP[key]}</small></span>
        </label>)}</div>
      </div> : null}
      {draft.problemTypes.includes('type6') ? <div className="genre-subtypes" role="group" aria-label="Type 6 subtypes">
        <h4>Genre Mismatch subtype <span className="required">*</span></h4>
        <div className="type-grid">{GENRE_MISMATCH_SUBTYPES.map(key => <label key={key} className={'type-choice ' + (draft.genreMismatchSubtypes.includes(key) ? 'checked' : '')} title={GENRE_MISMATCH_HELP[key]}>
          <input type="checkbox" checked={draft.genreMismatchSubtypes.includes(key)} onChange={() => toggleGenreSubtype(key)} />
          <span><strong>{GENRE_MISMATCH_LABELS[key]}</strong><small>{GENRE_MISMATCH_HELP[key]}</small></span>
        </label>)}</div>
      </div> : null}
      {draft.problemTypes.includes('unclassified') ? <div className="field-block pattern-note"><label htmlFor="pattern-note">New Pattern Note <span className="required">*</span></label><input id="pattern-note" placeholder="기존 유형으로 설명되지 않는 패턴을 적어주세요" value={draft.unclassifiedNote} onChange={event => update('unclassifiedNote', event.target.value)} /></div> : null}

      <SectionHeading aside={'Total: ' + structureTotal(draft.structure) + ' / 16'}>Structure Score <small>(0 / 1 / 2)</small></SectionHeading>
      <p className="section-hint">0 없음·심각한 문제 · 1 상당한 수정 필요 · 2 큰 구조 수정 불필요</p>
        <div className="score-list">
          {STRUCTURE_KEYS.map((key, index) => <div className="score-row" key={key}>
            <span className="score-number">{index + 1}.</span>
            <label title={STRUCTURE_LABELS[key].help}>{STRUCTURE_LABELS[key].label}<CircleHelp size={13} aria-label={STRUCTURE_LABELS[key].help} /></label>
            <div className="score-choices" role="group" aria-label={STRUCTURE_LABELS[key].label}>
              {([0, 1, 2] as const).map(score => <button key={score} type="button" className={draft.structure[key] === score ? 'selected' : ''} aria-pressed={draft.structure[key] === score} onClick={() => update('structure', { ...draft.structure, [key as StructureKey]: score })}>{score}</button>)}
            </div>
          </div>)}
        </div>
      <div className="form-grid two">
        <div className="field-block"><label>Surface English Quality</label>{draft.draftLanguage === 'English'
          ? <Segmented options={ENGLISH_QUALITY} value={draft.surfaceEnglishQuality} label="Surface English Quality" onChange={value => update('surfaceEnglishQuality', value)} />
          : <div className="disabled-field">English drafts only</div>}</div>
      </div>
      </section>
      <section className="form-section" aria-labelledby="revision-outcome-heading">
        <h3 className="form-group-heading" id="revision-outcome-heading">Revision Outcome</h3>
        <div className="choice-box">
          <h4>Major Rework <span>(select all that apply)</span></h4>
          <div className="check-list">{REWORK_KEYS.map(key => <label key={key} className="check-row"><input type="checkbox" checked={draft.rework.includes(key)} onChange={() => toggleRework(key)} /><span>{REWORK_LABELS[key]}</span></label>)}</div>
        </div>
      <SectionHeading>Revision Focus</SectionHeading>
      <p className="section-hint">각 영역을 실제로 얼마나 수정했는지 기록합니다.</p>
      <div className="revision-table-wrap"><table className="revision-table">
        <thead><tr><th scope="col">Area</th>{REVISION_LEVELS.map(level => <th scope="col" key={level}>{level[0].toUpperCase() + level.slice(1)}</th>)}</tr></thead>
        <tbody>{REVISION_KEYS.map(key => <tr key={key}>
          <th scope="row">{REVISION_LABELS[key]}</th>
          {REVISION_LEVELS.map(level => <td key={level}>
            <label title={REVISION_HELP[key][level]}>
              <input type="radio" name={key} value={level} checked={draft[key] === level} aria-label={`${REVISION_LABELS[key]}: ${level}`} onChange={() => update(key, level)} />
            </label>
          </td>)}
        </tr>)}</tbody>
      </table></div>

      <div className="original-preservation-field">
        <SectionHeading aside={draft.originalTextPreservation === null ? 'Not specified' : undefined}>Original Text Preservation</SectionHeading>
        <Segmented options={ORIGINAL_TEXT_PRESERVATION_LEVELS} labels={ORIGINAL_TEXT_PRESERVATION_LABELS} help={ORIGINAL_TEXT_PRESERVATION_HELP} value={draft.originalTextPreservation} label="Original Text Preservation" onChange={value => update('originalTextPreservation', value)} />
      </div>

      <div className="form-grid">
        <div className="field-block"><label>Time Spent <span className="required">*</span></label><Segmented options={TIME_OPTIONS} value={draft.timeSpent} label="Time Spent" onChange={value => update('timeSpent', value)} /></div>
        <div className="field-block"><label htmlFor="short-notes">Short Notes</label><textarea id="short-notes" placeholder="e.g. Clear language, but the academic plan needs rebuilding." value={draft.notes} onChange={event => update('notes', event.target.value)} /></div>
      </div>
      </section>
      </fieldset>
    </div>
    <div className="form-footer">
      <span className="sr-only" role="status">{saveNotice}</span>
      {!viewing && error ? <div className="form-error" role="alert">{error}</div> : null}
      <div className="footer-summary">
        <div className="summary-box blue"><span>Structure</span><strong>{structureTotal(draft.structure)} <small>/ 16</small></strong></div>
        <div className="summary-box red"><span>Rework</span><strong>{draft.rework.length} <small>/ {REWORK_KEYS.length}</small></strong></div>
        <div className="summary-box violet"><span>Problem Types</span><strong title={selectedTypes}>{selectedTypes}</strong></div>
        <button className="primary-button" type="button" onClick={viewing ? onEditViewed : onSave}>
          {viewing ? 'Edit Review' : editing ? 'Update Review' : 'Save Review'}
          {saveNotice && <span className="review-save-notice" aria-hidden="true">{saveNotice}</span>}
        </button>
      </div>
    </div>
  </section>
}
