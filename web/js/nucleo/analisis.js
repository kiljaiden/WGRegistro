// WargamesLogs - cálculos sobre los eventos de una o varias peleas, con filtros de quién, objetivo y tramo.
// Las peleas se ponen una detrás de otra: el tiempo es el de combate, sin las pausas entre intentos.
import { K, M, T } from './eventos.js';

// lista: [{ pelea, ev }]
export function unirPeleas(lista) {
  let ini = 0;
  const partes = lista.map(({ pelea, ev }) => {
    const A = ev.actores.map((a, i) => {
      let j = i, n = 0;
      while (ev.actores[j][2] >= 0 && ev.actores[ev.actores[j][2]] && n++ < 5) j = ev.actores[j][2];
      const d = ev.actores[j];
      return { nombre: a[0], tipo: a[1], npc: a[1] === T.JUGADOR ? 0 : a[3], clave: a[1] === T.JUGADOR ? a[3] : 'n:' + a[0],
        amo: d[1] === T.JUGADOR ? d[3] : (a[1] === T.JUGADOR ? a[3] : 'n:' + d[0]), amoNombre: d[0], esMascota: j !== i };
    });
    const p = { pelea, ev, A, ini, dur: pelea.duracion };
    ini += pelea.duracion;
    return p;
  });
  const jug = new Map();
  for (const { pelea } of lista) for (const f of pelea.jugadores) {
    const j = jug.get(f.guid) || { guid: f.guid, nombre: f.nombre, clase: f.clase, spec: f.spec, rol: f.rol, presente: 0 };
    j.presente += pelea.duracion; jug.set(f.guid, j);
  }
  return { partes, dur: ini, jug };
}

// Recorre los eventos dentro del tramo. fn(i, t, parte, columnas)
function recorrer(U, f, fn) {
  const t0 = f.t0 ?? 0, t1 = f.t1 ?? U.dur;
  for (const p of U.partes) {
    if (p.ini + p.dur < t0 || p.ini > t1) continue;
    const { t } = p.ev;
    for (let i = 0; i < p.ev.n; i++) {
      const x = p.ini + t[i];
      if (x < t0) continue;
      if (x > t1) break;
      fn(i, x, p, p.ev);
    }
  }
}
export const duracionDe = (U, f) => Math.max(1, (f.t1 ?? U.dur) - (f.t0 ?? 0));

// ¿El actor es el que se pidió? Un jugador incluye a sus mascotas.
const es = (a, clave) => !clave || a.clave === clave || a.amo === clave;

function linea() { return { total: 0, sobre: 0, absorbido: 0, golpes: 0, crits: 0, fallos: 0, max: 0, tics: 0, escudo: 0 }; }
function sumar(l, v, sobre, abs, f, fallo, escudo) {
  if (fallo) { l.fallos++; l.absorbido += abs; return; }
  l.total += v; l.sobre += sobre; l.absorbido += abs; l.golpes++;
  if (escudo) l.escudo += v;
  if (f & M.CRIT) l.crits++;
  if (f & M.TIC) l.tics++;
  if (v > l.max) l.max = v;
}

