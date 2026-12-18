import { expect, test } from './workspaceFixture'
import type { Locator } from '@playwright/test'
import { editSelectedReview, showStatistics } from './ui'

const type4Name = 'Type 4 — Narrative / Argument-led Structure'
const subtypeLabel = 'Narrative / Argument-led Structure subtype'

async function expectType4FilterToFit(filter: Locator) {
  await filter.selectOption({ label: type4Name })
  expect(await filter.evaluate(element => {
    const select = element as HTMLSelectElement
    const context = document.createElement('canvas').getContext('2d')!
    context.font = getComputedStyle(select).font
    return select.clientWidth >= context.measureText(select.selectedOptions[0].text).width + 40
  })).toBe(true)
}

for (const width of [1280, 2048]) {
  test(`Type 4 subtypes preserve legacy records and Type 6 independently at ${width}px`, async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    page.on('console', message => { if (['error', 'warning'].includes(message.type())) errors.push(message.text()) })
    await page.setViewportSize({ width, height: width === 1280 ? 900 : 1152 })
    await page.goto('./')
    await expect(page).toHaveURL(/\/draft-pattern-log\/$/)
    await expect(page).toHaveTitle('SOP Workspace')
    const form = page.getByRole('region', { name: 'Review editor' })
    const type4 = form.locator('.type-choice').filter({ hasText: type4Name })
    const narrative = form.getByRole('group', { name: 'Type 4 subtypes', exact: true })
    const genre = form.getByRole('group', { name: 'Type 6 subtypes', exact: true })
    await expect(narrative).toHaveCount(0)
    await type4.click()
    await expect(type4.locator('small')).toHaveText('지원 동기, 경험, 학업 계획을 각각의 기능에 따라 구성하지 않고 하나의 서사, 질문 또는 주장을 중심으로 전체 내용을 전개함')
    await expect(narrative.getByRole('heading', { name: subtypeLabel + ' *', exact: true })).toBeVisible()
    await expect(narrative.locator('.type-choice strong')).toHaveText(['Delayed-Point Narrative', 'Question-Driven Argument', 'Claim-Driven Argument'])
    await expect(narrative.locator('.type-choice small')).toHaveText([
      '경험이나 상황을 먼저 서술하고 핵심 의미를 단락 후반이나 다음 단락에서 뒤늦게 설명함',
      '하나의 학문적 질문을 중심으로 경험을 배치하고, 질문의 형성과 발전을 통해 지원 동기와 학업 계획을 설명함',
      '특정 주장이나 판단을 먼저 제시하고, 과거 경험과 학업 계획을 해당 주장을 입증하는 근거로 배치함',
    ])
    await page.locator('#student-name').fill('New Argument Review')
    for (const row of await form.locator('.score-row').all()) await row.getByRole('button', { name: '1', exact: true }).click()
    await page.getByRole('button', { name: 'Save Review', exact: true }).click()
    await expect(page.getByRole('alert')).toContainText('Type 4')
    await narrative.getByRole('checkbox', { name: /^Delayed-Point Narrative/ }).check()
    await narrative.getByRole('checkbox', { name: /^Claim-Driven Argument/ }).check()
    await expect(narrative.getByRole('checkbox', { checked: true })).toHaveCount(2)
    expect(await narrative.locator('.type-choice').evaluateAll(elements => elements.every(element =>
      element.scrollWidth <= element.clientWidth && element.scrollHeight <= element.clientHeight,
    ))).toBe(true)
    expect(await narrative.locator('strong').first().evaluate(element => Number.parseFloat(getComputedStyle(element).fontSize))).toBeGreaterThanOrEqual(14)
    await form.locator('.type-choice').filter({ hasText: 'Type 6 — Genre Mismatch' }).click()
    for (const checkbox of await genre.getByRole('checkbox').all()) await checkbox.check()
    await expect(genre.getByRole('checkbox', { checked: true })).toHaveCount(2)
    await genre.scrollIntoViewIfNeeded()
    await expect(page.getByRole('button', { name: 'Save Review', exact: true })).toBeInViewport()
    if (process.env.NARRATIVE_QA_DIR) await page.screenshot({ path: `${process.env.NARRATIVE_QA_DIR}/narrative-subtypes-${width}.png` })
    await page.getByRole('button', { name: 'Save Review', exact: true }).click()
    await expect(page.locator('.form-footer').getByRole('status')).toHaveText('Review saved.')
    await page.evaluate(() => {
      const key = 'qa:sop-reviews'
      const backup = JSON.parse(localStorage.getItem(key)!)
      const original = backup.records[0]
      const legacy = { ...original, id: 'legacy-narrative', studentName: 'Legacy Narrative', problemTypes: ['type4'], genreMismatchSubtypes: [] }
      delete legacy.narrativeSubtypes
      const oldQuestion = { ...legacy, id: 'legacy-question', studentName: 'Legacy Question', narrativeSubtypes: ['questionDrivenNarrative'] }
      backup.records.push(legacy, oldQuestion, { ...original, id: 'other-type', studentName: 'Other Type', problemTypes: ['type3'], genreMismatchSubtypes: [], narrativeSubtypes: [] })
      localStorage.setItem(key, JSON.stringify(backup))
    })
    await page.reload()
    await expect(page.locator('.storage-alert')).toHaveCount(0)
    await expect(page.getByRole('row', { name: /Legacy Question/ }).locator('.type-cell')).toHaveAttribute('title', type4Name)
    await page.getByRole('button', { name: 'Legacy Question', exact: true }).click()
    const oldQuestion = narrative.getByRole('checkbox', { name: /^Question-Driven Argument/ })
    await expect(oldQuestion).toBeChecked()
    await expect(oldQuestion).toBeDisabled()
    await expect(narrative.getByRole('checkbox', { checked: true })).toHaveCount(1)
    await page.getByRole('button', { name: 'Legacy Narrative', exact: true }).click()
    await expect(narrative.getByRole('checkbox', { checked: true })).toHaveCount(0)
    await expect(narrative).toContainText('Not specified')
    await expect(narrative.getByRole('checkbox').first()).toBeDisabled()
    await page.getByRole('button', { name: 'Back to input', exact: true }).click()
    const recentType = page.locator('.recent-toolbar').getByRole('combobox', { name: 'Problem Type', exact: true })
    await expectType4FilterToFit(recentType)
    await recentType.selectOption('')
    await showStatistics(page, 'Problem patterns')
    const statistics = page.getByRole('region', { name: 'Statistics', exact: true })
    const bars = statistics.getByRole('region', { name: subtypeLabel + 's', exact: true })
    await expect(bars).toContainText('3 Type 4 reviews')
    const distribution = statistics.locator('.analysis-card').filter({ hasText: 'Problem Type Distribution' })
    const type4Distribution = distribution.locator('.progress-row').filter({ hasText: type4Name })
    await expect(type4Distribution.locator('strong')).toHaveText('3')
    expect(await type4Distribution.locator('span').evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true)
    await expect(distribution.locator('.progress-row').filter({ hasText: 'Type 6 — Genre Mismatch' }).locator('strong')).toHaveText('1')
    await expect(bars.getByRole('progressbar', { name: 'Delayed-Point Narrative', exact: true })).toHaveAttribute('aria-valuenow', '1')
    await expect(bars.getByRole('progressbar', { name: 'Question-Driven Argument', exact: true })).toHaveAttribute('aria-valuenow', '1')
    await expect(bars.getByRole('progressbar', { name: 'Claim-Driven Argument', exact: true })).toHaveAttribute('aria-valuenow', '1')
    await expect(bars.getByRole('progressbar', { name: 'Not specified (Type 4)', exact: true })).toHaveAttribute('aria-valuenow', '1')
    if (process.env.NARRATIVE_QA_DIR) {
      await bars.scrollIntoViewIfNeeded()
      await page.screenshot({ path: `${process.env.NARRATIVE_QA_DIR}/narrative-statistics-${width}.png` })
    }
    await statistics.getByRole('button', { name: /^Filters/ }).click()
    const filter = statistics.getByRole('combobox', { name: subtypeLabel, exact: true })
    await filter.selectOption({ label: 'Question-Driven Argument' })
    await expect(bars).toContainText('1 Type 4 reviews')
    await expect(bars.getByRole('progressbar', { name: 'Question-Driven Argument', exact: true })).toHaveAttribute('aria-valuenow', '1')
    await filter.selectOption({ label: 'Claim-Driven Argument' })
    await expect(bars.getByRole('progressbar', { name: 'Claim-Driven Argument', exact: true })).toHaveAttribute('aria-valuenow', '1')
    await expect(bars.getByRole('progressbar', { name: 'Question-Driven Argument', exact: true })).toHaveAttribute('aria-valuenow', '0')
    await filter.selectOption('__missing')
    await expect(bars.getByRole('progressbar', { name: 'Not specified (Type 4)', exact: true })).toHaveAttribute('aria-valuenow', '1')
    await statistics.getByRole('button', { name: 'Clear all', exact: true }).click()
    await expectType4FilterToFit(statistics.getByRole('combobox', { name: 'Problem Type', exact: true }))
    await statistics.getByRole('button', { name: 'Clear all', exact: true }).click()
    await page.getByRole('button', { name: 'Pattern Explorer', exact: true }).click()
    const explorer = page.getByRole('region', { name: 'Pattern Explorer', exact: true })
    await expectType4FilterToFit(explorer.getByRole('combobox', { name: 'Explorer Problem Type', exact: true }))
    const explorerFilter = explorer.getByRole('combobox', { name: 'Explorer ' + subtypeLabel, exact: true })
    await explorerFilter.selectOption({ label: 'Question-Driven Argument' })
    await expect(explorer.locator('.student-link')).toHaveText(['Legacy Question'])
    await explorerFilter.selectOption({ label: 'Claim-Driven Argument' })
    await expect(explorer.locator('.student-link')).toHaveText(['New Argument Review'])
    await explorerFilter.selectOption('__missing')
    await expect(explorer.locator('.student-link')).toHaveText(['Legacy Narrative'])
    await explorer.getByRole('button', { name: 'Clear', exact: true }).click()
    await expect(explorer.locator('.student-link')).toHaveCount(4)
    await page.getByRole('button', { name: 'Review Overview', exact: true }).click()
    await page.getByRole('button', { name: 'New Argument Review', exact: true }).click()
    await expect(narrative.getByRole('checkbox', { name: /^Claim-Driven Argument/ })).toBeChecked()
    await editSelectedReview(page)
    await expect(narrative.getByRole('checkbox', { checked: true })).toHaveCount(2)
    await expect(genre.getByRole('checkbox', { checked: true })).toHaveCount(2)
    await type4.click()
    await expect(narrative).toHaveCount(0)
    await expect(genre.getByRole('checkbox', { checked: true })).toHaveCount(2)
    await page.getByRole('button', { name: 'Update Review', exact: true }).click()
    await expect(page.locator('.form-footer').getByRole('status')).toHaveText('Review updated.')
    await page.reload()
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('qa:sop-reviews')!).records)
    const current = saved.find((record: { studentName: string }) => record.studentName === 'New Argument Review')
    expect(current.narrativeSubtypes).toEqual([])
    expect(current.genreMismatchSubtypes).toEqual(['researchProposal', 'promptResponse'])
    const old = saved.find((record: { id: string }) => record.id === 'legacy-narrative')
    expect(old.problemTypes).toEqual(['type4'])
    expect(old).not.toHaveProperty('narrativeSubtypes')
    expect(saved.find((record: { id: string }) => record.id === 'legacy-question').narrativeSubtypes).toEqual(['questionDrivenNarrative'])
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await expect(page.locator('vite-error-overlay')).toHaveCount(0)
    expect(errors).toEqual([])
  })
}
