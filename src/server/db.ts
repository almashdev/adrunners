import 'server-only';
import { env } from '@/lib/env';

// The one module that talks to the database (the driver is imported here only). Every call is a function in schema
// app, made as this app's login role, a member of service_role: the web server never reads or writes a table itself.
// A refusal raised by a database rule arrives in plain words and is shown as it is; anything else is logged by code
// and shown as a general message (no SQL text reaches a visitor).

export class Refusal extends Error { constructor(message: string) { super(message); this.name = 'Refusal'; } }
export class DbFailure extends Error { readonly code?: string; constructor(message: string, code?: string) { super(message); this.name = 'DbFailure'; this.code = code; } }
const REFUSAL_CODES = new Set(['P0001', '42501', '42883']);
const GENERAL = 'Something went wrong on our side. Try again in a moment.';

function fail(code: string | undefined, message: string, fn: string): never {
  if (code && REFUSAL_CODES.has(code) && !/function .* does not exist/.test(message)) throw new Refusal(message);
  if (code === '23505') throw new Refusal('That is already taken. Refresh the page and try again.');
  if (code === '22P02' || code === '23503' || code === '23514') throw new Refusal('One of the values is not valid. Check the form and try again.');
  console.error(`db ${fn} failed: ${code ?? 'no code'}`);
  throw new DbFailure(GENERAL, code);
}

type Driver = { unsafe(text: string, params?: unknown[]): Promise<Array<Record<string, unknown>>> };
let driver: Promise<Driver> | null = null;
function local(): Promise<Driver> {
  driver ??= import('postgres').then((m) => (m.default as unknown as (url: string, o: Record<string, unknown>) => Driver)(env.databaseUrl, { max: 5, idle_timeout: 20, connect_timeout: 10, prepare: false, onnotice: () => {} }));
  return driver;
}

const NAME = /^[a-z_][a-z0-9_]*$/;
export async function rpc<T = unknown>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  if (!NAME.test(fn) || Object.keys(args).some((k) => !NAME.test(k))) throw new DbFailure('Bad call name.');
  const keys = Object.keys(args);
  const isObj = (x: unknown) => x !== null && typeof x === 'object' && !Array.isArray(x) && !(x instanceof Date);
  const list = keys.map((k, i) => `${k} => $${i + 1}${isObj(args[k]) ? '::text::jsonb' : ''}`).join(', ');
  try {
    const sql = await local();
    const rows = await sql.unsafe(`select app.${fn}(${list}) as r`, keys.map((k) => (isObj(args[k]) ? JSON.stringify(args[k]) : args[k])));
    return rows[0]?.r as T;
  } catch (e) {
    const err = e as { code?: string; message?: string };
    return fail(err.code, err.message ?? '', fn);
  }
}
