import { test as base, expect } from '@playwright/test'
import { isDeepStrictEqual } from 'node:util'
export { expect }
const user = {
  id: '00000000-0000-0000-0000-000000000001',
  email: 'workspace@example.test',
  aud: 'authenticated',
  app_metadata: { provider: 'google' },
  user_metadata: {},
  created_at: '2026-12-11T00:00:00Z',
}
export const test = base.extend<{
  cloud: { offline: boolean; migrated: boolean; loggedIn: boolean }
  signedIn: void
}>({
  cloud: async ({ page }, use) => {
    const state = { offline: false, migrated: true, loggedIn: true }
    await page.addInitScript((user) => {
      if (sessionStorage.getItem('qa:signed-out')) return
      const encode = (v: unknown) =>
        btoa(JSON.stringify(v)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
      const exp = Math.floor(Date.now() / 1000) + 3600
      const token =
        encode({ alg: 'HS256', typ: 'JWT' }) + '.' + encode({ sub: user.id, exp, role: 'authenticated' }) + '.test'
      localStorage.setItem(
        'draft-pattern-log:auth:v1',
        JSON.stringify({
          access_token: token,
          refresh_token: 'mock',
          token_type: 'bearer',
          expires_in: 3600,
          expires_at: exp,
          user,
        }),
      )
    }, user)
    const tables = new Map<string, Map<string, any>>()
    await page.route('**/auth/v1/**', async (route) => {
      if (route.request().url().includes('/logout')) {
        await page.evaluate(() => sessionStorage.setItem('qa:signed-out', '1'))
        state.loggedIn = false
      }
      await route.fulfill({ json: user })
    })
    await page.route('**/rest/v1/**', async (route) => {
      if (state.offline) {
        await route.fulfill({ status: 503, json: { message: 'QA offline' } })
        return
      }
      const req = route.request(),
        url = new URL(req.url()),
        path = url.pathname.split('/').at(-1)!
      // Older review scenarios edit this test-only store to inject legacy record shapes.
      const reviews = await page.evaluate(
        () => JSON.parse(localStorage.getItem('qa:sop-reviews') || '{"records":[]}').records,
      )
      tables.set('sop_reviews', new Map(reviews.map((r: { id: string }) => [r.id, r])))
      if (!tables.has('sop_preferences'))
        tables.set(
          'sop_preferences',
          new Map(state.migrated ? [['reviews-migrated', { id: 'reviews-migrated' }]] : []),
        )
      const table = (name: string) => {
        if (!tables.has(name)) tables.set(name, new Map())
        return tables.get(name)!
      }
      if (path === 'sop_export_library') {
        const values = (name: string) => [...table(name).values()]
        await route.fulfill({
          json: {
            format: 'sop-template-library',
            schemaVersion: 1,
            categories: values('sop_categories'),
            templates: values('sop_templates'),
            versions: values('sop_versions'),
            closing: table('sop_preferences').get('closing')?.template ?? '',
            structureDefault: table('sop_preferences').get('structure')?.template ?? '',
            problemPresets: values('sop_preferences').filter(value => value.id.startsWith('problem-preset:')),
          },
        })
        return
      }
      if (path === 'sop_apply_changes') {
        const body = req.postDataJSON(),
          edits = body.changes as { table: string; id: string; before: any; after: any }[]
        for (const edit of edits.filter((e) => e.table === 'sop_reviews')) {
          const prior = table(edit.table).get(edit.id) ?? null
          if (!isDeepStrictEqual(prior, edit.after) && !isDeepStrictEqual(prior, edit.before)) {
            await route.fulfill({ status: 409, json: { message: 'SOP_CONFLICT' } })
            return
          }
        }
        for (const edit of edits) {
          if (edit.after) table(edit.table).set(edit.id, edit.after)
          else table(edit.table).delete(edit.id)
        }
        if (edits.some((e) => e.table === 'sop_reviews'))
          await page.evaluate(
            (records) =>
              localStorage.setItem(
                'qa:sop-reviews',
                JSON.stringify({ schemaVersion: 1, exportedAt: new Date().toISOString(), records }),
              ),
            [...table('sop_reviews').values()],
          )
        await route.fulfill({ status: 204 })
        return
      }
      if (path === 'draft_pattern_backup_heads' || path === 'draft_pattern_backup_snapshots') {
        await route.fulfill({ json: [] })
        return
      }
      const offset = Number(url.searchParams.get('offset') ?? 0),
        limit = Number(url.searchParams.get('limit') ?? 500)
      const templateId = url.searchParams.get('template_id')?.slice(3)
      await route.fulfill({
        json: [...table(path).values()]
          .filter((v) => !templateId || v.templateId === templateId)
          .slice(offset, offset + limit)
          .map((value) => ({ value })),
      })
    })
    await use(state)
  },
  // Provision the isolated API before navigation in every signed-in test.
  signedIn: [
    async ({ cloud }, use) => {
      expect(cloud.loggedIn).toBe(true)
      await use()
    },
    { auto: true },
  ],
})
