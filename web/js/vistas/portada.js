// Portada: buscador y líderes, la guerra en vivo, la banda del momento, los mejores jugadores, RaiderPoints y Campañas de Guerra
import { $, esc, num, corto, tiempo, fecha, hace, param, nombreJugador, etiquetaSpec, iconoJefe, fondoBanda, enlaceGuild } from '../util.js';
import { EXPANSIONES, ACTUAL, BANDAS, CON_HEROICO, NOMBRE_BANDA, ENCUENTRO, elegirBanda, jefesDe } from '../nucleo/jefes.js';
import { tablaCarrera } from '../nucleo/estadisticas.js';
import { rangoDe, RANGOS_RP, mesDe, guildsCdg } from '../nucleo/addons.js';
import { estaEnVivo } from '../almacen.js';
import { avance, escudo } from './mapa.js';
import { filaInforme } from './inicio.js';
import { insigniaRp, blason } from './raiderpoints.js';
import { tarjetasFrentes, sucesos, latir } from './guerra.js';
import { barraBandos } from './campanas.js';
import { campeones, nombrePeriodo } from './fama.js';

const DIFS = ['Normal', 'Heroico', 'Mítico', 'Buscador'];
// tamaño y dificultad elegidos o, si no, los que tienen más jefes muertos
export function modoActual(exp, vistos, z = elegirBanda(exp)) {
  const l = vistos.filter(x => x.exp === exp && z.bandas.includes(x.banda)), m = new Map();
  for (const x of l) { const k = x.tam + '|' + x.dificultad; m.set(k, (m.get(k) || 0) + x.n); }
  const modos = [...m].map(([k, n]) => ({ tam: +k.split('|')[0], dificultad: k.split('|')[1], n }));
  if (exp === 3) for (const tam of [10, 25]) for (const dificultad of z.claves.some(k => CON_HEROICO.has(k)) ? ['Normal', 'Heroico'] : ['Normal']) if (!m.has(tam + '|' + dificultad)) modos.push({ tam, dificultad, n: 0 });
  const def = [...modos].sort((a, b) => b.n - a.n)[0] || { tam: 25, dificultad: 'Normal' };
  modos.sort((a, b) => a.tam - b.tam || DIFS.indexOf(a.dificultad) - DIFS.indexOf(b.dificultad));
  const pedido = modos.find(x => String(x.tam) === param('tam') && x.dificultad === param('dif'));
  return { modos, modo: pedido || def };
}
export function pestanasVersion(ruta, exp) {
  return `<nav class="versiones">${Object.entries(EXPANSIONES).sort((a, b) => (b[0] === '3') - (a[0] === '3') || a[0] - b[0]).map(([k, v]) => `<a href="#/${ruta}?exp=${k}" class="${+k === exp ? 'activo' : ''}" title="${esc(v.nombre)}">${v.cliente}</a>`).join('')}</nav>`;
}
// la dirección de una banda en la portada o en la carrera
export const enlaceBanda = (ruta, exp, banda, m) => `#/${ruta}?exp=${exp}${banda ? '&banda=' + banda : ''}${m ? `&tam=${m.tam}&dif=${encodeURIComponent(m.dificultad)}` : ''}`;
// todas las bandas de la versión, cada una con su dibujo y cuántos jefes muertos hay registrados
export function selectorBandas(ruta, exp, vistos, z) {
  const n = (l) => vistos.filter(x => x.exp === exp && l.includes(x.banda)).reduce((a, x) => a + x.n, 0), act = (ACTUAL[exp] || []).map(k => NOMBRE_BANDA[k]);
  const una = (clave, claves, nombre, k) => `<a class="bs ${z.clave === clave ? 'act' : ''}" href="${enlaceBanda(ruta, exp, clave)}"${z.clave === clave ? ' aria-current="true"' : ''}><span class="bs-f">${fondoBanda(claves)}</span><b>${esc(nombre)}</b><small>${k ? `${num(k)} ${k === 1 ? 'jefe muerto' : 'jefes muertos'}` : 'sin registros'}</small></a>`;
  return `<nav class="bandas-sel" aria-label="Banda">${act.length > 1 ? una('', ACTUAL[exp], 'Las del momento', n(act)) : ''}${(BANDAS[exp] || []).map(k => act.length === 1 && k === ACTUAL[exp][0] ? una('', [k], NOMBRE_BANDA[k], n([NOMBRE_BANDA[k]])) : una(k, [k], NOMBRE_BANDA[k], n([NOMBRE_BANDA[k]]))).join('')}</nav>`;
}
export function pestanasModo(ruta, exp, modos, modo, banda = '') {
  return `<span class="grupo">${modos.map(m => `<a class="alterna ${m === modo ? 'act' : ''}" href="${enlaceBanda(ruta, exp, banda, m)}">${m.tam} ${esc(m.dificultad)}</a>`).join('')}</span>`;
}
// una casilla por jefe, encendida si la guild lo mató
export function pastillas(g, jefes) {
  return `<span class="pastillas">${jefes.map(j => { const x = g.jefes.get(j.clave); return x ? `<a class="si" title="${esc(j.nombre)}: ${fecha(Date.parse(x.primera.fecha), false)}" href="#/informe/${encodeURIComponent(x.primera.informe_id)}/${x.primera.pelea_id}"></a>` : `<i title="${esc(j.nombre)}: aún vivo"></i>`; }).join('')}</span>`;
}

