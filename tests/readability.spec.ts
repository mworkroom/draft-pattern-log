import { showStatistics } from './ui'
import { expect, test } from './workspaceFixture'

for (const width of [1280, 2048]) {
  test(`readable typography fits a ${width}px desktop viewport`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 1280 ? 900 : 1000 })
    await page.goto('./')

    for (const selector of [
      '.field-block > label',
      '.field-block > input',
      '.field-block > select',
      '.segmented button',
      '.score-row label',
      '.check-row',
      '.kpi-label',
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
    await showStatistics(page, 'Problem patterns')
    const statsFontSize = await page.locator('.revision-stats-table td').first().evaluate(element => Number.parseFloat(getComputedStyle(element).fontSize))
    expect(statsFontSize).toBeGreaterThanOrEqual(14)
    expect(await page.locator('.revision-stats-wrap').evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true)
    const pageWidth = await page.evaluate(() => document.documentElement.scrollWidth)
    expect(pageWidth).toBeLessThanOrEqual(width)
  })
}
