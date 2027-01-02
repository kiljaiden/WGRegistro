// WargamesLogs - almacén de datos.
// Si config.js tiene los datos de Supabase, todo se guarda en Supabase (tablas + Storage).
// Si no, se guarda en este navegador (IndexedDB) para poder probar sin servidor.

import { CONFIG } from './config.js';
import { empaquetar, desempaquetar } from './nucleo/eventos.js';
import { construirFilas, paraPosicion } from './nucleo/filas.js';
import * as E from './nucleo/estadisticas.js';
import { revisarRp, revisarCdg, revisarHoja, gana, quienEs } from './nucleo/addons.js';
import { revisarEquipo } from './nucleo/equipo.js';

// ------------------------------------------------------------------ compresión
async function comprimir(obj) {
  const texto = JSON.stringify(obj);
  if (typeof CompressionStream === 'undefined') return new Blob([texto], { type: 'application/json' });
  const s = new Blob([texto]).stream().pipeThrough(new CompressionStream('gzip'));
  return new Response(s).blob();
}
async function descomprimir(blob) {
  const cab = new Uint8Array(await blob.slice(0, 2).arrayBuffer());
  if (cab[0] === 0x1f && cab[1] === 0x8b) {
    const s = blob.stream().pipeThrough(new DecompressionStream('gzip'));
    return JSON.parse(await new Response(s).text());
  }
  return JSON.parse(await blob.text());
}

