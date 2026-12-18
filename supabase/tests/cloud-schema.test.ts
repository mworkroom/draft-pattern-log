import { readFile, readdir } from 'node:fs/promises'
// Run the migration in isolated Postgres without touching production data.
import { PGlite } from '@electric-sql/pglite'
import { expect, it } from 'vitest'

it('enforces snapshot ownership, immutable history, CAS and idempotent retries in Postgres', async () => {
  const db = new PGlite()
  try {
    await db.exec(`
      create role anon; create role authenticated;
      create schema auth;
      create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
      create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
      grant usage on schema auth, public to anon, authenticated;
      grant execute on function auth.uid(), auth.jwt() to anon, authenticated;
      insert into auth.users values ('00000000-0000-0000-0000-000000000001'), ('00000000-0000-0000-0000-000000000002');
    `)
    for (const name of (await readdir('supabase/migrations')).filter(name => name.endsWith('.sql')).sort()) {
      await db.exec(await readFile('supabase/migrations/' + name, 'utf8'))
    }
    const payload = JSON.stringify({ schemaVersion: 1, exportedAt: '2026-10-03T00:00:00.000Z', records: [{ id: 'sample' }] })
    const first = '10000000-0000-0000-0000-000000000001'
    const second = '10000000-0000-0000-0000-000000000002'
    await db.exec(`set role authenticated; set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';`)
    const account = '00000000-0000-0000-0000-000000000001'
    const cat = { id: 'qa-category', name: 'QA category', part: 'problems' }
    const template = { id: 'qa-template', title: 'QA title', content: 'Fictional example', category: cat.id }
    const create = (table: string, value: {id: string}) => ({ table, id:value.id, before:null, after:value })
    const apply = (edits: unknown[]) => db.query('select public.sop_apply_changes($1,$2)',[account,JSON.stringify(edits)])
    const edits = [create('sop_categories',cat),create('sop_templates',template)]
    await apply(edits)
    await apply(edits)
    await expect(apply([create('sop_reviews',{id:'should-roll-back'}),{...edits[1],before:null,after:{...template,title:'outdated writer'}}])).rejects.toThrow('SOP_CONFLICT')
    expect((await db.query('select id from public.sop_reviews')).rows).toHaveLength(0)
    const legacyReview = { id: 'legacy-review', notes: '' }
    const newReview = { id: 'new-review', originalTextPreservation: 'partial' }
    await apply([create('sop_reviews', legacyReview), create('sop_reviews', newReview)])
    const editedLegacy = { ...legacyReview, notes: 'Updated', originalTextPreservation: null }
    await expect(apply([{ table: 'sop_reviews', id: legacyReview.id, before: { ...legacyReview, originalTextPreservation: null }, after: editedLegacy }])).rejects.toThrow('SOP_CONFLICT')
    await apply([{ table: 'sop_reviews', id: legacyReview.id, before: legacyReview, after: editedLegacy }])
    expect((await db.query('select value from public.sop_reviews order by id')).rows).toEqual([{ value: editedLegacy }, { value: newReview }])
    const version = {id:'qa-version',templateId:template.id,snapshot:template}
    await apply([create('sop_versions',version),{...edits[1],before:template,after:{...template,content:'Revised example'}}])
    const exported = await db.query<{lib:{versions:unknown[];templates:unknown[]}}>('select public.sop_export_library($1) lib',[account])
    expect(exported.rows[0].lib.versions).toEqual([version])
    expect(exported.rows[0].lib.templates).toHaveLength(1)
    const structureCategory = {...cat, id:'qa-structure', part:'structure'}
    const structure = {...template, id:'qa-outline', category:structureCategory.id, archived:false}
    const preference = {id:'structure', template:structure.id}
    await apply([create('sop_categories',structureCategory), create('sop_templates',structure), create('sop_preferences',preference)])
    const defaultExport = await db.query("select public.sop_export_library($1)->>'structureDefault' as selected",[account])
    expect(defaultExport.rows).toEqual([{selected:structure.id}])
    const preset = {
      id: 'problem-preset:qa',
      title: 'QA preset',
      archived: false,
      entries: [{ kind: 'template', templateId: template.id }, { kind: 'personal', note: 'Add one example' }],
    }
    await apply([create('sop_preferences', preset)])
    const presetExport = await db.query("select public.sop_export_library($1)->'problemPresets' as presets", [account])
    expect(presetExport.rows).toEqual([{ presets: [preset] }])
    await apply([{table:'sop_preferences',id:'structure',before:preference,after:null},{table:'sop_templates',id:structure.id,before:structure,after:null}])
    await expect(apply([{...edits[0],before:cat,after:null}])).rejects.toThrow(/foreign key/)
    const saved = await db.query('select * from public.draft_pattern_save_backup($1, null, $2)', [payload, first])
    expect(saved.rows).toHaveLength(1)
    const retry = await db.query('select * from public.draft_pattern_save_backup($1, null, $2)', [payload, first])
    expect(retry.rows).toEqual(saved.rows)
    await expect(db.query('select * from public.draft_pattern_save_backup($1, null, $2)', [payload, second])).rejects.toThrow('DRAFT_BACKUP_CONFLICT')
    const reused = JSON.stringify({ schemaVersion: 1, exportedAt: '2026-10-03T00:00:00.000Z', records: [] })
    await expect(db.query('select * from public.draft_pattern_save_backup($1, null, $2)', [reused, first])).rejects.toThrow('DRAFT_BACKUP_REQUEST_REUSED')
    await expect(db.query('select * from public.draft_pattern_save_backup($1, $2, $3)', ['{}', first, second])).rejects.toThrow('DRAFT_BACKUP_INVALID_PAYLOAD')
    await expect(db.exec(`delete from public.draft_pattern_backup_snapshots`)).rejects.toThrow('permission denied')
    await expect(db.exec(`update public.draft_pattern_backup_heads set snapshot_id = '${second}'`)).rejects.toThrow('permission denied')
    await expect(db.query('insert into public.draft_pattern_backup_snapshots(id, owner_id, backup) values($1,$2,$3)', [second, '00000000-0000-0000-0000-000000000001', payload])).rejects.toThrow('permission denied')
    await db.exec(`set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';`)
    for (const table of ['sop_reviews','sop_templates','sop_categories','sop_versions','sop_preferences']) {
      expect((await db.query('select * from public.'+table)).rows).toHaveLength(0)
    }
    await expect(apply(edits)).rejects.toThrow('SOP_LOGIN_REQUIRED')
    expect((await db.query('select public.sop_export_library($1) lib',[account])).rows).toEqual([{lib:null}])
    expect((await db.query('select * from public.draft_pattern_backup_snapshots')).rows).toHaveLength(0)
    expect((await db.query('select * from public.draft_pattern_backup_heads')).rows).toHaveLength(0)
    await db.exec(`set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001'; set request.jwt.claims = '{"is_anonymous":true}';`)
    expect((await db.query('select * from public.draft_pattern_backup_snapshots')).rows).toHaveLength(0)
    await expect(db.query('select * from public.draft_pattern_save_backup($1, $2, $3)', [reused, first, second])).rejects.toThrow('DRAFT_BACKUP_LOGIN_REQUIRED')
    await db.exec(`set request.jwt.claims = '{}';`)
    await db.query('select * from public.draft_pattern_save_backup($1, $2, $3)', [reused, first, second])
    expect((await db.query('select record_count from public.draft_pattern_backup_snapshots order by created_at')).rows).toEqual([{ record_count: 1 }, { record_count: 0 }])
    await db.exec('set role anon;')
    await expect(apply(edits)).rejects.toThrow('permission denied')
    await expect(db.query('select value from public.sop_templates')).rejects.toThrow('permission denied')
    await expect(db.query('select * from public.draft_pattern_backup_snapshots')).rejects.toThrow('permission denied')
    await expect(db.query('select * from public.draft_pattern_save_backup($1, $2, $3)', [payload, second, first])).rejects.toThrow('permission denied')
  } finally { await db.close() }
}, 30_000)
