// El almacén de la web contra el esquema de verdad en un Postgres local (nunca toca el publicado): guardar, abrir, en vivo, privados, borrar y fallos.
// Uso: node pruebas/prueba-supabase.mjs
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { crearBase, crearCliente } from './base-local.mjs';
const YO = '11111111-1111-1111-1111-111111111111', OTRO = '22222222-2222-2222-2222-222222222222';
const base = await crearBase();
await base.exec(`insert into auth.users values ('${YO}'), ('${OTRO}'); insert into public.miembros (usuario, discord_id) values ('${YO}', '1'), ('${OTRO}', '2')`);
let quien = YO, rota = null;
const { cliente, archivos, bajar } = crearCliente(base, () => quien, (t) => t === rota);
globalThis.window = { supabase: { createClient: () => cliente } };
globalThis.fetch = bajar;
const { CONFIG } = await import('../web/js/config.js'); CONFIG.supabaseUrl = 'https://falso'; CONFIG.supabaseAnonKey = 'x';
const { almacen } = await import('../web/js/almacen.js'), { crearLector } = await import('../web/js/nucleo/lector.js');
const leer = () => { const l = crearLector({ anio: 2026 }); for (const x of readFileSync(new URL('../ejemplos/WoWCombatLog-ejemplo.txt', import.meta.url), 'utf8').split('\n')) l.linea(x); return l.fin(); };
const db = await almacen(); assert.equal(db.tipo, 'supabase');
let ok = 0; const bien = (t) => { ok++; console.log('  ✓', t); };
const claves = () => [...archivos.keys()].sort(), deCubo = (b, id) => [`${b}:${YO}/${id}.json.gz`, ...[1, 2, 3].map(i => `${b}:${YO}/${id}/${i}.wge`)];
const es = async (u, f) => { const a = quien; quien = u; try { return await f(); } finally { quien = a; } };

const inf = leer(), n = inf.peleas[1].ev.n, meta = { titulo: 'x', guild: 'G%', reino: 'Bennu' }, id = await db.guardarInforme(inf, meta);
assert.deepEqual(claves(), deCubo('informes', id));
assert.ok(inf.peleas.every(p => p.eventos && !p.ev)); assert.equal((await db.obtenerEventos(meta, 2)).n, n);
const r = await es(null, () => db.obtenerInforme(id)); assert.ok(!('ev' in r.informe.peleas[0]) && r.informe.peleas[1].eventos === n); assert.equal((await es(null, () => db.obtenerEventos(r.meta, 2))).n, n);
bien('guarda el informe y un archivo de eventos por pelea, y cualquiera los abre');

const pj = inf.peleas[0].jugadores.find(f => f.clase).nombre;
const todo = await es(null, async () => ({ r: await db.ranking({ metrica: 'dps', exp: 3, desde: 0, limite: 100 }), p: await db.puntos({ metrica: 'dps', banda: inf.peleas[0].banda }), s: await db.specs({ metrica: 'dps' }), g: await db.progreso({ banda: inf.peleas[0].banda }),
  n: await db.noches('g%', 'bennu'), v: await db.vistos(), b: await db.buscar(pj.slice(0, 4)), c: await db.claves(), j: await db.personaje(pj, 'bennu'), gu: await db.guild('g%', ''), l: await db.listarInformes({ guild: 'G%' }), ra: await db.rapidas({ exp: 3 }) }));
assert.ok(todo.r.total > 5 && todo.p.total > 5 && todo.s.length > 3); assert.equal(todo.g[0].guild, 'G%'); assert.equal(todo.n.noches[0].peleas, 3);
assert.ok(todo.v.length && todo.b.personajes.length && todo.c.length && todo.j.length && todo.l.length === 1 && todo.ra.length); assert.equal(todo.gu.length, 3);
assert.ok(todo.j.every((x, i) => !i || x.fecha >= todo.j[i - 1].fecha)); assert.equal((await db.guild('_%', '')).length, 0);
bien('rankings, puntos, especializaciones, progreso, asistencia, fichas y búsqueda');

// quién lo ve
await db.cambiarVisibilidad(meta, 'enlace');
assert.deepEqual(claves(), deCubo('informes', id)); assert.equal((await es(null, () => db.listarInformes())).length, 0);
assert.equal((await es(null, () => db.obtenerInforme(id))).informe.peleas.length, 3);
await es(OTRO, () => assert.rejects(db.cambiarVisibilidad({ ...meta }, 'publico')));
await db.cambiarVisibilidad(meta, 'privado');
assert.deepEqual(claves(), deCubo('privados', id)); assert.equal(await es(null, () => db.obtenerInforme(id)), null); assert.equal(await es(OTRO, () => db.obtenerInforme(id)), null);
await es(OTRO, () => assert.rejects(db.obtenerEventos(meta, 1)));
const mio = await db.obtenerInforme(id); assert.equal((await db.obtenerEventos(mio.meta, 2)).n, n); assert.equal((await es(null, () => db.ranking({}))).total, 0);
rota = 'informes'; await assert.rejects(db.cambiarVisibilidad(meta, 'publico'), /falla/); rota = null;
assert.deepEqual(claves(), deCubo('privados', id)); assert.equal(meta.visibilidad, 'privado');
await db.cambiarVisibilidad(meta, 'publico'); assert.deepEqual(claves(), deCubo('informes', id)); assert.ok((await db.ranking({})).total > 5);
bien('público, solo con enlace y privado: cambian las filas y se mudan los archivos');

