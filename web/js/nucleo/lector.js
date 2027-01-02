// WargamesLogs - lector de WoWCombatLog.txt (2.4.3, 3.3.5, 4.3.4, 5.4.8 y 7.3.5).
// Funciona igual en el navegador (Web Worker) y en Node (pruebas).
// Uso:  const l = crearLector({ anio });  l.linea(texto) por cada línea;  const informe = l.fin();

import { razaDeHechizo, razaValida } from './razas.js';
import { encuentroPorNpc, npcsDeExp, nombreJefe, ENCUENTRO, INSTANCIAS, DIFICULTADES } from './jefes.js';
import { crearVotos, votar, resolverClase, ROL_SPEC, PUEDE_SANAR, SPEC_ID, POCIONES, HECHIZOS_DUENO_MASCOTA } from './clases.js';
import { EVITABLES_BASE } from './evitables.js';
import { FRASCOS, duraConsumible } from './fallos.js';
import { deducirModo, modoDeHechizo } from './dificultad335.js';
import { crearGrabador, K, M, T, sirveEscudo, escudoDeSanador } from './eventos.js';

export const FLAG = {
  MINE: 0x1, PARTY: 0x2, RAID: 0x4, OUTSIDER: 0x8, FRIENDLY: 0x10, HOSTILE: 0x40,
  CTRL_PLAYER: 0x100, PLAYER: 0x400, NPC: 0x800, PET: 0x1000, GUARDIAN: 0x2000,
};
const GRUPO = FLAG.MINE | FLAG.PARTY | FLAG.RAID;
const PASO = 5000;          // ms por tramo de las gráficas
const INACTIVIDAD = 30000;  // sin actividad con el jefe = intento terminado
const RECAP = 12000;        // ms antes de la muerte que se guardan
const FEIGN_DEATH = 5384;
const OTRO_JEFE = 20000;    // un segundo jefe solo corta la pelea si el primero lleva este tiempo sin aparecer
export const FALLOS = ['', 'MISS', 'DODGE', 'PARRY', 'BLOCK', 'RESIST', 'IMMUNE', 'ABSORB', 'EVADE', 'DEFLECT', 'REFLECT'];
const ENTORNO = { FALLING: 'Caída', LAVA: 'Lava', DROWNING: 'Ahogamiento', FIRE: 'Fuego', FATIGUE: 'Fatiga', SLIME: 'Baba' };
const NAVE_QUIETA = 12000; // sin un cañonazo en este tiempo, la Batalla naval se acabó (el hueco más largo medido entre impactos es de 7 s)
const POCOS = 8;            // menos jugadores que estos, sin muertes ni victoria, es alguien tanteando al jefe

// ---------------------------------------------------------------- utilidades
export function dividirCampos(s) {
  const out = [];
  let i = 0; const n = s.length;
  while (i <= n) {
    if (s.charCodeAt(i) === 34) { // comillas
      const fin = s.indexOf('"', i + 1);
      const f = fin < 0 ? n : fin;
      out.push(s.slice(i + 1, f));
      i = f + 2; // salta comilla y coma
    } else {
      let c = s.indexOf(',', i);
      if (c < 0) c = n;
      out.push(s.slice(i, c));
      i = c + 1;
    }
    if (i > n) break;
  }
  return out;
}
const num = (x) => { const v = parseInt(x, 10); return Number.isFinite(v) ? v : 0; };
const hexa = (x) => (x && x.charCodeAt(0) === 48 && (x[1] === 'x' || x[1] === 'X')) ? parseInt(x, 16) : num(x);
const esGuid = (x) => !!x && (/^0x[0-9A-Fa-f]{16}$/.test(x) || x.indexOf('-') > 0 || x === '0000000000000000');
const verdad = (x) => x === '1' || x === 'true';

// "12/30 21:15:03.123" o "12/30/2026 21:15:03.123-5"
const RE_TIEMPO = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))? (\d{1,2}):(\d{2}):(\d{2})\.(\d{1,4})/;

