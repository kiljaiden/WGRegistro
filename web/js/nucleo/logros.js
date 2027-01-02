// WargamesLogs - logros de un personaje, sacados de sus peleas registradas. Cada uno dice cómo se consigue.
import { ENCUENTROS } from './jefes.js';
import { periodoDe } from './estadisticas.js';
const NOCHE = (f) => new Date(Date.parse(f) - 6 * 3600000).toISOString().slice(0, 10);
const FINALES = [['icc-lichking', 'Caída del Rey Exánime'], ['rs-halion', 'El Crepúsculo termina'], ['uld-yogg', 'El secreto de Ulduar'], ['uld-algalon', 'El observador'], ['toc-anubarak', 'Campeón del Torneo'], ['naxx-kelthuzad', 'El fin de Naxxramas'], ['eoe-malygos', 'El ojo de la magia'], ['ony-onyxia', 'Más que escamas']];
// parses: todas sus filas; primeras: Set de «informe|pelea» que fueron la primera muerte registrada de ese jefe en su reino
// -> [{ id, nivel: 1 bronce, 2 plata, 3 oro, nombre, como, clave?, fecha, avance?: [tiene, hace falta] }]
export function logros(parses, primeras = new Set()) {
  const l = [], ps = [...parses].sort((a, b) => a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0), k = ps.filter(x => x.resultado === 'muerte');
  if (!k.length) return l;
  const pon = (id, nivel, nombre, como, fecha, mas = {}) => l.push({ id, nivel, nombre, como, fecha, ...mas });
  const escala = (id, nombre, como, n, pasos, fechaDe) => { const i = pasos.filter(p => n >= p).length; if (i) pon(id, i, nombre, como(pasos[i - 1]), fechaDe(pasos[i - 1]), pasos[i] ? { avance: [n, pasos[i]] } : {}); };
  escala('jefes', 'Cazador de jefes', n => `${n} jefes muertos`, k.length, [10, 50, 200], n => k[n - 1].fecha);
  for (const [clave, nombre] of FINALES) {
    const mios = k.filter(x => x.clave === clave); if (!mios.length) continue;
    const h = mios.filter(x => x.dificultad === 'Heroico'), h25 = h.find(x => x.tam === 25), m = h25 || h[0] || mios[0];
    pon(clave, h25 ? 3 : h.length ? 2 : 1, nombre, `${m.encuentro} en ${m.tam} ${m.dificultad.toLowerCase()}`, m.fecha, { clave });
  }
  const bandas = new Map(); for (const x of k) { const c = [x.exp, x.banda, x.tam, x.dificultad].join('|'); if (!bandas.has(c)) bandas.set(c, new Map()); if (!bandas.get(c).has(x.clave)) bandas.get(c).set(x.clave, x.fecha); }
  const llenas = new Map();
  for (const [c, m] of bandas) { const [exp, banda, tam, dif] = c.split('|'), t = ENCUENTROS.filter(e => e.exp === +exp && e.banda === banda).length; if (t < 4 || m.size < t) continue; const nivel = dif === 'Heroico' ? (tam === '25' ? 3 : 2) : 1, v = llenas.get(banda); if (!v || nivel > v.nivel) llenas.set(banda, { nivel, tam, dif, fecha: [...m.values()].sort().pop() }); }
  for (const [banda, v] of llenas) pon('todo-' + banda, v.nivel, 'Conquista total', `Todos los jefes de ${banda} en ${v.tam} ${v.dif.toLowerCase()}`, v.fecha);
  const noches = new Map(); for (const x of ps) { const n = NOCHE(x.fecha); if (!noches.has(n)) noches.set(n, []); noches.get(n).push(x); }
  const limpias = [...noches.values()].filter(n => n.filter(x => x.resultado === 'muerte').length >= 6 && n.every(x => !x.muertes)).sort((a, b) => a[0].fecha < b[0].fecha ? -1 : 1);
  escala('intacto', 'Intacto', n => n === 1 ? 'Una noche con 6 jefes o más sin morir' : `${n} noches con 6 jefes o más sin morir`, limpias.length, [1, 5, 15], n => limpias[n - 1][0].fecha);
  const sem = [...new Set(k.map(x => periodoDe(x.fecha, 'week')))].sort(); let racha = 0, mejor = 0, ult = null; const cuando = {};
  for (const s of sem) { racha = ult && Date.parse(s) - Date.parse(ult) === 7 * 864e5 ? racha + 1 : 1; ult = s; if (racha > mejor) { mejor = racha; cuando[racha] = s; } }
  escala('constante', 'Constante', n => `${n} semanas seguidas matando jefes`, mejor, [4, 10, 25], n => cuando[n]);
  const notas = k.filter(x => x.nota >= 90); escala('brillante', 'Brillante', n => `${n} ${n === 1 ? 'pelea' : 'peleas'} con nota de 90 o más`, notas.length, [1, 10, 50], n => notas[n - 1].fecha);
  const corta = k.filter(x => x.interrupciones > 0), tot = corta.reduce((a, x) => a + x.interrupciones, 0);
  escala('silencio', 'Silencio', n => `${n} hechizos cortados en jefes muertos`, tot, [25, 150, 600], n => { let s = 0; return corta.find(x => (s += x.interrupciones) >= n).fecha; });
  const pri = k.filter(x => primeras.has(x.informe_id + '|' + x.pelea_id)); escala('primero', 'Pionero', n => n === 1 ? 'En la primera muerte registrada de un jefe en su reino' : `En ${n} primeras muertes registradas de su reino`, pri.length, [1, 5, 15], n => pri[n - 1].fecha);
  return l.sort((a, b) => b.nivel - a.nivel || (a.fecha < b.fecha ? 1 : -1));
}
export const NIVEL = ['', 'Bronce', 'Plata', 'Oro'];
