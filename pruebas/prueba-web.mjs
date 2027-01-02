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
  portada: await import('../web/js/vistas/portada.js'),
  carrera: await import('../web/js/vistas/carrera.js'),
  raiderpoints: await import('../web/js/vistas/raiderpoints.js'),
  campanas: await import('../web/js/vistas/campanas.js'),
  reclutamiento: await import('../web/js/vistas/reclutamiento.js'),
  versus: await import('../web/js/vistas/versus.js'),
  informes: await import('../web/js/vistas/informes.js'),
  informe: await import('../web/js/vistas/informe.js'),
  comparar: await import('../web/js/vistas/comparar.js'),
  rankings: await import('../web/js/vistas/rankings.js'),
  personaje: await import('../web/js/vistas/personaje.js'),
  guild: await import('../web/js/vistas/guild.js'),
  fama: await import('../web/js/vistas/fama.js'),
  descargas: await import('../web/js/vistas/descargas.js'),
  calendario: await import('../web/js/vistas/calendario.js'),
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
for (const p of inf2.peleas) for (const f of p.jugadores) { f.dps *= 0.8; f.hps *= 0.9; f.nombre += 'x'; }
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
{ // todo lo que enlaza el menú existe, y las rutas raras no rompen nada
  const src = readFileSync(join(raiz, 'web/js/app.js'), 'utf8'), rutas = /const RUTAS = \{([\s\S]*?)\};/.exec(src)[1];
  for (const a of document.querySelectorAll('.menu a')) assert.ok(!a.dataset.r || new RegExp('\\b' + a.dataset.r + '\\b').test(rutas), a.dataset.r);
}
// vacías, sin datos de los addons
for (const [h, v] of [['#/raiderpoints', 'raiderpoints'], ['#/campanas', 'campanas'], ['#/reclutamiento', 'reclutamiento'], ['#/versus', 'versus']]) await pagina(h, v, [], v);
{
  const { leerAddons, sello } = await import('../web/js/nucleo/addons.js'), t = Math.floor(Date.now() / 1000) - 500, f = (n, rp, alt = 0) => { const c = [n, 'MAGE', rp, 40, 12, 'rs:4:25H+icc:12:25H', alt, t]; return c.join(',') + ',' + sello('testigo|ficha|' + c.join(',')).slice(0, 12); };
  const d = new Date(), mes = d.getUTCFullYear() * 12 + d.getUTCMonth(), lua = `RaiderPointsDB = {\n["personajes"] = { ["x"] = { ["nombre"] = "Kiljaiden", ["reino"] = "Icecrown", ["clase"] = "MAGE", ["p"] = 3600, ["dp"] = 40, ["k"] = 12, ["prog"] = "rs:4:25H,icc:12:25H", ["t"] = ${t}, ["f"] = "${f('Kiljaiden', 3600).split(',').pop()}" } },\n["cache"] = { ["Lumina"] = { ["f"] = "${f('Lumina', 800)}" }, ["Trampa"] = { ["f"] = "${f('Trampa', 9e5, 1)}" }, ["Suelto"] = { ["p"] = 300, ["dp"] = 0, ["k"] = 3, ["c"] = "DRUID", ["prog"] = "icc:3:10N", ["t"] = ${t} } } }`;
  const jug = (k, c, x) => `{ ["cl"] = "MAGE", ["f"] = "${x}", ["g"] = "Eternal Reapers", ["k"] = ${k}, ["c"] = ${c}, ["kw"] = 1, ["ow"] = 1, ["rk"] = 3, ["t"] = ${t} }`, cam = `CampanasDB = { ["chars"] = { ["Kiljaiden - Icecrown"] = { ["glory"] = 720, ["rank"] = 4, ["kills"] = 15, ["captures"] = 9, ["defends"] = 8, ["deaths"] = 2, ["best"] = 7, ["faction"] = "A" } }, ["campaign"] = { ["board"] = { ["week"] = ${mes}, ["players"] = { ["Kiljaiden"] = ${jug(15, 9, 'A')}, ["Orco"] = ${jug(4, 1, 'H')} } } } }`;
  const x = leerAddons([{ nombre: 'RaiderPoints.lua', texto: lua, modificado: t * 1000 }, { nombre: 'CampanasDeGuerra.lua', texto: cam, modificado: t * 1000 }, { nombre: 'RaiderPoints.lua', texto: '= {{{', modificado: 0 }], 'Otro');
  assert.deepEqual(x.vista.rp.map(y => [y.personaje, y.reino, y.estado]).sort(), [['Kiljaiden', 'Icecrown', 'ok'], ['Lumina', 'Icecrown', 'ok'], ['Suelto', 'Icecrown', 'sin_verificar'], ['Trampa', 'Icecrown', 'alterado']]);
  assert.equal(x.vista.rp[0].guild, 'Eternal Reapers');
  assert.deepEqual(await db.subirAddons(x), { rp: 4, cdg: 2, hojas: 1 }); assert.deepEqual(await db.subirAddons(x), { rp: 0, cdg: 0, hojas: 0 }, 'repetir no cambia nada');
  await db.guardarAnuncio({ guild: 'Eternal Reapers', reino: 'Icecrown', objetivo: 'ICC 25', dias: 'Lunes', texto: '<b>hola</b>', contacto: 'https://discord.gg/abc', busca: ['MAGE:fire', 'DRUID:resto'] });
  ok++; console.log('  ✓ lee y guarda RaiderPoints y Campañas de Guerra');
}
await pagina('#/', 'portada', [], '', (t, a) => { assert.ok(t.includes('ICC 10 - lunes') && t.includes('Lord Tuétano') && t.includes('Halion') && t.includes('Eternal Reapers')); assert.equal(a.querySelectorAll('.jefe').length, 16); assert.ok(a.querySelector('.carrera tr') && a.querySelector('.top .rp') && a.querySelector('.bandos')); assert.ok(a.querySelectorAll('.jefe:not(.sin)').length >= 1); });
for (const q of ['?exp=2', '?exp=4', '?exp=5', '?exp=7', '?exp=99', '?exp=3&tam=25&dif=Heroico']) await pagina('#/' + q, 'portada', [], '');
await pagina('#/subir', 'inicio', [], 'subir', (t, a) => { assert.ok(a.querySelector('#zona') && !a.querySelector('#zona').closest('[hidden]')); });
await pagina('#/subir?con=addons', 'inicio', [], 'subir', (t, a) => { assert.ok(a.querySelector('#caja-addons') && !a.querySelector('#caja-addons').hidden && a.querySelector('#zona').closest('[hidden]')); });
for (const q of ['', '?exp=7', '?exp=3&tam=25&dif=Heroico']) await pagina('#/carrera' + q, 'carrera', [], 'carrera', (t, a) => { if (!q) { assert.ok(a.querySelector('.caras a') && a.querySelector('.caras .falta')); assert.equal(a.querySelectorAll('.mapa').length, 2); assert.equal(a.querySelectorAll('.mj').length, 16); assert.equal(a.querySelectorAll('.ala').length, 8); assert.ok(a.querySelector('.mj ol a')); } });
await pagina('#/', 'portada', [], '', (t, a) => { assert.equal(a.querySelectorAll('.avance-g li').length, 16); assert.ok(a.querySelector('.escudo') && a.querySelector('.avance-g .quien a')); });
for (const q of ['', '?por=dp', '?clase=DRUID', '?sello=1', '?reino=Icecrown', '?pag=5']) await pagina('#/raiderpoints' + q, 'raiderpoints', [], 'raiderpoints', (t) => { assert.ok(!t.includes('Trampa')); if (!q) assert.ok(t.includes('Oro') && t.includes('Lumina')); if (q === '?sello=1') assert.ok(!t.includes('Suelto')); });
await pagina('#/campanas', 'campanas', [], 'campanas', (t, a) => { assert.equal(a.querySelectorAll('.frente').length, 4); assert.equal(a.querySelectorAll('.suceso').length, 5); assert.equal(a.querySelectorAll('.libres li').length, 12); assert.ok(a.querySelectorAll('.agenda li').length > 75 && a.querySelectorAll('.reloj').length >= 12); a.querySelector('[data-tipo=frente]').click(); assert.equal(a.querySelectorAll('.agenda li:not(.hora)').length, 24); });
await pagina('#/campanas?v=frentes&f=durotar', 'campanas', [], 'campanas', (t, a) => { assert.equal(a.querySelectorAll('.rejilla-f li').length, 58); assert.equal(a.querySelector('.ficha-f h2').textContent, 'Durotar'); assert.equal(a.querySelectorAll('.veces li').length, 4); const i = a.querySelector('#f-busca'); i.value = 'penins'; i.dispatchEvent(new w.Event('input')); assert.equal(a.querySelectorAll('.rejilla-f li:not([hidden])').length, 1); });
await pagina('#/campanas?v=frentes&f=noexiste', 'campanas', [], 'campanas', (t, a) => assert.ok(a.querySelector('.ficha-f h2').textContent));
await pagina('#/raiderpoints', 'raiderpoints', [], 'raiderpoints', (t, a) => { const mira = (n) => { a.querySelector('#r-nombre').value = n; a.querySelector('#r-yo').dispatchEvent(new w.Event('submit', { cancelable: true })); return a.querySelector('#r-sitio').textContent; }; assert.ok(/Lumina, \d+\.º de/.test(mira('lumina'))); assert.ok(mira('nadie').includes('No hay RP')); assert.ok(a.querySelectorAll('.escalera li').length === 13 && a.querySelector('.lista-rp .blason')); });
for (const [b, n] of [['uld', 14], ['toc', 5], ['ony', 1], ['os', 1], ['eoe', 1], ['rs', 4], ['icc', 12], ['naxx', 15], ['voa', 4], ['nada', 16]]) for (const r of ['', 'carrera']) await pagina(`#/${r}?exp=3&banda=${b}`, r || 'portada', [], r, (t, a) => {
  assert.equal(a.querySelectorAll(r ? '.mj' : '.jefe').length, n, b); assert.equal(a.querySelectorAll('.bs').length, 10); assert.equal(a.querySelectorAll('.bs.act').length, 1); assert.ok(!t.includes('Otros jefes'));
  const modos = [...a.querySelectorAll('.grupo .alterna')]; assert.equal(modos.length, ['icc', 'rs', 'toc', 'nada'].includes(b) ? 4 : 2); if (b !== 'nada') assert.ok(modos.every(m => m.getAttribute('href').includes('banda=' + b)));
});
await pagina('#/carrera?exp=3&banda=icc', 'carrera', [], 'carrera', (t, a) => assert.ok(a.querySelector('.grupos-g li')));
await pagina('#/guilds', 'guild', [], 'guilds', (t) => assert.ok(t.includes('Guilds con registros recientes') && t.includes('Eternal Reapers')));
await pagina('#/', 'portada', [], '', (t, a) => { assert.equal(a.querySelectorAll('.frente').length, 4); assert.ok(a.querySelector('.lideres li') && a.querySelector('.banda-rp .blason')); });
await pagina('#/?exp=5', 'portada', [], '', (t, a) => assert.equal(a.querySelectorAll('.frente').length, 0));
for (const q of ['?v=clasificacion', '?bando=H', '?mes=1']) await pagina('#/campanas' + q, 'campanas', [], 'campanas', (t) => assert.ok(t.includes('Orco') && t.includes('Salón de la Fama')));
await pagina('#/reclutamiento?clase=MAGE', 'reclutamiento', [], 'reclutamiento', (t, a) => { assert.ok(t.includes('<b>hola</b>') && a.querySelector('a[href="https://discord.gg/abc"]')); });
await pagina('#/reclutamiento?clase=ROGUE', 'reclutamiento', [], 'reclutamiento', (t, a) => assert.ok(!a.querySelector('.anuncio')));
await pagina('#/versus?p=' + encodeURIComponent('Icecrown/Kiljaiden,Icecrown/Lumina,Icecrown/Nadie'), 'versus', [], 'versus', (t, a) => assert.ok(t.includes('3600') || t.includes('3,600') || t.includes('3 600') || a.querySelector('.gana')));
await pagina('#/personaje/Icecrown/Suelto', 'personaje', ['Icecrown', 'Suelto'], 'personaje', (t) => assert.ok(t.includes('RaiderPoints') && t.includes('Sin verificar')));
await pagina('#/personaje/Icecrown/Inventado', 'personaje', ['Icecrown', 'Inventado'], 'personaje');
await pagina('#/rankings?v=velocidad&exp=3', 'rankings', [], 'rankings', (t, a) => assert.ok(a.querySelector('.veloz .record')));
await pagina('#/rankings?v=velocidad&exp=3&jefe=icc-marrowgar', 'rankings', [], 'rankings', (t, a) => assert.ok(a.querySelector('.veloz tbody tr')));
await pagina('#/informes', 'informes', [], 'informes', (t) => assert.ok(t.includes('Soul Reapers')));
await pagina('#/informe/' + id1, 'informe', [id1], 'informe', (t, a) => {
  assert.ok(t.includes('Lord Tuétano'));
  assert.ok(a.querySelectorAll('.r-int a').length === 2 && a.querySelector('.r-jefe.cayo .ij') && a.querySelector('.r-gente .av .iu') && a.querySelector('.r-gente .spec .iu'));
});
for (const tab of ['resumen', 'dano', 'sanacion', 'recibido', 'muertes', 'utilidad', 'linea']) {
  await pagina(`#/informe/${id1}/2?tab=${tab}`, 'informe', [id1, '2'], 'informe', (t) => {
    if (tab === 'resumen' || tab === 'muertes') assert.ok(t.includes('Por qué se perdió el intento'));
  });
}
const inf1 = (await db.obtenerInforme(id1)).informe;
assert.ok(inf1.peleas.every(p => p.eventos > 0 && !p.ev), 'los eventos se guardan aparte');
{
  const g = inf1.peleas[0].jugadores.find(f => f.nombre === 'Kiljaiden').guid;
  for (const tab of ['resumen', 'fallos', 'preparacion', 'dano', 'recibido', 'sanacion', 'beneficios', 'perjuicios', 'muertes', 'cortes', 'disipar', 'lanzar', 'eventos'])
    for (const [sel, q] of [['1', ''], ['2', '&t=5-30'], ['todo', ''], ['1', '&j=' + g], ['wipes', '&por=hechizo&v=banda'], ['muertes', '&por=otro&v=enemigos']])
      await pagina(`#/informe/${id1}/${sel}?tab=${tab}${q}`, 'informe', [id1, sel], 'informe', (t, a) => { assert.ok(a.querySelector('.ana-tabs .activo')); if (!q) assert.ok(a.querySelector('#cuerpo table, #cuerpo .ana-ev, #cuerpo .vacio, #cuerpo .fallo'), 'sin tabla'); });
}
// informes de antes de la 1.2: sin eventos, con su vista de siempre
{
  const viejo = leer(); for (const p of viejo.peleas) delete p.ev;
  const idv = await db.guardarInforme(viejo, { titulo: 'Viejo', guild: 'Antigua', reino: 'Icecrown' });
  await pagina('#/informe/' + idv, 'informe', [idv], 'informe', (t) => assert.ok(t.includes('vuelve a subir')));
  for (const tab of ['resumen', 'dano', 'sanacion', 'recibido', 'muertes', 'utilidad', 'linea']) await pagina(`#/informe/${idv}/2?tab=${tab}`, 'informe', [idv, '2'], 'informe');
  await db.borrarInforme(idv);
}
const guidK = inf1.peleas[0].jugadores.find(f => f.nombre === 'Kiljaiden').guid;
await pagina(`#/informe/${id1}/1/${guidK}`, 'informe', [id1, '1', guidK], 'informe', (t) => assert.ok(t.includes('Comparar con el mejor')));
await pagina(`#/comparar?a=${encodeURIComponent(id2 + ':1:' + guidK)}`, 'comparar', [], 'comparar', (t) => { assert.ok(t.includes('Fantasma')); assert.ok(t.includes('Qué puedes cambiar') && !t.includes('No se pudieron')); });
await pagina('#/rankings?exp=3&jefe=icc-marrowgar', 'rankings', [], 'rankings', (t) => assert.ok(t.includes('Kiljaiden')));
await pagina('#/rankings?exp=3&m=hps', 'rankings', [], 'rankings', (t) => assert.ok(t.includes('Lumina')));
for (const q of ['', '&jefe=icc-marrowgar', '&m=hps', '&m=nota', '&m=activo&clase=MAGE', '&reino=nada', '&pag=3'])
  for (const v of ['jefes', 'puntos', 'specs', 'guilds']) await pagina(`#/rankings?v=${v}&exp=3${q}`, 'rankings', [], 'rankings', (t, a) => { assert.ok(!t.includes('Cargando…'), 'se queda cargando'); if (!q) assert.ok(a.querySelector('#tabla tbody tr'), 'sin filas'); });
