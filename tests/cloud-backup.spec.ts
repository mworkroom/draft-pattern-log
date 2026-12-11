import { expect, test } from './workspaceFixture'

test('offline review retains input until explicit retry and exports from settings', async ({ page, cloud }) => {
  await page.goto('./')
  await page.locator('#student-name').fill('Retry example')
  for (const row of await page.locator('.score-row').all()) await row.getByRole('button', { name: '1' }).click()
  cloud.offline = true
  await page.getByRole('button', { name: 'Save Review' }).click()
  await expect(page.getByRole('alert')).toBeVisible()
  await expect(page.locator('#student-name')).toHaveValue('Retry example')
  cloud.offline = false
  await page.getByRole('button', { name: 'Save Review' }).click()
  await expect(page.getByRole('button', { name: 'Retry example', exact: true })).toBeVisible()
  await page.getByRole('button', { name: '설정', exact: true }).click()
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: '리뷰 JSON 내보내기' }).click()
  expect((await download).suggestedFilename()).toMatch(/^sop-reviews-/)
})
test('signed out visitors cannot access editor, and logging out clears the tab draft', async ({ page }) => {
  await page.goto('./')
  await page.getByRole('button', { name: 'Comment Builder', exact: true }).click()
  await page
    .getByRole('region', { name: 'Problems', exact: true })
    .getByRole('button', { name: '블록 추가' })
    .click()
  await page.getByRole('button', { name: '직접 작성' }).click()
  await page.getByLabel('Problems 본문').fill('Private draft example')
  await page.getByRole('button', { name: '설정', exact: true }).click()
  await page.getByRole('button', { name: '로그아웃', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Google로 연결' })).toBeVisible()
  expect(
    await page.evaluate(() => Object.keys(sessionStorage).filter((k) => k.startsWith('sop-workspace:comment:'))),
  ).toEqual([])
  await expect(page.getByText('Private draft example')).toHaveCount(0)
})
