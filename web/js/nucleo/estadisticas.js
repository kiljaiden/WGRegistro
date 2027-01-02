// WargamesLogs - rankings, percentiles, puntos y asistencia calculados en el navegador (modo local).
// En Supabase los hacen las funciones wg_* de supabase/esquema.sql; pruebas/prueba-sql.mjs comprueba que dan lo mismo.

const min = (x) => (x || '').toLowerCase();
const quien = (x) => min(x.personaje) + '|' + min(x.reino);
const deSpec = (x) => [x.clave, x.tam, x.dificultad, x.clase, x.spec || ''].join('|');
const r2 = (x) => x == null ? null : Math.round((x + Number.EPSILON) * 100) / 100;
const agrupar = (l, k) => { const m = new Map(); for (const x of l) { const c = k(x); if (!m.has(c)) m.set(c, []); m.get(c).push(x); } return m; };
const cmp = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const porPartes = (a, b) => { const x = a.split('|'), y = b.split('|'); for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return cmp(x[i], y[i]); return 0; };
const percentil = (menos, iguales, otros) => otros ? r2((menos + 0.5 * iguales) * 100 / otros) : null;

const muertes = (ps, f) => ps.filter(x => x.resultado === 'muerte' && x.publico !== false &&
  (!f.exp || x.exp === +f.exp) && (!f.clave || x.clave === f.clave) && (!f.banda || x.banda === f.banda) && (!f.bandas || f.bandas.includes(x.banda)) && (!f.tam || x.tam === +f.tam) &&
  (!f.dificultad || x.dificultad === f.dificultad) && (!f.clase || x.clase === f.clase) && (!f.spec || x.spec === f.spec));
const deReino = (f) => (x) => !f.reino || min(x.reino) === min(f.reino);
// la mejor marca de cada uno; a igualdad, la primera en el tiempo
function mejores(l, k, v) {
  const m = new Map();
  for (const x of l) { if (v(x) == null) continue; const c = k(x), a = m.get(c); if (!a || v(x) > v(a) || (v(x) === v(a) && cmp(x.fecha, a.fecha) < 0)) m.set(c, x); }
  return [...m.values()];
}
const pagina = (l, f) => ({ total: l.length, filas: l.slice(f.desde || 0, (f.desde || 0) + Math.min(f.limite || 100, 500)) });

// [{clave, tam, dificultad, clase, spec, metrica, valor, personaje?, reino?}] -> [{percentil, pos, n, puntos}]
export function posiciones(ps, lista) {
  const indice = agrupar(ps.filter(x => x.resultado === 'muerte' && x.publico !== false), x => deSpec(x) + '|' + x.metrica);
  const marcas = new Map();
  return lista.map((q) => {
    const k = deSpec(q) + '|' + q.metrica;
    if (!marcas.has(k)) marcas.set(k, mejores(indice.get(k) || [], quien, x => x[q.metrica]));
    const otros = marcas.get(k).filter(x => !q.personaje || quien(x) !== quien(q)).map(x => x[q.metrica]);
    const menos = otros.filter(v => v < q.valor).length, iguales = otros.filter(v => v === q.valor).length, tope = Math.max(q.valor, ...otros);
    return { percentil: percentil(menos, iguales, otros.length), pos: otros.length - menos - iguales + 1, n: otros.length + 1, puntos: tope ? r2(100 * q.valor / tope) : null };
  });
}

export function ranking(ps, f) {
  const met = f.metrica || 'dps', porValor = met === 'dps' || met === 'hps', v = (x) => x[met];
  const m = mejores(muertes(ps, f).filter(x => !porValor || x.metrica === met), x => quien(x) + '|' + deSpec(x), v);
  const perc = new Map();
  for (const g of agrupar(m, deSpec).values()) for (const x of g) perc.set(x, porValor ? percentil(g.filter(y => v(y) < v(x)).length, g.filter(y => v(y) === v(x)).length - 1, g.length - 1) : null);
  const u = mejores(m.filter(deReino(f)), quien, v).sort((a, b) => v(b) - v(a) || cmp(a.fecha, b.fecha) || porPartes(quien(a), quien(b)));
  return pagina(u.map((x, i) => ({ ...x, rango: i + 1, valor: v(x), percentilVivo: perc.get(x) })), f);
}

