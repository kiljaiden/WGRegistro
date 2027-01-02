// Campañas de Guerra: la guerra en vivo, los frentes, y la clasificación de cada mes con su Salón de la Fama
import { $, esc, num, hace, param, nombreJugador, enlaceGuild } from '../util.js';
import { enGuerra, todosLosFrentes } from './guerra.js';
import { RANGOS_CDG, FACCION, mesDe, puntosCdg, guildsCdg } from '../nucleo/addons.js';

const emblema = (f) => FACCION[f] ? `<img src="img/cdg/medalla_${f.toLowerCase()}.webp" alt="" width="212" height="212" loading="lazy">` : '';
const bando = (f) => `<span class="bando ${f}">${emblema(f)}${FACCION[f] || ''}</span>`;
const suma = (l, k) => l.reduce((a, x) => a + x[k], 0);
export function barraBandos(filas) {
  const de = (f) => filas.filter(x => x.faccion === f).reduce((a, x) => a + puntosCdg(x), 0), A = de('A'), H = de('H'), p = A + H ? 100 * A / (A + H) : 50;
  return `<div class="bandos"><img src="img/cdg/medalla_a.webp" alt="" width="64" height="64"><div class="bn A"><b>Alianza</b><span>${num(A)}</span></div><div class="lucha" role="img" aria-label="Alianza ${Math.round(p)} %, Horda ${100 - Math.round(p)} %"><i style="width:${Math.min(97, Math.max(3, p)).toFixed(1)}%"></i></div><div class="bn H"><span>${num(H)}</span><b>Horda</b></div><img src="img/cdg/medalla_h.webp" alt="" width="64" height="64"></div>`;
}
export async function render(app, _p, ctx) {
  const v = { frentes: 1, clasificacion: 1 }[param('v')] ? param('v') : param('mes') || param('bando') ? 'clasificacion' : '';
  const cab = `<header class="heroe-cdg"><img src="img/cdg/estandarte_a.webp" alt="" width="600" height="800"><div><h1><img src="img/cdg/logo.webp" alt="Campañas de Guerra" width="512" height="256"></h1><p>Guerra abierta entre la Alianza y la Horda: frentes, operaciones y minieventos a todas horas.</p><span class="juntas" style="justify-content:center"><a class="btn prim" href="#/descargas">Descargar el addon</a><a class="btn" href="#/subir?con=addons">Subir mi campaña</a></span></div><img src="img/cdg/estandarte_h.webp" alt="" width="600" height="800"></header>
  <nav class="pestanas">${[['', 'En guerra ahora'], ['frentes', 'Frentes'], ['clasificacion', 'Clasificación']].map(([k, t]) => `<a class="${v === k ? 'activo' : ''}" href="#/campanas${k ? '?v=' + k : ''}">${t}</a>`).join('')}</nav>`;
  if (v !== 'clasificacion') { app.innerHTML = cab + '<div id="guerra"></div>'; if (v) todosLosFrentes($('#guerra'), param('f')); else enGuerra($('#guerra')); return; }
  const aqui = location.hash, temps = await ctx.db.temporadas(), T = temps.find(x => String(x.temporada) === param('mes')) || temps[0];
  if (location.hash !== aqui) return;
  if (!T) { app.innerHTML = cab + '<div class="panel"><p>Todavía no hay datos de ninguna campaña. Salen del addon Campañas de Guerra: juega, cierra el juego y <a href="#/subir?con=addons">sube su archivo</a>.</p></div>'; return; }
  const [todas, hojas] = await Promise.all([ctx.db.cdg(), ctx.db.hojas()]);
  if (location.hash !== aqui) return;
  const f = FACCION[param('bando')] ? param('bando') : '', filas = todas.filter(x => x.temporada === T.temporada), orden = [...filas].sort((a, b) => puntosCdg(b) - puntosCdg(a) || b.rango - a.rango || a.personaje.localeCompare(b.personaje));
  const mejor = (l, k) => { const x = [...l].sort((a, b) => b[k] - a[k])[0]; return x && x[k] ? x : null; }, guilds = guildsCdg(filas).filter(x => x.puntos);
  const url = (x) => { const q = new URLSearchParams({ v: 'clasificacion', mes: param('mes') || '', bando: f, ...x }); for (const [k, v] of [...q]) if (!v) q.delete(k); return '#/campanas' + (q.size ? '?' + q : ''); };
  const caz = mejor(filas, 'bajas'), con = mejor(filas, 'capturas'), podio = (t, n, s, b) => `<div class="titulo-mes ${b || ''}"><small class="rot">${t}</small><b>${n || 'Vacante'}</b><span>${s || 'nadie ha puntuado aún'}</span></div>`;
  const visibles = orden.filter(x => !f || x.faccion === f), activos = visibles.filter(x => puntosCdg(x) > 0), fama = temps.map(t => ({ t: t.temporada, l: todas.filter(x => x.temporada === t.temporada) }));
  app.innerHTML = `${cab}
  <p class="juntas"><select id="mes" class="sel" aria-label="Campaña" style="width:auto">${temps.map(t => `<option value="${t.temporada}" ${t === T ? 'selected' : ''}>${mesDe(t.temporada)}</option>`).join('')}</select><span class="vacio">Cada campaña dura un mes y empieza el día 1 a las 04:00.</span></p>
  <div class="panel">${barraBandos(filas)}<p class="vacio">Puntos de cada bando: bajas + capturas × 5. ${num(filas.length)} jugadores vistos, ${num(suma(filas, 'bajas'))} bajas y ${num(suma(filas, 'capturas'))} capturas.</p></div>
  <div class="titulos-mes">${podio('Cazador del mes', caz && nombreJugador(caz), caz && num(caz.bajas) + ' bajas', caz && caz.faccion)}${podio('Conquistador del mes', con && nombreJugador(con), con && num(con.capturas) + ' capturas', con && con.faccion)}${podio('Guild del mes', guilds[0] && enlaceGuild(guilds[0].guild, guilds[0].reino), guilds[0] && num(guilds[0].puntos) + ' puntos', guilds[0] && guilds[0].faccion)}</div>
  <div class="por-cols dos">
    <div class="panel"><div class="cab"><h2>Jugadores</h2><span class="grupo">${[['', 'Todos'], ['A', 'Alianza'], ['H', 'Horda']].map(([k, t]) => `<a class="alterna ${f === k ? 'act' : ''}" href="${url({ bando: k })}">${emblema(k)}${t}</a>`).join('')}</span></div>
      ${activos.length ? `<div class="desplaza"><table class="tabla"><thead><tr><th class="n">#</th><th>Personaje</th><th>Bando</th><th>Guild</th><th>Rango</th><th class="n">Bajas</th><th class="n">Capturas</th><th class="n">Fortalezas</th><th class="n">Avanzadas</th><th class="n">Puntos</th></tr></thead><tbody>${activos.slice(0, 200).map((x, i) => `<tr><td class="n pos">${i + 1}</td><td>${nombreJugador(x)}</td><td>${bando(x.faccion)}</td><td>${enlaceGuild(x.guild, x.reino)}</td><td>${esc(RANGOS_CDG[x.rango - 1].nombre)}</td><td class="n">${num(x.bajas)}</td><td class="n">${num(x.capturas)}</td><td class="n">${num(x.fortalezas)}</td><td class="n">${num(x.avanzadas)}</td><td class="n"><b>${num(puntosCdg(x))}</b></td></tr>`).join('')}</tbody></table></div>` : `<p class="vacio">Nadie ha sumado bajas ni capturas en ${mesDe(T.temporada).toLowerCase()}.</p>`}
      ${visibles.length > activos.length ? `<p class="vacio">En el frente sin puntuar: ${visibles.filter(x => !puntosCdg(x)).slice(0, 60).map(x => nombreJugador(x)).join(', ')}.</p>` : ''}</div>
    <div>
      <div class="panel"><h2>Guilds</h2>${guilds.length ? `<ol class="top">${guilds.slice(0, 15).map((g, i) => `<li><b>${i + 1}</b><span>${enlaceGuild(g.guild, g.reino)} ${bando(g.faccion)}</span><strong>${num(g.puntos)}</strong></li>`).join('')}</ol>` : '<p class="vacio">Ninguna guild ha puntuado aún.</p>'}</div>
      <div class="panel"><h2>Hojas de servicio</h2>${hojas.length ? `<ol class="top">${[...hojas].sort((a, b) => b.gloria - a.gloria).slice(0, 15).map((h, i) => `<li><b>${i + 1}</b><span>${nombreJugador(h)} <small>${esc(RANGOS_CDG[h.rango - 1].nombre)} · ${hace(Date.parse(h.hora))}</small></span><strong>${num(h.gloria)}</strong></li>`).join('')}</ol><p class="vacio">Gloria acumulada en todas las campañas.</p>` : '<p class="vacio">Nadie ha subido su hoja de servicio.</p>'}</div>
    </div></div>
  <div class="panel"><h2>Salón de la Fama</h2><div class="desplaza"><table class="tabla"><thead><tr><th>Campaña</th><th>Cazador</th><th>Conquistador</th><th>Guild</th></tr></thead><tbody>${fama.map(({ t, l }) => { const a = mejor(l, 'bajas'), b = mejor(l, 'capturas'), g = guildsCdg(l).find(x => x.puntos); return `<tr><td>${mesDe(t)}</td><td>${a ? `${nombreJugador(a)} <span class="vacio">${num(a.bajas)}</span>` : '-'}</td><td>${b ? `${nombreJugador(b)} <span class="vacio">${num(b.capturas)}</span>` : '-'}</td><td>${g ? `${enlaceGuild(g.guild, g.reino)} <span class="vacio">${num(g.puntos)}</span>` : '-'}</td></tr>`; }).join('')}</tbody></table></div></div>
  <p class="vacio">Estos datos los comparten los addons entre sí y no llevan sello.</p>`;
  $('#mes').onchange = (e) => { location.hash = url({ mes: e.target.value }); };
}
