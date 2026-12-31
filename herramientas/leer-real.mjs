// node leer-real.mjs <WoWCombatLog.txt> [salida.json]  Pasa un registro real por el lector de la web y resume los intentos. Solo lee.
import fs from 'node:fs'; import { StringDecoder } from 'node:string_decoder'; import { crearLector } from '../web/js/nucleo/lector.js';
const [, , f, sal] = process.argv, l = crearLector({ anio: 2026 }), t0 = Date.now(), d = new StringDecoder('utf8'); let q = '';
for await (const b of fs.createReadStream(f, { highWaterMark: 1 << 22 })) { q += d.write(b); let i = 0, j; while ((j = q.indexOf('\n', i)) >= 0) { l.linea(q.slice(i, j)); i = j + 1; } q = q.slice(i); }
if (q) l.linea(q); const r = l.fin(); if (sal) fs.writeFileSync(sal, JSON.stringify(r));
console.log(`${r.lineas} líneas, ${r.errores} errores, ${((Date.now() - t0) / 1000).toFixed(1)} s, exp ${r.exp}, ${r.jugadores.length} jugadores, ${r.peleas.length} intentos, memoria ${(process.memoryUsage().rss / 1048576) | 0} MB`);
const C = {}; for (const p of r.peleas) { const c = C[p.clave] ||= { n: p.nombre, m: 0, w: 0, d: [] }; c[p.resultado === 'muerte' ? 'm' : 'w']++; c.d.push((p.resultado === 'muerte' ? 'M' : 'w') + Math.round(p.duracion / 1000) + 's/' + p.tam + '/' + p.jugadores.length + (p.jefeVida ? '/' + Math.round(p.jefeVida * 100) + '%' : '')); }
for (const [k, c] of Object.entries(C)) console.log(k, '·', c.n, `· ${c.m} muertes ${c.w} wipes ·`, c.d.slice(0, 14).join(' '));
console.log('sin clase:', r.jugadores.filter(j => !j.clase).length, '· sin spec:', r.jugadores.filter(j => !j.spec).length);