export function puntos(ps, f) {
  const met = f.metrica || 'dps', v = (x) => x[met], l = muertes(ps, f).filter(x => x.metrica === met), deQuien = (x) => [quien(x), x.clase, x.spec || ''].join('|');
  const m = mejores(l, x => deQuien(x) + '|' + x.clave, v), suma = new Map();
  for (const g of agrupar(m, x => [x.clave, x.clase, x.spec || ''].join('|')).values()) {
    const tope = Math.max(...g.map(v));
    for (const x of g) {
      const k = deQuien(x), s = suma.get(k) || { puntos: 0, jefes: 0, percs: [] };
      s.puntos += tope ? 100 * v(x) / tope : 0; s.jefes++;
      if (g.length > 1) s.percs.push((g.filter(y => v(y) < v(x)).length + 0.5 * (g.filter(y => v(y) === v(x)).length - 1)) * 100 / (g.length - 1));
      suma.set(k, s);
    }
  }
  const ultimo = new Map();
  for (const x of l) { const a = ultimo.get(deQuien(x)); if (!a || cmp(x.fecha, a.fecha) > 0) ultimo.set(deQuien(x), x); }
  const filas = [...suma].map(([k, s]) => {
    const { personaje, reino, guild, clase, spec, rol } = ultimo.get(k);
    return { k, personaje, reino, guild, clase, spec, rol, puntos: r2(s.puntos), jefes: s.jefes, media: s.percs.length ? r2(s.percs.reduce((a, b) => a + b, 0) / s.percs.length) : null };
  }).filter(deReino(f)).sort((a, b) => b.puntos - a.puntos || porPartes(a.k, b.k));
  return pagina(filas.map(({ k, ...x }, i) => ({ ...x, rango: i + 1 })), f);
}

// percentil interpolado, como percentile_cont de Postgres
export function cuantil(l, p) { const o = [...l].sort((a, b) => a - b), i = (o.length - 1) * p, a = Math.floor(i); return o.length ? o[a] + ((o[a + 1] ?? o[a]) - o[a]) * (i - a) : null; }
export function specs(ps, f) {
  const met = f.metrica || 'dps', m = mejores(muertes(ps, f).filter(x => x.metrica === met && x.clase), x => quien(x) + '|' + [x.clave, x.clase, x.spec || ''].join('|'), x => x[met]);
  const tope = new Map();
  for (const x of m) tope.set(x.clave, Math.max(tope.get(x.clave) || 0, x[met]));
  return [...agrupar(m, x => x.clase + '|' + (x.spec || '')).values()].map((g) => {
    const l = g.map(x => f.clave ? x[met] : 100 * x[met] / (tope.get(x.clave) || 1)), q = (p) => r2(cuantil(l, p));
    return { clase: g[0].clase, spec: g[0].spec || null, n: l.length, p25: q(0.25), p50: q(0.5), p75: q(0.75), p95: q(0.95), max: r2(Math.max(...l)) };
  }).sort((a, b) => b.p50 - a.p50 || cmp(a.clase, b.clase) || cmp(a.spec || '', b.spec || ''));
}

export function progreso(peleas, f) {
  const l = peleas.filter(x => x.publico !== false && x.resultado === 'muerte' && x.guild && (!f.exp || x.exp === +f.exp) && (!f.banda || x.banda === f.banda) && (!f.bandas || f.bandas.includes(x.banda)) && (!f.tam || x.tam === +f.tam)).filter(deReino(f));
  return [...agrupar(l, x => [min(x.guild), min(x.reino), x.dificultad].join('|'))].sort((a, b) => cmp(a[0], b[0])).map(([, g]) => {
    const primeras = [...agrupar(g, x => x.clave).values()].map(h => h.map(x => x.fecha).sort()[0]);
    return { guild: g[0].guild, reino: g[0].reino, dificultad: g[0].dificultad, jefes: primeras.length, ultima: primeras.sort().pop() };
  });
}
// de las filas de progreso a la clasificación: primero los jefes en la dificultad más alta; a igualdad, quien llegó antes
const ORDEN = ['Mítico', 'Heroico', 'Normal', 'Buscador'];
export function clasificar(filas) {
  const l = [...agrupar(filas, x => min(x.guild) + '|' + min(x.reino)).values()].map((g) => {
    const por = Object.fromEntries(g.map(x => [x.dificultad, x])), alta = ORDEN.find(d => por[d]) || g[0].dificultad;
    return { guild: g[0].guild, reino: g[0].reino, por, ultima: por[alta].ultima };
  });
  const n = (x, d) => (x.por[d] || {}).jefes || 0;
  l.sort((a, b) => { for (const d of ORDEN) if (n(a, d) !== n(b, d)) return n(b, d) - n(a, d); return cmp(a.ultima, b.ultima); });
  return l.map((x, i) => ({ ...x, rango: i + 1 }));
}

