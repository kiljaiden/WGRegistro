// WargamesLogs - datos de RaiderPoints y Campañas de Guerra: rangos, lectura de sus archivos y comprobación del sello.
// Las mismas comprobaciones las hace wg_subir_addons en supabase/esquema.sql; aquí sirven para el modo local y para avisar antes de subir.
import { leerLua } from '../util.js';
import { CLASES } from './clases.js';
import { leerEquipos } from './equipo.js';

const R = (l) => l.map(([min, nombre, color]) => ({ min, nombre, color }));
export const RANGOS_RP = R([[0, 'Madera', '#9e6b3d'], [250, 'Piedra', '#94948c'], [600, 'Hierro', '#8599b3'], [1000, 'Bronce', '#cc8033'], [2000, 'Plata', '#bfbfbf'], [3500, 'Oro', '#ffd100'],
  [6000, 'Platino', '#8cf2e6'], [10000, 'Diamante', '#33b3ff'], [15000, 'Maestro', '#b34dff'], [22000, 'Gran Maestro', '#ff4033'], [30000, 'Héroe', '#33f2b3'], [40000, 'Dragón', '#ff801a'], [55000, 'Leyenda', '#ffeb8c']]);
export const RANGOS_DP = R([[0, 'Novato', '#9e9e9e'], [100, 'Explorador', '#8cc766'], [300, 'Aventurero', '#4dd973'], [700, 'Veterano', '#40a6ff'], [1300, 'Experto', '#7373ff'], [2200, 'Campeón', '#b359ff'],
  [3500, 'Héroe de mazmorras', '#ff8026'], [5500, 'Maestro de mazmorras', '#ffd11a'], [8000, 'Conquistador', '#ff4d40'], [12000, 'Leyenda de Rasganorte', '#40f2cc']]);
export const RANGOS_CDG = [[0, 'Recluta'], [100, 'Soldado'], [250, 'Cabo'], [500, 'Sargento'], [900, 'Sargento primero'], [1400, 'Alférez'], [2100, 'Teniente'], [3000, 'Capitán'], [4200, 'Comandante'], [5600, 'Mayor'],
  [7400, 'Coronel'], [9600, 'Brigadier'], [12500, 'General'], [16000, 'Mariscal'], [21000, 'Señor de la Guerra']].map(([min, nombre]) => ({ min, nombre }));
export function rangoDe(lista, puntos) { let i = 0; lista.forEach((r, k) => { if (puntos >= r.min) i = k; }); return { ...lista[i], n: i + 1, sig: lista[i + 1] || null }; }
export const colorRp = (p) => rangoDe(RANGOS_RP, p).color;
export const FACCION = { A: 'Alianza', H: 'Horda' };
export const ESTADOS = { ok: ['Verificado', 'El sello del addon cuadra con los puntos'], alterado: ['Alterado', 'El addon detectó cambios hechos fuera del juego'], sin_verificar: ['Sin verificar', 'Lo apuntó otro jugador; se confirma cuando su dueño sube sus datos'] };

// «rs:4:25H,icc:12:25H» -> progreso por banda. RaiderPoints cuenta la nave de guerra y los campeones de facción.
const BANDAS_RP = { naxx: ['Naxx', 15], os: ['SO', 1], eoe: ['OdE', 1], voa: ['CdA', 4], ony: ['Ony', 1], uld: ['Ulduar', 14], toc: ['PdC', 5], icc: ['ICC', 12], rs: ['SR', 4] };
export const progresoRp = (s) => (s || '').split(',').map(x => x.split(':')).filter(x => BANDAS_RP[x[0]]).map(([b, n, modo]) => ({ clave: b, banda: BANDAS_RP[b][0], jefes: +n, total: BANDAS_RP[b][1], modo }));

// temporadas de Campañas de Guerra: año * 12 + mes - 1, del día 1 a las 04:00
export const mesDe = (id) => { const t = new Date(Date.UTC(Math.floor(id / 12), id % 12, 1)).toLocaleDateString('es-PE', { timeZone: 'UTC', month: 'long', year: 'numeric' }); return t[0].toUpperCase() + t.slice(1); };
export const puntosCdg = (x) => x.bajas + x.capturas * 5; // como en el addon
export function guildsCdg(filas) {
  const m = new Map();
  for (const x of filas) if (x.guild) {
    const k = x.guild.toLowerCase() + '|' + x.reino.toLowerCase(), g = m.get(k) || { guild: x.guild, reino: x.reino, faccion: x.faccion, n: 0, bajas: 0, capturas: 0, puntos: 0 };
    g.n++; g.bajas += x.bajas; g.capturas += x.capturas; g.puntos += puntosCdg(x); m.set(k, g);
  }
  return [...m.values()].sort((a, b) => b.puntos - a.puntos || a.guild.localeCompare(b.guild));
}

