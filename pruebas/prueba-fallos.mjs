// Pruebas de fallos, preparación y consejos con registros hechos a mano. Uso: node pruebas/prueba-fallos.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { crearLector } from '../web/js/nucleo/lector.js';
import { empaquetar, desempaquetar } from '../web/js/nucleo/eventos.js';
import { REGLAS, fallosDe, preparacion } from '../web/js/nucleo/fallos.js';
import { consejos } from '../web/js/nucleo/consejos.js';
import { ENCUENTRO } from '../web/js/nucleo/jefes.js';
let ok = 0; const prueba = async (n, f) => { await f(); ok++; console.log('  ✓', n); };
const g = (n) => '0x' + n.toString(16).toUpperCase().padStart(16, '0'), N = ['0x0000000000000000', 'nil', '0x80000000'];
const J = [1, 2, 3, 4].map(i => [g(i), 'Jug' + i, '0x514']), jefe = (npc) => ['0xF13000' + npc.toString(16).toUpperCase().padStart(4, '0') + '000001', 'Jefe', '0xa48'];
const L = (seg, ev, s, d, ...x) => `12/30 21:${String(Math.floor(seg / 60)).padStart(2, '0')}:${(seg % 60).toFixed(3).padStart(6, '0')}  ${ev},${s[0]},"${s[1]}",${s[2]},${d[0]},"${d[1]}",${d[2]}${x.length ? ',' + x.join(',') : ''}`;
const hz = (t, s, d, id, v = 5000) => L(t, 'SPELL_DAMAGE', s, d, id, `"H${id}"`, '0x10', v, 0, 16, 0, 0, 0, 'nil', 'nil', 'nil');
const au = (t, s, d, id, n = 'A' + id, tipo = 'DEBUFF', ev = 'SPELL_AURA_APPLIED', ...x) => L(t, ev, s, d, id, `"${n}"`, '0x1', tipo, ...x);
const sw = (t, s, d, v = 100) => L(t, 'SWING_DAMAGE', s, d, v, 0, 1, 0, 0, 0, 'nil', 'nil', 'nil');
async function leer(npc, l, previas = []) {
  const B = jefe(npc), pelea = []; for (let t = 100; t <= 220; t += 5) for (const j of J) pelea.push([t, sw(t + .01, j, B)]);
  pelea.push([221, L(221, 'UNIT_DIED', N, B)]); // sin victoria, una banda de cuatro no cuenta como pelea
  const t = [...previas, ...pelea, ...l.map(x => [parseFloat(x.slice(6).split(':')[1]) * 60 + parseFloat(x.slice(12)), x])].sort((a, b) => a[0] - b[0]).map(x => x[1]);
  const r = crearLector({ anio: 2026 }); for (const x of t) r.linea(x);
  return Promise.all(r.fin().peleas.map(async p => ({ p, E: await desempaquetar(await empaquetar(p.ev)) })));
}
const de = (r, k) => Object.fromEntries((r.reglas.find(x => x.k === k) || { quienes: [] }).quienes.map(q => [q.guid, q.veces]));
console.log('Fallos');
await prueba('las reglas son de jefes que existen y no repiten nombre', () => { for (const [k, l] of Object.entries(REGLAS)) { assert.ok(ENCUENTRO[k] || ENCUENTRO.get?.(k), k); assert.equal(new Set(l.map(x => x.k)).size, l.length, k); } });
await prueba('golpes seguidos son un fallo, separados son dos, y se sabe si costó la vida', async () => {
  const B = jefe(36597), [{ p, E }] = await leer(36597, [hz(120, B, J[0], 73708), hz(121, B, J[0], 73708), hz(122, B, J[0], 73708), hz(150, B, J[0], 73708), hz(160, B, J[1], 73708), L(161, 'UNIT_DIED', N, J[1])]);
  const r = fallosDe(p, E); assert.deepEqual(de(r, 'profanar'), { [g(1)]: 2, [g(2)]: 1 });
  assert.equal(r.porJugador.get(g(2)).letal, 1); assert.equal(r.porJugador.get(g(1)).letal, 0); assert.equal(r.porJugador.get(g(3)), undefined);
});
await prueba('tumba: con la señal no es culpa suya, sin ella sí', async () => {
  const B = jefe(36853), [{ p, E }] = await leer(36853, [au(120, B, J[0], 70126), au(127, B, J[0], 70157), au(127.1, B, J[1], 70157)]);
  assert.deepEqual(de(fallosDe(p, E), 'tumba'), { [g(2)]: 1 });
});
await prueba('añublo: con tres esporas no es fallo, con menos sí, aunque se quiten en el mismo instante', async () => {
  const B = jefe(36626), l = [];
  for (const [j, n] of [[J[0], 3], [J[1], 2]]) { l.push(au(110, B, j, 69291)); for (let i = 2; i <= n; i++) l.push(au(110 + i * 10, B, j, 69291, 'A69291', 'DEBUFF', 'SPELL_AURA_APPLIED_DOSE', i)); l.push(au(179.95, B, j, 69291, 'A69291', 'DEBUFF', 'SPELL_AURA_REMOVED')); }
  for (const j of J.slice(0, 3)) l.push(hz(180, B, j, 71219));
  const [{ p, E }] = await leer(36626, l); assert.deepEqual(de(fallosDe(p, E), 'esporas'), { [g(2)]: 1, [g(3)]: 1 });
});
await prueba('la nova solo es fallo si golpea a dos o más a la vez', async () => {
  const B = jefe(37813), [{ p, E }] = await leer(37813, [hz(120, B, J[0], 72438), hz(150, B, J[1], 72438), hz(150.05, B, J[2], 72438)]);
  assert.deepEqual(de(fallosDe(p, E), 'nova'), { [g(2)]: 1, [g(3)]: 1 });
});
await prueba('el frasco sigue puesto después de morir y el resto no', async () => {
  const B = jefe(36612), frasco = (n) => au(n, J[0], J[0], 53760, 'Frasco de ira infinita', 'BUFF'), com = au(91, J[0], J[0], 57399, 'Bien alimentado', 'BUFF');
  // otro jugador se quita el suyo al momento: no por eso los demás duran poco
  const corto = [[80, au(80, J[1], J[1], 53760, 'Frasco de ira infinita', 'BUFF')], [81, au(81, J[1], J[1], 53760, 'Frasco de ira infinita', 'BUFF', 'SPELL_AURA_REMOVED')]];
  const [{ p, E }] = await leer(36612, [], [[85, frasco(85)], [88, L(88, 'UNIT_DIED', N, J[0])], [91, com], ...corto]);
  const r = Object.fromEntries(preparacion(p, E).map(x => [x.guid, x])); assert.equal(r[g(1)].frasco[0], 53760); assert.ok(r[g(1)].comida); assert.equal(r[g(2)].frasco, null);
});
await prueba('consejos: solo dice lo que el otro hace mejor, y nadie recibe consejos contra sí mismo', async () => {
  const inf = crearLector({ anio: 2026 }); for (const x of readFileSync(new URL('../ejemplos/WoWCombatLog-ejemplo.txt', import.meta.url), 'utf8').split('\n')) inf.linea(x);
  const p = inf.fin().peleas[0], ev = await desempaquetar(await empaquetar(p.ev)), js = p.jugadores.filter(f => f.rol === 'dps');
  for (const f of js) assert.deepEqual(consejos({ p, ev, f }, { p, ev, f }), [], f.nombre);
  for (const f of js) for (const x of consejos({ p, ev, f }, { p, ev, f: js[0] })) { assert.ok(x.titulo && x.texto && x.peso > 0); assert.ok(!/NaN|undefined|Infinity/.test(x.titulo + x.texto)); }
});
console.log(`\n${ok} pruebas correctas.`);