await pagina('#/personaje/Icecrown/Kiljaiden', 'personaje', ['Icecrown', 'Kiljaiden'], 'personaje', (t) => assert.ok(t.includes('Mejor percentil medio') && t.includes('Puntos de banda') && /1 de 2/.test(t)));
{
  const G = ['Icecrown', 'Eternal Reapers'], h = '#/guild/Icecrown/Eternal Reapers';
  await pagina(h, 'guild', G, 'guild', (t, a) => { assert.ok(a.querySelector('.avances .caras a') && a.querySelector('.avances .falta') && a.querySelector('.g-cab li b')); assert.ok(/ª de 2 guilds/.test(t) && t.includes('Sobre la guild') && t.includes('<b>hola</b>') && t.includes('Lunes')); assert.equal(a.querySelectorAll('.pestanas a').length, 4); });
  await pagina(h + '?t=miembros', 'guild', G, 'guild', (t, a) => assert.ok(t.includes('Asistencia') && t.includes('100%') && a.querySelectorAll('.composicion span').length > 3));
  await pagina(h + '?t=jefes', 'guild', G, 'guild', (t, a) => assert.ok(t.includes('Curva de aprendizaje') && a.querySelector('#g svg')));
  await pagina(h + '?t=addons', 'guild', G, 'guild', (t) => assert.ok(t.includes('RaiderPoints de la guild')));
  await pagina(h + '?t=nada', 'guild', G, 'guild', (t) => assert.ok(t.includes('De un vistazo')));
}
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
const { filas: ps } = await db.ranking({ clave: 'icc-marrowgar', metrica: 'dps' });
assert.ok(ps.length >= 7, 'ranking con jugadores');
const conPerc = (await db.todasParses()).filter(x => x.percentil != null);
assert.ok(conPerc.length > 0, 'el segundo informe tiene percentiles');
console.log('  ✓ ranking y percentiles');
// quién lo ve: lo que no es público no cuenta en ningún sitio, pero su dueño lo abre
{
  const { meta } = await db.obtenerInforme(id2);
  for (const v of ['enlace', 'privado']) {
    await db.cambiarVisibilidad(meta, v); ctx.cache.delete(id2);
    assert.equal((await db.noches('Soul Reapers', '')).noches.length, 0); assert.equal((await db.buscar('soul')).guilds.length, 0);
    assert.ok((await db.ranking({ metrica: 'dps', limite: 500 })).filas.every(x => x.guild !== 'Soul Reapers'));
    await pagina('#/informe/' + id2, 'informe', [id2], 'informe', (t, a) => assert.equal(a.querySelector('#vis-chip').hidden, v === 'publico'));
  }
  await db.cambiarVisibilidad(meta, 'publico');
  assert.equal((await db.noches('Soul Reapers', '')).noches.length, 1);
  ok++; console.log('  ✓ informes privados y con enlace');
}
// registro en vivo: el juego va escribiendo, cada pelea se guarda al terminar y lo guardado es igual que leyendo el archivo entero
for (const entero of [true, false]) {
  const vivo = await import('../web/js/vivo.js');
  const lineas = readFileSync(join(raiz, 'ejemplos/WoWCombatLog-ejemplo.txt'), 'utf8').split('\n');
  const de = (n) => new TextEncoder().encode(lineas.slice(0, n).join('\n') + 'ñ'.repeat(0));
  const basura = new TextEncoder().encode('12/1 10:00:00.000  línea vieja a medio escr');
  let bytes = entero ? de(200) : basura, rechazos = 0;
  const poner = (x) => { const s = entero ? x : new Uint8Array([...basura, 10, ...x]); bytes = s; };
  const acceso = { getFile: async () => { const f = new File([bytes], 'WoWCombatLog.txt'), corte = f.slice.bind(f); f.slice = (a, b) => { if (rechazos++ % 7 === 3) return { arrayBuffer: async () => { throw new Error('cambió mientras se leía'); } }; return corte(a, b); }; return f; } };
  const mensajes = globalThis.self, hilo = { terminate() { this.fin = true; }, postMessage(m) { m.acceso ? mensajes.onmessage({ data: { ...m, cada: 5, opciones: { ...m.opciones, anio: 2026, desde: 0 } } }) : mensajes.onmessage({ data: m }); } };
  mensajes.postMessage = (m) => { if (!hilo.fin) hilo.onmessage({ data: structuredClone(m) }); };
  await import('../web/js/lectorWorker.js');
  const vistas = [];
  vivo.arrancar(ctx, { titulo: 'Directo', guild: 'Viva' + entero, reino: 'Icecrown', visibilidad: 'publico' }, { entero }, acceso, hilo);
  vivo.activo().alGuardar = (id) => vistas.push(id);
  assert.ok(document.querySelector('#vivo').textContent.includes('En vivo'));
  const pasa = (ms) => new Promise(r => setTimeout(r, ms)), hasta = async (f) => { for (let i = 0; i < 1000 && !await f(); i++) await pasa(10); assert.ok(await f(), 'no llega'); };
  await pasa(60);
  const informeDe = async () => (await db.listarInformes({ guild: 'Viva' + entero }))[0];
  for (let n = 400; n < lineas.length; n += 400) { poner(de(n)); await pasa(8); }
  await hasta(async () => { const i = await informeDe(); return i && i.peleas_n >= 2; });
  assert.ok((await informeDe()).en_vivo);
  await pagina('#/informe/' + vistas[0], 'informe', [vistas[0]], 'informe', (t) => assert.ok(t.includes('En vivo')));
  clearTimeout(ctx.relojVivo);
  poner(de(lineas.length)); await pasa(30);
  vivo.terminar(); await hasta(() => !vivo.activo());
  const fila = await informeDe(), { informe: I } = await db.obtenerInforme(fila.id), bueno = leer();
  assert.equal(fila.en_vivo, false); assert.equal(new Set(vistas).size, 1); assert.equal((await db.listarInformes({ guild: 'Viva' + entero })).length, 1);
  assert.deepEqual(I.peleas.map(p => [p.clave, p.resultado, p.duracion, p.eventos, p.jugadores.map(f => [f.nombre, f.dano, f.sanacion])]), bueno.peleas.map(p => [p.clave, p.resultado, p.duracion, p.ev.n, p.jugadores.map(f => [f.nombre, f.dano, f.sanacion])]));
  for (const p of I.peleas) assert.equal((await db.obtenerEventos(fila, p.id)).n, p.eventos);
  assert.equal((await db.guild('Viva' + entero, '')).length, 3, 'las filas no se repiten');
  await db.borrarInforme(fila.id); ctx.cache.delete(fila.id);
  ok++; console.log('  ✓ registro en vivo ' + (entero ? 'con lo ya grabado' : 'desde ahora'));
}
{
  const { nocheEnVivo } = await import('../web/js/nucleo/lector.js'), i = leer(), viejo = { ...i, peleas: [...i.peleas, ...i.peleas.map(p => ({ ...p, inicio: p.inicio + 864e5, fin: p.fin + 864e5 }))] };
  assert.equal(nocheEnVivo(viejo, null, i.peleas[0].inicio + 864e5 * 2), null); assert.equal(nocheEnVivo(viejo, null, i.peleas[0].inicio + 864e5).peleas[0].inicio, i.peleas[0].inicio + 864e5);
  assert.equal(nocheEnVivo(viejo, i.peleas[0].inicio, 0).peleas[0].inicio, i.peleas[0].inicio);
  ok++; console.log('  ✓ en vivo solo cuenta la noche de hoy');
}
{
  for (const v of ['', '?v=semanas']) await pagina('#/fama' + v, 'fama', [], 'fama', (t, a) => { assert.ok(t.includes('Récord')); assert.ok(a.querySelector('.campeon')); });
  await pagina('#/descargas', 'descargas', [], 'descargas', (t, a) => { const l = [...a.querySelectorAll('a[download]')].map(x => x.getAttribute('href')); assert.equal(l.length, 8); for (const x of l) assert.ok(readFileSync(new URL('../web/' + x, import.meta.url)).length > 5000, x); assert.ok(t.includes('Campañas de Guerra')); });
  await pagina('#/calendario', 'calendario', [], 'calendario', (t) => assert.ok(t.includes('No hay bandas')));
  const sid = await db.guardarSalida({ guild: 'Eternal Reapers', reino: 'Bennu', banda: 'Ciudadela de la Corona de Hielo', tam: 25, dificultad: 'Heroico', nota: 'Con frasco', fecha: new Date(Date.now() + 864e5).toISOString() });
  await db.apuntarse(sid, { personaje: 'Lumina', clase: 'PRIEST', spec: 'holy', estado: 'voy' });
  await pagina('#/calendario', 'calendario', [], 'calendario', (t, a) => { assert.ok(t.includes('Lumina') && t.includes('Sanadores') && t.includes('Con frasco')); assert.ok(a.querySelector('.salida strong').textContent.startsWith('1')); });
  await pagina('#/', 'portada', [], 'portada', (t) => assert.ok(t.includes('Próximas bandas') && t.includes('Eternal Reapers')));
  const reino = 'Icecrown';
  await db.subirEquipos([{ personaje: 'Kiljaiden', reino, clase: 'MAGE', spec: 'fire', nivel: 264, t: Math.floor(Date.now() / 1000) - 5, piezas: [1, 3, 5, 7, 8].map(r => ({ r, i: 50000 + r, n: 'Pieza ' + r, v: 264, c: 4, e: false, h: 1, g: 0 })) }]);
  await pagina(`#/personaje/${reino}/Kiljaiden`, 'personaje', [reino, 'Kiljaiden'], 'personaje', (t, a) => { assert.ok(t.includes('5 huecos sin gema') && t.includes('sin encantar')); assert.ok(t.includes('Pionero'), 'logros'); assert.equal(a.querySelectorAll('.equipo li').length, 5); });
  await db.borrarSalida(sid);
}
await db.borrarInforme(id2);
await assert.rejects(db.obtenerEventos({ id: id2 }, 1), 'al borrar un informe se van sus eventos');
assert.equal((await db.listarInformes()).length, 1);
console.log('  ✓ borrar informe');
console.log(`\n${ok + 2} pruebas correctas.`);