const nocheDe = (fecha) => new Date(Date.parse(fecha) - 6 * 3600000).toISOString().slice(0, 10);
export function noches(ps, guild, reino) {
  const l = ps.filter(x => x.publico !== false && min(x.guild) === min(guild) && (!reino || min(x.reino) === min(reino)));
  const porNoche = [...agrupar(l, x => nocheDe(x.fecha))].sort((a, b) => cmp(b[0], a[0])).slice(0, 30);
  const jugadores = [];
  for (const [noche, g] of porNoche) for (const [personaje, h] of [...agrupar(g, x => x.personaje)].sort((a, b) => cmp(a[0], b[0]))) {
    const u = h.reduce((a, b) => cmp(b.fecha, a.fecha) > 0 ? b : a);
    const conRaza = h.filter(x => x.raza).reduce((a, b) => !a || cmp(b.fecha, a.fecha) > 0 ? b : a, null);
    jugadores.push({ noche, personaje, reino: u.reino, n: h.length, notas: h.reduce((s, x) => s + (x.nota || 0), 0), muertes: h.reduce((s, x) => s + (x.muertes || 0), 0), clase: u.clase, spec: u.spec, rol: u.rol, raza: conRaza ? conRaza.raza : null });
  }
  return { noches: porNoche.map(([noche, g]) => ({ noche, bandas: [...new Set(g.map(x => x.banda))].sort().join(' + '), informe_id: g.map(x => x.informe_id).sort()[0], peleas: new Set(g.map(x => x.informe_id + '|' + x.pelea_id)).size })), jugadores };
}

export function vistos(peleas) {
  return [...agrupar(peleas.filter(x => x.publico !== false && x.resultado === 'muerte'), x => [x.exp, x.banda, x.tam, x.dificultad].join('|')).values()]
    .map(g => ({ exp: g[0].exp, banda: g[0].banda, tam: g[0].tam, dificultad: g[0].dificultad, n: g.length })).sort((a, b) => b.n - a.n || cmp(a.banda, b.banda) || a.tam - b.tam || cmp(a.dificultad, b.dificultad));
}

// La carrera: de cada guild, jefe, tamaño y dificultad, la primera muerte y la más rápida (wg_carrera)
const porLlegada = (a, b) => cmp(a.fecha, b.fecha) || cmp(a.informe_id, b.informe_id) || a.pelea_id - b.pelea_id;
const corta = ({ fecha, duracion, informe_id, pelea_id }) => ({ fecha, duracion, informe_id, pelea_id });
export function carrera(peleas, f) {
  const l = peleas.filter(x => x.publico !== false && x.resultado === 'muerte' && (!f.exp || x.exp === +f.exp) && (!f.bandas || f.bandas.includes(x.banda)) && (!f.clave || x.clave === f.clave) &&
    (!f.tam || x.tam === +f.tam) && (!f.dificultad || x.dificultad === f.dificultad)).filter(deReino(f));
  return [...agrupar(l, x => [min(x.guild), min(x.reino), x.clave, x.tam, x.dificultad].join('|'))].map(([k, g]) => {
    const p = [...g].sort(porLlegada)[0], m = [...g].sort((a, b) => a.duracion - b.duracion || porLlegada(a, b))[0];
    return { k, guild: p.guild, reino: p.reino, clave: p.clave, encuentro: p.encuentro, banda: p.banda, tam: p.tam, dificultad: p.dificultad, n: g.length, primera: corta(p), mejor: corta(m) };
  }).sort((a, b) => cmp(a.primera.fecha, b.primera.fecha) || porPartes(a.k, b.k)).map(({ k, ...x }) => x);
}
// el número 1 de cada jefe en DPS y HPS (wg_mejores)
export function mejoresMarcas(ps, f) {
  const l = muertes(ps, f).filter(x => x.metrica).sort((a, b) => b[b.metrica] - a[a.metrica] || porLlegada(a, b) || cmp(a.personaje, b.personaje)), m = new Map();
  for (const x of l) { const k = x.clave + '|' + x.metrica; if (!m.has(k)) m.set(k, { clave: x.clave, metrica: x.metrica, valor: x[x.metrica], personaje: x.personaje, reino: x.reino, guild: x.guild, clase: x.clase, spec: x.spec, informe_id: x.informe_id, pelea_id: x.pelea_id }); }
  return [...m].sort((a, b) => porPartes(a[0], b[0])).map(x => x[1]);
}
// de las filas de la carrera (un solo tamaño y dificultad) a las guilds: más jefes primero; a igualdad, quien llegó antes
export function tablaCarrera(filas) {
  const l = [...agrupar(filas.filter(x => x.guild), x => min(x.guild) + '|' + min(x.reino)).values()].map(g => ({
    guild: g[0].guild, reino: g[0].reino, jefes: new Map(g.map(x => [x.clave, x])), ultima: g.map(x => x.primera.fecha).sort().pop(), suma: g.reduce((a, x) => a + x.mejor.duracion, 0),
  }));
  return l.sort((a, b) => b.jefes.size - a.jefes.size || cmp(a.ultima, b.ultima)).map((x, i) => ({ ...x, rango: i + 1 }));
}
export const porVelocidad = (tabla) => [...tabla].sort((a, b) => b.jefes.size - a.jefes.size || a.suma - b.suma).map((x, i) => ({ ...x, rango: i + 1 }));

