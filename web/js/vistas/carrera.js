// La carrera: qué guild mató primero a cada jefe de las bandas del momento
import { esc, num, fecha, param, enlaceGuild, iconoJefe } from '../util.js';
import { EXPANSIONES, NOMBRE_BANDA, elegirBanda, jefesDe } from '../nucleo/jefes.js';
import { tablaCarrera } from '../nucleo/estadisticas.js';
import { mapa, escudo } from './mapa.js';
import { modoActual, pestanasVersion, pestanasModo, selectorBandas } from './portada.js';

export async function render(app, _p, ctx) {
  const aqui = location.hash, exp = EXPANSIONES[param('exp')] ? +param('exp') : 3, z = elegirBanda(exp, param('banda')), { bandas } = z, vistos = await ctx.db.vistos().catch(() => []);
  const { modos, modo } = modoActual(exp, vistos, z);
  const filas = await ctx.db.carrera({ exp, bandas, tam: modo.tam, dificultad: modo.dificultad }), jefes = jefesDe(exp, bandas, filas), tabla = tablaCarrera(filas);
  if (location.hash !== aqui) return;
  // las guilds juntas por lo que llevan, de la banda entera hacia abajo
  const grupos = [...new Set(tabla.map(g => g.jefes.size))].slice(0, 6).map(n => [n, tabla.filter(g => g.jefes.size === n)]);
  app.innerHTML = `<div class="titulo-pag"><h1>La carrera${z.clave ? `: ${esc(NOMBRE_BANDA[z.clave])}` : ''}</h1>${pestanasVersion('carrera', exp)}<a class="btn peq" href="#/fama">Salón de la fama</a></div>
  ${selectorBandas('carrera', exp, vistos, z)}
  <p class="juntas">${pestanasModo('carrera', exp, modos, modo, z.clave)}</p>
  ${grupos.length ? `<div class="grupos-g">${grupos.map(([n, l]) => `<section class="${n === jefes.length ? 'todo' : ''}"><h3><b>${n}/${jefes.length}</b> ${l.length === 1 ? '1 guild' : num(l.length) + ' guilds'}</h3><ol>${l.slice(0, 3).map(g => `<li>${escudo(g.guild, '')}<span>${enlaceGuild(g.guild, g.reino)}<small>${esc(g.reino || '')}</small></span></li>`).join('')}</ol>${l.length > 3 ? `<small>y ${num(l.length - 3)} más</small>` : ''}</section>`).join('')}</div>` : ''}
  ${z.claves.map(c => mapa(exp, c, filas)).join('')}
  <div class="panel"><h2>Clasificación</h2><p class="vacio">Gana quien tiene más jefes distintos muertos; si empatan, quien llegó antes. Cuenta la fecha del registro: una guild que mató al jefe sin subirlo no sale aquí.</p>
  ${tabla.length ? `<div class="desplaza"><table class="tabla carrera"><thead><tr><th class="n">#</th><th>Guild</th><th>Reino</th><th class="n">Progreso</th><th>Jefes muertos</th><th class="n">Último avance</th></tr></thead><tbody>${tabla.map(g => `<tr><td class="n pos">${g.rango}</td><td>${enlaceGuild(g.guild, g.reino)}</td><td class="vacio">${esc(g.reino || '')}</td><td class="n"><b>${g.jefes.size}/${jefes.length}</b></td><td class="caras">${jefes.map(j => { const x = g.jefes.get(j.clave); return x ? `<a href="#/informe/${encodeURIComponent(x.primera.informe_id)}/${x.primera.pelea_id}" title="${esc(j.nombre)}: ${fecha(Date.parse(x.primera.fecha))}">${iconoJefe(j.clave, j.nombre, 24)}</a>` : `<span class="falta" title="${esc(j.nombre)}: aún vivo">${iconoJefe(j.clave, j.nombre, 24)}</span>`; }).join('')}</td><td class="n">${fecha(Date.parse(g.ultima))}</td></tr>`).join('')}</tbody></table></div>` : '<p class="vacio">Aún no hay jefes muertos en este modo.</p>'}</div>`;
}
