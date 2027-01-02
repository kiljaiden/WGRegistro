// WargamesLogs - qué cambiar: compara los eventos de un jugador con los de otro de su misma especialización en el mismo jefe.
import { T } from './eventos.js';
import { unirPeleas, cantidades, actividad, auras, lanzamientos, actoresDe } from './analisis.js';
import { fallosDe } from './fallos.js';
function mirar({ p, ev, f }) {
  const U = unirPeleas([{ pelea: p, ev }]), san = f.rol === 'sanador', g = f.guid, dur = U.dur, jefe = (actoresDe(U).enemigos[0] || {}).clave || '';
  const t = cantidades(U, san ? 'sanacion' : 'dano', { de: g }), parte = new Map(t.hechizos.filter(h => !h.mascota).map(h => [h.nombre, h.total / Math.max(1, t.total.total)]));
  const arriba = (perj, cond, a) => new Map(auras(U, { de: g, a }, perj, cond).map(x => [x.nombre, { id: x.id, v: x.ms / dur }]));
  const l = lanzamientos(U, { de: g }).find(x => x.clave === g), F = fallosDe(p, ev).porJugador.get(g);
  const banda = new Map(auras(U, { a: jefe }, true, x => x.tipo === T.ENEMIGO).map(x => [x.nombre, x.ms / dur]));
  return { san, parte, banda, sobre: t.total.sobre / Math.max(1, t.total.total + t.total.sobre), perj: arriba(true, x => x.tipo === T.ENEMIGO, jefe), prop: arriba(false, x => x.clave === g, g),
    lanza: new Map((l ? l.hechizos : []).map(h => [h.nombre, { id: h.id, v: h.veces.length / (dur / 60000) }])), act: actividad(U, {}).get(g) || 0, poc: f.pociones || 0, fallos: F ? F.veces : 0, letal: F ? F.letal : 0 };
}
const pc = (x) => Math.round(x * 100) + ' %', n1 = (x) => x.toFixed(1).replace('.', ',');
// a y b: { p: pelea, ev, f: jugador }. -> [{ id, titulo, texto, peso }] de lo más importante a lo menos; solo lo que 'a' hace peor
export function consejos(a, b) {
  const A = mirar(a), B = mirar(b), l = [];
  const pon = (id, titulo, texto, peso) => l.push({ id, titulo, texto, peso });
  if (A.act < B.act - .04) pon(0, 'Para menos', `Estuviste activo el ${pc(A.act)} de la pelea, frente al ${pc(B.act)}.`, (B.act - A.act) * 3);
  const ya = new Set();
  for (const [n, x] of B.perj) { const v = (A.perj.get(n) || { v: 0 }).v; const deUno = !B.parte.get(n) && (A.banda.get(n) || 0) > v + .3; // ya lo pone otro de la banda y con uno basta
    if (x.v >= .5 && v < x.v - .08 && !deUno) { ya.add(n); pon(x.id, v ? `Renueva antes ${n}` : `Usa ${n}`, `En el jefe lo tuviste puesto el ${pc(v)} del tiempo, frente al ${pc(x.v)}.`, (x.v - v) * (.6 + (B.parte.get(n) || 0) * 4)); } }
  // solo beneficios que se lanzan: los de abalorios y efectos al azar no se eligen
  for (const [n, x] of B.prop) { const v = (A.prop.get(n) || { v: 0 }).v; if (!ya.has(n) && B.lanza.has(n) && x.v >= .25 && x.v < .97 && v > 0 && v < x.v - .1) { ya.add(n); pon(x.id, `Mantén ${n}`, `Lo llevaste el ${pc(v)} del tiempo, frente al ${pc(x.v)}.`, (x.v - v) * .7); } }
  // los daños con el tiempo no se miden por lanzamientos (algunos se renuevan solos), sino por el tiempo puestos
  for (const [n, x] of B.lanza) { const v = (A.lanza.get(n) || { v: 0 }).v, q = B.parte.get(n) || 0; if (!ya.has(n) && !B.perj.has(n) && q >= .05 && x.v >= .5 && v < x.v * .8) pon(x.id, v ? `Lanza más ${n}` : `Te falta ${n}`, `${n1(v)} por minuto, frente a ${n1(x.v)}. Es el ${pc(q)} de su ${B.san ? 'sanación' : 'daño'}.`, q * (1 - v / x.v) * 3); }
  if (B.poc > A.poc) pon(53908, 'Toma más pociones', `Tomaste ${A.poc}, frente a ${B.poc}. Una justo antes de empezar y otra en la pelea.`, .35);
  if (A.fallos > B.fallos + 1 || A.letal > B.letal) pon(0, 'Evita más golpes', A.letal > B.letal ? 'Un fallo que se podía evitar te costó la vida.' : `Tuviste ${A.fallos} fallos evitables, frente a ${B.fallos}.`, A.letal > B.letal ? 2 : .4);
  if (A.san && A.sobre > B.sobre + .1) pon(0, 'Menos sobresanación', `El ${pc(A.sobre)} de tu sanación sobró, frente al ${pc(B.sobre)}.`, .3);
  return l.sort((x, y) => y.peso - x.peso).slice(0, 7);
}
