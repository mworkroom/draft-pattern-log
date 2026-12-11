import { expect, test } from './workspaceFixture'
import { blankDraft, STRUCTURE_KEYS, toRecord, type ReviewDraft } from '../src/model'

const sample = (id: string, studentName: string) => ({
  ...toRecord({
    ...blankDraft(),
    studentName,
    structure: Object.fromEntries(STRUCTURE_KEYS.map((k) => [k, 1])) as ReviewDraft['structure'],
  }),
  id,
})
const backup = (records: unknown[]) => ({ schemaVersion: 1, exportedAt: new Date().toISOString(), records })
test('migration compares browser, JSON and the old cloud head before uploading selected reviews', async ({
  page,
  cloud,
}) => {
  cloud.migrated = false
  const local = sample('r1', 'Browser version'),
    other = sample('r1', 'Changed version'),
    extra = sample('r2', 'Cloud only')
  await page.addInitScript(
    (value) => localStorage.setItem('sop-score-tracker:records:v1', value),
    JSON.stringify(backup([local])),
  )
  await page.route('**/rest/v1/draft_pattern_backup_heads*', (route) =>
    route.fulfill({
      json: [{ snapshot: { id: 'old-head', created_at: new Date().toISOString(), backup: backup([extra]) } }],
    }),
  )
  await page.goto('./')
  const transfer = page.getByRole('region', { name: '리뷰 이전' })
  await transfer
    .locator('input[type=file]')
    .setInputFiles({
      name: 'folder.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(backup([other]))),
    })
  const choice = transfer.getByLabel('Browser version 이전 선택')
  await expect(choice).toHaveValue('현재 브라우저')
  await choice.selectOption('JSON · folder.json')
  await expect(transfer.getByLabel('Cloud only 이전 선택')).toHaveValue('')
  await transfer.getByLabel('Cloud only 이전 선택').selectOption('기존 클라우드')
  const downloaded = page.waitForEvent('download')
  await transfer.getByRole('button', { name: /이전 완료 및 시작/ }).click()
  expect((await downloaded).suggestedFilename()).toContain('before-transfer')
  await expect(page.getByRole('button', { name: 'Changed version', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Cloud only', exact: true })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('region', { name: 'Review editor' })).toBeVisible()
  expect(
    await page.evaluate(
      () => JSON.parse(localStorage.getItem('sop-score-tracker:records:v1')!).records[0].studentName,
    ),
  ).toBe('Browser version')
})
test('an unreadable browser backup allows recovery from a valid JSON without overwriting the damaged source', async ({
  page,
  cloud,
}) => {
  cloud.migrated = false
  await page.addInitScript(() => localStorage.setItem('sop-score-tracker:records:v1', 'damaged'))
  await page.goto('./')
  await expect(page.getByText(/브라우저 기록을 해석할 수 없습니다/)).toBeVisible()
  await page
    .locator('input[type=file]')
    .setInputFiles({
      name: 'safe.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(backup([sample('good', 'Recovered')]))),
    })
  await page.getByLabel('Recovered 이전 선택').selectOption('JSON · safe.json')
  await page.getByRole('button', { name: /이전 완료 및 시작/ }).click()
  await expect(page.getByRole('button', { name: 'Recovered', exact: true })).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem('sop-score-tracker:records:v1'))).toBe('damaged')
})
