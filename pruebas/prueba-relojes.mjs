// Compara los relojes de Campañas de Guerra de la web con horas resueltas por el código del addon (relojes-cdg.json).
// Uso: node pruebas/prueba-relojes.mjs
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { frentesEnGuerra, turnosQueVienen, vuelve, eventoCapital, operacionMundo, CON_HORA, LIBRES, miniConHora, correoUrgente, casoSemanal, agenda, FRENTES, finCampana } from '../web/js/nucleo/relojesCdg.js';

const horas = JSON.parse(readFileSync(new URL('./relojes-cdg.json', import.meta.url), 'utf8'));
let ok = 0; const bien = (t) => { ok++; console.log('  ✓ ' + t); };
assert.ok(horas.length >= 100);
for (const h of horas) assert.deepEqual(frentesEnGuerra(h.t).map(x => [x.clave, x.bono.nombre, x.inicio, x.fin]), h.turnos); bien(`frentes en guerra y su bonificación: ${horas.length} horas iguales que el addon`);
for (const h of horas) for (const [clave, t] of h.sig) assert.equal(vuelve(clave, h.t), t); bien('próxima apertura de un frente');
for (const h of horas) { const x = eventoCapital(h.t); assert.deepEqual([x.clave, x.inicio, x.fin, x.activo], h.capital); } bien('minievento de capital');
for (const h of horas) { const x = operacionMundo(h.t); assert.deepEqual([x.clave, x.inicio, x.fin, x.activo], h.operacion); } bien('operación de mundo');
for (const h of horas) assert.deepEqual(CON_HORA.map(m => miniConHora(m, h.t)).map(x => [x.clave, x.inicio, x.fin, x.activo, x.frente.clave]), h.minis); bien('La Caravana, La Tormenta y La Corona Errante: hora y frente');
for (const h of horas) { const x = correoUrgente(h.t); assert.deepEqual([x.frente.clave, x.fin], h.urgente); } bien('correo urgente');
for (const h of horas) { const x = casoSemanal(h.t); assert.deepEqual([x.nombre, x.fin], h.caso); } bien('caso de la semana');
assert.equal(new Set(FRENTES.map(f => f.clave)).size, 58); assert.equal(CON_HORA.length + LIBRES.length, 15); bien('58 frentes y 15 minieventos');
{
  const t = horas[5].t, a = agenda(t, 12); assert.ok(a.every((x, i) => x.inicio > t && x.inicio < t + 43200 && (!i || x.inicio >= a[i - 1].inicio)));
  const n = (k) => a.filter(x => x.tipo === k).length; assert.equal(n('frente'), 24); assert.equal(n('capital'), 8); assert.equal(n('operacion'), 12); assert.equal(n('mini'), 36); assert.equal(turnosQueVienen(t, 2).length, 4); bien('agenda de 12 horas, sin repetidos ni huecos');
}
{ const d = (...x) => new Date(...x).getTime() / 1000; assert.equal(finCampana(d(2027, 0, 1, 3)), d(2027, 0, 1, 4)); assert.equal(finCampana(d(2027, 11, 31, 12)), d(2028, 0, 1, 4)); bien('la campaña acaba el día 1 a las 04:00'); }
console.log(`\n${ok} pruebas correctas.`);
