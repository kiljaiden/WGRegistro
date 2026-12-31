// WG Registro - almacén de datos.
// Si config.js tiene los datos de Supabase, todo se guarda en Supabase (tablas + Storage).
// Si no, se guarda en este navegador (IndexedDB) para poder probar sin servidor.

import { CONFIG } from './config.js';
import { construirFilas, percentilLocal, cubeta, metricaDe } from './nucleo/filas.js';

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
const LECTURAS = ['obtenerInforme', 'listarInformes', 'ranking', 'rapidas', 'personaje', 'guild', 'parsesGuild', 'buscar', 'claves'];

// ------------------------------------------------------------------ IndexedDB
function abrirIDB() {
  return new Promise((ok, mal) => {
    const r = indexedDB.open('wg-registro', 1);
    r.onupgradeneeded = () => {
      const db = r.result;
      db.createObjectStore('informes', { keyPath: 'id' });
      db.createObjectStore('parses', { autoIncrement: true });
      db.createObjectStore('peleas', { autoIncrement: true });
      db.createObjectStore('evitables', { keyPath: 'id' });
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

  async percentil(cub, met, valor) {
    const vals = (await this.todasParses()).filter(x => x.resultado === 'muerte' && cubeta(x, x) === cub && x.metrica === met).map(x => x[met]);
    return percentilLocal(vals, valor);
  }
  async guardarInforme(informe, meta) {
    meta.id = meta.id || crypto.randomUUID();
    const ev = await this.evitables();
    const { peleas, parses } = await construirFilas(informe, meta, (c, m, v) => this.percentil(c, m, v), ev);
    const fila = filaInforme(informe, meta);
    await tx(this.db, 'informes', 'readwrite', s => s.put({ ...fila, informe }));
    await tx(this.db, 'parses', 'readwrite', s => parses.forEach(p => s.add(p)));
    await tx(this.db, 'peleas', 'readwrite', s => peleas.forEach(p => s.add(p)));
    this.cache = {};
    return meta.id;
  }
  async obtenerInforme(id) {
    const r = await tx(this.db, 'informes', 'readonly', s => s.get(id));
    return r ? { meta: sinInforme(r), informe: r.informe } : null;
  }
  async listarInformes(f = {}) {
    let l = (await todos(this.db, 'informes')).map(sinInforme);
    if (f.guild) l = l.filter(x => igual(x.guild, f.guild));
    return l.sort((a, b) => (b.fecha_log || '').localeCompare(a.fecha_log || '')).slice(0, f.limite || 50);
  }
  async borrarInforme(id) {
    await tx(this.db, 'informes', 'readwrite', s => s.delete(id));
    for (const tienda of ['parses', 'peleas']) {
      await new Promise((ok) => {
        const t = this.db.transaction(tienda, 'readwrite');
        const s = t.objectStore(tienda);
        s.openCursor().onsuccess = (e) => { const c = e.target.result; if (!c) return; if (c.value.informe_id === id) c.delete(); c.continue(); };
        t.oncomplete = ok;
      });
    }
    this.cache = {};
  }
  async ranking(f) {
    let l = (await this.todasParses()).filter(x => x.resultado === 'muerte');
    l = filtrar(l, f);
    return conPercentilVivo(l, f);
  }
  async rapidas(f) {
    return filtrar((await this.todasPeleas()).filter(x => x.resultado === 'muerte'), f).sort((a, b) => a.duracion - b.duracion).slice(0, 15);
  }
  async personaje(nombre, reino) {
    return (await this.todasParses()).filter(x => igual(x.personaje, nombre) && (!reino || igual(x.reino, reino)))
      .sort((a, b) => a.fecha.localeCompare(b.fecha));
  }
  async guild(nombre, reino) {
    return (await this.todasPeleas()).filter(x => igual(x.guild, nombre) && (!reino || igual(x.reino, reino)))
      .sort((a, b) => a.fecha.localeCompare(b.fecha));
  }
  async parsesGuild(nombre, reino) {
    return (await this.todasParses()).filter(x => igual(x.guild, nombre) && (!reino || igual(x.reino, reino)));
  }
  async buscar(texto) {
    const t = texto.toLowerCase();
    const ps = await this.todasParses();
    const pj = new Map(), gs = new Map();
    for (const p of ps) {
      if (p.personaje && p.personaje.toLowerCase().includes(t)) pj.set(p.personaje + '|' + p.reino, p);
      if (p.guild && p.guild.toLowerCase().includes(t)) gs.set(p.guild + '|' + p.reino, p);
    }
    return { personajes: [...pj.values()].slice(0, 20), guilds: [...gs.values()].slice(0, 20) };
  }
  async claves() {
    const ps = await this.todasPeleas();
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

  async percentil(cub, met, valor) {
    const [clave, tam, dificultad, clase, spec] = cub.split('|');
    const { data, error } = await this.sb.rpc('wg_percentil', { p_clave: clave, p_tam: +tam, p_dificultad: dificultad, p_clase: clase, p_spec: spec, p_metrica: met, p_valor: valor });
    if (error) { console.warn(error); return null; }
    return data;
  }
  // todos los percentiles del informe en una o dos llamadas, en vez de una por jugador y pelea
  async percentiles(informe) {
    const lista = [], claves = [], r = new Map();
    for (const p of informe.peleas) {
      if (p.resultado !== 'muerte') continue;
      for (const f of p.jugadores) {
        if (!f.clase) continue;
        const metrica = metricaDe(f.rol), valor = f[metrica];
        lista.push({ clave: p.clave, tam: p.tam, dificultad: p.dificultad, clase: f.clase, spec: f.spec || '', metrica, valor });
        claves.push(cubeta(p, f) + '|' + metrica + '|' + valor);
      }
    }
    for (let i = 0; i < lista.length; i += 500) {
      const { data, error } = await this.sb.rpc('wg_percentiles', { p: lista.slice(i, i + 500) });
      if (error) { console.warn(error); break; }
      data.forEach((v, k) => r.set(claves[i + k], v == null ? null : Number(v)));
    }
    return r;
  }
  async guardarInforme(informe, meta) {
    const { usuario: u, miembro } = await this.sesion();
    if (!u || !miembro) throw new Error('Solo los miembros de ' + CONFIG.comunidad + ' pueden subir. Entra con Discord.');
    meta.id = meta.id || crypto.randomUUID();
    const ev = await this.evitables();
    const percs = await this.percentiles(informe);
    const { peleas, parses } = await construirFilas(informe, meta, (c, m, v) => percs.get(c + '|' + m + '|' + v) ?? null, ev);
    const ruta = `${u.id}/${meta.id}.json.gz`;
    const blob = await comprimir(informe);
    const up = await this.sb.storage.from('informes').upload(ruta, new Blob([blob], { type: blob.type || 'application/gzip' }), { upsert: true });
    if (up.error) throw up.error;
    const fila = { ...filaInforme(informe, meta), autor: u.id, ruta, tamano: blob.size };
    let r = await this.sb.from('informes').insert(fila);
    if (r.error) { await this.sb.storage.from('informes').remove([ruta]); throw r.error; }
    try {
    for (let i = 0; i < peleas.length; i += 200) {
      r = await this.sb.from('peleas').insert(peleas.slice(i, i + 200)); if (r.error) throw r.error;
    }
    for (let i = 0; i < parses.length; i += 500) {
      r = await this.sb.from('parses').insert(parses.slice(i, i + 500)); if (r.error) throw r.error;
    }
    } catch (e) { await this.borrarInforme(meta.id).catch(() => {}); throw e; } // nada a medias
    return meta.id;
  }
  async obtenerInforme(id) {
    const { data, error } = await this.sb.from('informes').select('*').eq('id', id).maybeSingle();
    if (error || !data) return null;
    const dl = await this.sb.storage.from('informes').download(data.ruta);
    if (dl.error) throw dl.error;
    return { meta: data, informe: await descomprimir(dl.data) };
  }
  async listarInformes(f = {}) {
    let q = this.sb.from('informes').select('id,titulo,guild,reino,exp,fecha_log,peleas_n,muertes_n,jugadores_n,creado').order('fecha_log', { ascending: false }).limit(f.limite || 50);
    if (f.guild) q = q.ilike('guild', f.guild);
    const { data, error } = await q;
    if (error) throw error;
    return data;
  }
  async borrarInforme(id) {
    const { data } = await this.sb.from('informes').select('ruta').eq('id', id).maybeSingle();
    const r = await this.sb.from('informes').delete().eq('id', id).select('id');
    if (r.error) throw r.error;
    if (!r.data.length) throw new Error('solo puede borrarlo quien lo subió');
    if (data) await this.sb.storage.from('informes').remove([data.ruta]);
  }
  async ranking(f) {
    let q = this.sb.from('parses').select('*').eq('resultado', 'muerte');
    if (f.clave) q = q.eq('clave', f.clave);
    if (f.exp) q = q.eq('exp', f.exp);
    if (f.tam) q = q.eq('tam', f.tam);
    if (f.dificultad) q = q.eq('dificultad', f.dificultad);
    if (f.clase) q = q.eq('clase', f.clase);
    if (f.spec) q = q.eq('spec', f.spec);
    if (f.rol) q = q.eq('rol', f.rol);
    if (f.reino) q = q.ilike('reino', f.reino);
    const col = columnaMetrica(f.metrica);
    q = q.order(col, { ascending: col === 'duracion' }).limit(1000);
    const { data, error } = await q;
    if (error) throw error;
    return conPercentilVivo(data, f);
  }
  async rapidas(f) {
    let q = this.sb.from('peleas').select('*').eq('resultado', 'muerte');
    if (f.clave) q = q.eq('clave', f.clave);
    if (f.exp) q = q.eq('exp', f.exp);
    if (f.tam) q = q.eq('tam', f.tam);
    if (f.dificultad) q = q.eq('dificultad', f.dificultad);
    if (f.reino) q = q.ilike('reino', f.reino);
    const { data, error } = await q.order('duracion').limit(15);
    if (error) throw error;
    return data;
  }
  async personaje(nombre, reino) {
    let q = this.sb.from('parses').select('*').ilike('personaje', nombre).order('fecha');
    if (reino) q = q.ilike('reino', reino);
    const { data, error } = await q.limit(2000);
    if (error) throw error;
    return data;
  }
  async guild(nombre, reino) {
    let q = this.sb.from('peleas').select('*').ilike('guild', nombre).order('fecha');
    if (reino) q = q.ilike('reino', reino);
    const { data, error } = await q.limit(5000);
    if (error) throw error;
    return data;
  }
  async parsesGuild(nombre, reino) {
    let q = this.sb.from('parses').select('personaje,reino,clase,spec,rol,nota,dps,hps,fecha,resultado').ilike('guild', nombre);
    if (reino) q = q.ilike('reino', reino);
    const { data, error } = await q.limit(5000);
    if (error) throw error;
    return data;
  }
  async buscar(texto) {
    const like = `%${texto.replace(/[%_]/g, '')}%`;
    const a = await this.sb.from('parses').select('personaje,reino,clase,spec,guild').ilike('personaje', like).limit(200);
    const b = await this.sb.from('peleas').select('guild,reino').ilike('guild', like).limit(200);
    const pj = new Map(), gs = new Map();
    for (const p of a.data || []) pj.set(p.personaje + '|' + p.reino, p);
    for (const g of b.data || []) if (g.guild) gs.set(g.guild + '|' + g.reino, g);
    return { personajes: [...pj.values()].slice(0, 20), guilds: [...gs.values()].slice(0, 20) };
  }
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
function filaInforme(informe, meta) {
  const kills = informe.peleas.filter(p => p.resultado === 'muerte').length;
  return {
    id: meta.id, titulo: meta.titulo || 'Banda', guild: meta.guild || null, reino: meta.reino || null,
    exp: informe.exp, fecha_log: informe.inicio ? new Date(informe.inicio).toISOString() : null,
    peleas_n: informe.peleas.length, muertes_n: kills, jugadores_n: informe.jugadores.length,
    creado: new Date().toISOString(),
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

export function columnaMetrica(m) {
  return { dps: 'dps', hps: 'hps', nota: 'nota', interrupciones: 'interrupciones', disipaciones: 'disipaciones', duracion: 'duracion', activo: 'activo' }[m] || 'dps';
}
function filtrar(l, f) {
  return l.filter(x =>
    (!f.clave || x.clave === f.clave) && (!f.exp || x.exp === +f.exp) && (!f.tam || x.tam === +f.tam) &&
    (!f.dificultad || x.dificultad === f.dificultad) && (!f.clase || x.clase === f.clase) &&
    (!f.spec || x.spec === f.spec) && (!f.rol || x.rol === f.rol) && (!f.reino || igual(x.reino, f.reino)));
}
// mejor parse por personaje y percentil calculado sobre la lista actual
function conPercentilVivo(l, f) {
  const col = columnaMetrica(f.metrica);
  const asc = col === 'duracion';
  const mejor = new Map();
  for (const x of l) {
    const k = (x.personaje + '|' + x.reino).toLowerCase();
    const a = mejor.get(k);
    if (!a || (asc ? x[col] < a[col] : x[col] > a[col])) mejor.set(k, x);
  }
  const lista = [...mejor.values()].sort((a, b) => asc ? a[col] - b[col] : b[col] - a[col]);
  const n = lista.length;
  lista.forEach((x, i) => { x.rango = i + 1; x.percentilVivo = n > 1 ? Math.round((n - 1 - i) / (n - 1) * 100) : 100; });
  return lista.slice(0, f.limite || 200);
}

let instancia = null;
export async function almacen() {
  if (instancia) return instancia;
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