// Lo que llega del servidor lo pudo escribir cualquiera con cuenta: se quitan los caracteres con los que se
// podría colar código en la página (ningún nombre de jugador, jefe o hechizo los lleva).
export function limpiar(x) {
  if (typeof x === 'string') return x.replace(/[<>"`]/g, '');
  if (Array.isArray(x)) return x.map(limpiar);
  if (x && typeof x === 'object' && (x.constructor === Object || x.constructor === undefined)) {
    const o = {};
    for (const k of Object.keys(x)) if (k !== '__proto__') o[limpiar(k)] = limpiar(x[k]);
    return o;
  }
  return x;
}
// El informe se guarda sin los eventos: van aparte, un archivo por pelea, y se abren solo al mirarla.
function sinEventos(informe) {
  return { ...informe, peleas: informe.peleas.map(({ ev, ...p }) => ({ ...p, eventos: ev ? ev.n : p.eventos || 0 })) };
}
// ya guardado: la copia que queda en memoria tampoco los necesita
function soltarEventos(informe) { for (const p of informe.peleas) { p.eventos = p.ev ? p.ev.n : p.eventos || 0; delete p.ev; } }
async function deCuatro(lista, fn) {
  const cola = [...lista];
  await Promise.all([1, 2, 3, 4].map(async () => { while (cola.length) await fn(cola.shift()); }));
}
const LECTURAS = ['obtenerInforme', 'listarInformes', 'ranking', 'rapidas', 'personaje', 'guild', 'noches', 'puntos', 'specs', 'progreso', 'vistos', 'buscar', 'claves', 'carrera', 'mejores', 'rp', 'temporadas', 'cdg', 'hojas', 'anuncios', 'periodos', 'salidas', 'apuntes', 'equipo'];
const TABLA_ADDON = { rp: 'rp_fichas', cdg: 'cdg_jugadores', hojas: 'cdg_hojas' }; // almacén local -> tabla de Supabase

// ------------------------------------------------------------------ IndexedDB
function abrirIDB() {
  return new Promise((ok, mal) => {
    const r = indexedDB.open('wg-registro', 4);
    r.onupgradeneeded = () => {
      const db = r.result;
      const crear = (n, o) => { if (!db.objectStoreNames.contains(n)) db.createObjectStore(n, o); };
      crear('informes', { keyPath: 'id' });
      crear('parses', { autoIncrement: true });
      crear('peleas', { autoIncrement: true });
      crear('evitables', { keyPath: 'id' });
      crear('eventos');
      for (const t of ['rp', 'cdg', 'hojas', 'anuncios', 'salidas', 'apuntes', 'equipos']) crear(t);
    };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => mal(r.error);
  });
}
function tx(db, tienda, modo, fn) {
  return new Promise((ok, mal) => {
    const t = db.transaction(tienda, modo);
    const res = fn(t.objectStore(tienda));
    t.oncomplete = () => ok(res && res.result !== undefined ? res.result : res);
    t.onerror = () => mal(t.error);
  });
}
const todos = (db, tienda) => tx(db, tienda, 'readonly', s => s.getAll());

class AlmacenLocal {
  constructor() { this.tipo = 'local'; this.db = null; this.cache = {}; }
  async iniciar() { this.db = await abrirIDB(); }
  async usuario() { return { id: 'local', email: 'este navegador' }; }
  async sesion() { return { usuario: { id: 'local' }, miembro: true, moderador: true }; }
  async salir() { }
  async todasParses() { return this.cache.parses ||= await todos(this.db, 'parses'); }
  async todasPeleas() { return this.cache.peleas ||= await todos(this.db, 'peleas'); }

  async posiciones(lista) { return E.posiciones(await this.todasParses(), lista); }
  async guardarInforme(informe, meta) {
    meta.id = meta.id || crypto.randomUUID();
    meta.visibilidad ||= 'publico'; meta.actualizado = new Date().toISOString();
    const ev = await this.evitables(), ps = await this.todasParses();
    const { peleas, parses } = await construirFilas(informe, meta, (p, f) => E.posiciones(ps, [paraPosicion(p, f, meta.reino)])[0].percentil, ev);
    const publico = meta.visibilidad === 'publico';
    await tx(this.db, 'informes', 'readwrite', s => s.put({ ...filaInforme(informe, meta), informe: sinEventos(informe) }));
    for (const p of informe.peleas) if (p.ev) { const b = await empaquetar(p.ev); await tx(this.db, 'eventos', 'readwrite', s => s.put(b, meta.id + '/' + p.id)); }
    soltarEventos(informe);
    await tx(this.db, 'parses', 'readwrite', s => parses.forEach(p => s.add({ ...p, publico })));
    await tx(this.db, 'peleas', 'readwrite', s => peleas.forEach(p => s.add({ ...p, publico })));
    this.cache = {};
    return meta.id;
  }
  async actualizarInforme(informe, meta) { await this.quitarFilas(meta.id); return this.guardarInforme(informe, meta); }
  async cambiarVisibilidad(meta, v) {
    const r = await tx(this.db, 'informes', 'readonly', s => s.get(meta.id));
    await tx(this.db, 'informes', 'readwrite', s => s.put({ ...r, visibilidad: v }));
    for (const t of ['parses', 'peleas']) await this.recorrer(t, meta.id, c => c.update({ ...c.value, publico: v === 'publico' }));
    meta.visibilidad = v; this.cache = {};
  }
  recorrer(tienda, id, fn) {
    return new Promise((ok, mal) => {
      const t = this.db.transaction(tienda, 'readwrite');
      t.objectStore(tienda).openCursor().onsuccess = (e) => { const c = e.target.result; if (!c) return; if (c.value.informe_id === id) fn(c); c.continue(); };
      t.oncomplete = ok; t.onerror = () => mal(t.error);
    });
  }
  async quitarFilas(id) { for (const t of ['parses', 'peleas']) await this.recorrer(t, id, c => c.delete()); this.cache = {}; }
  async obtenerInforme(id) {
    const r = await tx(this.db, 'informes', 'readonly', s => s.get(id));
    return r ? { meta: sinInforme(r), informe: r.informe } : null;
  }
  async obtenerEventos(meta, peleaId) {
    const b = await tx(this.db, 'eventos', 'readonly', s => s.get(meta.id + '/' + peleaId));
    if (!b) throw new Error('No encontré los eventos de esa pelea.');
    return desempaquetar(b);
  }
  async estadoInforme(id) { const r = await tx(this.db, 'informes', 'readonly', s => s.get(id)); return r ? sinInforme(r) : null; }
  async listarInformes(f = {}) {
    let l = (await todos(this.db, 'informes')).map(sinInforme);
    if (f.guild) l = l.filter(x => igual(x.guild, f.guild));
    l = l.sort((a, b) => (b.fecha_log || '').localeCompare(a.fecha_log || '')).slice(0, f.limite || 50);
    const r = E.resumenes(await this.todasPeleas(), l.map(x => x.id));
    return l.map(x => ({ ...x, jefes: r[x.id] || [] }));
  }
  async borrarInforme(id) {
    await tx(this.db, 'informes', 'readwrite', s => s.delete(id));
    await tx(this.db, 'eventos', 'readwrite', s => s.delete(IDBKeyRange.bound(id + '/', id + '/\uffff')));
    await this.quitarFilas(id);
  }
  async ranking(f) { return E.ranking(await this.todasParses(), f); }
  async puntos(f) { return E.puntos(await this.todasParses(), f); }
  async specs(f) { return E.specs(await this.todasParses(), f); }
  async progreso(f) { return E.progreso(await this.todasPeleas(), f); }
  async noches(guild, reino) { return E.noches(await this.todasParses(), guild, reino); }
  async vistos() { return E.vistos(await this.todasPeleas()); }
  async carrera(f) { return E.carrera(await this.todasPeleas(), f); }
  async mejores(f) { return E.mejoresMarcas(await this.todasParses(), f); }
  async rp() { return todos(this.db, 'rp'); }
  async hojas() { return todos(this.db, 'hojas'); }
  async cdg(temporada) { return (await todos(this.db, 'cdg')).filter(x => !temporada || x.temporada === temporada); }
  async temporadas() {
    const m = new Map(); for (const x of await this.cdg()) m.set(x.temporada, (m.get(x.temporada) || 0) + 1);
    return [...m].map(([temporada, jugadores]) => ({ temporada, jugadores })).sort((a, b) => b.temporada - a.temporada);
  }
  async subirAddons(datos) {
    const r = {};
    for (const [t, revisar] of [['rp', revisarRp], ['cdg', revisarCdg], ['hojas', revisarHoja]]) {
      const hay = new Map((await todos(this.db, t)).map(x => [quienEs(x), x])), cambia = new Map();
      for (const x of datos[t] || []) { const y = revisar(x); if (!y) continue; const k = quienEs(y), v = cambia.get(k) || hay.get(k); if (gana(y, v)) cambia.set(k, { ...y, clase: y.clase || (v && v.clase) || null, ...(t === 'rp' ? { guild: y.guild || (v && v.guild) || null } : {}) }); }
      await tx(this.db, t, 'readwrite', s => cambia.forEach((y, k) => s.put(y, k)));
      r[t] = cambia.size;
    }
    return r;
  }
  async periodos(f) { return E.periodos(await this.todasPeleas(), await this.todasParses(), f); }
  async salidas() { const d = Date.now() - 864e5; return (await todos(this.db, 'salidas')).filter(x => Date.parse(x.fecha) > d).sort((a, b) => a.fecha.localeCompare(b.fecha)); }
  async apuntes() { return todos(this.db, 'apuntes'); }
  async guardarSalida(x) { const id = x.id || crypto.randomUUID(); await tx(this.db, 'salidas', 'readwrite', s => s.put({ ...x, id, autor: 'local' }, id)); return id; }
  async borrarSalida(id) { await tx(this.db, 'salidas', 'readwrite', s => s.delete(id)); await tx(this.db, 'apuntes', 'readwrite', s => s.delete(id)); }
  async apuntarse(salida, x) { await tx(this.db, 'apuntes', 'readwrite', s => s.put({ ...x, salida, autor: 'local' }, salida)); }
  async desapuntarse(salida) { await tx(this.db, 'apuntes', 'readwrite', s => s.delete(salida)); }
  async equipo(nombre, reino) { return (await todos(this.db, 'equipos')).find(x => igual(x.personaje, nombre) && igual(x.reino, reino)) || null; }
  async subirEquipos(l) {
    const hay = new Map((await todos(this.db, 'equipos')).map(x => [quienEs(x), x])), cambia = new Map();
    for (const x of l) { const y = revisarEquipo(x); if (!y) continue; const k = quienEs(y), v = cambia.get(k) || hay.get(k); if (!v || y.hora > v.hora) cambia.set(k, y); }
    await tx(this.db, 'equipos', 'readwrite', s => cambia.forEach((y, k) => s.put(y, k))); return cambia.size;
  }
  async anuncios() { return (await todos(this.db, 'anuncios')).sort((a, b) => b.actualizado.localeCompare(a.actualizado)); }
  async guardarAnuncio(a) { await tx(this.db, 'anuncios', 'readwrite', s => s.put({ ...a, autor: 'local', actualizado: new Date().toISOString() }, 'local')); }
  async borrarAnuncio(autor) { await tx(this.db, 'anuncios', 'readwrite', s => s.delete(autor)); }
  async rapidas(f) {
    return filtrar((await this.todasPeleas()).filter(x => x.resultado === 'muerte' && x.publico !== false), f).sort((a, b) => a.duracion - b.duracion).slice(0, 15);
  }
  async personaje(nombre, reino) {
    return (await this.todasParses()).filter(x => x.publico !== false && igual(x.personaje, nombre) && (!reino || igual(x.reino, reino)))
      .sort((a, b) => a.fecha.localeCompare(b.fecha));
  }
  async guild(nombre, reino) {
    return (await this.todasPeleas()).filter(x => x.publico !== false && igual(x.guild, nombre) && (!reino || igual(x.reino, reino)))
      .sort((a, b) => a.fecha.localeCompare(b.fecha));
  }
  async buscar(texto) {
    const t = texto.toLowerCase();
    const ps = (await this.todasParses()).filter(x => x.publico !== false);
    const pj = new Map(), gs = new Map();
    for (const p of ps) {
      if (p.personaje && p.personaje.toLowerCase().includes(t)) pj.set(p.personaje + '|' + p.reino, p);
      if (p.guild && p.guild.toLowerCase().includes(t)) gs.set(p.guild + '|' + p.reino, p);
    }
    for (const p of [...await this.rp(), ...await this.cdg()]) if (p.personaje.toLowerCase().includes(t) && !pj.has(p.personaje + '|' + p.reino)) pj.set(p.personaje + '|' + p.reino, p);
    return { personajes: [...pj.values()].slice(0, 20), guilds: [...gs.values()].slice(0, 20) };
  }
  async claves() {
    const ps = (await this.todasPeleas()).filter(x => x.publico !== false);
    const m = new Map();
    for (const p of ps) if (!m.has(p.clave)) m.set(p.clave, { clave: p.clave, encuentro: p.encuentro, banda: p.banda, exp: p.exp });
    return [...m.values()];
  }
  async evitables() {
    const l = await todos(this.db, 'evitables');
    return new Map(l.map(x => [x.id, x.evitable]));
  }
  async marcarEvitable(id, valor) {
    await tx(this.db, 'evitables', 'readwrite', s => s.put({ id, evitable: valor }));
  }
}

// ------------------------------------------------------------------ Supabase
class AlmacenSupabase {
  constructor() {
    this.tipo = 'supabase'; this.sb = null;
    for (const m of LECTURAS) { const f = this[m].bind(this); this[m] = async (...a) => limpiar(await f(...a)); }
  }
  async iniciar() {
    if (!window.supabase) {
      await new Promise((ok, mal) => {
        const e = document.createElement('script');
        e.src = new URL('./vendor/supabase.js', import.meta.url).href; e.onload = ok; e.onerror = () => mal(new Error('no cargó la biblioteca'));
        document.head.appendChild(e);
      });
    }
    this.sb = window.supabase.createClient(CONFIG.supabaseUrl, CONFIG.supabaseAnonKey, { auth: { flowType: 'pkce' } });
    this.estado = null; // { usuario, miembro, moderador }
    const { data } = await this.sb.auth.getSession(); // termina la vuelta de Discord (?code=)
    if (data.session && data.session.provider_token) await this.comprobarMiembro(data.session.provider_token);
  }
  // Discord dice si está en el servidor; la respuesta se apunta en la base de datos, no aquí
  async comprobarMiembro(permiso) {
    this.estado = null; this.aviso = null;
    const { data, error } = await this.sb.functions.invoke('comprobar-miembro', { body: { permiso } });
    if (error || !data || data.error) this.aviso = 'No se pudo comprobar tu cuenta con Discord. Sal y vuelve a entrar.';
  }
  async usuario() { const { data } = await this.sb.auth.getSession(); return (data.session && data.session.user) || null; }
  async sesion() {
    const u = await this.usuario();
    if (!u) { this.estado = null; return { usuario: null, miembro: false, moderador: false }; }
    if (!this.estado || this.estado.usuario.id !== u.id) {
      const [a, b] = await Promise.all([this.sb.rpc('es_miembro'), this.sb.rpc('es_moderador')]);
      this.estado = { usuario: u, miembro: a.data === true, moderador: b.data === true };
    }
    return this.estado;
  }
  async entrarDiscord() {
    const { error } = await this.sb.auth.signInWithOAuth({ provider: 'discord', options: { scopes: 'guilds.members.read', redirectTo: location.origin + location.pathname } });
    if (error) throw error;
  }
  async salir() { this.estado = null; await this.sb.auth.signOut({ scope: 'local' }); }

  async pedir(fn, args) { const { data, error } = await this.sb.rpc(fn, args); if (error) throw error; return data; }
  cubo(v) { return this.sb.storage.from(v === 'privado' ? 'privados' : 'informes'); }
  async posiciones(lista) {
    const r = [];
    for (let i = 0; i < lista.length; i += 500) r.push(...await this.pedir('wg_posiciones', { p: lista.slice(i, i + 500) }));
    return r;
  }
  // las filas con sus percentiles, pedidos todos juntos en vez de uno por jugador y pelea
  async filas(informe, meta) {
    const ev = await this.evitables(), lista = [], de = new Map();
    for (const p of informe.peleas) if (p.resultado === 'muerte') for (const f of p.jugadores) if (f.clase) lista.push([f, paraPosicion(p, f, meta.reino)]);
    const r = await this.posiciones(lista.map(x => x[1])).catch((e) => { console.warn(e); return []; });
    lista.forEach(([f], i) => de.set(f, r[i] ? r[i].percentil : null));
    return construirFilas(informe, meta, (p, f) => de.get(f) ?? null, ev);
  }
  async exigirMiembro() {
    const { usuario: u, miembro } = await this.sesion();
    if (!u || !miembro) throw new Error('Solo los miembros de ' + CONFIG.comunidad + ' pueden subir. Entra con Discord.');
    return u;
  }
  async subir(cubo, ruta, blob, opc = {}) {
    const r = await cubo.upload(ruta, new Blob([blob], { type: blob.type || 'application/gzip' }), { upsert: true, ...opc });
    if (r.error) throw r.error;
  }
  subirEventos(cubo, ruta, peleas) { return deCuatro(peleas.filter(p => p.ev), async p => this.subir(cubo, rutaEventos(ruta, p.id), await empaquetar(p.ev))); }
  async guardarInforme(informe, meta) {
    const u = await this.exigirMiembro();
    meta.id = meta.id || crypto.randomUUID();
    meta.visibilidad ||= 'publico'; meta.actualizado = new Date().toISOString();
    const { peleas, parses } = await this.filas(informe, meta);
    const ruta = meta.ruta = `${u.id}/${meta.id}.json.gz`, cubo = this.cubo(meta.visibilidad);
    const blob = await comprimir(sinEventos(informe));
    await this.subir(cubo, ruta, blob);
    let r = await this.sb.from('informes').insert({ ...filaInforme(informe, meta), autor: u.id, ruta, tamano: blob.size });
    if (r.error) { await cubo.remove([ruta]); throw r.error; }
    try {
      await this.subirEventos(cubo, ruta, informe.peleas);
      for (let i = 0; i < peleas.length; i += 200) {
        r = await this.sb.from('peleas').insert(peleas.slice(i, i + 200)); if (r.error) throw r.error;
      }
      for (let i = 0; i < parses.length; i += 500) {
        r = await this.sb.from('parses').insert(parses.slice(i, i + 500)); if (r.error) throw r.error;
      }
    } catch (e) { await this.borrarInforme(meta.id).catch(() => {}); throw e; } // nada a medias
    soltarEventos(informe);
    return meta.id;
  }
  // registro en vivo: el informe ya existe y ha crecido. «nuevas» son las peleas cuyos eventos faltan por subir.
  async actualizarInforme(informe, meta, nuevas = informe.peleas) {
    await this.exigirMiembro();
    const { peleas, parses } = await this.filas(informe, meta), cubo = this.cubo(meta.visibilidad), blob = await comprimir(sinEventos(informe));
    await this.subirEventos(cubo, meta.ruta, nuevas);
    await this.subir(cubo, meta.ruta, blob);
    await this.pedir('wg_reemplazar', { p_informe: meta.id, p_peleas: peleas, p_parses: parses });
    meta.actualizado = new Date().toISOString();
    const { titulo, visibilidad, en_vivo, actualizado, peleas_n, muertes_n, jugadores_n, fecha_log } = filaInforme(informe, meta);
    const r = await this.sb.from('informes').update({ titulo, visibilidad, en_vivo, actualizado, peleas_n, muertes_n, jugadores_n, fecha_log, tamano: blob.size }).eq('id', meta.id);
    if (r.error) throw r.error;
    return meta.id;
  }
  // Los privados viven en otro almacén, sin dirección pública: al pasar a privado (o dejar de serlo) se mudan sus archivos.
  async cambiarVisibilidad(meta, v) {
    const fila = await this.estadoInforme(meta.id); // lo que hay de verdad en la base, no lo que recuerda la página
    if (!fila) throw new Error('no encontré el informe');
    const de = this.cubo(fila.visibilidad), a = this.cubo(v), mudar = (fila.visibilidad === 'privado') !== (v === 'privado');
    const rutas = [meta.ruta, ...Array.from({ length: fila.peleas_n || 0 }, (_, i) => rutaEventos(meta.ruta, i + 1))], hechas = [];
    try {
      if (mudar) await deCuatro(rutas, async (x) => {
        const d = await de.download(x);
        if (d.error) { if (x === meta.ruta || meta.conEventos !== false) throw d.error; return; } // los informes viejos no tienen eventos
        await this.subir(a, x, d.data); hechas.push(x);
      });
      const r = await this.sb.from('informes').update({ visibilidad: v }).eq('id', meta.id).select('id');
      if (r.error) throw r.error;
      if (!r.data.length) throw new Error('solo puede cambiarlo quien lo subió');
    } catch (e) { if (hechas.length) await a.remove(hechas); throw e; }
    meta.visibilidad = v;
    for (let i = 0; hechas.length && (await de.remove(hechas)).error; i++) if (i === 2) throw new Error('el informe cambió, pero los archivos anteriores no se pudieron borrar. Cámbialo de nuevo y vuelve a ponerlo.');
  }
  async bajar(meta, ruta) {
    if (meta.visibilidad === 'privado') { const d = await this.cubo('privado').download(ruta); if (d.error) throw d.error; return d.data; }
    const r = await fetch(this.cubo().getPublicUrl(ruta).data.publicUrl + '?v=' + (Date.parse(meta.actualizado) || 0));
    if (!r.ok) throw new Error('No se pudieron bajar los datos del informe.');
    return r.blob();
  }
  async obtenerInforme(id) {
    if (!/^[\da-f-]{36}$/i.test(id)) return null;
    const [meta] = await this.pedir('wg_informe', { p_id: id });
    return meta ? { meta, informe: await descomprimir(await this.bajar(meta, meta.ruta)) } : null;
  }
  async estadoInforme(id) { return (await this.pedir('wg_informe', { p_id: id }))[0] || null; }
  async obtenerEventos(meta, peleaId) { return desempaquetar(await (await this.bajar(meta, rutaEventos(meta.ruta, peleaId))).arrayBuffer(), limpiar); }
  async listarInformes(f = {}) {
    let q = this.sb.from('informes').select('id,titulo,guild,reino,exp,fecha_log,peleas_n,muertes_n,jugadores_n,creado,visibilidad,en_vivo,actualizado').order('fecha_log', { ascending: false }).limit(f.limite || 50);
    if (f.guild) q = q.ilike('guild', f.guild);
    const { data, error } = await q;
    if (error) throw error;
    const r = data.length ? await this.pedir('wg_resumen', { p_ids: data.map(x => x.id) }).catch(() => ({})) : {}; // sin el resumen la lista sale igual, sin las caras de los jefes
    return data.map(x => ({ ...x, jefes: r[x.id] || [] }));
  }
  async borrarInforme(id) {
    const { data } = await this.sb.from('informes').select('ruta,peleas_n,visibilidad').eq('id', id).maybeSingle();
    const r = await this.sb.from('informes').delete().eq('id', id).select('id');
    if (r.error) throw r.error;
    if (!r.data.length) throw new Error('solo puede borrarlo quien lo subió');
    if (data) await this.cubo(data.visibilidad).remove([data.ruta, ...Array.from({ length: data.peleas_n || 0 }, (_, i) => rutaEventos(data.ruta, i + 1))]);
  }
  ranking(f) { return this.pedir('wg_ranking', { p: f }); }
  puntos(f) { return this.pedir('wg_puntos', { p: f }); }
  specs(f) { return this.pedir('wg_specs', { p: f }); }
  progreso(f) { return this.pedir('wg_progreso', { p: f }); }
  noches(guild, reino) { return this.pedir('wg_noches', { p_guild: guild, p_reino: reino || '' }); }
  vistos() { return this.pedir('wg_vistos'); }
  carrera(f) { return this.pedir('wg_carrera', { p: f }); }
  mejores(f) { return this.pedir('wg_mejores', { p: f }); }
  // los datos de los addons son pocas filas por personaje: se piden enteros y se recuerdan un minuto
  async entera(t, orden) {
    const c = (this.recuerdo ||= {})[t];
    if (c && Date.now() - c.t < 60000) return c.l;
    const l = (await this.todo(() => orden.reduce((q, k) => q.order(k), this.sb.from(t).select('*')), 20000));
    this.recuerdo[t] = { t: Date.now(), l }; return l;
  }
  rp() { return this.entera(TABLA_ADDON.rp, ['personaje', 'reino']); }
  hojas() { return this.entera(TABLA_ADDON.hojas, ['personaje', 'reino']); }
  cdg(temporada) { return this.todo(() => { const q = this.sb.from(TABLA_ADDON.cdg).select('*'); return (temporada ? q.eq('temporada', temporada) : q).order('temporada').order('personaje').order('reino'); }, 20000); }
  async temporadas() { const { data, error } = await this.sb.from('cdg_temporadas').select('*').order('temporada', { ascending: false }); if (error) throw error; return data; }
  async subirAddons({ rp, cdg, hojas }) {
    await this.exigirMiembro(); const r = { rp: 0, cdg: 0, hojas: 0 };
    for (let i = 0; i < Math.max(rp.length, cdg.length, hojas.length); i += 200) {
      const x = await this.pedir('wg_subir_addons', { p: { rp: rp.slice(i, i + 200), cdg: cdg.slice(i, i + 200), hojas: hojas.slice(i, i + 200) } });
      for (const k of Object.keys(r)) r[k] += x[k];
    }
    this.recuerdo = {}; return r;
  }
  periodos(f) { return this.pedir('wg_periodos', { p: f }); }
  async salidas() { const { data, error } = await this.sb.from('salidas').select('*').gte('fecha', new Date(Date.now() - 864e5).toISOString()).order('fecha').limit(300); if (error) throw error; return data; }
  async apuntes(ids) { if (!ids.length) return []; return this.todo(() => this.sb.from('apuntes').select('*').in('salida', ids).order('creado').order('autor'), 20000); }
  async guardarSalida({ id, guild, reino, banda, tam, dificultad, fecha, nota }) {
    await this.exigirMiembro(); const x = { guild, reino, banda, tam, dificultad, fecha, nota };
    const r = id ? await this.sb.from('salidas').update(x).eq('id', id).select('id') : await this.sb.from('salidas').insert(x).select('id');
    if (r.error) throw r.error; if (!r.data.length) throw new Error('esa banda no es tuya'); return r.data[0].id;
  }
  async borrarSalida(id) { const r = await this.sb.from('salidas').delete().eq('id', id); if (r.error) throw r.error; }
  async apuntarse(salida, { personaje, clase, spec, estado }) {
    const u = await this.exigirMiembro(), x = { personaje, clase, spec, estado }, r = await this.sb.from('apuntes').update(x).eq('salida', salida).eq('autor', u.id).select('salida');
    if (r.error) throw r.error;
    if (!r.data.length) { const i = await this.sb.from('apuntes').insert({ ...x, salida }); if (i.error) throw i.error; }
  }
  async desapuntarse(salida) { const u = await this.exigirMiembro(), r = await this.sb.from('apuntes').delete().eq('salida', salida).eq('autor', u.id); if (r.error) throw r.error; }
  async equipo(nombre, reino) { const { data, error } = await this.sb.from('equipos').select('*').ilike('personaje', literal(nombre)).ilike('reino', literal(reino)).limit(1); if (error) throw error; return data[0] || null; }
  async subirEquipos(l) { await this.exigirMiembro(); let n = 0; for (let i = 0; i < l.length; i += 100) n += await this.pedir('wg_subir_equipos', { p: l.slice(i, i + 100) }); return n; }
  async anuncios() { const { data, error } = await this.sb.from('anuncios').select('*').order('actualizado', { ascending: false }).limit(200); if (error) throw error; return data; }
  async guardarAnuncio({ guild, reino, objetivo, dias, busca, texto, contacto }) {
    const u = await this.exigirMiembro(), x = { guild, reino, objetivo, dias, busca, texto, contacto, actualizado: new Date().toISOString() };
    const r = await this.sb.from('anuncios').update(x).eq('autor', u.id).select('autor');
    if (r.error) throw r.error;
    if (!r.data.length) { const i = await this.sb.from('anuncios').insert({ ...x, autor: u.id }); if (i.error) throw i.error; }
  }
  async borrarAnuncio(autor) { const r = await this.sb.from('anuncios').delete().eq('autor', autor); if (r.error) throw r.error; }
  buscar(texto) { return this.pedir('wg_buscar', { p_texto: texto }); }
  async rapidas(f) {
    let q = this.sb.from('peleas').select('*').eq('resultado', 'muerte').eq('publico', true);
    if (f.clave) q = q.eq('clave', f.clave);
    if (f.exp) q = q.eq('exp', f.exp);
    if (f.tam) q = q.eq('tam', f.tam);
    if (f.dificultad) q = q.eq('dificultad', f.dificultad);
    if (f.reino) q = q.ilike('reino', f.reino);
    const { data, error } = await q.order('duracion').limit(15);
    if (error) throw error;
    return data;
  }
  // el servidor entrega como mucho 1000 filas por consulta: se piden por tandas, de la más nueva a la más vieja
  async todo(consulta, tope) {
    const l = [];
    for (let i = 0; i < tope; i += 1000) {
      const { data, error } = await consulta().range(i, i + 999);
      if (error) throw error;
      l.push(...data);
      if (data.length < 1000) break;
    }
    return l.reverse();
  }
  de(tabla, campo, nombre, reino) {
    let q = this.sb.from(tabla).select('*').eq('publico', true).ilike(campo, literal(nombre));
    if (reino) q = q.ilike('reino', literal(reino));
    return q.order('fecha', { ascending: false }).order('id', { ascending: false });
  }
  personaje(nombre, reino) { return this.todo(() => this.de('parses', 'personaje', nombre, reino), 4000); }
  guild(nombre, reino) { return this.todo(() => this.de('peleas', 'guild', nombre, reino), 8000); }
  async claves() {
    const { data, error } = await this.sb.from('encuentros_vistos').select('*');
    if (error) throw error;
    return data;
  }
  async evitables() {
    const { data, error } = await this.sb.from('evitables_votos').select('*');
    if (error) return new Map();
    return new Map(data.map(x => [x.hechizo_id, x.si > x.no]));
  }
  async marcarEvitable(id, valor) {
    const { usuario: u, miembro } = await this.sesion();
    if (!u || !miembro) throw new Error('Solo votan los miembros de ' + CONFIG.comunidad + '. Entra con Discord.');
    const r = await this.sb.from('evitables').upsert({ hechizo_id: id, autor: u.id, evitable: valor });
    if (r.error) throw r.error;
  }
}

// ------------------------------------------------------------------ comunes
const literal = (s) => s.replace(/[\\%_]/g, '\\$&'); // en ilike, % y _ son comodines
const rutaEventos = (ruta, pelea) => ruta.replace(/\.json\.gz$/, '') + '/' + pelea + '.wge';
function filaInforme(informe, meta) {
  const kills = informe.peleas.filter(p => p.resultado === 'muerte').length;
  return {
    id: meta.id, titulo: meta.titulo || 'Banda', guild: meta.guild || null, reino: meta.reino || null,
    exp: informe.exp, fecha_log: informe.inicio ? new Date(informe.inicio).toISOString() : null,
    peleas_n: informe.peleas.length, muertes_n: kills, jugadores_n: informe.jugadores.length,
    creado: meta.creado ||= new Date().toISOString(), visibilidad: meta.visibilidad || 'publico', en_vivo: !!meta.en_vivo, actualizado: meta.actualizado,
  };
}
// ¿Alguien de la misma guild ya subió esa noche? (varios de la banda suelen grabar el mismo combate)
export async function yaSubido(db, informe, guild) {
  if (!guild || !informe.peleas.length) return null;
  const l = await db.listarInformes({ guild, limite: 200 }).catch(() => []);
  return l.find(r => r.exp === informe.exp && Math.abs(Date.parse(r.fecha_log) - informe.inicio) < 20 * 60000) || null;
}
function sinInforme(r) { const { informe, ...m } = r; void informe; return m; }
const igual = (a, b) => (a || '').toLowerCase() === (b || '').toLowerCase();

// un registro en vivo que lleva una hora sin crecer es que se cerró sin avisar
export const estaEnVivo = (m) => !!m.en_vivo && Date.now() - Date.parse(m.actualizado) < 3600000;
function filtrar(l, f) {
  return l.filter(x =>
    (!f.clave || x.clave === f.clave) && (!f.exp || x.exp === +f.exp) && (!f.tam || x.tam === +f.tam) &&
    (!f.dificultad || x.dificultad === f.dificultad) && (!f.clase || x.clase === f.clase) &&
    (!f.spec || x.spec === f.spec) && (!f.rol || x.rol === f.rol) && (!f.reino || igual(x.reino, f.reino)));
}
let instancia = null;
let abriendo = null;
export const almacen = () => abriendo ||= abrirAlmacen(); // quien llegue a la vez espera a que esté abierto
async function abrirAlmacen() {
  const usarSb = CONFIG.supabaseUrl && CONFIG.supabaseAnonKey;
  instancia = usarSb ? new AlmacenSupabase() : new AlmacenLocal();
  try { await instancia.iniciar(); }
  catch (e) {
    console.error('No se pudo conectar a Supabase, se usa el navegador', e);
    instancia = new AlmacenLocal(); await instancia.iniciar(); instancia.fallo = String(e.message || e);
  }
  return instancia;
}
export { comprimir, descomprimir };
