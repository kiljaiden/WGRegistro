// Prueba del esquema de Supabase en un Postgres local (PGlite) con imitaciones de auth y storage.
// Comprueba que el SQL corre (dos veces), que las reglas RLS dejan leer a todos y escribir solo al dueño,
// y que la función de percentiles da lo esperado.  Uso: node pruebas/prueba-sql.mjs
import assert from 'node:assert/strict';
import { crearBase, como as comoEn } from './base-local.mjs';

const db = await crearBase(2); // se puede ejecutar dos veces
let ok = 0;
const bien = (t) => { ok++; console.log('  ✓', t); };
console.log('Esquema de Supabase');
bien('el SQL corre dos veces sin errores');

const U1 = '11111111-1111-1111-1111-111111111111', U2 = '22222222-2222-2222-2222-222222222222';
const I1 = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
await db.exec(`insert into auth.users values ('${U1}'), ('${U2}'); grant usage, select on all sequences in schema public to authenticated;`);
const como = (...x) => comoEn(db, ...x);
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

// ---------------- quién ve cada informe
const U3 = '33333333-3333-3333-3333-333333333333', IP = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', IE = 'cccccccc-cccc-cccc-cccc-cccccccccccc', IX = 'dddddddd-dddd-dddd-dddd-dddddddddddd';
await db.exec(`insert into auth.users values ('${U3}'); insert into public.miembros (usuario, discord_id) values ('${U3}', '3')`);
for (const [id, v] of [[IP, 'privado'], [IE, 'enlace'], [IX, 'publico']]) {
  await como('authenticated', U1, `insert into public.informes (id, ruta, visibilidad) values ('${id}', '${U1}/${id}.json.gz', '${v}')`);
  await como('authenticated', U1, `insert into public.peleas (informe_id, pelea_id, clave, resultado, publico) values ('${id}', 1, 'x', 'muerte', true)`);
  await como('authenticated', U1, parse('V' + v, 1000, id));
  await como('authenticated', U1, `insert into storage.objects (bucket_id, name) values ('${v === 'privado' ? 'privados' : 'informes'}', '${U1}/${id}.json.gz')`);
}
const cuenta = async (rol, u, t) => (await como(rol, u, `select count(*)::int n from ${t}`)).rows[0].n;
const abre = async (rol, u, id) => (await como(rol, u, `select id from public.wg_informe('${id}')`)).rows.length;
for (const t of ['public.informes', 'public.peleas', 'public.parses', 'storage.objects']) {
  const extra = t === 'storage.objects' ? 1 : 0; // el archivo que quedó de la prueba de antes, del mismo usuario
  assert.equal(await cuenta('anon', null, t), 1, t + ': sin entrar solo se ve lo público');
  assert.equal(await cuenta('authenticated', U3, t), 1, t + ': otro miembro, igual');
  assert.equal(await cuenta('authenticated', U1, t), 3 + extra, t + ': el dueño lo ve todo');
  assert.equal(await cuenta('authenticated', U2, t), 3 + extra, t + ': el moderador también');
}
bien('lo privado y lo de «solo con enlace» no sale en listas, filas ni archivos');
assert.deepEqual([await abre('anon', null, IP), await abre('anon', null, IE), await abre('anon', null, IX), await abre('authenticated', U3, IP), await abre('authenticated', U1, IP), await abre('authenticated', U2, IP)], [0, 1, 1, 0, 1, 1]);
bien('con el enlace se abre el de «solo con enlace»; el privado, solo su dueño y los moderadores');
await falla(() => como('authenticated', U1, `insert into public.informes (id, ruta) values (gen_random_uuid(), '${U3}/x.json.gz')`), 'no apunta a la carpeta de otro');
await falla(() => como('authenticated', U1, `update public.informes set ruta = 'x' where id = '${IP}'`), 'la ruta no se cambia');
await falla(() => como('authenticated', U1, `update public.informes set autor = '${U3}' where id = '${IP}'`), 'ni el autor');
await falla(() => como('authenticated', U1, `update public.parses set dps = 999999`), 'ni los parses');
assert.equal((await como('authenticated', U3, `update public.informes set visibilidad = 'privado' where id = '${IX}' returning 1`)).rows.length, 0);
await como('authenticated', U1, `update public.informes set visibilidad = 'publico' where id = '${IP}'`);
await como('authenticated', U1, `update public.informes set visibilidad = 'privado' where id = '${IX}'`);
assert.deepEqual((await como('anon', null, 'select personaje from public.parses')).rows.map(x => x.personaje), ['Vprivado']);
bien('al cambiar la visibilidad cambian sus filas, y solo la cambia el dueño');
const nuevo = (pj, dps) => ({ pelea_id: 1, clave: 'icc-marrowgar', tam: 10, dificultad: 'Normal', resultado: 'muerte', personaje: pj, clase: 'MAGE', spec: 'fire', rol: 'dps', metrica: 'dps', dps, hps: 0, nota: 50, informe_id: IE, id: 1 });
const reemplaza = (u, id) => como('authenticated', u, 'select public.wg_reemplazar($1, $2, $3)', [id, JSON.stringify([{ pelea_id: 1, clave: 'x', resultado: 'muerte' }, { pelea_id: 2, clave: 'x', resultado: 'wipe' }]), JSON.stringify([nuevo('N1', 5), nuevo('N2', 6)])]);
await reemplaza(U1, IX); await reemplaza(U1, IX);
assert.deepEqual((await db.query(`select (select count(*)::int from public.peleas where informe_id = '${IX}') p, (select count(*)::int from public.parses where informe_id = '${IX}' and not publico) q`)).rows[0], { p: 2, q: 2 });
await falla(() => reemplaza(U3, IX), 'no reemplaza lo de otro'); await falla(() => reemplaza(U2, IX), 'ni siendo moderador');
await falla(() => como('anon', null, `select public.wg_reemplazar('${IX}', '[]', '[]')`), 'ni sin entrar');
bien('registro en vivo: cambia las filas de una vez, solo en lo propio');