// ---------------------------------------------------------------- lector
export function crearLector(opc = {}) {
  const anioBase = opc.anio || new Date().getFullYear();
  const st = {
    exp: opc.exp || 0,        // 0 = detectar
    raidFlags: null,          // null = sin decidir
    avanzado: false, adv: -1, // registro avanzado (7.x): campos extra
    modoEncuentros: false,    // hay ENCOUNTER_START en el log
    version: null,
    lineas: 0, eventos: 0, errores: 0,
    primera: null, ultima: null,
    anio: anioBase, mesPrev: 0,
  };
  const jugadores = new Map();   // guid -> { guid, nombre, votos, spec7, mascotas }
  const duenos = new Map();      // guid mascota -> guid dueño
  const pistasExp = { 4: 0, 5: 0 };
  const peleas = [];
  let pelea = null;
  const prePocion = new Map(); // guid -> momento de la última poción (para contar la previa al pull)
  let espera = { clave: null, hasta: 0 }; // tras un intento, el mismo jefe no reinicia en unos segundos
  const npcCache = new Map();
  const auras = new Map();       // guid de jugador -> Map(hechizo|quien lo puso -> aura que lleva puesta)
  const duraAura = new Map();    // hechizo -> lo más que se le vio durar sin renovarse
  // Los textos cortados de una línea retienen en memoria todo el trozo leído (4 GB con un log de 2 GB): se guarda una copia suelta.
  const textos = new Map();
  function suelto(x) {
    if (!x || x.length < 13) return x;
    let v = textos.get(x);
    if (v === undefined) {
      v = JSON.parse(JSON.stringify(x));
      if (textos.size > 400000) textos.clear();
      textos.set(v, v);
    }
    return v;
  }

  // --------- identificación de npcs
  function npcDe(guid) {
    if (!guid) return 0;
    let v = npcCache.get(guid);
    if (v !== undefined) return v;
    v = 0;
    if (guid.indexOf('-') > 0) {
      const p = guid.split('-');
      if (p[0] === 'Creature' || p[0] === 'Vehicle') v = num(p[5]);
    } else if (guid.length >= 18) {
      const tipo = guid.slice(2, 5).toUpperCase();
      if (tipo === 'F13' || tipo === 'F15') {
        if (st.exp === 4) v = parseInt(guid.slice(6, 10), 16);
        else if (st.exp === 5) v = parseInt(guid.slice(5, 10), 16);
        else v = parseInt(guid.slice(8, 12), 16);
      }
    }
    if (npcCache.size > 50000) npcCache.clear();
    npcCache.set(guid, v);
    return v;
  }
  // 4.x y 5.x guardan el npc en sitios distintos: se mira cuál coincide con jefes conocidos.
  function pistaExp(guid) {
    if (st.exp || !guid || guid.length < 18) return;
    const tipo = guid.slice(2, 5).toUpperCase();
    if (tipo !== 'F13' && tipo !== 'F15') return;
    if (npcsDeExp(4).has(parseInt(guid.slice(6, 10), 16))) pistasExp[4]++;
    if (npcsDeExp(5).has(parseInt(guid.slice(5, 10), 16))) pistasExp[5]++;
    if (pistasExp[4] >= 3 || pistasExp[5] >= 3) {
      st.exp = pistasExp[5] > pistasExp[4] ? 5 : 4;
      npcCache.clear();
    }
  }

  function jugador(guid, nombre) {
    let j = jugadores.get(guid);
    if (!j) {
      j = { guid, nombre: nombre || '?', votos: crearVotos(), spec7: null, addon: null, razas: [] };
      jugadores.set(guid, j);
    } else if (nombre && j.nombre === '?') j.nombre = nombre;
    return j;
  }
  const esJugador = (fl) => (fl & FLAG.PLAYER) !== 0 && (fl & GRUPO) !== 0;
  const esMascota = (fl) => (fl & (FLAG.PET | FLAG.GUARDIAN)) !== 0 && (fl & GRUPO) !== 0;
  const esAliado = (fl) => (fl & GRUPO) !== 0 && (fl & (FLAG.PLAYER | FLAG.PET | FLAG.GUARDIAN)) !== 0;
  const esEnemigo = (fl) => (fl & FLAG.HOSTILE) !== 0 || ((fl & GRUPO) === 0 && (fl & FLAG.NPC) !== 0);

  // --------- eventos y auras
  const tipoDe = (guid, fl) => jugadores.has(guid) ? T.JUGADOR : esEnemigo(fl) ? T.ENEMIGO : (fl & GRUPO) !== 0 ? T.MASCOTA : T.OTRO;
  const importa = (fl) => (fl & GRUPO) !== 0 || esEnemigo(fl);
  function grabar(t, k, sG, sN, sF, dG, dN, dF, id, nombre, escuela, v, x, a, f) {
    if (!pelea || !(importa(sF) || importa(dF))) return;
    const g = pelea.G;
    g.evento(t, k, g.actor(sG, sN, tipoDe(sG, sF)), g.actor(dG, dN, tipoDe(dG, dF)), g.hechizo(id, nombre, escuela), v, x, a, f);
  }
  // Los beneficios puestos antes del combate no vuelven a salir en el registro: se recuerda qué lleva cada jugador.
  function seguirAura(t, ev, sG, sN, sF, dG, dN, dF, id, nombre, escuela, perj) {
    let m = auras.get(dG);
    const k = id + '|' + sG;
    if (ev === 'SPELL_AURA_REMOVED') {
      const a = m && m.get(k);
      if (a) { m.delete(k); if (t - a.t > (duraAura.get(id) || 0)) duraAura.set(id, t - a.t); }
      return;
    }
    if (!m) auras.set(dG, m = new Map());
    const a = m.get(k);
    if (a) a.t = t; else m.set(k, { t, id, nombre, escuela, sG, sN, sF, dG, dN, dF, perj });
  }
  function aurasPuestas(t) {
    const l = [];
    for (const m of auras.values()) for (const [k, a] of m) {
      const edad = t - a.t, fija = duraConsumible(a.id, a.nombre), dura = fija || duraAura.get(a.id);
      // si ya duró más de lo que dura, se perdió su final (el jugador estaba lejos)
      if (edad < 0 || edad > (fija || 3700000) || (dura && edad > dura * 1.1 + 2000)) m.delete(k); else l.push(a);
    }
    return l;
  }
  function escudar(t, sG, sN, sF, dG, dN, dF, escuela, cantidad) {
    if (st.exp > 3 || !(cantidad > 0)) return;
    const m = auras.get(dG);
    let e = null;
    if (m) for (const a of m.values()) if (sirveEscudo(a.id, escuela) && (!e || a.t < e.t)) e = a;
    if (!e) return;
    const cuenta = escudoDeSanador(e.id) && jugadores.has(e.sG);
    if (cuenta) {
      const a = actor(e.sG, e.sN);
      a.sanacion += cantidad; a.escudos += cantidad;
      const hh = hechizo(a, e.id, e.nombre, e.escuela, 'h');
      hh.total += cantidad; hh.golpes++;
      tramo(a.tH, t, cantidad);
    }
    grabar(t, K.ESCUDO, e.sG, e.sN, e.sF, dG, dN, dF, e.id, e.nombre, e.escuela, cantidad, 0, 0, cuenta ? M.HECHO : 0);
  }

  // --------- peleas
  function nuevaPelea(t, enc, extra = {}) {
    pelea = {
      enc, clave: enc ? enc.clave : extra.clave, nombre: enc ? enc.nombre : extra.nombre,
      nombreLog: extra.nombre || (enc && enc.fijo ? nombreJefe(enc.clave) : null), nombrePrincipal: !!extra.nombre || !!(enc && enc.fijo), ultimaNave: t, canonazo: t,
      banda: enc ? enc.banda : (extra.banda || 'Banda'),
      inicio: t, ultimaAct: t, ultimaJefe: t, fin: t, modos: [0, 0, 0, 0, 0, 0],
      muertosNpc: new Set(), vistosNpc: new Set(), vivosJ: new Set(), muertosJ: new Set(),
      actores: new Map(), recap: new Map(), muertes: [], recibidoBanda: [],
      danoJefe: 0, jefeVida: null, dificultad: extra.dificultad || null, tam: extra.tam || 0,
      resultado: null, fd: new Map(), desdeEncuentro: !!extra.desdeEncuentro,
      G: crearGrabador(t), previas: aurasPuestas(t), ev: null,
    };
    return pelea;
  }
  function actor(guid, nombre) {
    let a = pelea.actores.get(guid);
    if (!a) {
      a = {
        guid, nombre, dano: 0, sobremuerte: 0, sanacion: 0, sobresanacion: 0, escudos: 0, absorbido: 0, recibido: 0,
        evitable: 0, muertes: 0, interrupciones: 0, disipaciones: 0, resurrecciones: 0, pociones: 0,
        hechizos: new Map(), recibidoPor: new Map(), act: 0, actFin: 0, primera: 0,
        tD: [], tH: [], golpesJefe: 0,
      };
      pelea.actores.set(guid, a);
      if (jugadores.has(guid)) {
        pelea.vivosJ.add(guid);
        const pt = prePocion.get(guid);
        if (pt && pt >= pelea.inicio - 4000 && pt <= pelea.inicio) a.pociones = 1;
      }
    }
    return a;
  }
  function tramo(arr, t, v) {
    const i = Math.floor((t - pelea.inicio) / PASO);
    if (i < 0 || i > 20000) return;
    while (arr.length <= i) arr.push(0);
    arr[i] += v;
  }
  function actividad(a, t) {
    if (!a.primera) a.primera = t;
    if (t >= a.actFin) { a.act += 1500; a.actFin = t + 1500; }
    else { a.act += t + 1500 - a.actFin; a.actFin = t + 1500; }
  }
  function hechizo(a, id, nombre, escuela, tipo) {
    const k = tipo + id;
    let h = a.hechizos.get(k);
    if (!h) { h = { id, nombre, escuela, tipo, total: 0, golpes: 0, crits: 0, fallos: 0, sobre: 0, lanz: 0, ini: 0 }; a.hechizos.set(k, h); }
    return h;
  }
  function recapEvento(guid, ev) {
    let r = pelea.recap.get(guid);
    if (!r) { r = []; pelea.recap.set(guid, r); }
    r.push(ev);
    while (r.length > 40 || (r.length && ev.t - r[0].t > RECAP)) r.shift();
  }

  function terminarPelea(t, resultado) {
    if (!pelea) return;
    // nadie muere en la Batalla naval: acaba con el último cañonazo, y si la banda pierde su nave caen todos
    if (pelea.enc && pelea.enc.nave) { t = pelea.canonazo; resultado = estimarSinMuerte(pelea); pelea.estimado = true; }
    pelea.fin = Math.max(t, pelea.inicio + 1000);
    pelea.resultado = resultado;
    if (pelea.clave) espera = { clave: pelea.clave, hasta: pelea.fin + (resultado === 'muerte' ? (pelea.enc && pelea.enc.victoria ? 600000 : 120000) : 10000) };
    const duracion = pelea.fin - pelea.inicio;
    // lo que se cura con el combate ya acabado no cuenta
    for (const [g, id, v, x, f, esc] of pelea.G.curasTras(duracion)) {
      const a = pelea.actores.get(g), hh = a && a.hechizos.get('h' + id);
      if (!hh) continue;
      a.sanacion -= v - x; a.sobresanacion -= x; if (esc) a.escudos -= v;
      hh.total -= v - x; hh.sobre -= x; hh.golpes--; if (f & M.CRIT) hh.crits--;
    }
    const tramos = Math.ceil(duracion / PASO);
    for (const a of pelea.actores.values()) if (a.tH.length > tramos) a.tH.length = tramos;
    const participantes = [...pelea.actores.values()].filter(a => jugadores.has(a.guid) && (a.dano + a.sanacion + a.recibido) > 0);
    // descartar peleas fantasma (un golpe suelto al jefe)
    // y los tanteos: unos pocos jugadores tocan al jefe (o sanan a Valithria) antes de empezar de verdad
    const tanteo = pelea.enc && pelea.enc.exp > 2 && resultado !== 'muerte' && !pelea.muertes.length && participantes.length < POCOS;
    if (pelea.desdeEncuentro || (duracion >= 8000 && participantes.length >= 2 && !tanteo)) {
      const { G, previas, vivosJ } = pelea;
      pelea.ev = G.cerrar(pelea.fin, previas.filter(a => vivosJ.has(a.dG)).map(a => [0, K.AURA, a.perj ? M.PERJ : 0,
        G.actor(a.sG, a.sN, tipoDe(a.sG, a.sF)), G.actor(a.dG, a.dN, T.JUGADOR), G.hechizo(a.id, a.nombre, a.escuela), 0, 0, 0]));
      if (opc.alCerrar) opc.alCerrar(pelea.ev);
      peleas.push(pelea);
    }
    if (pelea) pelea.G = pelea.previas = null;
    pelea = null;
  }

  function comprobarMuertes(t) {
    const enc = pelea.enc;
    if (!enc || !enc.muerte.length) return;
    if (enc.todos) { if (pelea.muertosNpc.size >= enc.todos && [...pelea.vistosNpc].every(n => pelea.muertosNpc.has(n))) terminarPelea(t, 'muerte'); return; }
    if (enc.muerte[enc.cualquiera ? 'some' : 'every'](n => pelea.muertosNpc.has(n))) terminarPelea(t, 'muerte');
  }

  // ---------------------------------------------------------------- eventos especiales
  function eventoEspecial(t, ev, c) {
    switch (ev) {
      case 'COMBAT_LOG_VERSION': {
        st.version = c[1];
        for (let i = 2; i + 1 < c.length; i += 2) {
          if (c[i] === 'ADVANCED_LOG_ENABLED') st.avanzado = verdad(c[i + 1]);
          if (c[i] === 'BUILD_VERSION') st.build = c[i + 1];
        }
        if (!st.exp) st.exp = 7;
        st.raidFlags = true;
        st.modoEncuentros = true;
        return true;
      }
      case 'ENCOUNTER_START': {
        if (!st.modoEncuentros) { st.modoEncuentros = true; pelea = null; }
        if (pelea) terminarPelea(t, 'wipe');
        const id = num(c[1]);
        const dif = num(c[3]);
        nuevaPelea(t, null, {
          clave: 'e' + id, nombre: c[2], dificultad: DIFICULTADES[dif] || ('Dificultad ' + dif),
          tam: num(c[4]), banda: INSTANCIAS[num(c[5])] || null, desdeEncuentro: true,
        });
        return true;
      }
      case 'ENCOUNTER_END': {
        if (pelea && pelea.desdeEncuentro) terminarPelea(t, verdad(c[5]) ? 'muerte' : 'wipe');
        return true;
      }
      case 'COMBATANT_INFO': {
        const guid = c[1];
        const j = jugador(guid);
        // CurrentSpecID va tras la armadura (campo 23 en 7.x; 24 si el log trae facción)
        for (const i of [23, 24, 22, 25]) {
          const v = num(c[i]);
          if (SPEC_ID[v] && /^\d+$/.test(c[i] || '')) { j.spec7 = SPEC_ID[v]; break; }
        }
        return true;
      }
      case 'ZONE_CHANGE': case 'MAP_CHANGE': case 'EMOTE': case 'CHALLENGE_MODE_START': case 'CHALLENGE_MODE_END':
        return true;
    }
    return false;
  }

  // ---------------------------------------------------------------- línea
  function linea(texto) {
    st.lineas++;
    if (!texto) return;
    const m = RE_TIEMPO.exec(texto);
    if (!m) { st.errores++; return; }
    const mes = +m[1], dia = +m[2];
    let anio = m[3] ? +m[3] : 0;
    if (anio && anio < 100) anio += 2000;
    if (!anio) {
      if (st.mesPrev - mes > 6) st.anio++;
      anio = st.anio;
    }
    st.mesPrev = mes;
    let ms = +m[7]; if (m[7].length === 1) ms *= 100; else if (m[7].length === 2) ms *= 10; else if (m[7].length === 4) ms = Math.floor(ms / 10);
    const t = Date.UTC(anio, mes - 1, dia, +m[4], +m[5], +m[6], ms);
    let p = m[0].length;
    while (texto.charCodeAt(p) === 32) p++;
    let resto = texto.slice(p);
    if (resto.charCodeAt(resto.length - 1) === 13) resto = resto.slice(0, -1);
    const c = dividirCampos(resto);
    const ev = c[0];
    if (!st.primera) st.primera = t;
    st.ultima = t;

    if (pelea && pelea.enc && pelea.enc.nave && t - pelea.ultimaNave > NAVE_QUIETA) terminarPelea(pelea.canonazo, 'wipe');
    // una pausa larga en el log cierra cualquier intento abierto
    if (pelea && t - pelea.ultimaAct > INACTIVIDAD && !pelea.desdeEncuentro) {
      terminarPelea(pelea.ultimaAct, 'wipe');
    }
    if (pelea && pelea.desdeEncuentro && t - pelea.ultimaAct > 10 * 60000) terminarPelea(pelea.ultimaAct, 'wipe');

    if (eventoEspecial(t, ev, c)) return;
    if (c.length < 7) { st.errores++; return; }
    st.eventos++;

    // ¿Tiene raid flags (4.2+)?
    if (st.raidFlags === null) {
      st.raidFlags = !esGuid(c[4]);
      if (!st.raidFlags && !st.exp) st.exp = 0; // 2 o 3: se decide por los campos de daño
    }
    const h = st.raidFlags ? 9 : 7;
    const sG = suelto(c[1]), sN = ev.startsWith('ENVIRONMENTAL_') ? 'Entorno' : suelto(c[2]), sF = hexa(c[3]);
    const dGuid = suelto(st.raidFlags ? c[5] : c[4]);
    const dN = suelto(st.raidFlags ? c[6] : c[5]);
    const dF = hexa(st.raidFlags ? c[7] : c[6]);

    if (st.raidFlags && !st.exp) {
      pistaExp(sG); pistaExp(dGuid);
      if (!st.exp && st.eventos > 300000) st.exp = 4;
    }

    // prefijo
    let pre = 0, tipoPre = 'SPELL';
    if (ev.startsWith('SWING_')) { pre = 0; tipoPre = 'SWING'; }
    else if (ev.startsWith('ENVIRONMENTAL_')) { pre = 1; tipoPre = 'ENV'; }
    else if (ev.startsWith('SPELL_') || ev.startsWith('RANGE_') || ev.startsWith('DAMAGE_')) pre = 3;
    else if (ev === 'UNIT_DIED' || ev === 'UNIT_DESTROYED' || ev === 'PARTY_KILL' || ev === 'UNIT_DISSIPATES') pre = 0;
    else return; // ENCHANT_*, etc.

    const spellId = pre === 3 ? num(c[h]) : (tipoPre === 'SWING' ? 1 : 0);
    const spellName = pre === 3 ? suelto(c[h + 1]) : (tipoPre === 'SWING' ? 'Cuerpo a cuerpo' : (pre === 1 ? (ENTORNO[c[h]] || 'Entorno') : ''));
    const escuela = pre === 3 ? hexa(c[h + 2]) : 1;
    let s = h + pre; // inicio del sufijo

    // registro avanzado: bloque extra tras el prefijo
    if (st.avanzado && c.length > s && esGuid(c[s]) && (ev.endsWith('_DAMAGE') || ev.endsWith('_HEAL') || ev.endsWith('_CAST_SUCCESS') || ev.endsWith('_ENERGIZE') || ev.endsWith('_DRAIN') || ev.endsWith('_LEECH') || ev === 'SWING_DAMAGE_LANDED')) {
      if (ev === 'SPELL_CAST_SUCCESS' && st.adv < 0) st.adv = c.length - s;
      const adv = st.adv > 0 ? st.adv : (ev.endsWith('_DAMAGE') ? c.length - s - 10 : c.length - s - 4);
      if (adv > 0) {
        // vida del objetivo (para % del jefe en 7.x)
        if (pelea && c[s] === dGuid && ev.endsWith('_DAMAGE')) {
          const cur = num(c[s + 2]), max = num(c[s + 3]);
          if (max > 0 && pelea.enc === null && esEnemigo(dF)) {
            if (!pelea.jefeMax || max >= pelea.jefeMax) { pelea.jefeMax = max; pelea.jefeVida = cur / max; }
          }
        }
        s += adv;
      }
    }

    // Detección 2.4.3 / 3.3.5 por los campos de daño de golpes cuerpo a cuerpo
    if (!st.exp && !st.raidFlags && (ev === 'SWING_DAMAGE' || ev === 'SPELL_DAMAGE')) {
      const resto2 = c.length - s;
      st.exp = resto2 <= 8 ? 2 : 3;
      npcCache.clear();
    }

    procesar(t, ev, sG, sN, sF, dGuid, dN, dF, spellId, spellName, escuela, c, s);
  }

  // ---------------------------------------------------------------- lógica de combate
  function procesar(t, ev, sG, sN, sF, dG, dN, dF, spellId, spellName, escuela, c, s) {
    const sJ = esJugador(sF), dJ = esJugador(dF);
    if (sJ) jugador(sG, sN);
    if (dJ) jugador(dG, dN);

    // mascotas
    if (ev === 'SPELL_SUMMON' && (sJ || duenos.has(sG))) duenos.set(dG, duenos.get(sG) || sG);
    if (sJ && esMascota(dF) && HECHIZOS_DUENO_MASCOTA.has(spellId) && !duenos.has(dG)) duenos.set(dG, sG);

    const aura = ev.startsWith('SPELL_AURA_');
    const perj = aura && c[s] === 'DEBUFF';
    if (aura && dJ && (ev === 'SPELL_AURA_APPLIED' || ev === 'SPELL_AURA_REMOVED' || ev === 'SPELL_AURA_REFRESH')) seguirAura(t, ev, sG, sN, sF, dG, dN, dF, spellId, spellName, escuela, perj);
    if (ev === 'UNIT_DIED') { const m = auras.get(dG); if (m && !(pelea && t - (pelea.fd.get(dG) || -1e9) < 2000)) for (const [k, a] of m) if (!FRASCOS.has(a.id)) m.delete(k); } // los frascos no se pierden al morir

    // votos de clase
    if (sJ && spellId > 1 && (ev === 'SPELL_CAST_SUCCESS' || ev === 'SPELL_DAMAGE' || ev === 'SPELL_HEAL' || ev === 'SPELL_AURA_APPLIED' || ev === 'SPELL_CAST_START' || ev === 'SPELL_PERIODIC_DAMAGE' || ev === 'SPELL_PERIODIC_HEAL')) {
      votar(jugadores.get(sG).votos, spellId, ev === 'SPELL_CAST_SUCCESS' ? 2 : 1);
      const raza = (ev === 'SPELL_CAST_SUCCESS' || (ev === 'SPELL_AURA_APPLIED' && sG === dG)) && razaDeHechizo(spellId);
      if (raza) { const l = jugadores.get(sG).razas; if (!l.length || l[l.length - 1][1] !== raza) l.push([t, raza]); }
    }

    // ¿empieza un encuentro? (logs sin ENCOUNTER_START)
    if (!st.modoEncuentros && st.exp && st.exp !== 7) {
      const nS = esEnemigo(sF) ? npcDe(sG) : 0;
      const nD = esEnemigo(dF) ? npcDe(dG) : 0;
      const encS = nS ? encuentroPorNpc(st.exp, nS) : null;
      const encD = nD ? encuentroPorNpc(st.exp, nD) : null;
      let enc = encS || encD;
      if (enc && pelea && pelea.enc && pelea.enc !== enc) {
        if (enc.intervieneEn.includes(pelea.enc.clave)) enc = null;
        else if (!pelea.enc.intervieneEn.includes(enc.clave) && t - pelea.ultimaJefe < OTRO_JEFE) enc = null;
      }
      // Batalla naval: la enemiga es la nave a la que disparan los cañones de la banda
      if (enc && enc.nave) {
        if (encD && ev.endsWith('_DAMAGE')) {
          if (esAliado(sF) && !(espera.clave === enc.clave && t < espera.hasta)) {
            if (pelea && pelea.enc !== enc) terminarPelea(pelea.ultimaAct, 'wipe');
            if (!pelea) nuevaPelea(t, enc);
            pelea.canonazo = pelea.ultimaAct = pelea.ultimaJefe = t;
          }
          if (pelea && pelea.enc === enc) pelea.ultimaNave = t;
        }
        enc = null;
      }
      // el jefe lanza lo que solo lanza al ser derrotado
      if (pelea && encS && encS === pelea.enc && encS.victoria === spellId && spellId) {
        grabar(t, K.LANZA, sG, sN, sF, dG, dN, dF, spellId, spellName, escuela);
        terminarPelea(t, 'muerte');
        return;
      }
      if (pelea && nS && spellId > 1 && st.exp === 3) { const k = modoDeHechizo(spellId); if (k !== undefined) pelea.modos[k]++; }
      const combate = ev.endsWith('_DAMAGE') || ev.endsWith('_MISSED') || ev === 'SPELL_AURA_APPLIED' || ev === 'SPELL_CAST_SUCCESS';
      // Marca del cazador y otros efectos se ponen antes de entrar en combate: solo arranca un golpe o un ataque del jefe
      const arranca = ev.endsWith('_DAMAGE') || ev.endsWith('_MISSED') || (encS && ev === 'SPELL_CAST_SUCCESS') || (enc && enc.curacion);
      if (enc && combate && ((encS && esAliado(dF)) || (encD && esAliado(sF)))) {
        if (pelea && pelea.enc !== enc) {
          // otro jefe: cerrar el anterior
          terminarPelea(pelea.ultimaAct, 'wipe');
        }
        const enEspera = espera.clave === enc.clave && t < espera.hasta;
        if (!pelea && arranca && (sJ || dJ) && !enEspera) nuevaPelea(t, enc);
        if (pelea) {
          pelea.ultimaAct = t; pelea.ultimaJefe = t;
          pelea.vistosNpc.add(encS ? nS : nD);
          const n = encS ? nS : nD, nom = encS ? sN : dN;
          if (nom && nom !== 'nil' && (!pelea.nombreLog || (n === enc.npcs[0] && !pelea.nombrePrincipal))) {
            pelea.nombreLog = nom;
            if (n === enc.npcs[0]) pelea.nombrePrincipal = true;
          }
        }
      }
      if (pelea && pelea.enc && ev === 'UNIT_DIED' && esEnemigo(dF)) {
        const n = npcDe(dG);
        if (pelea.enc.npcs.includes(n) || pelea.enc.muerte.includes(n)) {
          pelea.muertosNpc.add(n);
          pelea.ultimaAct = t;
          grabar(t, K.MUERE, dG, dN, dF, dG, dN, dF, 0, '', 0);
          comprobarMuertes(t);
          return;
        }
      }
    }
    if (sJ && ev === 'SPELL_CAST_SUCCESS' && POCIONES.has(spellId) && !pelea) prePocion.set(sG, t);
    if (!pelea) return;

    // actividad dentro de encuentros con ENCOUNTER_START
    if (pelea.desdeEncuentro) pelea.ultimaAct = t;


    // ---------------- auras
    if (aura) {
      const k = ev === 'SPELL_AURA_APPLIED' ? K.AURA : ev === 'SPELL_AURA_REMOVED' ? K.AURA_FIN : ev === 'SPELL_AURA_APPLIED_DOSE' ? K.DOSIS : -1;
      if (k >= 0) grabar(t, k, sG, sN, sF, dG, dN, dF, spellId, spellName, escuela, k === K.DOSIS ? num(c[s + 1]) : 0, 0, 0, perj ? M.PERJ : 0);
      return;
    }
    const tic = ev.startsWith('SPELL_PERIODIC_') ? M.TIC : 0;

    // ---------------- daño
    if (ev.endsWith('_DAMAGE') && ev !== 'SPELL_DURABILITY_DAMAGE') {
      const resto = c.length - s;
      const amount = num(c[s]);
      let overkill = 0, absorbido = 0, crit = false;
      if (resto >= 9) { overkill = Math.max(0, num(c[s + 1])); absorbido = num(c[s + 5]); crit = verdad(c[s + 6]) || c[s + 6] === '1'; }
      else { absorbido = num(c[s + 4]); crit = verdad(c[s + 5]); }
      const util = Math.max(0, amount - overkill);
      const hecho = (sJ || esAliado(sF)) && esEnemigo(dF), sufrido = dJ && (esEnemigo(sF) || ev.startsWith('ENVIRONMENTAL'));
      grabar(t, K.DANO, sG, sN, sF, dG, dN, dF, spellId, spellName, escuela, amount, Math.min(overkill, amount), absorbido,
        (crit ? M.CRIT : 0) | tic | (hecho ? M.HECHO : 0) | (sufrido ? M.SUFRIDO : 0));
      if (sufrido && absorbido) escudar(t, sG, sN, sF, dG, dN, dF, resto >= 9 ? num(c[s + 2]) || escuela : escuela, absorbido);

      // aliado pega a enemigo
      if (hecho) {
        const a = actor(sG, sN);
        a.dano += util; a.sobremuerte += overkill;
        const hh = hechizo(a, spellId, spellName, escuela, 'd');
        hh.total += util; hh.golpes++; if (crit) hh.crits++;
        tramo(a.tD, t, util);
        if (sJ) actividad(a, t);
        if (pelea.enc && pelea.enc.npcs.includes(npcDe(dG))) pelea.danoJefe += util;
        else if (!pelea.enc) pelea.danoJefe += util;
        pelea.ultimaAct = t;
      }
      // enemigo (o entorno) pega a jugador
      if (sufrido) {
        const a = actor(dG, dN);
        a.recibido += amount; a.absorbido += absorbido;
        let r = a.recibidoPor.get(spellId);
        if (!r) { r = { id: spellId, nombre: spellName, total: 0, n: 0, fuente: sN }; a.recibidoPor.set(spellId, r); }
        r.total += amount; r.n++;
        if (EVITABLES_BASE.has(spellId)) a.evitable += amount;
        if (spellId === 1 && pelea.enc && pelea.enc.npcs.includes(npcDe(sG))) a.golpesJefe++;
        pelea.vivosJ.add(dG);
        tramo(pelea.recibidoBanda, t, amount);
        recapEvento(dG, { t, k: 'd', id: spellId, n: spellName, v: amount, o: overkill, f: sN, a: absorbido });
        pelea.ultimaAct = t;
      }
      return;
    }
    if (ev.endsWith('_MISSED')) {
      const absorbe = c[s] === 'ABSORB' ? num(c[s + 1]) : 0, sufre = dJ && esEnemigo(sF);
      grabar(t, K.FALLO, sG, sN, sF, dG, dN, dF, spellId, spellName, escuela, 0, Math.max(0, FALLOS.indexOf(c[s])), absorbe,
        tic | ((sJ || esAliado(sF)) && esEnemigo(dF) ? M.HECHO : 0) | (sufre ? M.SUFRIDO : 0));
      if (sufre && absorbe) escudar(t, sG, sN, sF, dG, dN, dF, escuela, absorbe);
      if ((sJ || esAliado(sF)) && esEnemigo(dF)) {
        const a = actor(sG, sN);
        hechizo(a, spellId, spellName, escuela, 'd').fallos++;
        if (sJ) actividad(a, t);
      }
      if (dJ && esEnemigo(sF) && spellId === 1 && pelea.enc && pelea.enc.npcs.includes(npcDe(sG))) actor(dG, dN).golpesJefe++;
      pelea.ultimaAct = t;
      return;
    }
    // ---------------- sanación
    if (ev.endsWith('_HEAL')) {
      const amount = num(c[s]);
      const resto = c.length - s;
      let sobre = 0, crit = false;
      if (resto >= 4) { sobre = num(c[s + 1]); crit = verdad(c[s + 3]); }
      else crit = verdad(c[s + 1]);
      const cura = sJ || esAliado(sF);
      grabar(t, K.CURA, sG, sN, sF, dG, dN, dF, spellId, spellName, escuela, amount, Math.min(sobre, amount), 0, (crit ? M.CRIT : 0) | tic | (cura ? M.HECHO : 0));
      if (!cura) return;
      const ef = Math.max(0, amount - sobre);
      const a = actor(sG, sN);
      a.sanacion += ef; a.sobresanacion += sobre;
      const hh = hechizo(a, spellId, spellName, escuela, 'h');
      hh.total += ef; hh.sobre += sobre; hh.golpes++; if (crit) hh.crits++;
      tramo(a.tH, t, ef);
      if (sJ) actividad(a, t);
      if (dJ && ef > 0) recapEvento(dG, { t, k: 'h', id: spellId, n: spellName, v: ef, f: sN });
      return;
    }
    if (ev === 'SPELL_CAST_SUCCESS' || ev === 'SPELL_CAST_START') {
      grabar(t, ev === 'SPELL_CAST_START' ? K.EMPIEZA : K.LANZA, sG, sN, sF, dG, dN, dF, spellId, spellName, escuela);
      if (sJ) {
        const a = actor(sG, sN);
        // en 3.3.5 los hechizos con tiempo de lanzamiento solo apuntan cuándo empiezan
        if (ev === 'SPELL_CAST_START') hechizo(a, spellId, spellName, escuela, a.hechizos.has('h' + spellId) ? 'h' : 'd').ini++;
        if (ev === 'SPELL_CAST_SUCCESS') {
          hechizo(a, spellId, spellName, escuela, a.hechizos.has('h' + spellId) ? 'h' : 'd').lanz++;
          if (POCIONES.has(spellId)) a.pociones++;
          if (spellId === FEIGN_DEATH) pelea.fd.set(sG, t);
        }
        actividad(a, t);
      }
      return;
    }
    if (ev === 'SPELL_INTERRUPT' || ev === 'SPELL_DISPEL' || ev === 'SPELL_STOLEN') {
      grabar(t, ev === 'SPELL_INTERRUPT' ? K.CORTA : K.DISIPA, sG, sN, sF, dG, dN, dF, spellId, spellName, escuela, 0,
        num(c[s]) ? pelea.G.hechizo(num(c[s]), suelto(c[s + 1]), hexa(c[s + 2])) + 1 : 0, 0, ev === 'SPELL_STOLEN' ? M.ROBO : 0);
    }
    if (ev === 'SPELL_INTERRUPT') { if (sJ || esAliado(sF)) actor(sG, sN).interrupciones++; return; }
    if (ev === 'SPELL_DISPEL' || ev === 'SPELL_STOLEN') {
      if (sJ || esAliado(sF)) actor(sG, sN).disipaciones++;
      return;
    }
    if (ev === 'SPELL_RESURRECT') {
      grabar(t, K.REVIVE, sG, sN, sF, dG, dN, dF, spellId, spellName, escuela);
      if (sJ) actor(sG, sN).resurrecciones++;
      if (dJ) { pelea.muertosJ.delete(dG); }
      return;
    }
    if (ev === 'UNIT_DIED') {
      const fd = dJ && pelea.fd.get(dG);
      if (fd && t - fd < 2000) return; // Fingir muerte
      grabar(t, K.MUERE, dG, dN, dF, dG, dN, dF, 0, '', 0);
      if (dJ) {
        const a = actor(dG, dN);
        a.muertes++;
        pelea.muertosJ.add(dG);
        const ev2 = (pelea.recap.get(dG) || []).slice();
        const golpe = [...ev2].reverse().find(e => e.k === 'd') || null;
        pelea.muertes.push({ guid: dG, nombre: dN, t: t - pelea.inicio, eventos: ev2.map(e => ({ ...e, t: e.t - pelea.inicio })), golpe: golpe ? { ...golpe, t: golpe.t - pelea.inicio } : null });
        pelea.recap.delete(dG);
        // ¿cayó toda la banda?
        const vivos = [...pelea.vivosJ].filter(g => !pelea.muertosJ.has(g));
        if (!pelea.desdeEncuentro && pelea.vivosJ.size >= 2 && vivos.length === 0) terminarPelea(t, 'wipe');
      }
    }
  }

  // ---------------------------------------------------------------- final
  function fin() {
    if (pelea) {
      if (pelea.enc && pelea.enc.sinMuerte && !pelea.enc.victoria) terminarPelea(pelea.ultimaAct, estimarSinMuerte(pelea));
      else terminarPelea(pelea.ultimaAct, 'wipe');
    }
    return construirInforme();
  }

  function estimarSinMuerte(p) {
    const vivos = [...p.vivosJ].filter(g => !p.muertosJ.has(g)).length;
    return p.vivosJ.size && vivos / p.vivosJ.size >= 0.5 ? 'muerte' : 'wipe';
  }

  // La raza que mostró más cerca de esa pelea (se puede cambiar de raza entre una noche y otra); el sexo solo lo sabe el addon.
  function razaDe(j, t) {
    if (!j) return null;
    let r = null; for (const [cuando, raza] of j.razas) if (!r || cuando <= t) r = raza;
    const a = j.addon && j.addon.raza, conSexo = a && j.addon.sexo ? a + '-' + j.addon.sexo : a;
    return !r ? (razaValida(conSexo) ? conSexo : null) : r === a && razaValida(conSexo) ? conSexo : r;
  }

  function infoJugador(guid, t) {
    const j = jugadores.get(guid);
    let clase = null, spec = null, fuenteSpec = 'hechizos';
    if (j && j.spec7) { [clase, spec] = j.spec7.split(':'); fuenteSpec = 'log'; }
    else if (j) ({ clase, spec } = resolverClase(j.votos));
    return { clase, spec, fuenteSpec, raza: razaDe(j, t) };
  }

  // Los dueños de las mascotas pueden conocerse más tarde en el registro: la lista de actores se cierra al final.
  function cabeceraEventos(ev) {
    if (!ev) return null;
    const pos = new Map(ev.actores.map((a, i) => [a.guid, i])), n = ev.actores.length;
    for (let i = 0; i < n; i++) {
      const g = duenos.get(ev.actores[i].guid);
      if (g && jugadores.has(g) && !pos.has(g)) { pos.set(g, ev.actores.length); ev.actores.push({ guid: g, nombre: jugadores.get(g).nombre, tipo: T.JUGADOR }); }
    }
    return { ...ev, actores: ev.actores.map((a) => {
      const j = jugadores.has(a.guid), d = !j && duenos.has(a.guid) ? pos.get(duenos.get(a.guid)) : undefined;
      // [nombre, tipo, dueño (o -1), guid si es jugador, npc si no lo es]
      return [j ? jugadores.get(a.guid).nombre : a.nombre, j ? T.JUGADOR : d !== undefined && a.tipo === T.OTRO ? T.MASCOTA : a.tipo, d === undefined ? -1 : d, j ? a.guid : npcDe(a.guid)];
    }) };
  }

  function construirInforme() {
    // las peleas sin muerte marcadas 'wipe' por inactividad se reevalúan
    for (const p of peleas) {
      if (p.enc && p.enc.sinMuerte && !p.enc.victoria && p.resultado === 'wipe' && p.muertes.length < p.vivosJ.size) {
        p.resultado = estimarSinMuerte(p);
        p.estimado = true;
      }
    }
    const tabla = {};
    const intentos = {};
    const salida = [];
    for (const p of peleas) {
      const dur = Math.max(1000, p.fin - p.inicio);
      // fusionar mascotas en dueños
      const porDueno = new Map();
      for (const a of p.actores.values()) {
        const dueno = jugadores.has(a.guid) ? a.guid : duenos.get(a.guid);
        if (!dueno) continue;
        let o = porDueno.get(dueno);
        if (!o) {
          const j = jugadores.get(dueno);
          o = { guid: dueno, nombre: j ? j.nombre : a.nombre, partes: [] };
          porDueno.set(dueno, o);
        }
        o.partes.push(a);
      }
      const filas = [];
      for (const o of porDueno.values()) {
        const r = {
          guid: o.guid, nombre: o.nombre, dano: 0, sobremuerte: 0, sanacion: 0, sobresanacion: 0, absorbido: 0,
          escudos: 0, recibido: 0, evitable: 0, muertes: 0, interrupciones: 0, disipaciones: 0, resurrecciones: 0, pociones: 0,
          activo: 0, hechizos: [], recibidoPor: [], tD: [], tH: [], golpesJefe: 0, danoMascotas: 0,
        };
        for (const a of o.partes) {
          const propio = a.guid === o.guid;
          for (const k of ['dano', 'sobremuerte', 'sanacion', 'sobresanacion', 'escudos', 'interrupciones', 'disipaciones', 'resurrecciones', 'pociones']) r[k] += a[k];
          if (propio) {
            for (const k of ['absorbido', 'recibido', 'evitable', 'muertes', 'golpesJefe']) r[k] += a[k];
            r.activo = Math.min(dur, a.act);
            r.recibidoPor = [...a.recibidoPor.values()].sort((x, y) => y.total - x.total).slice(0, 40);
          } else r.danoMascotas += a.dano;
          for (const [k, hh] of a.hechizos) { // la primera cura se apuntó antes de saber que lo era
            const h = k[0] === 'd' && !hh.total && !hh.golpes && !hh.fallos && a.hechizos.get('h' + hh.id);
            if (h) { h.lanz += hh.lanz; h.ini += hh.ini; hh.lanz = hh.ini = 0; }
          }
          for (const { ini, ...hh } of a.hechizos.values()) {
            hh.lanz = hh.lanz || ini;
            const nom = propio ? hh.nombre : `${hh.nombre} (${a.nombre})`;
            r.hechizos.push({ ...hh, nombre: nom, mascota: !propio });
          }
          sumarArr(r.tD, a.tD); sumarArr(r.tH, a.tH);
        }
        r.hechizos = r.hechizos.filter(x => x.total > 0 || x.lanz > 0).sort((x, y) => y.total - x.total).slice(0, 60);
        if (r.dano + r.sanacion + r.recibido === 0) continue;
        const info = infoJugador(o.guid, p.fin);
        Object.assign(r, info);
        r.dps = r.dano / (dur / 1000);
        r.hps = r.sanacion / (dur / 1000);
        r.activoPct = Math.min(1, r.activo / dur);
        filas.push(r);
      }
      // roles
      const golpesTot = filas.reduce((x, f) => x + f.golpesJefe, 0);
      for (const f of filas) {
        let rol = ROL_SPEC[f.clase + ':' + f.spec] || 'dps';
        if (f.clase && PUEDE_SANAR.has(f.clase) && f.sanacion > f.dano * 1.2 && f.sanacion > 0) rol = 'sanador';
        if (rol === 'sanador' && f.dano > f.sanacion * 1.5) rol = 'dps';
        if (golpesTot > 20 && f.golpesJefe / golpesTot > 0.25) rol = 'tanque';
        f.rol = rol;
        // corrección de spec según el rol observado en 3.3.5
        if (f.clase === 'DRUID' && st.exp < 7 && (f.spec === 'feral' || f.spec === 'guardian')) f.spec = rol === 'tanque' ? 'guardian' : 'feral';
        if (f.fuenteSpec !== 'log') {
          if (f.clase === 'PALADIN' && rol === 'sanador') f.spec = 'holy';
          if (f.clase === 'PALADIN' && rol === 'tanque') f.spec = 'prot';
          if (f.clase === 'SHAMAN' && rol === 'sanador') f.spec = 'resto';
          if (f.clase === 'DRUID' && rol === 'sanador') f.spec = 'resto';
          if (f.clase === 'WARRIOR' && rol === 'tanque') f.spec = 'prot';
        }
        delete f.golpesJefe;
      }
      filas.sort((a, b) => b.dano - a.dano);
      const clave = p.clave;
      const enc = p.enc;
      intentos[clave] = (intentos[clave] || 0) + 1;
      // dificultad y tamaño por los hechizos de los enemigos (3.3.5)
      const modo = deducirModo(p.modos);
      const tam = p.tam || modo.tam || (filas.length > 15 ? 25 : filas.length > 10 ? 25 : 10);
      const primera = p.muertes[0] || null;
      salida.push({
        id: salida.length + 1,
        clave, nombre: p.nombreLog || p.nombre, nombreCanonico: p.nombre,
        banda: p.banda || (enc ? enc.banda : 'Banda'),
        inicio: p.inicio, fin: p.fin, duracion: dur,
        resultado: p.resultado, estimado: !!p.estimado, intento: intentos[clave],
        tam, dificultad: p.dificultad || modo.dificultad || 'Normal', dificultadDelLog: !!(p.dificultad || modo.dificultad),
        danoJefe: p.danoJefe, jefeVida: p.jefeVida, curacionEncuentro: !!(enc && enc.curacion),
        jugadores: filas,
        recibidoBanda: p.recibidoBanda,
        muertes: p.muertes, ev: cabeceraEventos(p.ev),
        primeraMuerte: primera ? { nombre: primera.nombre, t: primera.t, por: primera.golpe ? primera.golpe.n : null, id: primera.golpe ? primera.golpe.id : null } : null,
      });
      void tabla;
    }
    // intentos sin pistas de dificultad: la del intento más cercano al mismo jefe esa noche
    for (const p of salida) {
      if (p.dificultadDelLog) continue;
      let cerca = null;
      for (const q of salida) {
        if (q === p || !q.dificultadDelLog || q.clave !== p.clave || q.tam !== p.tam) continue;
        const d = Math.abs(q.inicio - p.inicio);
        if (d < 5 * 3600000 && (!cerca || d < Math.abs(cerca.inicio - p.inicio))) cerca = q;
      }
      // los hechizos de la Batalla naval son los mismos en todos los modos: vale el jefe más cercano de la misma banda
      if (!cerca && (ENCUENTRO[p.clave] || {}).nave) for (const q of salida) {
        const d = Math.abs(q.inicio - p.inicio);
        if (q.dificultadDelLog && q.banda === p.banda && q.tam === p.tam && d < 5 * 3600000 && (!cerca || d < Math.abs(cerca.inicio - p.inicio))) cerca = q;
      }
      if (cerca) p.dificultad = cerca.dificultad;
    }
    // vida estimada al wipe según el daño del intento con muerte
    const danoMuerte = {};
    const igualDe = (p) => p.clave + '|' + p.tam + '|' + p.dificultad;
    for (const p of salida) if (p.resultado === 'muerte') danoMuerte[igualDe(p)] = Math.max(danoMuerte[igualDe(p)] || 0, p.danoJefe);
    for (const p of salida) {
      if (p.jefeVida == null && p.resultado === 'wipe' && danoMuerte[igualDe(p)]) {
        const quitada = 1 - ((ENCUENTRO[p.clave] || {}).restoVida || 0);
        p.jefeVida = Math.max(0, 1 - quitada * p.danoJefe / danoMuerte[igualDe(p)]);
        p.jefeVidaEstimada = true;
      }
      if (p.resultado === 'muerte') p.jefeVida = 0;
    }
    const lista = new Map();
    for (const p of salida) for (const f of p.jugadores) {
      if (!lista.has(f.guid)) lista.set(f.guid, { guid: f.guid, nombre: f.nombre, clase: f.clase, spec: f.spec, rol: f.rol, raza: f.raza, peleas: 0 });
      lista.get(f.guid).peleas++;
    }
    return {
      formato: 'wg-registro/1',
      exp: st.exp || 3,
      version: st.version, build: st.build || null,
      inicio: st.primera, fin: st.ultima,
      lineas: st.lineas, eventos: st.eventos, errores: st.errores,
      jugadores: [...lista.values()],
      peleas: salida,
    };
  }

  function sumarArr(dst, src) {
    for (let i = 0; i < src.length; i++) { while (dst.length <= i) dst.push(0); dst[i] += src[i]; }
  }

  // datos del addon WargamesLogs (especialización real y mascotas)
  function aplicarAddon(datos) {
    if (!datos) return;
    for (const r of datos.jugadores || []) {
      for (const j of jugadores.values()) {
        if (j.nombre === r.nombre || j.guid === r.guid) {
          if (r.clase && r.spec) j.spec7 = r.clase + ':' + r.spec;
          j.addon = r;
        }
      }
      if (r.mascota && r.guid) duenos.set(r.mascota, r.guid);
    }
  }

  // hastaAhora: el informe con las peleas ya terminadas, sin cerrar la que esté en curso (registro en vivo)
  return { linea, fin, aplicarAddon, estado: st, hastaAhora: construirInforme, terminadas: () => peleas.length };
}

