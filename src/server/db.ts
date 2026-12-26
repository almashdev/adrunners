import 'server-only';
import { FUNCTIONS, type FnName } from '@/lib/db/types';
import { env } from '@/lib/env';

// The one module that talks to the database (the driver is imported here only). Every call is a function in schema
// app, made as this app's login role, a member of service_role: the web server never reads or writes a table itself.
// A refusal raised by a database rule arrives in plain words and is shown as it is; anything else is logged by code
// and shown as a general message (no SQL text reaches a visitor).

export class Refusal extends Error { readonly code?: string; constructor(message: string, code?: string) { super(message); this.name = 'Refusal'; this.code = code; } }
export class DbFailure extends Error { readonly code?: string; constructor(message: string, code?: string) { super(message); this.name = 'DbFailure'; this.code = code; } }
const REFUSAL_CODES = new Set(['P0001', '42501', '42883']);
// raised by our own functions with these codes, the words are for the person too ("That email already belongs to an investor.")
const OURS = new Set(['22023', '23505', 'P0002', '40001', '54000']);
const GENERAL = 'Something went wrong on our side. Try again in a moment.';

/** What the database said, as an error the site shows or hides. `routine` tells a raise in our functions from Postgres's own error. */
export function fail({ code, message = '', routine }: { code?: string; message?: string; routine?: string }, fn: string): never {
  if (code && REFUSAL_CODES.has(code) && !/function .* does not exist/.test(message)) throw new Refusal(message, code);
  if (code && OURS.has(code) && routine === 'exec_stmt_raise') throw new Refusal(message, code);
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

/** One call of a function in schema app that returns one value. A function that returns a table needs rpcRows. */
export async function rpc<T = unknown>(fn: FnName, args: Record<string, unknown> = {}): Promise<T> {
  return (await call(fn, args, (list) => `select app.${fn}(${list}) as r`))[0]?.r as T;
}

/** One call of a function that returns a table: every row, one object each. */
export async function rpcRows<T = unknown>(fn: FnName, args: Record<string, unknown> = {}): Promise<T[]> {
  return (await call(fn, args, (list) => `select * from app.${fn}(${list})`)) as T[];
}

/** The name and the argument names are checked against the generated types (src/lib/db/types.ts), and a jsonb argument
 *  is sent as JSON whatever its shape. */
async function call(fn: FnName, args: Record<string, unknown>, text: (list: string) => string): Promise<Array<Record<string, unknown>>> {
  const spec = FUNCTIONS[fn] as Record<string, string> | undefined;
  const keys = Object.keys(args).filter((k) => args[k] !== undefined);
  if (!spec || keys.some((k) => !(k in spec))) throw new DbFailure('Bad call name.');
  const json = (k: string) => spec[k] === 'jsonb';
  const list = keys.map((k, i) => `${k} => $${i + 1}${json(k) ? '::text::jsonb' : ''}`).join(', ');
  try {
    const sql = await local();
    return await sql.unsafe(text(list), keys.map((k) => (json(k) && args[k] !== null ? JSON.stringify(args[k]) : args[k])));
  } catch (e) {
    return fail(e as { code?: string; message?: string; routine?: string }, fn);
  }
}
