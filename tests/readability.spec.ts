import { showStatistics } from './ui'
import { expect, test } from './workspaceFixture'

for (const width of [1280, 2048]) {
  test(`readable typography fits a ${width}px desktop viewport`, async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    page.on('console', message => {
      if (message.type() === 'error') errors.push(message.text())
    })
    const screenshotDir = process.env.LAYOUT_QA_DIR
    await page.setViewportSize({ width, height: width === 1280 ? 900 : 1152 })
    await page.goto('./')
    await expect(page).toHaveTitle('SOP Workspace')

    const recent = page.getByRole('region', { name: 'Recent Reviews' })
    const save = page.getByRole('button', { name: 'Save Review', exact: true })
    await expect(recent.getByRole('heading')).toBeInViewport()
    await expect(page.getByRole('heading', { name: 'Review Statistics' })).toBeHidden()
    await expect(save).toBeInViewport()
    const workspace = await page.locator('.workspace').boundingBox()
    await page.locator('#student-name').fill('QA layout')
    for (const row of await page.locator('.score-row').all()) {
      await row.getByRole('button', { name: '1', exact: true }).click()
    }
    await page.getByRole('checkbox', { name: 'Move Content' }).check()
    await save.click()
    await expect(page.locator('.form-footer').getByRole('status')).toHaveText('Review saved.')
    await expect(save.locator('.review-save-notice')).toBeInViewport()
    expect(await page.locator('.workspace').boundingBox()).toEqual(workspace)
    expect(await save.evaluate(element => element.scrollWidth <= element.clientWidth && element.scrollHeight <= element.clientHeight)).toBe(true)
    await expect(recent.getByRole('button', { name: 'QA layout', exact: true })).toBeInViewport()
    if (screenshotDir) await page.screenshot({ path: `${screenshotDir}/review-overview-${width}.png` })

    for (const selector of [
      '.field-block > label',
      '.field-block > input',
      '.field-block > select',
      '.segmented button',
      '.score-row label',
      '.check-row',
      '.revision-table th',
    ]) {
      const fontSize = await page.locator(selector).first().evaluate(
        (element) => Number.parseFloat(getComputedStyle(element).fontSize),
      )
      expect(fontSize, `${selector} should be readable at ${width}px`).toBeGreaterThanOrEqual(14)
    }

    await expect(page.getByRole('button', { name: 'Save Review' })).toBeInViewport()
    const type7 = page.locator('.type-choice').filter({ hasText: 'Type 7 · Weak English Writing' })
    expect(await type7.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true)
    expect(await type7.locator('strong').evaluate(element => Number.parseFloat(getComputedStyle(element).fontSize))).toBeGreaterThanOrEqual(14)
    const type8 = page.locator('.type-choice').filter({ hasText: 'Type 8 — Abstract / No Concrete Evidence' })
    expect(await type8.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true)
    expect(await type8.locator('strong').evaluate(element => Number.parseFloat(getComputedStyle(element).fontSize))).toBeGreaterThanOrEqual(14)
    await page.locator('.type-choice').filter({ hasText: 'Type 6 — Genre Mismatch' }).click()
    const subtypes = page.getByRole('group', { name: 'Type 6 subtypes' })
    expect(await subtypes.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true)
    expect(await subtypes.locator('.type-choice strong').first().evaluate(element => Number.parseFloat(getComputedStyle(element).fontSize))).toBeGreaterThanOrEqual(14)
    for (const id of ['#career-stage', '#sector']) {
      expect(await page.locator(id).evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true)
      expect(await page.locator(id).evaluate(element => Number.parseFloat(getComputedStyle(element).fontSize))).toBeGreaterThanOrEqual(14)
    }
    await page.locator('.filter-button:visible').click()
    const careerFilter = page.locator('.filters-panel').getByRole('combobox', { name: 'Career Stage', exact: true })
    await careerFilter.selectOption('Student / Fresh Graduate')
    expect(await careerFilter.evaluate(element => {
      const select = element as HTMLSelectElement
      const context = document.createElement('canvas').getContext('2d')!
      context.font = getComputedStyle(select).font
      return select.clientWidth >= context.measureText(select.selectedOptions[0].text).width + 40
    })).toBe(true)
    await page.locator('.filter-button:visible').click()
    expect(await page.locator('.revision-table-wrap').evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true)
    await page.locator('#student-name').fill('Next review')
    await expect(save.locator('.review-save-notice')).toHaveCount(0)
    await showStatistics(page, 'Problem patterns')
    await page.locator('.filter-button:visible').click()
    await page.getByRole('button', { name: 'Clear all' }).click()
    await page.locator('.filter-button:visible').click()
    await expect(page.getByRole('heading', { name: 'Review Statistics' })).toBeInViewport()
    await expect(page.getByText('Frequent Rework', { exact: true })).toBeVisible()
    const kpiLabels = page.locator('.kpi-label')
    await expect(kpiLabels).toHaveCount(6)
    for (const label of await kpiLabels.all()) {
      expect(await label.evaluate(element => Number.parseFloat(getComputedStyle(element).fontSize))).toBeGreaterThanOrEqual(14)
      expect(await label.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true)
    }
    const statsFontSize = await page.locator('.revision-stats-table td').first().evaluate(element => Number.parseFloat(getComputedStyle(element).fontSize))
    expect(statsFontSize).toBeGreaterThanOrEqual(14)
    expect(await page.locator('.revision-stats-wrap').evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true)
    const pageWidth = await page.evaluate(() => document.documentElement.scrollWidth)
    expect(pageWidth).toBeLessThanOrEqual(width)
    await expect(page.locator('vite-error-overlay')).toHaveCount(0)
    expect(errors).toEqual([])
    if (screenshotDir) await page.screenshot({ path: `${screenshotDir}/statistics-${width}.png` })
  })
}