await es(OTRO, () => assert.rejects(db.borrarInforme(id)));
await db.borrarInforme(id); assert.equal(archivos.size, 0); await assert.rejects(db.obtenerEventos(meta, 2)); assert.equal((await base.query('select count(*)::int n from public.parses')).rows[0].n, 0);
const pri = { titulo: 'p', visibilidad: 'privado' }; await db.guardarInforme(leer(), pri); assert.deepEqual(claves(), deCubo('privados', pri.id)); await db.borrarInforme(pri.id); assert.equal(archivos.size, 0);
bien('al borrar no queda ningún archivo ni fila');

for (const t of ['parses', 'peleas', 'informes']) { rota = t; const otro = leer(); await assert.rejects(db.guardarInforme(otro, { titulo: 'y' }), /falla/); assert.equal(archivos.size, 0, t); assert.ok(otro.peleas[0].ev); }
rota = null;
bien('si falla a medias no deja restos, y se puede reintentar');

// en vivo: primero una pelea, luego tres
{
  const parte = (k) => { const i = leer(); i.peleas = i.peleas.slice(0, k); return i; }, m = { titulo: 'v', guild: 'Viva', reino: 'Bennu', en_vivo: true };
  await db.guardarInforme(parte(1), m); const antes = m.actualizado;
  assert.equal((await es(null, () => db.estadoInforme(m.id))).en_vivo, true);
  rota = 'wg_reemplazar'; await assert.rejects(db.actualizarInforme(leer(), m), /falla/); rota = null;
  assert.equal((await db.guild('Viva', '')).length, 1, 'un fallo no borra lo guardado');
  await new Promise(x => setTimeout(x, 5)); m.en_vivo = false; const tres = leer(); await db.actualizarInforme(tres, m, tres.peleas.slice(1));
  const e = await es(null, () => db.obtenerInforme(m.id)); assert.equal(e.informe.peleas.length, 3); assert.equal(e.meta.peleas_n, 3); assert.equal(e.meta.en_vivo, false); assert.ok(e.meta.actualizado > antes);
  assert.equal((await db.guild('Viva', '')).length, 3); assert.equal((await es(null, () => db.obtenerEventos(e.meta, 3))).n, e.informe.peleas[2].eventos);
  await es(OTRO, () => assert.rejects(db.actualizarInforme(leer(), m)));
  assert.deepEqual(claves(), deCubo('informes', m.id));
  bien('registro en vivo: crece sin repetir filas y solo lo cambia su dueño');
}
// lo nuevo por el mismo camino que usa la web
{
  const t = Math.floor(Date.now() / 1000) - 50, rp = Array.from({ length: 450 }, (_, i) => ({ personaje: 'Pj' + String.fromCharCode(97 + i % 26, 97 + Math.floor(i / 26) % 26), reino: 'Bennu', clase: 'MAGE', conocida: null, guild: 'G%', rp: 500 + i, dp: 1, jefes: 9, progreso: 'icc:9:25H', alterado: false, t, firma: null }));
  rp.forEach((x, i) => { x.personaje = x.personaje.slice(2) + 'x'.repeat(1 + Math.floor(i / 260)) + String.fromCharCode(97 + Math.floor(i / 26) % 26) + 'z'; });
  const unicos = new Set(rp.map(x => x.personaje)).size, cdg = [{ temporada: 24323, personaje: 'Ana', reino: 'Bennu', clase: 'MAGE', faccion: 'A', guild: 'G%', bajas: 3, capturas: 1, fortalezas: 0, avanzadas: 1, rango: 1, t }], hojas = [{ personaje: 'Ana', reino: 'Bennu', faccion: 'A', gloria: 9, rango: 1, bajas: 3, capturas: 1, defensas: 0, muertes: 0, racha: 1, t }];
  const r = await db.subirAddons({ rp, cdg, hojas }); assert.deepEqual([r.cdg, r.hojas], [1, 1]);
  await es(null, async () => { assert.equal((await db.rp()).length, unicos); assert.equal((await db.cdg(24323)).length, 1); assert.equal((await db.cdg(24324)).length, 0); assert.equal((await db.hojas())[0].gloria, 9); assert.deepEqual(await db.temporadas(), [{ temporada: 24323, jugadores: 1 }]); assert.ok((await db.buscar('Ana')).personajes.length); });
  await es(null, () => assert.rejects(db.subirAddons({ rp: [], cdg, hojas })));
  const a = { guild: 'Ge', reino: 'Bennu', objetivo: 'ICC', dias: 'L', texto: 't', contacto: 'c', busca: ['MAGE:fire'] };
  await db.guardarAnuncio(a); await db.guardarAnuncio({ ...a, objetivo: 'SR' }); await es(OTRO, () => db.guardarAnuncio({ ...a, guild: 'Ha' }));
  const l = await es(null, () => db.anuncios()); assert.equal(l.length, 2); assert.equal(l.find(x => x.autor === YO).objetivo, 'SR'); await db.borrarAnuncio(YO); assert.equal((await db.anuncios()).length, 1);
  const c = await es(null, () => db.carrera({ exp: 3 })), m = await es(null, () => db.mejores({ exp: 3 })); assert.ok(c.length && m.length);
  bien('carrera, marcas, RaiderPoints, Campañas y anuncios');
}
{
  const s = { guild: 'Ge', reino: 'Bennu', banda: 'ICC', tam: 25, dificultad: 'Heroico', nota: '', fecha: new Date(Date.now() + 864e5).toISOString() }, a = { personaje: 'Ana', clase: 'MAGE', spec: 'fire', estado: 'voy' };
  const idS = await db.guardarSalida(s); await db.apuntarse(idS, a); await db.apuntarse(idS, { ...a, estado: 'duda' }); await es(OTRO, () => db.apuntarse(idS, { ...a, personaje: 'Beto' }));
  await es(null, async () => { assert.equal((await db.salidas()).length, 1); const l = await db.apuntes([idS]); assert.equal(l.length, 2); assert.equal(l.find(x => x.autor === YO).estado, 'duda'); await assert.rejects(db.guardarSalida(s)); await assert.rejects(db.apuntarse(idS, a)); });
  await es(OTRO, async () => { await assert.rejects(db.guardarSalida({ ...s, id: idS, nota: 'x' })); await db.borrarSalida(idS); }); assert.equal((await db.salidas()).length, 1, 'otro no la borra');
  await assert.rejects(db.guardarSalida({ ...s, fecha: new Date(Date.now() - 864e5).toISOString() }), 'ni en el pasado'); await assert.rejects(db.guardarSalida({ ...s, fecha: new Date(Date.now() + 200 * 864e5).toISOString() }));
  await assert.rejects(db.apuntarse(idS, { ...a, personaje: '<b>x' })); await es(OTRO, () => db.desapuntarse(idS)); assert.equal((await db.apuntes([idS])).length, 1);
  for (let i = 0; i < 19; i++) await db.guardarSalida(s); await assert.rejects(db.guardarSalida(s), 'como mucho 20'); await db.borrarSalida(idS); assert.equal((await db.apuntes([idS])).length, 0);
  bien('calendario: cada uno pone y quita lo suyo, sin abusar');
  const t = Math.floor(Date.now() / 1000) - 50, piezas = [1, 3, 5, 7, 8, 9].map(r => ({ r, i: 50000 + r, n: 'Pieza ' + r, v: 264, c: 4, e: r > 3, h: 2, g: 1 })), x = { personaje: 'Ana', reino: 'Bennu', clase: 'MAGE', spec: 'fire', nivel: 264, t, piezas };
  const { revisarEquipo } = await import('../web/js/nucleo/equipo.js'), malos = [{ ...x, personaje: 'B<i' }, { ...x, personaje: 'Cesar', t: t + 90000 }, { ...x, personaje: 'Dora', piezas: piezas.slice(0, 3) }, { ...x, personaje: 'Eva', piezas: piezas.map(z => ({ ...z, n: '<script>' })) }];
  assert.equal(await db.subirEquipos([x, ...malos]), 1); assert.equal(await db.subirEquipos([{ ...x, t: t - 9, nivel: 1 }]), 0, 'lo viejo no pisa a lo nuevo');
  const g = await es(null, () => db.equipo('ana', 'bennu')), e = revisarEquipo(x); assert.deepEqual(g.piezas, e.piezas); assert.equal(g.nivel, 264); assert.ok(malos.every(m => !revisarEquipo(m)), 'la web rechaza lo mismo');
  await es(null, () => assert.rejects(db.subirEquipos([x]))); await es(null, async () => assert.ok(Array.isArray(await db.periodos({ tipo: 'week', exp: 3, limite: 4 }))));
  bien('equipo: gana lo más nuevo, y la base y la web rechazan lo mismo');
}
quien = null; await assert.rejects(db.guardarInforme(leer(), { titulo: 'z' }), /Solo los miembros/);
bien('sin entrar no se sube');
console.log(`\n${ok} pruebas correctas.`);
