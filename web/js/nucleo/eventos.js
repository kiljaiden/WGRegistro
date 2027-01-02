// WargamesLogs - eventos de cada pelea: qué pasó, quién, a quién, con qué y cuándo.
// El lector los graba en columnas de números (unos pocos bytes por evento) y la web los abre solo al mirar esa pelea.
// Archivo: "WGE1" + largo de la cabecera (4 bytes) + cabecera (gzip) + columnas (gzip).

// clases de evento
export const K = { DANO: 0, CURA: 1, FALLO: 2, AURA: 3, AURA_FIN: 4, LANZA: 5, EMPIEZA: 6, CORTA: 7, DISIPA: 8, MUERE: 9, REVIVE: 10, DOSIS: 11, ESCUDO: 12 };
// marcas: HECHO = cuenta como daño o sanación de la banda; SUFRIDO = un enemigo se lo hizo a un jugador
export const M = { CRIT: 1, TIC: 2, PERJ: 4, HECHO: 8, SUFRIDO: 16, ROBO: 32 };
// tipos de actor
export const T = { JUGADOR: 0, MASCOTA: 1, ENEMIGO: 2, OTRO: 3 };
const COLS = ['t', 'k', 'f', 's', 'd', 'h', 'v', 'x', 'a'];
const MAX_EVENTOS = 3000000;

export function crearGrabador(inicio) {
  const col = COLS.map(() => []);
  const [ct, ck, cf, cs, cd, ch, cv, cx, ca] = col;
  const actores = [], hechizos = [], iA = new Map(), iH = new Map();
  const g = {
    actores, hechizos,
    actor(guid, nombre, tipo) {
      let i = iA.get(guid);
      if (i === undefined) { i = actores.length; iA.set(guid, i); actores.push({ guid, nombre: nombre || '?', tipo }); }
      else if (tipo < actores[i].tipo) actores[i].tipo = tipo;
      return i;
    },
    hechizo(id, nombre, escuela) {
      const k = id || nombre; // las caídas y la lava no llevan número
      let i = iH.get(k);
      if (i === undefined) { i = hechizos.length; iH.set(k, i); hechizos.push([id, nombre, escuela || 0]); }
      return i;
    },
    // s, d y h son índices; x es lo que sobró (daño o sanación) o el otro hechizo + 1 (cortes y disipaciones); a, lo absorbido
    evento(t, k, s, d, h, v = 0, x = 0, a = 0, f = 0) {
      if (ct.length >= MAX_EVENTOS) return;
      ct.push(Math.max(0, t - inicio)); ck.push(k); cf.push(f); cs.push(s); cd.push(d); ch.push(h);
      cv.push(v > 0 ? v : 0); cx.push(x > 0 ? x : 0); ca.push(a > 0 ? a : 0);
    },
    // curas que llegaron después del final: [quién (guid), hechizo, cantidad, sobrante, marcas]
    curasTras(dur) {
      const l = [];
      for (let i = ct.length - 1; i >= 0 && ct[i] > dur; i--) if ((ck[i] === K.CURA || ck[i] === K.ESCUDO) && (cf[i] & M.HECHO)) l.push([actores[cs[i]].guid, hechizos[ch[i]][0], cv[i], cx[i], cf[i], ck[i] === K.ESCUDO]);
      return l;
    },
    // previas: eventos que se ponen delante, con t = 0 (lo que cada uno llevaba puesto al empezar)
    cerrar(fin, previas = []) {
      const dur = fin - inicio;
      let n = ct.length;
      while (n && ct[n - 1] > dur) n--; // lo que vino después del final no es de la pelea
      const partes = [], largos = [];
      for (let c = 0; c < COLS.length; c++) {
        const w = escritor(n + previas.length);
        let ant = 0;
        for (const p of previas) w.num(p[c]);
        for (let i = 0; i < n; i++) {
          let v = col[c][i];
          if (c === 0) { const d = Math.max(0, v - ant); ant = Math.max(ant, v); v = d; }
          w.num(v);
        }
        const b = w.fin(); partes.push(b); largos.push(b.length);
      }
      return { n: n + previas.length, largos, bytes: unir(partes), actores, hechizos };
    },
  };
  return g;
}

function escritor(previsto) {
  let b = new Uint8Array(Math.max(64, previsto * 2)), i = 0;
  return {
    num(v) {
      if (i + 8 > b.length) { const m = new Uint8Array(b.length * 2); m.set(b); b = m; }
      while (v > 127) { b[i++] = (v % 128) | 128; v = Math.floor(v / 128); }
      b[i++] = v;
    },
    fin: () => b.slice(0, i),
  };
}
function unir(partes) {
  const r = new Uint8Array(partes.reduce((x, p) => x + p.length, 0));
  let i = 0; for (const p of partes) { r.set(p, i); i += p.length; }
  return r;
}