// Un mismo WoWCombatLog.txt suele juntar muchas noches: devuelve un informe por cada una (más de 5 horas sin jefes = otra noche).
export function separarNoches(informe) {
  const grupos = [];
  for (const p of informe.peleas) {
    const g = grupos[grupos.length - 1];
    if (g && p.inicio - g[g.length - 1].fin < 5 * 3600000) g.push(p); else grupos.push([p]);
  }
  if (!grupos.length) return [informe];
  return grupos.map(g => {
    const n = {}, vistos = new Map();
    const peleas = g.map((p, i) => ({ ...p, id: i + 1, intento: (n[p.clave] = (n[p.clave] || 0) + 1) }));
    for (const p of peleas) for (const f of p.jugadores) {
      const j = vistos.get(f.guid) || { guid: f.guid, nombre: f.nombre, clase: f.clase, spec: f.spec, rol: f.rol, raza: f.raza, peleas: 0 };
      j.peleas++; vistos.set(f.guid, j);
    }
    return { ...informe, inicio: g[0].inicio, fin: g[g.length - 1].fin, jugadores: [...vistos.values()], peleas };
  });
}
// Registro en vivo: de todo lo leído, la noche que se está jugando. «primera» es el inicio de la primera pelea ya guardada (o null);
// «desde», la hora del juego a partir de la cual una noche cuenta como la de hoy.
export function nocheEnVivo(informe, primera, desde) {
  if (!informe.peleas.length) return null;
  const l = separarNoches(informe);
  return (primera != null ? l.find(n => n.peleas[0].inicio === primera) : l[l.length - 1].fin >= desde ? l[l.length - 1] : null) || null;
}
export function enCampos(informe) { return informe; }
export { ENCUENTRO, PASO };
