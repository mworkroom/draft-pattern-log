import { supabase } from './supabase'

export type WorkspaceTable =
  'sop_reviews' | 'sop_templates' | 'sop_categories' | 'sop_versions' | 'sop_preferences'
export interface Item {
  id: string
}
export interface Change {
  table: WorkspaceTable
  id: string
  before: Item | null
  after: Item | null
}
export function change(table: WorkspaceTable, before: Item | null, after: Item | null): Change {
  return { table, id: (after ?? before)!.id, before, after }
}

export async function readItems<T extends Item>(
  account: string,
  table: WorkspaceTable,
  filter?: { column: string; value: string },
): Promise<T[]> {
  if (!supabase) throw new Error('Supabase 연결 설정을 확인해 주세요.')
  const result: T[] = []
  const pageSize = 500
  for (;;) {
    let query = supabase.from(table).select('value').eq('owner_id', account)
    if (filter) query = query.eq(filter.column, filter.value)
    const { data, error } = await query.order('id').range(result.length, result.length + pageSize - 1)
    if (error) throw new Error(error.message)
    result.push(...data.map((row) => row.value as T))
    if (data.length < pageSize) return result
  }
}

export async function applyChanges(account: string, changes: Change[]) {
  if (!changes.length) return
  if (!supabase) throw new Error('Supabase 연결 설정을 확인해 주세요.')
  const { error } = await supabase.rpc('sop_apply_changes', { account, changes })
  if (error)
    throw new Error(
      error.message.includes('SOP_CONFLICT')
        ? '다른 탭에서 기록이 변경됐습니다. 현재 입력을 보관한 뒤 최신 기록을 다시 불러와 주세요.'
        : error.message,
    )
}

export function equalItems(a: unknown, b: unknown): boolean {
  const normalize = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(normalize)
    if (value && typeof value === 'object')
      return Object.fromEntries(
        Object.entries(value)
          .sort(([x], [y]) => x.localeCompare(y))
          .map(([k, v]) => [k, normalize(v)]),
      )
    return value
  }
  return JSON.stringify(normalize(a)) === JSON.stringify(normalize(b))
}

export function errorText(error: unknown) {
  return error instanceof Error ? error.message : '작업 중 오류가 발생했습니다.'
}
