// WargamesLogs - fases de los jefes de 3.3.5, por los hechizos que las marcan (comprobados con registros reales de ICC y El Sagrario Rubí).
// Cada regla: [clase de evento, hechizos, nombre de la fase que empieza ahí]
import { K } from './eventos.js';
const R = {
  'icc-marrowgar': [[K.AURA, [69076], 'Tormenta ósea'], [K.AURA_FIN, [69076], 'Suelo']],
  'icc-deathwhisper': [[K.AURA_FIN, [70842], 'Fase 2']],
  'icc-saurfang': [[K.AURA, [72737], 'Frenesí']],
  'icc-putricide': [[K.EMPIEZA, [71621, 72850, 72851, 72852], 'Fase 2'], [K.EMPIEZA, [71893, 73120, 73121, 73122], 'Fase 3']],
  'icc-lanathel': [[K.LANZA, [73070], 'Vuelo'], [K.AURA_FIN, [71772], 'Suelo']],
  'icc-sindragosa': [[K.EMPIEZA, [69712], 'Vuelo'], [K.EMPIEZA, [69649, 71056, 71057, 71058], 'Suelo'], [K.EMPIEZA, [73061, 73062, 73063, 73064], 'Fase final']],
  'icc-lichking': [[K.EMPIEZA, [68981, 74270, 74271, 74272], 'Transición 1'], [K.EMPIEZA, [72262], 'Fase 2', 'Transición 1'],
    [K.EMPIEZA, [72259, 74273, 74274, 74275], 'Transición 2'], [K.EMPIEZA, [72262], 'Fase 3', 'Transición 2']],
  'rs-halion': [[K.EMPIEZA, [74806, 75954, 75955, 75956], 'Fase 2'], [K.EMPIEZA, [75063], 'Fase 3']],
  'toc-anubarak': [[K.AURA, [66118, 67630, 68646, 68647], 'Fase 3']],
};
const INICIO = { 'icc-marrowgar': 'Suelo', 'icc-saurfang': 'Normal', 'icc-lanathel': 'Suelo', 'icc-sindragosa': 'Suelo', 'toc-anubarak': 'Fases 1 y 2' };
const VUELVEN = new Set(['Suelo', 'Vuelo', 'Tormenta ósea']); // las demás solo empiezan una vez

// -> [{ nombre, t0, t1 }] en ms desde el inicio de la pelea; [] si el jefe no tiene fases conocidas o no se pasó de la primera
export function fasesDe(pelea, E) {
  const reglas = R[pelea.clave];
  if (!reglas) return [];
  const por = new Map();
  E.hechizos.forEach((h, i) => reglas.forEach((r) => { if (r[1].includes(h[0])) (por.get(i) || por.set(i, []).get(i)).push(r); }));
  const l = [{ nombre: INICIO[pelea.clave] || 'Fase 1', t0: 0 }], hechas = new Set();
  for (let i = 0; i < E.n; i++) {
    const rs = por.get(E.h[i]); if (!rs) continue;
    for (const r of rs) {
      const u = l[l.length - 1];
      if (r[0] !== E.k[i] || u.nombre === r[2] || (r[3] && u.nombre !== r[3]) || (!VUELVEN.has(r[2]) && hechas.has(r[2]))) continue;
      if (u.nombre === 'Fase final' || E.t[i] < 3000 || pelea.duracion - E.t[i] < 3000) continue;
      l.push({ nombre: r[2], t0: E.t[i] }); hechas.add(r[2]); break;
    }
  }
  if (l.length < 2) return [];
  const veces = {}, n = {};
  for (const f of l) veces[f.nombre] = (veces[f.nombre] || 0) + 1;
  l.forEach((f, i) => { f.t1 = i + 1 < l.length ? l[i + 1].t0 : pelea.duracion; const k = f.nombre; if (veces[k] > 1) f.nombre = `${k} ${n[k] = (n[k] || 0) + 1}`; });
  return l;
}