// ---------------- los rankings del servidor y los del navegador dan lo mismo
{
  const E = await import('../web/js/nucleo/estadisticas.js');
  await db.exec('delete from public.informes');
  let semilla = 7; const azar = (n) => { semilla = (semilla * 1103515245 + 12345) % 2147483648; return Math.floor(semilla / 2147483648 * n); };
  const SP = [['MAGE', 'fire', 'dps'], ['MAGE', 'arcane', 'dps'], ['ROGUE', 'combat', 'dps'], ['PRIEST', 'holy', 'hps'], ['PRIEST', null, 'hps']];
  const ps = [], pl = [];
  for (let i = 0; i < 24; i++) {
    const id = `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`, guild = [['Uno', 'Bennu'], ['dos', 'Bennu'], ['Tres', 'Otro'], ['', 'Bennu']][i % 4], vis = i % 7 === 3 ? 'privado' : 'publico';
    await como('authenticated', U1, `insert into public.informes (id, ruta, visibilidad) values ('${id}', '${U1}/${id}.json.gz', '${vis}')`);
    const a = [], b = [];
    for (let k = 1; k <= 4; k++) {
      const c = { pelea_id: k, clave: 'icc-' + azar(5), encuentro: 'Jefe', banda: azar(5) ? 'ICC' : 'Ulduar', exp: 3, tam: azar(3) ? 25 : 10, dificultad: azar(3) ? 'Normal' : 'Heroico', resultado: azar(5) ? 'muerte' : 'wipe',
        duracion: 100000 + azar(99999), fecha: new Date(Date.UTC(2026, 10, 1 + i, 3 + k)).toISOString(), guild: guild[0] || null, reino: guild[1] };
      b.push({ ...c, informe_id: id, publico: vis === 'publico' });
      for (let j = 0; j < 12; j++) { const n = azar(5), s = SP[(j + (azar(9) ? 0 : n)) % 5];
        a.push({ ...c, informe_id: id, publico: vis === 'publico', personaje: 'Pj' + j, guid: 'g' + j, clase: s[0], spec: s[1], metrica: s[2], rol: s[2] === 'hps' ? 'sanador' : 'dps', raza: [null, 'orc', 'human-f', 'troll-m'][(i + j) % 4], dps: 1000 + azar(40) * 100, hps: 500 + azar(40) * 100, activo: azar(100), muertes: azar(2), interrupciones: azar(9), disipaciones: azar(9), nota: azar(100) }); }
    }
    await como('authenticated', U1, 'select public.wg_reemplazar($1, $2, $3)', [id, JSON.stringify(b), JSON.stringify(a)]);
    ps.push(...a); pl.push(...b);
  }
  const pide = async (f, ...x) => (await como('anon', null, `select public.${f}(${x.map((_, i) => '$' + (i + 1) + (f === 'wg_noches' ? '::text' : '::jsonb')).join(',')}) r`, x.map(y => typeof y === 'string' ? y : JSON.stringify(y)))).rows[0].r;
  const limpio = (x, campos) => x.map(y => Object.fromEntries(campos.map(c => [c, c === 'fecha' || c === 'ultima' ? Date.parse(y[c]) : y[c] ?? null])));
  let filas = 0;
  const igual = (a, b, campos, t) => { assert.ok(a.length, t + ': vacío'); filas += a.length; assert.deepEqual(limpio(a, campos), limpio(b, campos), t); };
  for (const base of [{}, { clave: 'icc-1' }, { banda: 'ICC', tam: 25, dificultad: 'Normal' }, { clave: 'icc-2', tam: 25, dificultad: 'Normal', clase: 'MAGE' }, { spec: 'holy' }, { reino: 'bennu', banda: 'ICC' }, { desde: 3, limite: 4 }]) {
    for (const metrica of ['dps', 'hps', 'nota', 'interrupciones', 'activo']) {
      if (metrica === 'hps' && base.clase || metrica === 'dps' && base.spec) continue;
      const f = { exp: 3, metrica, ...base }, a = await pide('wg_ranking', f), b = E.ranking(ps, f);
      assert.equal(a.total, b.total); igual(a.filas, b.filas, ['rango', 'valor', 'percentilVivo', 'personaje', 'reino', 'clase', 'spec', 'clave', 'fecha', 'informe_id', 'pelea_id'], 'ranking ' + JSON.stringify(f));
      if (metrica !== 'dps' && metrica !== 'hps') continue;
      const c = await pide('wg_puntos', f), d = E.puntos(ps, f);
      assert.equal(c.total, d.total); igual(c.filas, d.filas, ['rango', 'puntos', 'jefes', 'media', 'personaje', 'reino', 'guild', 'clase', 'spec', 'rol'], 'puntos ' + JSON.stringify(f));
      igual(await pide('wg_specs', f), E.specs(ps, f), ['clase', 'spec', 'n', 'p25', 'p50', 'p75', 'p95', 'max'], 'specs ' + JSON.stringify(f));
    }
  }
  const q = ps.slice(0, 400).map(x => ({ ...x, valor: x[x.metrica] })); q.push({ ...q[0], personaje: undefined }, { ...q[0], clave: 'nada' });
  igual(await pide('wg_posiciones', q), E.posiciones(ps, q), ['percentil', 'pos', 'n', 'puntos'], 'posiciones');
  assert.deepEqual(await pide('wg_percentiles', q), E.posiciones(ps, q).map(x => x.percentil));
  for (const f of [{ banda: 'ICC' }, { banda: 'ICC', tam: 25, reino: 'Bennu', exp: 3 }]) igual(await pide('wg_progreso', f), E.progreso(pl, f), ['guild', 'reino', 'dificultad', 'jefes', 'ultima'], 'progreso');
  const plano = (x) => ({ ...x, primera: { ...x.primera, fecha: Date.parse(x.primera.fecha) }, mejor: { ...x.mejor, fecha: Date.parse(x.mejor.fecha) } });
  for (const f of [{}, { exp: 3, bandas: ['ICC'], tam: 25, dificultad: 'Normal' }, { bandas: ['ICC', 'Ulduar'], reino: 'bennu' }, { clave: 'icc-2' }]) {
    const a = (await pide('wg_carrera', f)).map(plano), b = E.carrera(pl, f).map(plano); assert.ok(a.length); filas += a.length; assert.deepEqual(a, b, 'carrera ' + JSON.stringify(f));
    igual(await pide('wg_mejores', f), E.mejoresMarcas(ps, f), ['clave', 'metrica', 'valor', 'personaje', 'reino', 'guild', 'clase', 'spec', 'informe_id', 'pelea_id'], 'mejores ' + JSON.stringify(f));
    if (f.bandas) { const g = { ...f, metrica: 'dps' }; igual((await pide('wg_puntos', g)).filas, E.puntos(ps, g).filas, ['rango', 'puntos', 'personaje'], 'puntos de varias bandas'); igual(await pide('wg_progreso', f), E.progreso(pl, f), ['guild', 'reino', 'dificultad', 'jefes', 'ultima'], 'progreso de varias bandas'); }
  }
  assert.deepEqual(await pide('wg_carrera', { bandas: ['Nada'] }), []);
  {
    const x = (guild, clave, fecha, duracion) => ({ guild, reino: 'r', clave, primera: { fecha }, mejor: { duracion } }), t = E.tablaCarrera([x('A', '1', '2026-01-05', 9), x('B', '1', '2026-01-01', 5), x('B', '2', '2026-01-09', 5), x('C', '1', '2026-01-02', 9), x('C', '2', '2026-01-03', 9), x(null, '1', '2025-01-01', 1)]);
    assert.deepEqual(t.map(g => g.guild), ['C', 'B', 'A']); assert.deepEqual(E.porVelocidad(t).map(g => [g.guild, g.suma]), [['B', 10], ['C', 18], ['A', 9]]);
  }
  {
    let gente = 0, records = 0;
    for (const tipo of ['week', 'month']) for (const limite of [1, 24]) {
      const f = { tipo, limite, exp: 3 }, o = (x) => JSON.parse(JSON.stringify(x), (k, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map(z => [z, v[z]])) : typeof v === 'string' && /^\d+\.\d$/.test(v) ? +v : v);
      const a = o(await pide('wg_periodos', f)), b = o(E.periodos(pl, ps, f)); assert.ok(a.length && a.length <= limite); assert.deepEqual(a, b, 'periodos ' + tipo);
      for (const x of a) { gente += Object.keys(x.jugadores).length; records += x.record ? 1 : 0; }
    }
    assert.ok(gente && records, 'los datos de prueba tienen campeones y récords'); bien('lo mejor de la semana y del mes, igual en la base y en el navegador');
  }
  const na = await pide('wg_noches', 'UNO', 'bennu'), nb = E.noches(ps, 'uno', 'Bennu');
  igual(na.noches, nb.noches, ['noche', 'bandas', 'informe_id', 'peleas'], 'noches'); igual(na.jugadores, nb.jugadores, ['noche', 'personaje', 'reino', 'n', 'notas', 'muertes', 'clase', 'spec', 'rol', 'raza'], 'jugadores'); assert.ok(na.jugadores.some(x => x.raza));
  const ids = [...new Set(pl.map(x => x.informe_id))], re = (await como('anon', null, 'select public.wg_resumen($1::uuid[]) r', [ids])).rows[0].r, publicos = pl.filter(x => x.publico);
  assert.deepEqual(re, E.resumenes(publicos, ids)); assert.ok(Object.keys(re).length && Object.keys(re).length < ids.length); bien('la lista de registros: los jefes de cada uno, sin enseñar los privados');
  await assert.rejects(como('authenticated', U1, "select public.wg_reemplazar($1, '[]', $2)", [ids[0], JSON.stringify([{ ...ps[0], raza: '<b>' }])]), /raza/); bien('una raza inventada no entra');
  igual(await pide('wg_vistos'), E.vistos(pl), ['exp', 'banda', 'tam', 'dificultad', 'n'], 'vistos');
  const bu = (await como('anon', null, `select public.wg_buscar('J1') r`)).rows[0].r; assert.equal(new Set(bu.personajes.map(x => x.personaje)).size, 3); assert.ok(bu.personajes.every(x => 'raza' in x)); assert.deepEqual(bu.guilds, []);
  const orden = E.clasificar([{ guild: 'A', reino: 'r', dificultad: 'Normal', jefes: 12, ultima: '2026-01-01' }, { guild: 'B', reino: 'r', dificultad: 'Heroico', jefes: 1, ultima: '2026-05-01' }, { guild: 'C', reino: 'r', dificultad: 'Normal', jefes: 12, ultima: '2025-12-01' }]);
  assert.deepEqual(orden.map(x => x.guild), ['B', 'C', 'A']);
  bien(`rankings, puntos, especializaciones, progreso y asistencia: servidor y navegador iguales (${filas} filas)`);
  const t = Date.now(); await db.exec(`insert into public.parses (informe_id, pelea_id, clave, banda, exp, tam, dificultad, resultado, fecha, personaje, reino, guild, clase, spec, rol, metrica, dps, hps, nota)
    select '00000000-0000-4000-8000-000000000000', 9, 'icc-' || (g % 12), 'ICC', 3, 25, 'Normal', 'muerte', now(), 'M' || (g % 1500), 'Bennu', 'Uno', 'MAGE', (array['fire','arcane','frost'])[1 + g % 3], 'dps', 'dps', 1000 + g % 9000, 0, 50 from generate_series(1, 60000) g`);
  const t1 = Date.now(); await pide('wg_ranking', { clave: 'icc-1', tam: 25, dificultad: 'Normal' }); const t2 = Date.now(); await pide('wg_puntos', { banda: 'ICC', tam: 25, dificultad: 'Normal' }); const t3 = Date.now();
  await pide('wg_posiciones', q); const t4 = Date.now(); void t;
  console.log(`    con 60 000 parses: ranking ${t2 - t1} ms, puntos ${t3 - t2} ms, 400 percentiles ${t4 - t3} ms`);
  assert.ok(Math.max(t2 - t1, t3 - t2, t4 - t3) < 2500, 'demasiado lento');
}

