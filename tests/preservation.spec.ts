import { readFile } from 'node:fs/promises'
import { blankDraft, ORIGINAL_TEXT_PRESERVATION_HELP, STRUCTURE_KEYS, toRecord, type ReviewRecordV1 } from '../src/model'
import { editSelectedReview, showStatistics } from './ui'
import { expect, test } from './workspaceFixture'

function sample(studentName: string, timeSpent: ReviewRecordV1['timeSpent'], originalTextPreservation: ReviewRecordV1['originalTextPreservation'], score: 0 | 1 | 2, draftLanguage: ReviewRecordV1['draftLanguage'] = 'English') {
  return toRecord({
    ...blankDraft('2026-12-18'), studentName, timeSpent, originalTextPreservation, draftLanguage,
    structure: Object.fromEntries(STRUCTURE_KEYS.map(key => [key, score])) as ReviewRecordV1['structure'],
  })
}

for (const width of [1280, 2048]) {
  test(`preservation saves, restores and compares filtered reviews at ${width}px`, async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
    await page.setViewportSize({ width, height: width === 1280 ? 900 : 1152 })
    await page.goto('./')
    const form = page.getByRole('region', { name: 'Review editor' })
    const control = form.getByRole('group', { name: 'Original Text Preservation' })
    await expect(control.getByRole('button')).toHaveText(['High', 'Partial', 'Minimal'])
    await expect(control.getByRole('button', { name: 'Partial' })).toHaveAttribute('aria-pressed', 'true')
    for (const [label, help] of Object.entries(ORIGINAL_TEXT_PRESERVATION_HELP)) {
      await expect(control.getByRole('button', { name: label, exact: false })).toHaveAttribute('title', help)
    }
    const { originalTextPreservation: _legacy, ...legacy } = sample('Legacy edit', '45m', null, 0)
    const { originalTextPreservation: _untouched, ...untouched } = sample('Legacy untouched', '120m+', null, 2, 'Korean')
    const records = [legacy, untouched, sample('High short', '60m', 'high', 1), sample('High long', '120m+', 'high', 2), sample('Partial Korean', '30m', 'partial', 0, 'Korean')]
    await page.evaluate(records => localStorage.setItem('qa:sop-reviews', JSON.stringify({ schemaVersion: 1, exportedAt: new Date().toISOString(), records })), records)
    await page.reload()

    await form.locator('#student-name').fill('New partial')
    for (const row of await form.locator('.score-row').all()) await row.getByRole('button', { name: '1', exact: true }).click()
    await control.scrollIntoViewIfNeeded()
    expect(await control.evaluate(el => el.scrollWidth <= el.clientWidth && Array.from(el.querySelectorAll('button')).every(button => Number.parseFloat(getComputedStyle(button).fontSize) >= 14))).toBe(true)
    const save = page.getByRole('button', { name: 'Save Review', exact: true })
    await expect(save).toBeInViewport()
    if (process.env.LAYOUT_QA_DIR) await page.screenshot({ path: `${process.env.LAYOUT_QA_DIR}/preservation-form-${width}.png` })
    await save.click()
    await expect(form.getByRole('status')).toHaveText('Review saved.')
    await page.getByRole('button', { name: 'Legacy edit', exact: true }).click()
    await editSelectedReview(page)
    await expect(form.locator('.original-preservation-field').getByText('Not specified', { exact: true })).toBeVisible()
    await expect(control.locator('[aria-pressed=true]')).toHaveCount(0)
    await form.locator('#short-notes').fill('Unrelated update')
    await page.getByRole('button', { name: 'Update Review' }).click()
    await expect(form.getByRole('status')).toHaveText('Review updated.')
    const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem('qa:sop-reviews')!).records)
    expect((await stored()).find((r: ReviewRecordV1) => r.id === legacy.id).originalTextPreservation).toBeNull()
    expect((await stored()).find((r: ReviewRecordV1) => r.id === untouched.id)).not.toHaveProperty('originalTextPreservation')
    expect((await stored()).find((r: ReviewRecordV1) => r.studentName === 'New partial').originalTextPreservation).toBe('partial')

    await page.getByRole('button', { name: 'Legacy edit', exact: true }).click()
    await editSelectedReview(page)
    await control.getByRole('button', { name: 'Minimal' }).click()
    await page.getByRole('button', { name: 'Update Review' }).click()
    await expect(form.getByRole('status')).toHaveText('Review updated.')
    await page.reload()
    await page.getByRole('button', { name: 'Legacy edit', exact: true }).click()
    await expect(control.getByRole('button', { name: 'Minimal' })).toHaveAttribute('aria-pressed', 'true')

    await showStatistics(page, 'Original Text Preservation')
    const table = page.getByRole('table', { name: 'Original Text Preservation analysis' })
    const row = (level: string) => table.getByRole('row', { name: new RegExp(`^${level}`) }).getByRole('cell')
    const total = page.locator('.kpi-card').filter({ hasText: 'Total Reviews' }).locator('strong')
    await expect(total).toHaveText('6')
    await expect(table.locator('tbody th')).toHaveText(['High', 'Partial', 'Minimal'])
    await expect(row('High')).toHaveText(['2', '60m–120m+', '12', '50%', '50%'])
    await expect(row('Partial')).toHaveText(['2', '30m–60m', '4', '100%', '0%'])
    await expect(row('Minimal')).toHaveText(['1', '45m', '0', '100%', '0%'])
    expect(await table.evaluate(el => Number.parseFloat(getComputedStyle(el.querySelector('td')!).fontSize) >= 14 && el.scrollWidth <= el.parentElement!.clientWidth)).toBe(true)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    if (process.env.LAYOUT_QA_DIR) await page.screenshot({ path: `${process.env.LAYOUT_QA_DIR}/preservation-stats-${width}.png` })
    await page.locator('.filter-button:visible').click()
    await page.getByRole('combobox', { name: 'Language', exact: true }).selectOption('Korean')
    await expect(total).toHaveText('2')
    await expect(row('High')).toHaveText(['0', '—', '—', '—', '—'])
    await expect(row('Partial')).toHaveText(['1', '30m', '0', '100%', '0%'])
    await expect(row('Minimal')).toHaveText(['0', '—', '—', '—', '—'])
    await page.getByRole('button', { name: 'Clear all' }).click()

    await page.getByRole('button', { name: '설정', exact: true }).click()
    const jsonDownload = page.waitForEvent('download')
    await page.getByRole('button', { name: '리뷰 JSON 내보내기' }).click()
    const backup = JSON.parse(await readFile((await (await jsonDownload).path())!, 'utf8'))
    expect(backup.records.find((r: ReviewRecordV1) => r.id === untouched.id).originalTextPreservation).toBeNull()
    backup.records.find((r: ReviewRecordV1) => r.id === untouched.id).notes = 'Restored note'
    await page.getByRole('button', { name: '리뷰 JSON 및 이전 백업 가져오기' }).click()
    const transfer = page.getByRole('region', { name: '리뷰 이전' })
    await transfer.locator('input[type=file]').setInputFiles({ name: 'preservation.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(backup)) })
    await transfer.getByLabel('Legacy untouched 이전 선택').selectOption('JSON · preservation.json')
    await transfer.getByRole('button', { name: /선택한 리뷰 적용/ }).click()
    await expect(transfer).toHaveCount(0)
    expect((await stored()).find((r: ReviewRecordV1) => r.id === untouched.id)).toMatchObject({ originalTextPreservation: null, notes: 'Restored note' })
    const csvDownload = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Export CSV' }).click()
    const csv = await readFile((await (await csvDownload).path())!, 'utf8')
    expect(csv).toContain('"original_text_preservation"')
    await expect(page.locator('vite-error-overlay')).toHaveCount(0)
    expect(errors).toEqual([])
  })
}
