// Prueba de humo de la web: guarda el informe de ejemplo en modo local (IndexedDB simulado)
// y dibuja cada página en un navegador simulado (jsdom).
// Requiere:  cd pruebas && npm install   (instala jsdom y fake-indexeddb)
// Uso:       node pruebas/prueba-web.mjs
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import assert from 'node:assert/strict';
import 'fake-indexeddb/auto';
import { JSDOM } from 'jsdom';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const dom = new JSDOM(readFileSync(join(raiz, 'web/index.html'), 'utf8').replace(/<script[^>]*><\/script>/, ''), { url: 'http://localhost/' });
const w = dom.window;
for (const k of ['window', 'document', 'location', 'localStorage', 'HTMLElement', 'Node', 'getComputedStyle', 'URLSearchParams']) {
  try { globalThis[k] = k === 'window' ? w : w[k]; } catch { Object.defineProperty(globalThis, k, { value: w[k], configurable: true }); }
}
globalThis.performance ||= { now: () => Date.now() };
w.scrollTo = () => {};

const { crearLector } = await import('../web/js/nucleo/lector.js');
const { almacen, limpiar, yaSubido } = await import('../web/js/almacen.js');
const vistas = {
  inicio: await import('../web/js/vistas/inicio.js'),
  informes: await import('../web/js/vistas/informes.js'),
  informe: await import('../web/js/vistas/informe.js'),
  comparar: await import('../web/js/vistas/comparar.js'),
  rankings: await import('../web/js/vistas/rankings.js'),
  personaje: await import('../web/js/vistas/personaje.js'),
  guild: await import('../web/js/vistas/guild.js'),
  acerca: await import('../web/js/vistas/acerca.js'),
};

function leer() {
  const l = crearLector({ anio: 2026 });
  for (const x of readFileSync(join(raiz, 'ejemplos/WoWCombatLog-ejemplo.txt'), 'utf8').split('\n')) l.linea(x);
  return l.fin();
}

const { CONFIG } = await import('../web/js/config.js');
CONFIG.supabaseUrl = CONFIG.supabaseAnonKey = ''; // las pruebas nunca tocan la base de datos de verdad
const db = await almacen();
assert.equal(db.tipo, 'local');
const ctx = { db, cache: new Map(), config: { reinoPorDefecto: 'Icecrown' }, pedirEntrada: async () => {} };
const id1 = await db.guardarInforme(leer(), { titulo: 'ICC 10 - lunes', guild: 'Eternal Reapers', reino: 'Icecrown' });
// segundo informe (otra guild) para que haya percentiles
const inf2 = leer();
for (const p of inf2.peleas) for (const f of p.jugadores) { f.dps *= 0.8; f.hps *= 0.9; }
const id2 = await db.guardarInforme(inf2, { titulo: 'ICC 10 - martes', guild: 'Soul Reapers', reino: 'Icecrown' });
let ok = 0;
const app = document.querySelector('#app');
async function pagina(hash, vista, params, ruta, comprobar) {
  location.hash = hash;
  app.innerHTML = '';
  await vistas[vista].render(app, params, ctx, ruta);
  const texto = app.textContent;
  assert.ok(texto.length > 50, hash + ' vacía');
  assert.ok(!/undefined|NaN/.test(texto), hash + ' muestra undefined o NaN: ' + (texto.match(/.{40}(undefined|NaN).{40}/) || [''])[0]);
  if (comprobar) comprobar(texto, app);
  ok++; console.log('  ✓', hash);
}