// modo: 'dano' (hecho a enemigos), 'recibido' (de enemigos a jugadores) o 'sanacion'.
// f: { t0, t1, de, a }. Devuelve los totales por actor, hechizo y objetivo, y la serie de la gráfica.
export function cantidades(U, modo, f) {
  const porActor = new Map(), porHechizo = new Map(), porOtro = new Map();
  const ini = f.t0 ?? 0, dur = duracionDe(U, f), paso = pasoDe(dur);
  const serie = new Float64Array(Math.ceil(dur / paso) + 1);
  const total = linea();
  const coger = (m, k, x) => { let r = m.get(k); if (!r) m.set(k, r = { ...linea(), clave: k, ...x() }); return r; };
  recorrer(U, f, (i, t, p, E) => {
    const k = E.k[i], fl = E.f[i];
    const cura = k === K.CURA || k === K.ESCUDO;
    if (modo === 'sanacion' ? !cura || !(fl & M.HECHO) : (k !== K.DANO && k !== K.FALLO) || !(fl & (modo === 'dano' ? M.HECHO : M.SUFRIDO))) return;
    const s = p.A[E.s[i]], d = p.A[E.d[i]];
    if (!es(s, f.de) || !es(d, f.a)) return;
    const sobre = modo === 'recibido' ? 0 : E.x[i], fallo = k === K.FALLO;
    const v = fallo ? 0 : E.v[i] - sobre;
    const [id, nombre, escuela] = E.hechizos[E.h[i]];
    const yo = modo === 'recibido' ? d : s, otro = modo === 'recibido' ? s : d;
    const mascota = modo !== 'recibido' && s.esMascota;
    const kh = mascota ? id + '|' + s.nombre : String(id || nombre);
    const a = coger(porActor, yo.amo, () => ({ nombre: yo.amoNombre, serie: new Float64Array(serie.length), hechizos: new Map() }));
    const args = [v, fallo ? 0 : sobre, E.a[i], fl, fallo, k === K.ESCUDO];
    sumar(total, ...args); sumar(a, ...args);
    const nh = () => ({ id, nombre, escuela, mascota: mascota ? s.nombre : null, fuente: s.nombre, quienes: new Set() });
    const h = coger(porHechizo, kh, nh); sumar(h, ...args); h.quienes.add(yo.amo);
    sumar(coger(a.hechizos, kh, nh), ...args);
    sumar(coger(porOtro, otro.amo, () => ({ nombre: otro.amoNombre, enemigo: otro.tipo === T.ENEMIGO })), ...args);
    const b = Math.floor((t - ini) / paso);
    serie[b] += v; a.serie[b] += v;
  });
  const lista = (m) => [...m.values()].sort((x, y) => y.total - x.total || y.fallos - x.fallos);
  return { total, dur, paso, serie, actores: lista(porActor), hechizos: lista(porHechizo), otros: lista(porOtro) };
}
export function pasoDe(dur) { return dur <= 900000 ? 1000 : Math.ceil(dur / 900000) * 1000; }

// Tiempo activo de cada jugador: 1,5 s por cada golpe, cura o lanzamiento suyo, sin contar dos veces.
export function actividad(U, f) {
  const r = new Map(), hasta = new Map();
  recorrer(U, f, (i, t, p, E) => {
    const k = E.k[i], s = p.A[E.s[i]];
    if (s.tipo !== T.JUGADOR || !(k === K.LANZA || k === K.EMPIEZA || ((k === K.DANO || k === K.FALLO || k === K.CURA) && (E.f[i] & M.HECHO)))) return;
    const h = hasta.get(s.clave) ?? -1;
    r.set(s.clave, (r.get(s.clave) || 0) + (t >= h ? 1500 : t + 1500 - h)); hasta.set(s.clave, t + 1500);
  });
  const dur = duracionDe(U, f);
  for (const [k, v] of r) r.set(k, Math.min(1, v / dur));
  return r;
}

