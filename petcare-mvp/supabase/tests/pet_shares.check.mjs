// Checks the pet share rules in supabase/schema.sql against a real Postgres (PGlite, in memory).
// Run from this folder:
//   npm install --no-save @electric-sql/pglite
//   node pet_shares.check.mjs ../schema.sql
// It plays three callers (owner, stranger, signed-out visitor) and prints PASS/FAIL per rule.
import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
const db = new PGlite();
await db.exec(`
create schema auth; create schema extensions;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
create role anon; create role authenticated;
grant usage on schema public, auth to authenticated, anon;
insert into auth.users values ('11111111-1111-1111-1111-111111111111'),('22222222-2222-2222-2222-222222222222');
`);
await db.exec(fs.readFileSync(process.argv[2], 'utf8').replace(/create extension[^;]*;/, ''));
// Supabase grants table privileges to these roles by default; RLS must still block them.
await db.exec(`grant all on all tables in schema public to authenticated, anon;`);
const A='11111111-1111-1111-1111-111111111111', B='22222222-2222-2222-2222-222222222222';
const as = async (uid, q, params=[]) => {
  await db.exec(`reset role; select set_config('test.uid','${uid ?? ''}',false); set role ${uid ? 'authenticated' : 'anon'};`);
  try { const r = await db.query(q, params); return r.rows; } catch (e) { return 'ERR: ' + e.message; }
};
const tok = 'Abcdefghijklmnopqrstuvwxyz0123456789_-ABCDE';
const tok2 = 'Zbcdefghijklmnopqrstuvwxyz0123456789_-ABCDE';
const create = `select public.create_pet_share($1, $2::jsonb, now() + $3::interval) as r`;
const results = [];
const check = (name, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); results.push(ok); console.log(ok ? 'PASS' : 'FAIL', name, ok ? '' : JSON.stringify(got)); };

check('anon cannot create', await as(null, create, [tok, '{"name":"Max"}', '1 day']), 'ERR: permission denied for function create_pet_share');
check('A creates', await as(A, create, [tok, '{"name":"Max"}', '1 day']), [{ r: 'ok' }]);
check('short token rejected', await as(A, create, ['short', '{}', '1 day']), [{ r: 'invalid' }]);
check('31 days rejected', await as(A, create, [tok2, '{}', '31 days']), [{ r: 'invalid' }]);
check('past expiry rejected', await as(A, create, [tok2, '{}', '-1 minute']), [{ r: 'invalid' }]);
check('anon reads table directly', await as(null, 'select * from public.pet_shares'), []);
check('B reads table directly', await as(B, 'select * from public.pet_shares'), []);
check('B direct insert', typeof (await as(B, `insert into public.pet_shares (token_hash, payload, expires_at) values (repeat('a',64), '{}', now() + interval '1 day')`)), 'string');
const stored = await (async () => { await db.exec('reset role'); return (await db.query('select token_hash from public.pet_shares')).rows; })();
check('only the hash is stored', stored.length === 1 && stored[0].token_hash !== tok && /^[0-9a-f]{64}$/.test(stored[0].token_hash), true);
const get = `select public.get_pet_share($1)->'payload' as p`;
check('anon reads by token', await as(null, get, [tok]), [{ p: { name: 'Max' } }]);
check('wrong token', await as(null, get, [tok2]), [{ p: null }]);
check('hash as token does not work', await as(null, get, [stored[0].token_hash]), [{ p: null }]);
check('B cannot revoke A card', await as(B, 'select public.revoke_pet_share($1) as r', [tok]), [{ r: false }]);
check('still readable', await as(null, get, [tok]), [{ p: { name: 'Max' } }]);
check('A revokes', await as(A, 'select public.revoke_pet_share($1) as r', [tok]), [{ r: true }]);
check('revoked is gone', await as(null, get, [tok]), [{ p: null }]);
check('A creates second', await as(A, create, [tok2, '{"name":"Pamuk"}', '1 hour']), [{ r: 'ok' }]);
await db.exec(`reset role; update public.pet_shares set created_at = now() - interval '2 hours', expires_at = now() - interval '1 minute' where payload->>'name' = 'Pamuk';`);
check('expired is gone', await as(null, get, [tok2]), [{ p: null }]);
// open-card limit
let last;
for (let i = 0; i < 51; i++) {
  const t = `limit${String(i).padStart(3, '0')}abcdefghijklmnopqrstuvwxyz0123`;
  last = await as(B, create, [t, '{}', '1 day']);
}
check('51st open card refused', last, [{ r: 'too_many' }]);
console.log(results.every(Boolean) ? 'ALL PASS' : 'SOME FAILED');
process.exit(results.every(Boolean) ? 0 : 1);