// ---------------------------------------------------------------- sello de RaiderPoints (Boveda.lua)
const clave = (m, s) => [82, 80, 53, 46, 66, 111, 118, 101, 100, 97, 87, 71].map((v, i) => String.fromCharCode((v * m + (i + 1) * s) % 94 + 33)).join('');
const K1 = clave(7, 13), K2 = clave(11, 5), te = new TextEncoder();
const fnv = (s, h) => { for (const b of te.encode(s)) h = Math.imul((h ^ b) >>> 0, 16777619) >>> 0; return h.toString(16).padStart(8, '0'); };
export const sello = (t) => fnv(K1 + t, 2166136261) + fnv(t + K2, 16777619);
const textoFicha = (f) => ['testigo|ficha|' + f.personaje, f.clase || '', f.rp, f.dp, f.jefes, (f.progreso || '').replace(/,/g, '+'), f.alterado ? 1 : 0, f.t].join(',');

const NOMBRE = /^[^\s\d\x00-\x1f\x7f<>"`,;|~]{2,24}$/, LUGAR = /^[^<>"`\x00-\x1f\x7f]{1,60}$/, entre = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;
const PRONTO = 7200, claseBuena = (...l) => l.find(c => c && CLASES[c]) || null, lugar = (g) => g && LUGAR.test(g) ? g : null;
const iso = (t) => new Date(t * 1000).toISOString();

// devuelve la fila que se guarda, o null si no vale
export function revisarRp(f, ahora = Date.now() / 1000) {
  if (!NOMBRE.test(f.personaje) || !LUGAR.test(f.reino) || !/^[A-Za-z0-9:,]{0,200}$/.test(f.progreso || '') || !entre(f.rp, 0, 1e7) || !entre(f.dp, 0, 1e7) || !entre(f.jefes, 0, 1e5) || f.rp + f.dp <= 0 || !entre(f.t, 1, 4102444800) || f.t >= ahora + PRONTO) return null;
  const sellada = !!f.firma && f.firma === sello(textoFicha(f)).slice(0, 12);
  if (!sellada && (f.firma || f.alterado || (f.jefes < 1 && f.dp < 1) || f.rp > 500 * (f.jefes + 1) || f.dp > 1e6 || f.t <= ahora - 60 * 86400)) return null;
  return { personaje: f.personaje, reino: f.reino, clase: claseBuena(f.clase, f.conocida), guild: lugar(f.guild), rp: f.rp, dp: f.dp, jefes: f.jefes, progreso: f.progreso || '', estado: !sellada ? 'sin_verificar' : f.alterado ? 'alterado' : 'ok', hora: iso(f.t) };
}
export function revisarCdg(x, ahora = Date.now() / 1000) {
  const d = new Date(ahora * 1000), este = d.getUTCFullYear() * 12 + d.getUTCMonth() + 1;
  if (!NOMBRE.test(x.personaje) || !LUGAR.test(x.reino) || !FACCION[x.faccion] || !entre(x.temporada, 24300, este) || !entre(x.bajas, 0, 2e5) || !['capturas', 'fortalezas', 'avanzadas'].every(k => entre(x[k], 0, 5e4)) || !entre(x.rango, 1, 15) || !entre(x.t, 1, 4102444800) || x.t >= ahora + PRONTO) return null;
  const { t, ...y } = x; return { ...y, clase: claseBuena(x.clase), guild: lugar(x.guild), hora: iso(t) };
}
export function revisarHoja(x, ahora = Date.now() / 1000) {
  if (!NOMBRE.test(x.personaje) || !LUGAR.test(x.reino) || !FACCION[x.faccion] || !entre(x.gloria, 0, 1e7) || !entre(x.rango, 1, 15) || !['bajas', 'capturas', 'defensas', 'muertes'].every(k => entre(x[k], 0, 1e6)) || !entre(x.racha, 0, 1e5) || !entre(x.t, 1, 4102444800) || x.t >= ahora + PRONTO) return null;
  const { t, ...y } = x; return { ...y, hora: iso(t) };
}
const sin = (x) => (x.estado === 'sin_verificar');
export const gana = (nueva, vieja) => !vieja || ('estado' in nueva && sin(nueva) !== sin(vieja) ? sin(vieja) : Date.parse(nueva.hora) > Date.parse(vieja.hora));
export const quienEs = (x) => (x.temporada ? x.temporada + '|' : '') + x.personaje.toLowerCase() + '|' + x.reino.toLowerCase();

// ---------------------------------------------------------------- lectura de los archivos del juego
const ent = (v) => Math.floor(Number(v) || 0), tabla = (x) => x && typeof x === 'object' ? x : {};
export const ARCHIVOS = /^(RaiderPoints|RaidPoints|CampanasDeGuerra|WGRegistro)\.lua$/i;
// archivos: [{ nombre, texto, modificado (ms) }]. De cada uno solo salen los datos de juego: ni la cuenta ni los ajustes.
export function leerAddons(archivos, reinoPorDefecto) {
  const rp = [], cdg = [], hojas = [], fallos = [], equipos = [];
  for (const a of archivos) {
    let lua; try { lua = leerLua(a.texto); } catch { fallos.push(a.nombre); continue; }
    const r = lua.RaiderPointsDB || lua.RaidPointsLiteDB || lua.RaidPointsDB;
    if (r) leerRp(tabla(r), reinoPorDefecto, rp);
    if (lua.WGRegistroDB) equipos.push(...leerEquipos(lua.WGRegistroDB, reinoPorDefecto));
    if (lua.CampanasDB) leerCdg(tabla(lua.CampanasDB), reinoPorDefecto, ent(a.modificado / 1000), cdg, hojas);
  }
  // RaiderPoints no siempre guarda la guild: se toma de Campañas de Guerra, la más reciente
  const deGuild = new Map(); for (const x of [...cdg].sort((a, b) => a.t - b.t)) if (x.guild) deGuild.set(x.personaje + '|' + x.reino, x.guild);
  for (const x of rp) x.guild ||= deGuild.get(x.personaje + '|' + x.reino) || null;
  const mejor = (l, revisar) => { const m = new Map(); for (const x of l) { const y = revisar(x); if (!y) continue; const k = quienEs(y), v = m.get(k); if (!v || gana(y, v.y)) m.set(k, { x, y }); } return [...m.values()]; };
  const A = mejor(rp, x => revisarRp(x)), B = mejor(cdg, x => revisarCdg(x)), C = mejor(hojas, x => revisarHoja(x));
  return { rp: A.map(v => v.x), cdg: B.map(v => v.x), hojas: C.map(v => v.x), vista: { rp: A.map(v => v.y), cdg: B.map(v => v.y), hojas: C.map(v => v.y) }, equipos, fallos };
}
const masVisto = (l, def) => { const m = new Map(); for (const x of l) if (x) m.set(x, (m.get(x) || 0) + 1); return [...m].sort((a, b) => b[1] - a[1]).map(x => x[0])[0] || def; };
function leerRp(db, def, sale) {
  const propios = Object.values(tabla(db.personajes)).filter(x => x && x.nombre && x.reino), cache = tabla(db.cache);
  for (const p of propios) sale.push({ personaje: p.nombre, reino: p.reino, clase: p.clase || '', conocida: tabla(cache[p.nombre]).c || null, guild: p.hermandad || null, rp: ent(p.p), dp: ent(p.dp), jefes: ent(p.k), progreso: p.prog || '', alterado: !!p.alt, t: ent(p.t), firma: p.f || null });
  const reino = masVisto(propios.map(x => x.reino), def), mios = new Set(propios.filter(x => x.reino === reino && x.f).map(x => x.nombre));
  for (const [nombre, c] of Object.entries(cache)) {
    if (!c || mios.has(nombre) || c.v === 'falso') continue;
    if (c.f) { // la ficha que firmó su dueño: nombre,clase,rp,dp,jefes,progreso,alterado,hora,firma
      const [n, clase, p, dp, k, prog, alt, t, firma] = String(c.f).split(',');
      sale.push({ personaje: n, reino, clase, conocida: c.c || null, guild: null, rp: ent(p), dp: ent(dp), jefes: ent(k), progreso: (prog || '').replace(/\+/g, ','), alterado: alt === '1', t: ent(t), firma });
    } else if (c.v !== 'alterado') sale.push({ personaje: nombre, reino, clase: c.c || '', conocida: null, guild: null, rp: ent(c.p), dp: ent(c.dp), jefes: ent(c.k), progreso: c.prog || '', alterado: false, t: ent(c.t), firma: null });
  }
}
function leerCdg(db, def, modificado, cdg, hojas) {
  const partes = (k) => { const i = k.indexOf(' - '); return i < 0 ? [k, def] : [k.slice(0, i), k.slice(i + 3)]; };
  const chars = Object.entries(tabla(db.chars)), t = tabla(tabla(db.campaign).board), reino = masVisto(chars.map(([k]) => partes(k)[1]), def);
  for (const [k, c] of chars) if (c && ent(c.glory) > 0) { const [personaje, r] = partes(k); hojas.push({ personaje, reino: r, faccion: c.faction, gloria: ent(c.glory), rango: ent(c.rank) || 1, bajas: ent(c.kills), capturas: ent(c.captures), defensas: ent(c.defends), muertes: ent(c.deaths), racha: ent(c.best), t: modificado }); }
  for (const [personaje, e] of Object.entries(tabla(t.players))) if (e) cdg.push({ temporada: ent(t.week), personaje, reino, clase: e.cl || null, faccion: e.f, guild: e.g || null, bajas: ent(e.k), capturas: ent(e.c), fortalezas: ent(e.kw), avanzadas: ent(e.ow), rango: ent(e.rk) || 1, t: ent(e.t) });
}