// Beneficios o perjuicios. cond(actor objetivo) elige a quién se mira.
// -> [{ id, nombre, veces, objetivos: [{ clave, nombre, veces, ms, tramos: [[t0, t1]] }], ms (con alguien puesto) }]
export function auras(U, f, perj, cond) {
  const t0 = f.t0 ?? 0, t1 = f.t1 ?? U.dur;
  const R = new Map();
  for (const p of U.partes) {
    if (p.ini + p.dur < t0 || p.ini > t1) continue;
    const E = p.ev, abiertas = new Map(), vistas = new Set(), porActor = new Map();
    const cerrar = (k, fin) => {
      const x = abiertas.get(k); if (x === undefined) return;
      abiertas.delete(k);
      const [h, s, d] = k.split(',').map(Number);
      apuntar(h, s, d, x, fin);
    };
    const apuntar = (h, s, d, x, fin) => {
      const so = p.A[s], ob = p.A[d];
      if (!es(so, f.de) || !es(ob, f.a)) return;
      const a = Math.max(t0, p.ini + x), b = Math.min(t1, p.ini + fin);
      if (b < a) return;
      const [id, nombre, escuela] = E.hechizos[h];
      let r = R.get(id); if (!r) R.set(id, r = { id, nombre, escuela, veces: 0, objetivos: new Map(), de: new Map() });
      let o = r.objetivos.get(ob.clave); if (!o) r.objetivos.set(ob.clave, o = { clave: ob.clave, nombre: ob.nombre, tipo: ob.tipo, veces: 0, tramos: [] });
      if (x > 0 && p.ini + x >= t0) { // lo que ya llevaba puesto al empezar no es una vez más
        r.veces++; o.veces++; r.de.set(so.amoNombre, (r.de.get(so.amoNombre) || 0) + 1); }
      else if (!r.de.has(so.amoNombre)) r.de.set(so.amoNombre, 0);
      o.tramos.push([a, b]);
    };
    for (let i = 0; i < E.n; i++) {
      const k = E.k[i];
      if (k === K.MUERE) { for (const q of [...(porActor.get(E.d[i]) || [])]) cerrar(q, E.t[i]); continue; }
      if (k !== K.AURA && k !== K.AURA_FIN) continue;
      if (!!(E.f[i] & M.PERJ) !== perj || !cond(p.A[E.d[i]])) continue;
      const q = E.h[i] + ',' + E.s[i] + ',' + E.d[i];
      if (k === K.AURA) {
        if (!abiertas.has(q)) abiertas.set(q, E.t[i]);
        let l = porActor.get(E.d[i]); if (!l) porActor.set(E.d[i], l = new Set()); l.add(q);
      } else if (abiertas.has(q)) cerrar(q, E.t[i]);
      else if (!vistas.has(q)) apuntar(E.h[i], E.s[i], E.d[i], 0, E.t[i]); // ya lo llevaba puesto al empezar
      vistas.add(q);
    }
    for (const q of [...abiertas.keys()]) cerrar(q, p.dur);
  }
  for (const r of R.values()) {
    r.objetivos = [...r.objetivos.values()];
    for (const o of r.objetivos) { o.tramos = juntar(o.tramos); o.ms = largo(o.tramos); }
    r.objetivos.sort((a, b) => b.ms - a.ms);
    r.ms = largo(juntar(r.objetivos.flatMap(o => o.tramos)));
    r.de = [...r.de].sort((a, b) => b[1] - a[1]);
  }
  return [...R.values()].sort((a, b) => b.ms - a.ms || b.veces - a.veces);
}
export function juntar(tr) {
  const r = [];
  for (const [a, b] of [...tr].sort((x, y) => x[0] - y[0])) {
    const u = r[r.length - 1];
    if (u && a <= u[1]) u[1] = Math.max(u[1], b); else r.push([a, b]);
  }
  return r;
}
const largo = (tr) => tr.reduce((x, [a, b]) => x + b - a, 0);

// En 3.3.5 los hechizos con tiempo de lanzamiento solo apuntan el inicio: de esos se cuentan los inicios.
function soloInicio(U) {
  const con = new Set(), sin = new Set();
  for (const { ev: E } of U.partes) for (let i = 0; i < E.n; i++) { if (E.k[i] === K.LANZA) con.add(E.hechizos[E.h[i]][0]); else if (E.k[i] === K.EMPIEZA) sin.add(E.hechizos[E.h[i]][0]); }
  for (const x of con) sin.delete(x);
  return sin;
}

// Lanzamientos de cada jugador (y de los enemigos si se piden). -> [{ clave, nombre, tipo, total, hechizos: [{ id, nombre, veces: [t] }] }]
export function lanzamientos(U, f, enemigos = false) {
  const R = new Map(), inicio = soloInicio(U);
  recorrer(U, f, (i, t, p, E) => {
    if (E.k[i] !== K.LANZA && !(E.k[i] === K.EMPIEZA && inicio.has(E.hechizos[E.h[i]][0]))) return;
    const s = p.A[E.s[i]], d = p.A[E.d[i]];
    if (s.tipo !== (enemigos ? T.ENEMIGO : T.JUGADOR) || (f.de && s.clave !== f.de) || !es(d, f.a)) return;
    let r = R.get(s.clave); if (!r) R.set(s.clave, r = { clave: s.clave, nombre: s.nombre, tipo: s.tipo, total: 0, hechizos: new Map() });
    const [id, nombre] = E.hechizos[E.h[i]];
    let h = r.hechizos.get(id); if (!h) r.hechizos.set(id, h = { id, nombre, veces: [], soloInicio: inicio.has(id) });
    h.veces.push(t); r.total++;
  });
  for (const r of R.values()) r.hechizos = [...r.hechizos.values()].sort((a, b) => b.veces.length - a.veces.length);
  return [...R.values()].sort((a, b) => b.total - a.total);
}

