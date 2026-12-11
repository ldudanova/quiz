import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

export const DEMO_USER = '00000000-0000-0000-0000-000000000001';
export const schemaSql = () => readFileSync(new URL('../supabase/schema.sql', import.meta.url), 'utf8');

/** Настоящий Postgres в памяти с нашей схемой и минимумом того, что есть в Supabase */
export async function createDb(): Promise<PGlite> {
  const db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth;
    grant usage on schema auth, public to anon, authenticated;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.uid', true), '')::uuid $$;
    -- как в Supabase: новые таблицы и функции по умолчанию доступны всем
    alter default privileges in schema public grant all on tables to anon, authenticated;
    alter default privileges in schema public grant execute on functions to anon, authenticated;
    insert into auth.users values ('${DEMO_USER}');
  `);
  await db.exec(schemaSql());
  return db;
}

/** Вызов функции базы так, как это делает Supabase: под ролью anon или authenticated */
export function rpc(db: PGlite, fn: string, args: Record<string, unknown>, uid: string | null): Promise<unknown> {
  const names = Object.keys(args);
  if (![fn, ...names].every((n) => /^[a-z_]+$/.test(n))) throw new Error('Недопустимое имя');
  return db.transaction(async (tx) => {
    await tx.query(`select set_config('request.uid', $1, true)`, [uid ?? '']);
    await tx.exec(`set local role ${uid ? 'authenticated' : 'anon'}`);
    const params = names.map((n, i) => `${n} => $${i + 1}`).join(', ');
    const { rows } = await tx.query<{ r: unknown }>(`select public.${fn}(${params}) as r`, Object.values(args));
    return rows[0].r;
  });
}