async function pasar(bytes, flujo) { return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(flujo)).arrayBuffer()); }
export const comprimirBytes = (b) => pasar(b, new CompressionStream('gzip'));
const abrirBytes = (b) => pasar(b, new DecompressionStream('gzip'));

// ev: lo que devuelve cerrar(); puede traer ya las columnas comprimidas en ev.gz -> Uint8Array del archivo
export async function empaquetar(ev) {
  const cab = { n: ev.n, largos: ev.largos, actores: ev.actores, hechizos: ev.hechizos };
  const h = await comprimirBytes(new TextEncoder().encode(JSON.stringify(cab)));
  const c = ev.gz || await comprimirBytes(ev.bytes);
  const pre = new Uint8Array(8); pre.set([87, 71, 69, 49]);
  new DataView(pre.buffer).setUint32(4, h.length, true);
  return unir([pre, h, c]);
}

// -> { n, t, k, f, s, d, h, v, x, a (columnas), actores, hechizos }
export async function desempaquetar(archivo, limpiar = (x) => x) {
  const b = archivo instanceof Uint8Array ? archivo : new Uint8Array(archivo);
  if (b.length < 8 || b[0] !== 87 || b[1] !== 71 || b[2] !== 69 || b[3] !== 49) throw new Error('El archivo de eventos no es válido.');
  const lh = new DataView(b.buffer, b.byteOffset).getUint32(4, true);
  const cab = limpiar(JSON.parse(new TextDecoder().decode(await abrirBytes(b.subarray(8, 8 + lh)))));
  return leerColumnas(cab, await abrirBytes(b.subarray(8 + lh)));
}
export function leerColumnas(cab, b) {
  const n = cab.n, r = { n, actores: cab.actores, hechizos: cab.hechizos };
  if (!Number.isInteger(n) || n < 0 || n > MAX_EVENTOS + 100000 || n * COLS.length > b.length) throw new Error('El archivo de eventos está dañado.');
  let i = 0;
  COLS.forEach((c, k) => {
    const v = c === 'k' || c === 'f' ? new Uint8Array(n) : new Uint32Array(n);
    const fin = i + cab.largos[k];
    let ac = 0;
    for (let j = 0; j < n; j++) {
      let x = 0, m = 1, y;
      do { y = b[i++]; x += (y & 127) * m; m *= 128; } while (y & 128);
      if (c === 't') { ac += x; v[j] = ac; } else v[j] = x;
    }
    if (i !== fin) throw new Error('El archivo de eventos está dañado.');
    r[c] = v;
  });
  for (let j = 0; j < n; j++) if (r.s[j] >= r.actores.length || r.d[j] >= r.actores.length || r.h[j] >= r.hechizos.length) throw new Error('El archivo de eventos está dañado.');
  return r;
}

// ------------------------------------------------------------------ escudos de 3.3.5 y 2.4.3
// El registro dice cuánto se absorbió, pero no con qué escudo: se apunta al que llevaba puesto el jugador (el más antiguo que sirva).
// true = lo pone un sanador y cuenta como sanación; un número = escudo propio que solo para esas escuelas de magia (127 = todas).
const E = new Map();
const poner = (v, ...ids) => ids.forEach(i => E.set(i, v));
poner(true, 17, 592, 600, 3747, 6065, 6066, 10898, 10899, 10900, 10901, 25217, 25218, 48065, 48066); // Palabra de poder: escudo
poner(true, 47753, 58597, 64413); // Égida divina, Escudo sacro, Protección de los antiguos reyes (Val'anyr)
poner(127, 11426, 13031, 13032, 13033, 27134, 33405, 43038, 43039, 1463, 8494, 8495, 10191, 10192, 10193, 27131, 43019, 43020); // Barrera de hielo, Escudo de maná
poner(126, 48707); // Caparazón antimagia
poner(1, 62606); // Defensa salvaje
poner(4, 543, 8457, 8458, 10223, 10225, 27128, 43010); // Resguardo contra el Fuego
poner(16, 6143, 8461, 8462, 10177, 28609, 32796, 43012); // Resguardo contra la Escarcha
poner(32, 6229, 11739, 11740, 28610, 47890, 47891); // Resguardo de las Sombras
poner(127, 7812, 19438, 19440, 19441, 19442, 19443, 27273, 47985, 47986); // Sacrificio
export function sirveEscudo(id, escuela) { const v = E.get(id); return v === true || (typeof v === 'number' && (v === 127 || (escuela & v) !== 0)); }
export function escudoDeSanador(id) { return E.get(id) === true; }