// Interrupciones: por cada hechizo cortado, cuántas veces se empezó, se cortó y quedó sin cortar, y quién cortó.
// Disipaciones: por cada efecto quitado, quién lo quitó y a quién.
export function cortes(U, f, disipar = false) {
  const R = new Map(), empezo = new Map(), lanzo = new Map();
  recorrer(U, f, (i, t, p, E) => {
    const k = E.k[i], s = p.A[E.s[i]], d = p.A[E.d[i]];
    if (!disipar && (k === K.EMPIEZA || k === K.LANZA) && s.tipo === T.ENEMIGO) {
      const m = k === K.EMPIEZA ? empezo : lanzo, id = E.hechizos[E.h[i]][0]; m.set(id, (m.get(id) || 0) + 1);
    }
    if (k !== (disipar ? K.DISIPA : K.CORTA) || !es(s, f.de) || !es(d, f.a)) return;
    const [id, nombre] = E.x[i] && E.hechizos[E.x[i] - 1] || [0, '?'], con = E.hechizos[E.h[i]];
    let r = R.get(id); if (!r) R.set(id, r = { id, nombre, lista: [] });
    r.lista.push({ t, de: s.amo, deNombre: s.amoNombre, a: d.nombre, aClave: d.clave, con: { id: con[0], nombre: con[1] }, robo: !!(E.f[i] & M.ROBO) });
  });
  for (const r of R.values()) { r.empezo = empezo.get(r.id) || 0; r.libres = lanzo.get(r.id) || Math.max(0, r.empezo - r.lista.length); }
  return [...R.values()].sort((a, b) => b.lista.length - a.lista.length);
}

// Actores que salen en las peleas, para los filtros.
export function actoresDe(U) {
  const enemigos = new Map();
  for (const p of U.partes) {
    const E = p.ev;
    for (let i = 0; i < E.n; i++) if (E.k[i] === K.DANO && (E.f[i] & M.HECHO)) {
      const d = p.A[E.d[i]]; if (d.tipo === T.JUGADOR) continue;
      let e = enemigos.get(d.clave); if (!e) enemigos.set(d.clave, e = { clave: d.clave, nombre: d.nombre, total: 0 });
      e.total += E.v[i] - E.x[i];
    }
  }
  return { jugadores: [...U.jug.values()].sort((a, b) => a.nombre.localeCompare(b.nombre)), enemigos: [...enemigos.values()].sort((a, b) => b.total - a.total) };
}

// Lista de eventos filtrada, de n en n. clases: Set de K o null
export function listar(U, f, clases, texto, desde, cuantos) {
  const l = []; let n = 0;
  const q = (texto || '').toLowerCase();
  recorrer(U, f, (i, t, p, E) => {
    if (clases ? !clases.has(E.k[i]) : E.k[i] === K.AURA && E.t[i] === 0) return; // lo puesto antes de empezar solo sale si se piden las auras
    const s = p.A[E.s[i]], d = p.A[E.d[i]];
    if (!es(s, f.de) || !es(d, f.a)) return;
    const h = E.hechizos[E.h[i]];
    if (q && !h[1].toLowerCase().includes(q)) return;
    if (n >= desde && l.length < cuantos) l.push({ t, k: E.k[i], f: E.f[i], s, d, h, v: E.v[i], x: E.x[i], a: E.a[i], otro: (E.k[i] === K.CORTA || E.k[i] === K.DISIPA) && E.x[i] ? E.hechizos[E.x[i] - 1] : null });
    n++;
  });
  return { total: n, lista: l };
}
