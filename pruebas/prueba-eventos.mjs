// Pruebas de los eventos y sus cálculos con el log de ejemplo. Uso: node pruebas/prueba-eventos.mjs
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { crearLector } from '../web/js/nucleo/lector.js';
import { empaquetar, desempaquetar, K, M, T } from '../web/js/nucleo/eventos.js';
import { unirPeleas, cantidades, auras, juntar, actividad, listar, lanzamientos, cortes } from '../web/js/nucleo/analisis.js';
import { fasesDe } from '../web/js/nucleo/fases.js';
let ok = 0; const prueba = async (n, f) => { await f(); ok++; console.log('  ✓', n); };
const leer = (t) => { const l = crearLector({ anio: 2026 }); for (const x of t.split('\n')) l.linea(x); return l.fin(); };
const inf = leer(readFileSync(new URL('../ejemplos/WoWCombatLog-ejemplo.txt', import.meta.url), 'utf8'));
const lista = []; for (const p of inf.peleas) lista.push({ pelea: p, ev: await desempaquetar(await empaquetar(p.ev)) });
console.log('Eventos');
await prueba('los totales por jugador son los mismos que los del resumen, pelea a pelea', () => {
  for (const x of lista) { const U = unirPeleas([x]);
    for (const [modo, campo] of [['dano', 'dano'], ['sanacion', 'sanacion'], ['recibido', 'recibido']]) {
      const m = new Map(cantidades(U, modo, {}).actores.map(a => [a.clave, a.total]));
      for (const j of x.pelea.jugadores) assert.equal(m.get(j.guid) || 0, j[campo], `${x.pelea.nombre} ${j.nombre} ${campo}`);
    }
    const a = actividad(U, {}); for (const j of x.pelea.jugadores) assert.ok(Math.abs((a.get(j.guid) || 0) - j.activoPct) < 0.02, 'activo ' + j.nombre);
  }
});
await prueba('varias peleas juntas suman lo de cada una, y dos tramos suman el total', () => {
  const U = unirPeleas(lista), t = cantidades(U, 'dano', {}).total.total;
  assert.equal(t, inf.peleas.reduce((x, p) => x + p.jugadores.reduce((y, j) => y + j.dano, 0), 0));
  const c = U.dur / 2 + .5;
  assert.equal(cantidades(U, 'dano', { t0: 0, t1: c }).total.total + cantidades(U, 'dano', { t0: c, t1: U.dur }).total.total, t);
});
await prueba('por hechizo y por objetivo suman lo mismo, y los filtros solo dejan lo pedido', () => {
  const U = unirPeleas([lista[0]]), r = cantidades(U, 'dano', {}), s = (l) => l.reduce((x, y) => x + y.total, 0);
  assert.equal(s(r.hechizos), r.total.total); assert.equal(s(r.otros), r.total.total);
  const f = inf.peleas[0].jugadores.find(j => j.nombre === 'Flechazo');
  const q = cantidades(U, 'dano', { de: f.guid }); assert.equal(q.total.total, f.dano); assert.equal(q.actores.length, 1);
  assert.ok(q.hechizos.some(h => h.mascota), 'la mascota va con su dueño');
});
await prueba('rechaza archivos rotos', async () => {
  const b = await empaquetar(inf.peleas[0].ev);
  await assert.rejects(desempaquetar(b.slice(0, 5))); await assert.rejects(desempaquetar(new Uint8Array(100)));
  await assert.rejects(desempaquetar(await empaquetar({ ...inf.peleas[0].ev, n: 9e9 })));
  await assert.rejects(desempaquetar(await empaquetar({ ...inf.peleas[0].ev, actores: [] })));
});