// el año: un log que empieza en diciembre y acaba en enero
{
  const mensajes = [];
  globalThis.self = { postMessage: (m) => mensajes.push(m) };
  await import('../web/js/lectorWorker.js');
  const S = '0x0000000000000001,"A",0x514,0x0000000000000002,"B",0x514,1,"X",0x1,BUFF';
  const f = new File([`12/31 23:00:00.000  SPELL_AURA_APPLIED,${S}\n1/1 00:30:00.000  SPELL_AURA_APPLIED,${S}\n`], 'x.txt', { lastModified: Date.UTC(2027, 0, 1, 12) });
  await globalThis.self.onmessage({ data: { archivo: f, opciones: {}, addon: null } });
  const i = mensajes.find(m => m.tipo === 'listo').informe;
  assert.equal(new Date(i.inicio).toISOString().slice(0, 10), '2026-12-31');
  assert.equal(new Date(i.fin).toISOString().slice(0, 10), '2027-01-01');
  ok++; console.log('  ✓ log que cruza el fin de año');
}
// textos del servidor con código dentro
{
  const x = limpiar({ nombre: '<img src=x onerror="alert(1)">', l: [1, { "a<b": "Kel'Thuzad" }] });
  assert.ok(!/[<>"]/.test(x.nombre)); assert.deepEqual(x.l, [1, { ab: "Kel'Thuzad" }]);
  ok++; console.log('  ✓ limpia lo que llega del servidor');
}
{
  const r = await yaSubido(db, leer(), 'eternal reapers');
  assert.equal(r && r.titulo, 'ICC 10 - lunes'); assert.equal(await yaSubido(db, leer(), 'Otra'), null);
  ok++; console.log('  ✓ avisa si la guild ya subió esa noche');
}
console.log('Páginas de la web');
await pagina('#/', 'inicio', [], '', (t) => assert.ok(t.includes('ICC 10 - lunes')));
await pagina('#/informes', 'informes', [], 'informes', (t) => assert.ok(t.includes('Soul Reapers')));
await pagina('#/informe/' + id1, 'informe', [id1], 'informe', (t, a) => {
  assert.ok(t.includes('Lord Tuétano'));
  assert.ok(a.querySelector('#curva svg'));
});
for (const tab of ['resumen', 'dano', 'sanacion', 'recibido', 'muertes', 'utilidad', 'linea']) {
  await pagina(`#/informe/${id1}/2?tab=${tab}`, 'informe', [id1, '2'], 'informe', (t) => {
    if (tab === 'resumen' || tab === 'muertes') assert.ok(t.includes('Por qué se perdió el intento'));
  });
}
const inf1 = (await db.obtenerInforme(id1)).informe;
const guidK = inf1.peleas[0].jugadores.find(f => f.nombre === 'Kiljaiden').guid;
await pagina(`#/informe/${id1}/1/${guidK}`, 'informe', [id1, '1', guidK], 'informe', (t) => assert.ok(t.includes('Comparar con el mejor')));
await pagina(`#/comparar?a=${encodeURIComponent(id2 + ':1:' + guidK)}`, 'comparar', [], 'comparar', (t) => assert.ok(t.includes('Fantasma')));
await pagina('#/rankings?exp=3&jefe=icc-marrowgar', 'rankings', [], 'rankings', (t) => assert.ok(t.includes('Kiljaiden')));
await pagina('#/rankings?exp=3&m=hps', 'rankings', [], 'rankings', (t) => assert.ok(t.includes('Lumina')));
await pagina('#/personaje/Icecrown/Kiljaiden', 'personaje', ['Icecrown', 'Kiljaiden'], 'personaje', (t) => assert.ok(t.includes('Mejor intento por jefe')));
await pagina('#/guild/Icecrown/Eternal Reapers', 'guild', ['Icecrown', 'Eternal Reapers'], 'guild', (t) => assert.ok(t.includes('Curva de aprendizaje')));
await pagina('#/guilds?buscar=reapers', 'guild', [], 'guilds', (t) => assert.ok(t.includes('Eternal Reapers') && t.includes('Soul Reapers')));
await pagina('#/acerca', 'acerca', [], 'acerca');

// el proceso en segundo plano lee el archivo por trozos igual que el lector directo
{
  const mensajes = [];
  globalThis.self.postMessage = (m) => mensajes.push(m);
  const texto = readFileSync(join(raiz, 'web/ejemplo/WoWCombatLog-ejemplo.txt'));
  await globalThis.self.onmessage({ data: { archivo: new Blob([texto]), opciones: { exp: '', dificultad: 'Heroico' }, addon: null } });
  const listo = mensajes.find(m => m.tipo === 'listo');
  assert.ok(listo, 'el proceso termina: ' + JSON.stringify(mensajes.find(m => m.tipo === 'error')));
  assert.equal(listo.informe.peleas.length, 3);
  // la dificultad que se ve en los hechizos manda; la elegida a mano solo rellena las peleas sin pistas
  for (const p of listo.informe.peleas) assert.equal(p.dificultad, p.dificultadDelLog ? 'Normal' : 'Heroico');
  assert.ok(listo.informe.peleas[0].dificultadDelLog, 'Marrowgar lleva pistas de dificultad');
  assert.ok(mensajes.some(m => m.tipo === 'progreso'));
  ok++; console.log('  ✓ lectura en segundo plano por trozos (con dificultad elegida)');
}

// percentiles y Nota WG guardados
const ps = await db.ranking({ clave: 'icc-marrowgar', metrica: 'dps' });
assert.ok(ps.length >= 7, 'ranking con jugadores');
const conPerc = (await db.todasParses()).filter(x => x.percentil != null);
assert.ok(conPerc.length > 0, 'el segundo informe tiene percentiles');
console.log('  ✓ ranking y percentiles');
await db.borrarInforme(id2);
assert.equal((await db.listarInformes()).length, 1);
console.log('  ✓ borrar informe');
console.log(`\n${ok + 2} pruebas correctas.`);
