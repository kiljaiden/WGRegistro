// El esquema actual encima del de la versión 1.1.0 con datos: no se pierde nada y la web 1.1.0 sigue funcionando mientras se publica la nueva.
// Uso: node pruebas/prueba-migracion.mjs   (saca el esquema viejo del historial de git)
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { crearBase, como, ESQUEMA } from './base-local.mjs';
const viejo = execFileSync('git', ['show', '69bc606:supabase/esquema.sql'], { cwd: fileURLToPath(new URL('..', import.meta.url)), encoding: 'utf8' });
const db = await crearBase(1, viejo), U = '11111111-1111-1111-1111-111111111111', I = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', J = 'bbbbbbbb-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
await db.exec(`insert into auth.users values ('${U}'); insert into public.miembros (usuario, discord_id) values ('${U}', '1')`);
const dueno = (q) => como(db, 'authenticated', U, q), nadie = (q) => como(db, 'anon', null, q);
const subir = async (i) => { // lo mismo que hace la web 1.1.0
  await dueno(`insert into storage.objects (bucket_id, name) values ('informes', '${U}/${i}.json.gz')`);
  await dueno(`insert into public.informes (id, autor, ruta, titulo, peleas_n) values ('${i}', '${U}', '${U}/${i}.json.gz', 't', 1)`);
  await dueno(`insert into public.peleas (informe_id, pelea_id, clave, resultado, banda, guild, fecha) values ('${i}', 1, 'k', 'muerte', 'ICC', 'G', now())`);
  await dueno(`insert into public.parses (informe_id, pelea_id, clave, tam, dificultad, resultado, personaje, clase, spec, metrica, dps, fecha) values ('${i}', 1, 'k', 25, 'Normal', 'muerte', 'P', 'MAGE', 'fire', 'dps', 5, now())`);
};
await subir(I);
const filas = async () => Promise.all(['informes', 'peleas', 'parses', 'miembros'].map(async t => (await db.query(`select * from public.${t}`)).rows));
const antes = await filas();
await db.exec(ESQUEMA); await db.exec(ESQUEMA);
const nuevas = ['publico', 'visibilidad', 'en_vivo', 'actualizado', 'raza'];
assert.deepEqual((await filas()).map(l => l.map(x => Object.fromEntries(Object.entries(x).filter(([k]) => !nuevas.includes(k))))), antes);
console.log('  ✓ los datos de antes siguen iguales');
assert.equal((await nadie('select * from public.informes')).rows.length, 1); assert.equal((await nadie('select 1 from storage.objects')).rows.length, 1);
await subir(J);
assert.equal((await nadie('select * from public.parses')).rows.length, 2); assert.equal((await nadie('select * from public.encuentros_vistos')).rows.length, 1);
const p = (await nadie(`select public.wg_percentiles('[{"clave":"k","tam":25,"dificultad":"Normal","clase":"MAGE","spec":"fire","metrica":"dps","valor":9}]') p`)).rows[0].p; assert.deepEqual(p, [100]);
assert.equal((await nadie(`select public.wg_ranking('{}') r`)).rows[0].r.total, 1);
assert.equal((await dueno(`delete from public.informes where id = '${I}' returning id`)).rows.length, 1);
console.log('  ✓ la web 1.1.0 sube, lee, compara y borra con el esquema nuevo\n\n2 pruebas correctas.');
