// node herramientas/medir-eventos.mjs <WoWCombatLog.txt>  Cuánto pesan los eventos de cada pelea y si suman lo mismo que los totales. Solo lee.
import fs from 'node:fs'; import { StringDecoder } from 'node:string_decoder';
import { crearLector, separarNoches } from '../web/js/nucleo/lector.js';
import { empaquetar, desempaquetar, K, M } from '../web/js/nucleo/eventos.js';
const l = crearLector({ anio: 2026 }), d = new StringDecoder('utf8'), t0 = Date.now(); let q = '';
for await (const b of fs.createReadStream(process.argv[2], { highWaterMark: 1 << 22 })) { q += d.write(b); let i = 0, j; while ((j = q.indexOf('\n', i)) >= 0) { l.linea(q.slice(i, j)); i = j + 1; } q = q.slice(i); }
if (q) l.linea(q);
const inf = l.fin(), seg = (Date.now() - t0) / 1000; let mal = 0;
for (const n of separarNoches(inf)) {
  let peso = 0, evs = 0, ms = 0, esc = 0, san = 0;
  for (const p of n.peleas) {
    const a = await empaquetar(p.ev); peso += a.length; evs += p.ev.n; ms += p.duracion;
    const E = await desempaquetar(a), S = new Map(), g = (i) => { while (E.actores[i][2] >= 0) i = E.actores[i][2]; const x = E.actores[i]; if (x[1]) return {}; let r = S.get(x[3]); if (!r) S.set(x[3], r = { d: 0, h: 0, r: 0 }); return r; };
    for (let i = 0; i < E.n; i++) {
      const f = E.f[i], v = E.v[i];
      if (f & M.HECHO) { if (E.k[i] === K.DANO) g(E.s[i]).d += v - E.x[i]; else if (E.k[i] === K.CURA || E.k[i] === K.ESCUDO) g(E.s[i]).h += v - E.x[i]; }
      if ((f & M.SUFRIDO) && E.k[i] === K.DANO) g(E.d[i]).r += v;
    }
    for (const j of p.jugadores) { esc += j.escudos; san += j.sanacion; const s = S.get(j.guid) || {}; if (s.d !== j.dano || s.h !== j.sanacion || s.r !== j.recibido) { mal++; if (mal < 6) console.log('NO CUADRA', p.nombre, p.intento, j.nombre, s, j.dano, j.sanacion, j.recibido); } }
  }
  console.log(new Date(n.inicio).toISOString().slice(0, 10), n.peleas.length, 'peleas', evs, 'eventos', (peso / 1048576).toFixed(2), 'MB', (ms / 60000).toFixed(0), 'min', (peso / evs).toFixed(2), 'B/ev', 'escudos', (esc / san * 100).toFixed(1) + '%');
}
console.log(process.argv[2].split(/[\\/]/).pop(), l.estado.lineas, 'líneas', seg.toFixed(1), 's', 'descuadres', mal, 'memoria', process.memoryUsage().rss >> 20, 'MB');