// ---------------- RaiderPoints y Campañas de Guerra: el servidor y el navegador aceptan y rechazan lo mismo
{
  const A = await import('../web/js/nucleo/addons.js'), ahora = Math.floor(Date.now() / 1000);
  for (const t of ['', 'hola', 'testigo|ficha|Ñandú,MAGE,1,2,3,rs:4:25H+icc:12:25H,0,1790000000', '龍 €']) assert.equal((await db.query('select public.wg_sello($1) s', [t])).rows[0].s, A.sello(t));
  const firma = (f) => ({ ...f, firma: A.sello(['testigo|ficha|' + f.personaje, f.clase || '', f.rp, f.dp, f.jefes, f.progreso.replace(/,/g, '+'), f.alterado ? 1 : 0, f.t].join(',')).slice(0, 12) });
  const rp = (personaje, x = {}) => ({ personaje, reino: 'Bennu', clase: 'MAGE', conocida: null, guild: 'Uno', rp: 900, dp: 5, jefes: 10, progreso: 'rs:4:25H,icc:12:25H', alterado: false, t: ahora - 1000, firma: null, ...x });
  const cdg = (personaje, x = {}) => ({ temporada: 24323, personaje, reino: 'Bennu', clase: 'ROGUE', faccion: 'A', guild: 'Uno', bajas: 5, capturas: 2, fortalezas: 1, avanzadas: 1, rango: 2, t: ahora - 1000, ...x });
  const hoja = (personaje, x = {}) => ({ personaje, reino: 'Bennu', faccion: 'H', gloria: 720, rango: 4, bajas: 15, capturas: 9, defensas: 8, muertes: 29, racha: 7, t: ahora - 1000, ...x });
  const L = {
    rp: [firma(rp('Sellado')), firma(rp('Tramposo', { alterado: true })), { ...firma(rp('Falso')), rp: 99999 }, rp('Visto'), rp('Vistomucho', { rp: 90000 }), rp('Viejo', { t: ahora - 90 * 86400 }), firma(rp('Viejosellado', { t: ahora - 90 * 86400 })), rp('Futuro', { t: ahora + 86400 }), rp('Cero', { rp: 0, dp: 0 }), rp('Con espacio'),
      rp('X<b>'), rp('Sinclase', { clase: 'NADA', conocida: 'DRUID' }), rp('Sinreino', { reino: '' }), rp('Rara', { progreso: '<script>' }), rp('Negativo', { rp: -5 }), rp('Alteradosinsello', { alterado: true }), rp('Sinjefes', { jefes: 0, dp: 0, rp: 400 }), firma(rp('Ñandú', { clase: '', conocida: 'PRIEST' }))],
    cdg: [cdg('Uno'), cdg('Dos', { faccion: 'X' }), cdg('Tres', { bajas: 9e6 }), cdg('Cuatro', { rango: 16 }), cdg('Cinco', { temporada: 2900 }), cdg('Seis', { temporada: 29000 }), cdg('Siete', { guild: null, clase: 'X' }), cdg('Ocho', { t: ahora + 86400 })],
    hojas: [hoja('Uno'), hoja('Dos', { gloria: -1 }), hoja('Tres', { rango: 0 }), hoja('Cuatro', { racha: 1e7 })],
  };
  const subir = async (x, u = U1) => (await como('authenticated', u, 'select public.wg_subir_addons($1::jsonb) r', [JSON.stringify({ rp: [], cdg: [], hojas: [], ...x })])).rows[0].r;
  await falla(() => como('anon', null, `select public.wg_subir_addons('{"rp":[],"cdg":[],"hojas":[]}'::jsonb)`), 'sin entrar no sube');
  const U4 = '44444444-4444-4444-4444-444444444444'; await db.exec(`insert into auth.users values ('${U4}')`);
  await falla(() => subir(L, U4), 'quien no es del Discord no sube');
  const r = await subir(L), revisa = { rp: A.revisarRp, cdg: A.revisarCdg, hojas: A.revisarHoja }, tablas = { rp: 'rp_fichas', cdg: 'cdg_jugadores', hojas: 'cdg_hojas' }, cerca = new Set();
  for (const t of ['rp', 'cdg', 'hojas']) {
    const js = L[t].map(x => revisa[t](x)).filter(Boolean), sql = (await como('anon', null, `select * from public.${tablas[t]}`)).rows, n = (x) => JSON.stringify(Object.fromEntries(Object.keys(js[0]).sort().map(k => [k, k === 'hora' ? new Date(x[k]).getTime() : x[k]])));
    assert.deepEqual(sql.map(n).sort(), js.map(n).sort(), t); assert.equal(r[t], js.length, t); cerca.add(js.length);
  }
  const est = async (p) => (await db.query('select estado, rp, clase from public.rp_fichas where personaje = $1', [p])).rows[0];
  assert.equal((await est('Sellado')).estado, 'ok'); assert.equal((await est('Tramposo')).estado, 'alterado'); assert.equal((await est('Visto')).estado, 'sin_verificar'); assert.equal((await est('Sinclase')).clase, 'DRUID');
  for (const p of ['Falso', 'Vistomucho', 'Viejo', 'Futuro', 'Cero', 'Con espacio', 'X<b>', 'Rara', 'Sinjefes']) assert.equal(await est(p), undefined, p);
  // gana lo más nuevo, y lo que apuntó otro nunca pisa una ficha sellada
  await subir({ rp: [rp('Sellado', { rp: 1, t: ahora })] }, U2); assert.equal((await est('Sellado')).rp, 900);
  await subir({ rp: [firma(rp('Sellado', { rp: 800, t: ahora - 5000 }))] }, U2); assert.equal((await est('Sellado')).rp, 900);
  await subir({ rp: [firma(rp('Sellado', { rp: 1200, t: ahora - 10 }))] }, U2); assert.equal((await est('Sellado')).rp, 1200);
  await subir({ rp: [firma(rp('Visto', { rp: 950, t: ahora - 9000 }))] }); assert.deepEqual([(await est('Visto')).estado, (await est('Visto')).rp], ['ok', 950]);
  bien('RaiderPoints y Campañas: mismas reglas en el servidor y en el navegador, y el sello manda');
  for (const q of [`insert into public.rp_fichas (personaje, reino, rp, dp, jefes, estado, hora) values ('Hack', 'Bennu', 1, 1, 1, 'ok', now())`, `select public.wg_sello('x')`]) await falla(() => como('authenticated', U1, q), q);
  for (const t of Object.values(tablas)) for (const q of [`update public.${t} set reino = 'x' returning 1`, `delete from public.${t} returning 1`]) { let n = 0; try { n = (await como('authenticated', U1, q)).rows.length; } catch { /* mejor */ } assert.equal(n, 0, q); }
  bien('nadie escribe en esas tablas a mano ni usa el servidor para fabricar sellos');
  const an = (u, g) => como('authenticated', u, `insert into public.anuncios (guild, reino, objetivo, dias, texto, contacto) values ($1, 'Bennu', 'ICC', 'L', 't', 'c')`, [g]);
  await falla(() => an(U4, 'Nadie'), 'sin ser miembro no anuncia'); await an(U1, 'Uno'); await an(U3, 'Tres'); await falla(() => an(U1, 'Otra'), 'uno por miembro');
  await falla(() => como('authenticated', U3, `insert into public.anuncios (autor, guild, reino, objetivo, dias, texto, contacto) values ('${U2}', 'Dos', 'B', 'x', 'x', 'x', 'x')`), 'a nombre de otro');
  assert.equal((await como('authenticated', U3, `update public.anuncios set guild = 'Hack' where autor = '${U1}' returning 1`)).rows.length, 0); assert.equal((await como('authenticated', U3, `delete from public.anuncios where autor = '${U1}' returning 1`)).rows.length, 0);
  assert.equal(await cuenta('anon', null, 'public.anuncios'), 2); assert.equal((await como('authenticated', U2, `delete from public.anuncios where autor = '${U1}' returning 1`)).rows.length, 1, 'el moderador sí');
  bien('reclutamiento: un anuncio por miembro, y solo lo toca su dueño o un moderador');
  const b = (await como('anon', null, `select public.wg_buscar('Sellado') r`)).rows[0].r; assert.ok(b.personajes.some(x => x.personaje === 'Sellado')); bien('la búsqueda encuentra a quien solo tiene puntos');
}
console.log(`\n${ok} pruebas correctas.`);