// ---- log hecho a mano: auras, escudos, fases y curas tardías
const g = (n) => '0x' + n.toString(16).toUpperCase().padStart(16, '0'), A = [g(1), 'Curador', '0x514'], B = [g(2), 'Tanque', '0x514'], J = ['0xF130008EF5000001', 'Rey', '0xa48'];
const L = (seg, ev, s, d, ...x) => `12/30 21:${String(Math.floor(seg / 60)).padStart(2, '0')}:${(seg % 60).toFixed(3).padStart(6, '0')}  ${ev},${s[0]},"${s[1]}",${s[2]},${d[0]},"${d[1]}",${d[2]}${x.length ? ',' + x.join(',') : ''}`;
const N = ['0x0000000000000000', 'nil', '0x80000000'], sw = (t, s, d, v, abs = 0) => L(t, 'SWING_DAMAGE', s, d, v, 0, 1, 0, 0, abs, 'nil', 'nil', 'nil');
const texto = [
  L(0, 'SPELL_AURA_APPLIED', A, B, 48161, '"Entereza"', '0x2', 'BUFF'), L(5, 'SPELL_AURA_APPLIED', A, B, 48066, '"Escudo"', '0x2', 'BUFF'),
  sw(10, B, J, 100), sw(11, J, B, 500, 300), L(12, 'SWING_MISSED', J, B, 'ABSORB', 200), L(13, 'SPELL_AURA_REMOVED', A, B, 48066, '"Escudo"', '0x2', 'BUFF'), sw(14, J, B, 500, 50),
  L(15, 'SPELL_AURA_REMOVED', A, B, 17, '"Otro"', '0x2', 'BUFF'), L(20, 'SPELL_AURA_APPLIED', B, J, 7386, '"Hender"', '0x1', 'DEBUFF'), L(20.1, 'SPELL_AURA_APPLIED_DOSE', B, J, 7386, '"Hender"', '0x1', 'DEBUFF', 2),
  L(25, 'SPELL_CAST_START', J, N, 74270, '"Invierno"', '0x10'), L(26, 'SPELL_CAST_START', J, N, 72007, '"Descarga"', '0x10'), L(27, 'SPELL_INTERRUPT', B, J, 6552, '"Zurrar"', '0x1', 72007, '"Descarga"', 16),
  L(30, 'SPELL_AURA_REMOVED', B, J, 7386, '"Hender"', '0x1', 'DEBUFF'), L(35, 'SPELL_CAST_START', J, N, 72262, '"Temblor"', '0x1'),
  L(36, 'SPELL_HEAL', A, B, 48071, '"Sanación"', '0x2', 1000, 400, 0, 'nil'), sw(40, B, J, 100), L(40, 'UNIT_DIED', N, B), L(45, 'SPELL_HEAL', A, B, 48071, '"Sanación"', '0x2', 700, 0, 0, '1'),
  sw(200, ['0xF130000001000001', 'Rata', '0x10a48'], N, 1),
].join('\n');
const p = leer(texto).peleas[0], ev = await desempaquetar(await empaquetar(p.ev)), U = unirPeleas([{ pelea: p, ev }]), cura = p.jugadores.find(j => j.nombre === 'Curador');
await prueba('los escudos cuentan como sanación de quien los puso, mientras duran', () => { assert.equal(cura.escudos, 500); assert.equal(cura.sanacion, 1100); });
await prueba('lo curado tras el final no cuenta', () => { assert.equal(p.duracion, 30000); assert.equal(cantidades(U, 'sanacion', {}).total.total, 1100); });
await prueba('beneficios: los de antes del combate, los que se quitan y los perjuicios del jefe', () => {
  const b = new Map(auras(U, {}, false, x => x.tipo === T.JUGADOR).map(r => [r.id, r]));
  assert.equal(b.get(48161).ms, 30000); assert.equal(b.get(48066).ms, 3000); assert.equal(b.get(17).ms, 5000);
  const d = auras(U, {}, true, x => x.tipo === T.ENEMIGO); assert.equal(d.length, 1); assert.equal(d[0].ms, 10000);
  assert.equal(auras(U, { t0: 12000, t1: 14000 }, true, x => x.tipo === T.ENEMIGO)[0].ms, 2000);
  assert.deepEqual(juntar([[5, 8], [0, 3], [2, 4]]), [[0, 4], [5, 8]]);
});
await prueba('interrupciones: qué se cortó, con qué y cuántas se empezaron', () => { const c = cortes(U, {}); assert.equal(c[0].id, 72007); assert.equal(c[0].empezo, 1); assert.equal(c[0].libres, 0); assert.equal(c[0].lista[0].con.id, 6552); });
await prueba('los hechizos con tiempo de lanzamiento se cuentan al empezar', () => { const e = lanzamientos(U, {}, true)[0]; assert.deepEqual(e.hechizos.map(h => h.id).sort(), [72007, 72262, 74270]); });
await prueba('fases del Rey Exánime', () => assert.deepEqual(fasesDe(p, ev).map(f => [f.nombre, f.t0]), [['Fase 1', 0], ['Transición 1', 15000], ['Fase 2', 25000]]));
await prueba('lista de eventos con filtro y páginas', () => { const r = listar(U, {}, new Set([K.DANO]), '', 1, 2); assert.equal(r.total, 4); assert.equal(r.lista.length, 2); assert.equal(listar(U, {}, null, 'temblor', 0, 9).total, 1); assert.ok(lanzamientos(U, {}).length >= 0 && M.HECHO); });
console.log(`\n${ok} pruebas correctas.`);