// Qué jefes cayeron y cuáles no en cada informe (wg_resumen): { id: [{clave, encuentro, banda, tam, dificultad, muerto}] } en el orden en que se probaron
export function resumenes(peleas, ids) {
  const de = agrupar(peleas.filter(x => ids.includes(x.informe_id)), x => x.informe_id);
  return Object.fromEntries([...de].map(([id, g]) => [id, [...agrupar([...g].sort((a, b) => a.pelea_id - b.pelea_id), x => [x.clave, x.tam, x.dificultad].join('|')).values()].map(l => ({
    clave: l[0].clave, encuentro: l[0].encuentro, banda: l[0].banda, tam: l[0].tam, dificultad: l[0].dificultad, muerto: l.some(x => x.resultado === 'muerte') }))]));
}

// Lo mejor de cada semana o mes (wg_periodos)
export function periodoDe(fecha, tipo) {
  const d = new Date(Date.parse(fecha) - 6 * 3600000);
  return tipo === 'month' ? d.toISOString().slice(0, 7) + '-01' : new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - (d.getUTCDay() + 6) % 7)).toISOString().slice(0, 10);
}
export function periodos(peleas, ps, f) {
  const exp = +(f.exp || 3), k = peleas.filter(x => x.publico !== false && x.resultado === 'muerte' && x.exp === exp).sort(porLlegada), marca = new Map();
  for (const x of k) { const c = [x.clave, x.tam, x.dificultad].join('|'); x.antes = marca.get(c) ?? null; marca.set(c, Math.min(x.duracion, x.antes ?? Infinity)); }
  const q = agrupar(ps.filter(x => x.publico !== false && x.resultado === 'muerte' && x.exp === exp && x.metrica && x.nota != null && ['tanque', 'sanador', 'dps'].includes(x.rol)), x => periodoDe(x.fecha, f.tipo));
  return [...agrupar(k, x => periodoDe(x.fecha, f.tipo))].sort((a, b) => cmp(b[0], a[0])).slice(0, Math.min(f.limite || 1, 24)).map(([desde, g]) => {
    const r = g.filter(x => x.antes != null && x.duracion < x.antes).sort((a, b) => (b.antes - b.duracion) / b.antes - (a.antes - a.duracion) / a.antes || porLlegada(a, b))[0];
    const gs = [...agrupar(g.filter(x => x.guild), x => min(x.guild) + '|' + min(x.reino))].sort((a, b) => b[1].length - a[1].length || porPartes(a[0], b[0]))[0];
    const jugadores = {};
    for (const [rol, l] of agrupar(q.get(desde) || [], x => x.rol)) {
      const m = [...agrupar(l, quien)].filter(x => x[1].length >= 4).map(([c, h]) => ({ c, h, s: h.reduce((a, x) => a + x.nota, 0) })).sort((a, b) => b.s / b.h.length - a.s / a.h.length || b.h.length - a.h.length || porPartes(a.c, b.c))[0];
      if (!m) continue;
      const o = [...m.h].sort((a, b) => cmp(b.fecha, a.fecha) || cmp(a.informe_id, b.informe_id) || a.pelea_id - b.pelea_id), u = o[0];
      jugadores[rol] = { personaje: u.personaje, reino: u.reino, guild: u.guild, clase: u.clase, spec: u.spec, rol, raza: (o.find(x => x.raza) || {}).raza || null, n: o.length, nota: Math.round(m.s * 10 / o.length) / 10 };
    }
    return { desde, jefes: g.length, noches: new Set(g.map(x => nocheDe(x.fecha))).size, jugadores,
      record: r ? { clave: r.clave, encuentro: r.encuentro, tam: r.tam, dificultad: r.dificultad, duracion: r.duracion, antes: r.antes, guild: r.guild, reino: r.reino, informe_id: r.informe_id, pelea_id: r.pelea_id } : null,
      guild: gs ? { guild: gs[1][0].guild, reino: gs[1][0].reino, n: gs[1].length } : null };
  });
}