export async function render(app, _p, ctx) {
  const aqui = location.hash, exp = EXPANSIONES[param('exp')] ? +param('exp') : 3, z = elegirBanda(exp, param('banda')), { bandas } = z, db = ctx.db, vistos = await db.vistos().catch(() => []);
  const { modos, modo } = modoActual(exp, vistos, z), carrera = enlaceBanda('carrera', exp, z.clave, modo);
  const f = { exp, bandas, tam: modo.tam, dificultad: modo.dificultad }, nada = { total: 0, filas: [] };
  const [filas, mejores, dps, hps, ultimos, rp, temps, anuncios, semanas, salidas] = await Promise.all([db.carrera(f), db.mejores(f), db.puntos({ ...f, metrica: 'dps', limite: 8 }), db.puntos({ ...f, metrica: 'hps', limite: 8 }),
    db.listarInformes({ limite: 30 }), db.rp(), db.temporadas(), db.anuncios(), db.periodos({ tipo: 'week', exp, limite: 1 }), db.salidas()].map((p, i) => p.catch((e) => { console.warn(e); return i === 2 || i === 3 ? nada : []; })));
  const T = temps[0], cdg = T ? await db.cdg(T.temporada).catch(() => []) : [];
  if (location.hash !== aqui) return;
  const jefes = jefesDe(exp, bandas, filas), tabla = tablaCarrera(filas), vivos = ultimos.filter(estaEnVivo), total = filas.reduce((a, x) => a + x.n, 0);
  const num1 = new Map(mejores.map(x => [x.clave + '|' + x.metrica, x])), q = `exp=${exp}&banda=${encodeURIComponent(z.ranking)}&tam=${modo.tam}&dif=${encodeURIComponent(modo.dificultad)}`;
  const marca = (x, t) => x ? `<div class="jm"><span>${t}</span>${nombreJugador(x)}<a href="#/informe/${encodeURIComponent(x.informe_id)}/${x.pelea_id}">${corto(x.valor)}</a></div>` : `<div class="jm"><span>${t}</span><em>sin marca</em></div>`;
  const mejoresRp = [...rp].filter(x => x.estado !== 'alterado').sort((a, b) => b.rp - a.rp).slice(0, 8), gc = guildsCdg(cdg).filter(x => x.puntos), cazador = [...cdg].sort((a, b) => b.bajas - a.bajas)[0], conq = [...cdg].sort((a, b) => b.capturas - a.capturas)[0];
  const lista = (l, met) => l.filas.length ? `<ol class="top">${l.filas.map(x => `<li><b>${x.rango}</b><span>${nombreJugador(x)} ${etiquetaSpec(x)}</span><strong>${num(x.puntos, 1)}</strong></li>`).join('')}</ol><a class="mas" href="#/rankings?v=puntos&${q}&m=${met}">Ranking completo</a>` : '<p class="vacio">Aún no hay marcas en este modo.</p>';
  const lideres = tabla.slice(0, 3);
  app.innerHTML = `
  <section class="portada">
    <div class="fondos">${fondoBanda(z.claves)}</div>
    <div class="por-tit"><h1>Wargames<b>Logs</b></h1>
      <p>Sube tu registro de combate y mira cada pelea por dentro: quién sostuvo la banda, por qué llegó el wipe y en qué puesto queda tu guild.</p>
      <form class="busca-g" id="por-busca"><input type="search" aria-label="Personaje o guild" placeholder="Tu personaje o tu guild"><button class="btn prim">Buscar</button></form>
      <div class="juntas"><a class="btn" href="#/subir">Subir un registro</a><a class="btn" href="#/informes">Ver registros</a></div></div>
    <div class="lideres"><h2>A la cabeza</h2><p>${bandas.map(esc).join(' y ')}, ${modo.tam} ${esc(modo.dificultad)}</p>
      ${lideres.length ? `<ol>${lideres.map(g => `<li><b>${g.rango}</b>${escudo(g.guild, '')}<span>${enlaceGuild(g.guild, g.reino)}<small>${esc(g.reino || '')}</small></span><strong>${g.jefes.size}<small>/${jefes.length}</small></strong></li>`).join('')}</ol><a class="mas" href="${carrera}">Ver toda la carrera</a>` : '<p class="vacio">El primer puesto está libre. <a href="#/subir">Sube tu noche</a>.</p>'}</div>
  </section>
  ${vivos.length ? `<div class="en-directo"><span class="chip vivo"><span class="punto"></span> En vivo</span>${vivos.slice(0, 4).map(r => `<a href="#/informe/${encodeURIComponent(r.id)}"><b>${esc(r.guild || 'Banda')}</b> ${esc(r.titulo || '')} · ${num(r.muertes_n)} jefes</a>`).join('')}</div>` : ''}
  ${exp === 3 ? `<section class="seccion" id="por-guerra"></section>` : ''}
  ${semanas.length ? `<section class="seccion"><div class="tit"><h2>Lo mejor de la semana</h2><span class="vacio">${nombrePeriodo(semanas[0], 'week')}</span><a href="#/fama">Salón de la fama</a></div>${campeones(semanas[0])}</section>` : ''}
  <section class="seccion" id="por-banda"><div class="tit"><h2>${z.clave ? esc(NOMBRE_BANDA[z.clave]) : 'La banda del momento'}</h2><div class="por-modos">${pestanasVersion('', exp)}${pestanasModo('', exp, modos, modo, z.clave)}</div></div>
    ${selectorBandas('', exp, vistos, z)}
    <div class="por-datos"><span><b>${num(total)}</b> jefes muertos</span><span><b>${num(tabla.length)}</b> ${tabla.length === 1 ? 'guild' : 'guilds'}</span></div>
  ${z.claves.map(c => avance(exp, c, filas, `<span class="enl"><a href="${carrera}">Mapa y clasificación</a><a href="#/rankings?v=velocidad&${q}">Velocidad</a></span>`)).join('')}
  <section class="jefes">${jefes.map(j => {
    const l = filas.filter(x => x.clave === j.clave), rap = l.reduce((a, x) => !a || x.mejor.duracion < a.mejor.duracion ? x : a, null);
    return `<article class="jefe ${l.length ? '' : 'sin'}"><a class="jt" href="#/rankings?v=jefes&exp=${exp}&jefe=${encodeURIComponent(j.clave)}&tam=${modo.tam}&dif=${encodeURIComponent(modo.dificultad)}">${iconoJefe(j.clave, j.nombre, 46)}<span><b>${esc(j.nombre)}</b><small>${l.length ? `${num(l.reduce((a, x) => a + x.n, 0))} ${l.length === 1 && l[0].n === 1 ? 'muerte' : 'muertes'}` : 'sin muertes registradas'}</small></span></a>
      ${(ENCUENTRO[j.clave] || {}).sinMarca ? '<p class="jm-nota">La ganan los cañones: cuenta como jefe muerto, sin ranking de daño.</p>' : marca(num1.get(j.clave + '|dps'), 'DPS') + marca(num1.get(j.clave + '|hps'), 'HPS')}
      <div class="jm"><span>Récord</span>${rap ? `${rap.guild ? enlaceGuild(rap.guild, rap.reino) : '<em>sin guild</em>'}<a href="#/informe/${encodeURIComponent(rap.mejor.informe_id)}/${rap.mejor.pelea_id}">${tiempo(rap.mejor.duracion)}</a>` : '<em>sin marca</em>'}</div></article>`;
  }).join('') || '<p class="vacio">La lista de jefes de esta versión sale de los registros: sube el primero.</p>'}</section></section>
  <div class="por-cols pares">
    <div class="panel entero"><div class="cab"><h2>Carrera de guilds</h2><a href="${carrera}">Ver la carrera</a></div>
      ${tabla.length ? `<table class="tabla carrera"><tbody>${tabla.slice(0, 10).map(g => `<tr><td class="n pos">${g.rango}</td><td>${enlaceGuild(g.guild, g.reino)}<small>${esc(g.reino || '')}</small></td><td>${pastillas(g, jefes)}</td><td class="n"><b>${g.jefes.size}/${jefes.length}</b></td></tr>`).join('')}</tbody></table>` : '<p class="vacio">Ninguna guild tiene jefes muertos en este modo. La primera que suba su registro abre la carrera.</p>'}</div>
    <div class="panel"><h2>Mejores en daño</h2>${lista(dps, 'dps')}</div>
    <div class="panel"><h2>Mejores en sanación</h2>${lista(hps, 'hps')}</div>
  </div>
  <section class="banda-rp"><div class="br-cab"><img src="img/rp/logo.webp" alt="" width="480" height="480" loading="lazy"><div><h2>RaiderPoints</h2><p>Tu puntuación de bandas y mazmorras, contada por el addon.</p><a class="btn" href="#/raiderpoints">Ver la clasificación</a></div></div>
    ${mejoresRp.length ? `<ol class="top">${mejoresRp.map((x, i) => { const r = rangoDe(RANGOS_RP, x.rp); return `<li><b>${i + 1}</b><span class="con-b">${blason(r, 26)}<span>${nombreJugador(x)} <small style="color:${r.color}">${esc(r.nombre)}</small></span></span>${insigniaRp(x.rp)}</li>`; }).join('')}</ol>` : '<p class="vacio">Aún nadie ha subido su RaiderPoints. <a href="#/subir?con=addons">Sube el tuyo</a>.</p>'}</section>
  <section class="banda-cdg"><div class="tit"><h2>Campañas de Guerra${T ? `, ${mesDe(T.temporada).toLowerCase()}` : ''}</h2><a href="#/campanas?v=clasificacion">Clasificación del mes</a></div>
    ${T ? `${barraBandos(cdg)}<div class="titulos-mes">${[['Cazador', cazador && cazador.bajas && nombreJugador(cazador), cazador && num(cazador.bajas) + ' bajas', cazador && cazador.faccion], ['Conquistador', conq && conq.capturas && nombreJugador(conq), conq && num(conq.capturas) + ' capturas', conq && conq.faccion], ['Guild', gc[0] && enlaceGuild(gc[0].guild, gc[0].reino), gc[0] && num(gc[0].puntos) + ' puntos', gc[0] && gc[0].faccion]].map(([t, n, x, f]) => `<div class="titulo-mes ${n ? f : ''}"><small class="rot">${t}</small><b>${n || 'Vacante'}</b><span>${n ? x : 'nadie ha puntuado aún'}</span></div>`).join('')}</div>` : '<p class="vacio">Aún no hay datos de ninguna campaña. <a href="#/subir?con=addons">Sube la tuya</a>.</p>'}</section>
  <div class="por-cols pares">
    <div class="panel entero"><div class="cab"><h2>Últimos registros</h2><a href="#/informes">Ver todos</a></div>${ultimos.length ? ultimos.slice(0, 7).map(filaInforme).join('') : '<p class="vacio">Todavía no hay registros. <a href="#/subir">Sube el primero</a>.</p>'}</div>
    <div class="panel"><div class="cab"><h2>Próximas bandas</h2><a href="#/calendario">Calendario</a></div>${salidas.filter(x => Date.parse(x.fecha) > Date.now() - 36e5).slice(0, 5).map(x => `<div class="anuncio-mini">${enlaceGuild(x.guild, x.reino)} <span>${esc(x.banda)} ${x.tam} ${esc(x.dificultad)}</span><small>${fecha(Date.parse(x.fecha))}</small></div>`).join('') || '<p class="vacio">No hay bandas anunciadas. <a href="#/calendario">Pon la de tu guild</a>.</p>'}</div>
    <div class="panel"><div class="cab"><h2>Guilds que buscan gente</h2><a href="#/reclutamiento">Ver anuncios</a></div>
      ${anuncios.length ? anuncios.slice(0, 4).map(a => `<div class="anuncio-mini">${enlaceGuild(a.guild, a.reino)} <span>${esc(a.objetivo)}</span><small>${hace(Date.parse(a.actualizado))}</small></div>`).join('') : '<p class="vacio">No hay anuncios. <a href="#/reclutamiento">Publica el de tu guild</a>.</p>'}</div>
  </div>`;
  $('#por-busca').onsubmit = (e) => { e.preventDefault(); const t = $('#por-busca input').value.trim(); if (t) location.hash = '#/guilds?buscar=' + encodeURIComponent(t); };
  const g = $('#por-guerra');
  if (g) { const pintar = () => { g.innerHTML = `<div class="tit"><h2>En guerra ahora</h2><a href="#/campanas">Todos los horarios</a></div>${tarjetasFrentes()}${sucesos(undefined, true)}`; }; pintar(); latir(g, pintar); }
}
