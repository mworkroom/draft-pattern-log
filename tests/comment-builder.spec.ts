import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { expect, test } from './workspaceFixture'

for (const width of [1280, 2048])
  test('comment library, composition and Word clipboard at ' + width + 'px', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    await page.setViewportSize({ width, height: width === 2048 ? 1152 : 900 })
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text())
    })
    await page.goto('./')
    await expect(page).toHaveTitle('SOP Workspace')
    await page.locator('#student-name').fill('Draft remains')
    await page.getByRole('button', { name: 'Comment Builder', exact: true }).click()
    const editor = page.getByRole('region', { name: 'Comment editor' })
    const toManager = () => page.getByRole('button', { name: 'Template Manager', exact: true }).click()
    const toEditor = () => page.getByRole('button', { name: '코멘트 작성', exact: true }).click()
    await toManager()
    await page.getByRole('button', { name: '새 템플릿', exact: true }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('제목', { exact: true }).fill('QA 문구')
    await dialog.getByRole('combobox', { name: '카테고리', exact: true }).selectOption('academic-plan')
    await dialog.getByLabel('본문', { exact: true }).fill('첫 번째 확인 문단입니다.')
    await dialog.getByLabel('카드 미리보기').fill('고를 때 보이는 미리보기')
    await dialog.getByLabel('출력용 소제목').fill('검토할 항목')
    await dialog.getByRole('button', { name: '템플릿 저장' }).click()
    await expect(dialog).toHaveCount(0)
    await toEditor()
    const problems = editor.getByRole('region', { name: 'Problems', exact: true })
    await problems.getByRole('button', { name: '블록 추가' }).click()
    await expect(dialog.getByText('고를 때 보이는 미리보기')).toBeVisible()
    await dialog.getByRole('button', { name: /QA 문구 고를 때/ }).click()
    const first = problems.locator('article').first()
    await first.getByRole('textbox').fill('수정한 첫 문단입니다.')
    await first.getByRole('button', { name: '원본 업데이트' }).click()
    await expect(dialog).toContainText('첫 번째 확인 문단입니다.')
    await dialog.getByRole('button', { name: '원본에 반영' }).click()
    await expect(dialog).toHaveCount(0)
    page.once('dialog', prompt => prompt.accept())
    await first.getByRole('button', {name:'원래 문구로 복원'}).click()
    await expect(first.getByRole('textbox')).toHaveValue('첫 번째 확인 문단입니다.')
    await first.getByRole('textbox').fill('수정한 첫 문단입니다.')
    for (const value of ['두 번째 문단입니다.', '세 번째 문단입니다.']) {
      await problems.getByRole('button', { name: '블록 추가' }).click()
      await dialog.getByRole('button', { name: '직접 작성' }).click()
      await problems.getByLabel('Problems 본문').last().fill(value)
    }
    await problems.locator('article').last().getByRole('button', { name: '위로' }).click()
    await expect(problems.getByLabel('Problems 본문').nth(1)).toHaveValue('세 번째 문단입니다.')
    await toManager()
    await page.getByRole('button', { name: '버전 이력' }).click()
    await expect(dialog).toContainText('첫 번째 확인 문단입니다.')
    await dialog.getByRole('button', { name: '이 버전 복원' }).click()
    await expect(dialog).toHaveCount(0)
    await expect(page.locator('.ws-detail>.ws-pre')).toHaveText('첫 번째 확인 문단입니다.')
    const downloadPromise = page.waitForEvent('download')
    await page.getByRole('button', { name: 'JSON 내보내기' }).click()
    const download = await downloadPromise
    const exported = await readFile((await download.path())!)
    const library = JSON.parse(exported.toString())
    expect(library.templates).toHaveLength(1)
    expect(library.versions).toHaveLength(2)
    await page
      .locator('.ws-page input[type=file]')
      .setInputFiles({ name: 'library.json', mimeType: 'application/json', buffer: exported })
    await expect(dialog).toContainText(/신규 0 · 동일 \d+ · 충돌 0/)
    await dialog.getByRole('button', { name: '가져오기 적용' }).click()
    await expect(dialog).toHaveCount(0)
    if (process.env.WORKSPACE_QA_DIR)
      await page.screenshot({ path: join(process.env.WORKSPACE_QA_DIR, 'library-' + width + '.png') })
    await toEditor()
    await expect(first.getByLabel('Problems 본문')).toHaveValue('수정한 첫 문단입니다.')
    await page.getByRole('button', { name: 'Score Tracker', exact: true }).click()
    await expect(page.locator('#student-name')).toHaveValue('Draft remains')
    await page.reload()
    await page.getByRole('button', { name: 'Comment Builder', exact: true }).click()
    await expect(problems.getByLabel('Problems 본문').nth(1)).toHaveValue('세 번째 문단입니다.')
    for (const [part, value] of [
      ['Opening · 칭찬', '테스트용 시작입니다.'],
      ['Opening · 다만', '이어서 확인합니다.'],
      ['SOP Structure', '목록을 확인합니다.\n1. 하나\n2. 둘\n3. 셋\n4. 넷\n5. 다섯'],
    ]) {
      const section = editor.getByRole('region', { name: part, exact: true })
      await section.getByRole('button', { name: '문구 선택' }).click()
      await dialog.getByRole('button', { name: '직접 작성' }).click()
      await section.getByRole('textbox').fill(value)
    }
    await problems.getByRole('checkbox').check()
    await problems.getByLabel('출력용 소제목').first().fill('검토할 항목')
    await page.getByRole('button', { name: 'Copy All' }).click()
    await expect(editor.getByRole('status')).toHaveText('Word 서식으로 복사했습니다.')
    const data = await page.evaluate(async () => {
      const [item] = await navigator.clipboard.read()
      return {
        html: await (await item.getType('text/html')).text(),
        text: await (await item.getType('text/plain')).text(),
      }
    })
    expect(data.text).toContain('테스트용 시작입니다. 이어서 확인합니다.')
    expect(data.text).toContain('5. 다섯')
    expect(data.text.replaceAll('\r\n', '\n')).toContain(
      '검토할 항목\n\n수정한 첫 문단입니다.\n\n세 번째 문단입니다.\n\n두 번째 문단입니다.',
    )
    expect(data.text).not.toContain('QA 문구')
    expect(data.html).toContain('1.27cm')
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await expect(page.locator('vite-error-overlay')).toHaveCount(0)
    expect(errors).toEqual([])
    if (process.env.WORKSPACE_QA_DIR) {
      await page.screenshot({ path: join(process.env.WORKSPACE_QA_DIR, 'editor-' + width + '.png') })
      if (width === 2048)
        await writeFile(join(process.env.WORKSPACE_QA_DIR, 'word-clipboard.json'), JSON.stringify(data), 'utf8')
    }
  })
