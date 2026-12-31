// Prueba del esquema de Supabase en un Postgres local (PGlite) con imitaciones de auth y storage.
// Comprueba que el SQL corre (dos veces), que las reglas RLS dejan leer a todos y escribir solo al dueño,
// y que la función de percentiles da lo esperado.  Uso: node pruebas/prueba-sql.mjs
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const db = new PGlite();
await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;
  grant select on auth.users to anon, authenticated;
  create schema storage;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id serial primary key, bucket_id text, name text);
  create function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
  alter table storage.objects enable row level security;
  grant usage on schema storage to anon, authenticated;
  grant select, insert, update, delete on storage.objects to anon, authenticated;
  grant usage, select on all sequences in schema storage to authenticated;
  grant usage on schema public to anon, authenticated;
`);
const sql = readFileSync(join(raiz, 'supabase/esquema.sql'), 'utf8');
await db.exec(sql);
await db.exec(sql); // se puede ejecutar dos veces
let ok = 0;
const bien = (t) => { ok++; console.log('  ✓', t); };
console.log('Esquema de Supabase');
bien('el SQL corre dos veces sin errores');

const U1 = '11111111-1111-1111-1111-111111111111', U2 = '22222222-2222-2222-2222-222222222222';
const I1 = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
await db.exec(`insert into auth.users values ('${U1}'), ('${U2}'); grant usage, select on all sequences in schema public to authenticated;`);
const como = async (rol, uid, q, params) => {
  await db.exec(`set role ${rol}; select set_config('request.jwt.claim.sub', '${uid || ''}', false);`);
  try { return await db.query(q, params); } finally { await db.exec('reset role;'); }
};
const falla = async (fn, t) => { let e = null; try { await fn(); } catch (x) { e = x; } assert.ok(e, t); };

// exclusivo de los miembros del Discord
const crear = (u, id) => como('authenticated', u, `insert into public.informes (id, ruta) values ('${id}', '${u}/x')`);
await falla(() => crear(U1, I1), 'sin ser miembro no sube');
await falla(() => como('authenticated', U1, `insert into storage.objects (bucket_id, name) values ('informes', '${U1}/x.json.gz')`), 'ni al Storage');
await falla(() => como('authenticated', U1, `insert into public.evitables (hechizo_id, evitable) values (1, true)`), 'ni vota');
await falla(() => como('authenticated', U1, `insert into public.miembros (usuario, discord_id) values ('${U1}', '1')`), 'no puede apuntarse solo');
await falla(() => como('authenticated', U1, `select * from public.miembros`), 'la lista de miembros no se ve');
await falla(() => como('anon', null, `insert into public.moderadores values ('1')`), 'ni hacerse moderador');
await db.exec(`insert into public.miembros (usuario, discord_id, comprobado) values ('${U1}', '1', now() - interval '31 days')`);
await falla(() => crear(U1, I1), 'a los 30 días hay que volver a entrar');
await db.exec(`update public.miembros set comprobado = now(); insert into public.miembros (usuario, discord_id) values ('${U2}', '2')`);
bien('solo suben y votan los miembros comprobados por el servidor');

await como('authenticated', U1, `insert into public.informes (id, titulo, guild, reino, exp, ruta) values ('${I1}', 'ICC', 'Eternal Reapers', 'Icecrown', 3, '${U1}/${I1}.json.gz')`);
bien('un usuario crea su informe (autor = él)');
const r = await db.query(`select autor from public.informes where id = '${I1}'`);
assert.equal(r.rows[0].autor, U1);
await falla(() => como('authenticated', U2, `insert into public.informes (id, autor, ruta) values (gen_random_uuid(), '${U1}', 'x')`), 'no puede crear a nombre de otro');
await falla(() => como('anon', null, `insert into public.informes (id, ruta) values (gen_random_uuid(), 'x')`), 'anónimo no puede crear');
bien('nadie crea informes a nombre de otro ni sin entrar');

const parse = (pj, dps, inf = I1) => `insert into public.parses (informe_id, pelea_id, clave, tam, dificultad, resultado, personaje, clase, spec, rol, metrica, dps, hps, nota)
  values ('${inf}', 1, 'icc-marrowgar', 10, 'Normal', 'muerte', '${pj}', 'MAGE', 'fire', 'dps', 'dps', ${dps}, 0, 80)`;
for (const [pj, dps] of [['A', 5000], ['B', 6000], ['C', 7000], ['D', 8000]]) await como('authenticated', U1, parse(pj, dps));
await falla(() => como('authenticated', U2, parse('X', 9999)), 'otro usuario no puede meter parses en mi informe');
bien('solo el dueño del informe agrega parses');
await como('authenticated', U1, `insert into public.peleas (informe_id, pelea_id, clave, encuentro, resultado, duracion, guild) values ('${I1}', 1, 'icc-marrowgar', 'Lord Marrowgar', 'muerte', 185000, 'Eternal Reapers')`);
const leidos = await como('anon', null, 'select count(*)::int n from public.parses');
assert.equal(leidos.rows[0].n, 4);
const vistos = await como('anon', null, 'select * from public.encuentros_vistos');
assert.equal(vistos.rows[0].clave, 'icc-marrowgar');
bien('cualquiera (sin entrar) lee rankings y encuentros');

const p = await como('anon', null, `select public.wg_percentil('icc-marrowgar', 10, 'Normal', 'MAGE', 'fire', 'dps', 7500) as p`);
assert.equal(Number(p.rows[0].p), 75);
const p0 = await como('anon', null, `select public.wg_percentil('icc-marrowgar', 25, 'Normal', 'MAGE', 'fire', 'dps', 7500) as p`);
assert.equal(p0.rows[0].p, null);
bien('percentil: 7500 de DPS supera al 75%; sin datos da null');

const lote = await como('anon', null, `select public.wg_percentiles('[{"clave":"icc-marrowgar","tam":10,"dificultad":"Normal","clase":"MAGE","spec":"fire","metrica":"dps","valor":7500},{"clave":"nada","tam":10,"dificultad":"Normal","clase":"MAGE","spec":"fire","metrica":"dps","valor":1}]') as p`);
assert.deepEqual(lote.rows[0].p, [75, null]);
bien('percentiles de un informe en una llamada, en el mismo orden');

await como('authenticated', U2, `insert into public.evitables (hechizo_id, evitable) values (69146, true)`);
await como('authenticated', U1, `insert into public.evitables (hechizo_id, evitable) values (69146, false)`);
await como('authenticated', U1, `update public.evitables set evitable = true where hechizo_id = 69146`);
const v = await como('anon', null, 'select si::int, no::int from public.evitables_votos where hechizo_id = 69146');
assert.deepEqual(v.rows[0], { si: 2, no: 0 });
const cambio = await como('authenticated', U2, `update public.evitables set evitable = false where autor = '${U1}' returning 1`);
assert.equal(cambio.rows.length, 0);
bien('votos de daño evitable: cada uno cambia solo su voto');

await como('authenticated', U1, `insert into storage.objects (bucket_id, name) values ('informes', '${U1}/${I1}.json.gz')`);
await falla(() => como('authenticated', U2, `insert into storage.objects (bucket_id, name) values ('informes', '${U1}/otro.json.gz')`), 'no sube a carpeta ajena');
bien('Storage: cada usuario sube solo a su carpeta');

const borra2 = await como('authenticated', U2, `delete from public.informes where id = '${I1}' returning 1`);
assert.equal(borra2.rows.length, 0);
await como('authenticated', U1, `delete from public.informes where id = '${I1}'`);
const quedan = await db.query('select count(*)::int n from public.parses');
assert.equal(quedan.rows[0].n, 0);
bien('solo el dueño borra; al borrar se van sus parses y peleas');
await crear(U1, I1);
await db.exec(`insert into public.moderadores values ('2')`);
assert.equal((await como('authenticated', U2, `delete from public.informes where id = '${I1}' returning 1`)).rows.length, 1);
bien('un moderador sí borra los de otros');
console.log(`\n${ok} pruebas correctas.`);
