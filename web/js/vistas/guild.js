// Guilds: búsqueda, progreso y curva de aprendizaje
import { $, esc, num, fecha, tiempo, nombreJugador, etiquetaSpec, icono, iconoClase, iconoJefe, fondoBanda, hace, param } from '../util.js';
import { grafLineas, PALETA } from '../graficas.js';
import { ENCUENTROS, BANDAS, NOMBRE_BANDA, nombreJefe } from '../nucleo/jefes.js';
import { clasificar, tablaCarrera } from '../nucleo/estadisticas.js';
import { letra } from '../nucleo/nota.js';
import { guildsCdg, mesDe } from '../nucleo/addons.js';
import { escudo } from './mapa.js';
import { nombreBusca, contacto } from './reclutamiento.js';
import { CLASES, colorClase } from '../nucleo/clases.js';
import { insigniaRp, selloRp, textoProgreso } from './raiderpoints.js';

export async function render(app, params, ctx, ruta) {
  if (ruta === 'guilds' || !params[1]) return buscar(app, ctx);
  const [reino, nombre] = params, aqui = location.hash;
  const peleas = await ctx.db.guild(nombre, reino);
  const addons = (asisten) => deAddons(ctx, nombre, reino, asisten);
  if (!peleas.length) { app.innerHTML = `<div class="titulo-pag"><h1>${esc(nombre)}</h1><span class="chip">${esc(reino)}</span></div>${await addons(new Set())}<div class="panel"><p class="vacio">No hay registros públicos de esta guild todavía.</p></div>`; return; }
  // progreso por banda
  const porJefe = new Map();
  for (const p of peleas) {
    const k = p.clave + '|' + p.tam + '|' + p.dificultad;
    if (!porJefe.has(k)) porJefe.set(k, { clave: p.clave, nombre: p.encuentro, banda: p.banda, tam: p.tam, dificultad: p.dificultad, exp: p.exp, intentos: [], primera: null, mejor: null });
    const j = porJefe.get(k);
    j.intentos.push(p);
    if (p.resultado === 'muerte') {
      if (!j.primera) j.primera = p;
      if (!j.mejor || p.duracion < j.mejor.duracion) j.mejor = p;
    }
  }
  const bandas = new Map();
  for (const j of porJefe.values()) {
    const k = j.banda + '|' + j.tam + '|' + j.dificultad;
    if (!bandas.has(k)) {
      const orden = ENCUENTROS.filter(e => e.banda === j.banda && e.exp === j.exp);
      bandas.set(k, { exp: j.exp, banda: j.banda, tam: j.tam, dificultad: j.dificultad, jefes: [], orden });
    }
    bandas.get(k).jefes.push(j);
  }
  // puesto entre las guilds en la banda más reciente, y quién vino cada noche
  const ult = peleas.filter(p => p.resultado === 'muerte').pop();
  // su puesto en cada banda y modo, entre todas las guilds y en su reino
  const igualG = (x) => (x.guild || '').toLowerCase() === nombre.toLowerCase() && (x.reino || '').toLowerCase() === reino.toLowerCase();
  const nuevas = (b) => { const i = (BANDAS[b.exp] || []).findIndex(k => NOMBRE_BANDA[k] === b.banda); return -b.exp * 100 + (i < 0 ? 99 : i); }, DIF = ['Mítico', 'Heroico', 'Normal', 'Buscador'];
  const modos = [...bandas.values()].sort((a, b) => nuevas(a) - nuevas(b) || DIF.indexOf(a.dificultad) - DIF.indexOf(b.dificultad) || b.tam - a.tam);
  await Promise.all(modos.map(async b => {
    if (!b.jefes.some(j => j.primera)) return;
    const t = tablaCarrera(await ctx.db.carrera({ exp: b.exp, bandas: [b.banda], tam: b.tam, dificultad: b.dificultad }).catch(() => [])), i = t.findIndex(igualG);
    if (i < 0) return;
    b.mundo = [t[i].rango, t.length];
    const r = t.filter(x => (x.reino || '').toLowerCase() === reino.toLowerCase()); b.reino = [1 + r.findIndex(igualG), r.length];
  }));
  const [prog, N] = await Promise.all([ult ? ctx.db.progreso({ exp: ult.exp, banda: ult.banda }).catch(() => []) : [], ctx.db.noches(nombre, reino).catch(() => ({ noches: [], jugadores: [] }))]);
  const tabla = clasificar(prog), min = (x) => (x || '').toLowerCase(), puesto = tabla.find(x => min(x.guild) === min(nombre) && min(x.reino) === min(reino));
  const miembros = new Map();
  for (const x of N.jugadores) { // de la noche más nueva a la más vieja
    let m = miembros.get(x.personaje);
    if (!m) miembros.set(x.personaje, m = { ...x, personaje: x.personaje, n: 0, notas: 0, muertes: 0, noches: new Map() });
    m.n += x.n; m.notas += x.notas; m.muertes += x.muertes; m.noches.set(x.noche, x);
  }
  const listaM = [...miembros.values()].sort((a, b) => b.noches.size - a.noches.size || b.n - a.n);
  const puntosG = await addons(new Set(listaM.map(m => min(m.personaje))));
  const vistas = N.noches.slice(0, 12), diaMes = (d) => d.slice(8) + '/' + d.slice(5, 7);

  // lo más alto que tiene en cada banda, como insignias en la cabecera
  const insignias = [];
  for (const b of modos) { const m = b.jefes.filter(j => j.primera).length; if (m && !insignias.some(x => x.b.banda === b.banda)) insignias.push({ b, m, todo: m >= Math.max(b.orden.length, b.jefes.length), ult: b.jefes.filter(j => j.primera).map(j => j.primera.fecha).sort().pop() }); }
  const anuncio = (await ctx.db.anuncios().catch(() => [])).filter(igualG).sort((x, y) => y.actualizado.localeCompare(x.actualizado))[0];
  const PEST = { perfil: 'Perfil', miembros: 'Miembros', jefes: 'Jefes e intentos', ...(puntosG ? { addons: 'RaiderPoints y Campañas' } : {}) }, t = PEST[param('t')] ? param('t') : 'perfil';
  const base = `#/guild/${encodeURIComponent(reino)}/${encodeURIComponent(nombre)}`, muertes = peleas.filter(p => p.resultado === 'muerte').length, fondo = insignias[0] && Object.keys(NOMBRE_BANDA).find(k => NOMBRE_BANDA[k] === insignias[0].b.banda);
  const ultima = N.noches[0];
  if (location.hash !== aqui) return;
  const perfil = () => `${anuncio ? `<div class="panel sobre"><div class="cab"><h2>Sobre la guild</h2><span class="vacio">${hace(Date.parse(anuncio.actualizado))}</span></div><p>${esc(anuncio.texto)}</p>
      <dl><div><dt>Objetivo</dt><dd>${esc(anuncio.objetivo)}</dd></div><div><dt>Horario</dt><dd>${esc(anuncio.dias)}</dd></div><div><dt>Contacto</dt><dd>${contacto(anuncio.contacto)}</dd></div><div><dt>Busca</dt><dd>${anuncio.busca.length ? anuncio.busca.map(nombreBusca).join(' ') : 'Todas las clases'}</dd></div></dl></div>` : ''}
    <div class="panel"><h2>Progreso</h2><div class="desplaza"><table class="tabla avances"><thead><tr><th>Banda</th><th class="n">Avance</th><th>Jefes</th><th class="n">General</th><th class="n">${esc(reino)}</th></tr></thead><tbody>${modos.map((b, i) => {
    const vistosB = b.jefes.filter(j => !b.orden.some(e => e.clave === j.clave)), lista = [...b.orden, ...vistosB], de = new Map(b.jefes.map(j => [j.clave, j])), muertos = b.jefes.filter(j => j.primera).length, p = (x) => x ? `<b>${x[0]}</b><small>/${x[1]}</small>` : '-';
    return `<tr class="${i && modos[i - 1].banda === b.banda ? '' : 'otra'}"><td>${i && modos[i - 1].banda === b.banda ? '' : `<b>${esc(b.banda)}</b>`}<small>${b.tam} ${esc(b.dificultad)}</small></td><td class="n"><b class="tope ${muertos === lista.length ? 'todo' : ''}">${muertos}/${lista.length}</b></td>
      <td class="caras">${lista.map(e => { const j = de.get(e.clave), n = nombreJefe(e.clave, e.nombre); return j && j.primera ? `<a href="#/informe/${encodeURIComponent(j.primera.informe_id)}/${j.primera.pelea_id}" title="${esc(n)}: ${fecha(Date.parse(j.primera.fecha), false)}">${iconoJefe(e.clave, n, 26)}</a>` : `<span class="falta" title="${esc(n)}: ${j ? `aún vivo, ${j.intentos.length} intentos` : 'sin intentos registrados'}">${iconoJefe(e.clave, n, 26)}</span>`; }).join('')}</td><td class="n">${p(b.mundo)}</td><td class="n">${p(b.reino)}</td></tr>`;
  }).join('')}</tbody></table></div></div>
    <div class="g-rapida"><div class="panel"><h3>De un vistazo</h3><dl class="datos"><div><dt>Jefes muertos</dt><dd>${num(muertes)}</dd></div><div><dt>Intentos</dt><dd>${num(peleas.length)}</dd></div><div><dt>Noches registradas</dt><dd>${num(N.noches.length)}</dd></div><div><dt>Jugadores</dt><dd>${num(miembros.size)}</dd></div><div><dt>Primer registro</dt><dd>${fecha(Date.parse(peleas[0].fecha), false)}</dd></div></dl></div>
      <div class="panel"><div class="cab"><h3>Los que más vienen</h3><a href="${base}?t=miembros">Ver a todos</a></div><ol class="top">${listaM.slice(0, 8).map((m, i) => `<li><b>${i + 1}</b><span>${nombreJugador(m)} ${etiquetaSpec(m)}</span><strong>${Math.round(100 * m.noches.size / N.noches.length)}%</strong></li>`).join('')}</ol></div>
      <div class="panel"><h3>Últimas noches</h3><div class="desplaza"><table class="tabla"><thead><tr><th>Noche</th><th>Banda</th><th class="n">Peleas</th><th class="n">Jugadores</th></tr></thead><tbody>
      ${vistas.map(n => `<tr><td><a href="#/informe/${encodeURIComponent(n.informe_id)}">${fecha(Date.parse(n.noche), false)}</a></td><td>${esc(n.bandas)}</td><td class="n">${n.peleas}</td><td class="n">${N.jugadores.filter(x => x.noche === n.noche).length}</td></tr>`).join('')}
    </tbody></table></div></div></div>`;
  const roster = () => { const de = (r) => listaM.filter(m => r === 'dps' ? m.rol !== 'tanque' && m.rol !== 'sanador' : m.rol === r), cl = new Map(); for (const m of listaM) cl.set(m.clase, (cl.get(m.clase) || 0) + 1);
    return `<div class="panel composicion"><p>${[['tanque', 'Tanques'], ['sanador', 'Sanadores'], ['dps', 'Daño']].map(([r, n]) => `<span>${icono(r)} <b>${de(r).length}</b> ${n}</span>`).join('')}</p><p>${[...cl].filter(([c]) => CLASES[c]).sort((a, b) => b[1] - a[1]).map(([c, n]) => `<span class="cj" style="color:${colorClase(c)}">${iconoClase(c)}<b>${n}</b> ${esc(CLASES[c].nombre)}</span>`).join(' ')}</p></div>
    <div class="panel"><h3>Asistencia</h3><p class="vacio" style="margin-top:-6px">${N.noches.length === 1 ? 'En la última noche registrada.' : `En las últimas ${N.noches.length} noches registradas.`} Cada casilla es una noche; dice en cuántas peleas estuvo.</p>
    <div class="desplaza"><table class="tabla asis"><thead><tr><th>Personaje</th><th>Spec</th><th class="n">Asistencia</th><th class="n">Nota media</th><th class="n">Muertes</th>${vistas.map(n => `<th class="c" title="${esc(n.bandas)}">${diaMes(n.noche)}</th>`).join('')}</tr></thead><tbody>
      ${listaM.slice(0, 150).map(m => `<tr><td>${nombreJugador(m)}</td><td>${etiquetaSpec(m)}</td><td class="n"><b>${Math.round(100 * m.noches.size / N.noches.length)}%</b></td><td class="n"><span class="nota ${letra(m.notas / m.n)}">${num(m.notas / m.n)}</span></td><td class="n">${m.muertes}</td>
        ${vistas.map(n => { const x = m.noches.get(n.noche); return `<td class="c">${x ? `<span class="vino" title="${x.n} de ${n.peleas} peleas">${x.n}</span>` : '<span class="falto">·</span>'}</td>`; }).join('')}</tr>`).join('')}
    </tbody></table></div></div>`; };
  const jefesV = () => `<div class="panel"><h3>Curva de aprendizaje</h3><p class="vacio" style="margin-top:-6px">Vida que le quedaba al jefe en cada intento, hasta la primera muerte (0% = muerto).</p>
    <select id="jefe" class="sel" style="max-width:360px;margin-bottom:10px">${[...porJefe.entries()].map(([k, j]) => `<option value="${esc(k)}">${esc(j.nombre)} (${j.tam} ${esc(j.dificultad)})</option>`).join('')}</select>
    <div id="g"></div><div id="g-resumen"></div></div>
    <div class="panel"><h3>Jefes</h3><div class="desplaza"><table class="tabla"><thead><tr><th>Jefe</th><th class="n">Intentos</th><th class="n">Wipes hasta la 1.ª</th><th>Primera muerte</th><th class="n">Más rápida</th></tr></thead><tbody>
      ${[...porJefe.values()].map(j => {
        const antes = j.primera ? j.intentos.indexOf(j.primera) : j.intentos.length;
        return `<tr><td>${esc(j.nombre)} <span class="vacio">${j.tam} ${esc(j.dificultad)}</span></td><td class="n">${j.intentos.length}</td><td class="n">${antes}</td>
          <td class="vacio">${j.primera ? fecha(Date.parse(j.primera.fecha), false) : 'Aún no'}</td>
          <td class="n">${j.mejor ? `<a href="#/informe/${encodeURIComponent(j.mejor.informe_id)}/${j.mejor.pelea_id}">${tiempo(j.mejor.duracion)}</a>` : '-'}</td></tr>`;
      }).join('')}
    </tbody></table></div></div>`;
  app.innerHTML = `
  <header class="g-cab"><div class="fondos">${fondo ? fondoBanda([fondo]) : ''}</div>${escudo(nombre, '')}
    <div><h1>${esc(nombre)}</h1><p>${esc(reino)}${puesto && tabla.length > 1 ? ` · <a href="#/rankings?v=guilds&exp=${ult.exp}&banda=${encodeURIComponent(ult.banda)}">${puesto.rango}.ª de ${tabla.length} guilds en ${esc(ult.banda)}</a>` : ''}</p></div>
    <ul>${insignias.slice(0, 4).map(({ b, m, todo, ult: u }) => `<li class="${todo ? 'todo' : ''}"><b>${m}/${Math.max(b.orden.length, b.jefes.length)}</b><span>${esc(b.banda)}<small>${b.tam} ${esc(b.dificultad)} · ${todo ? 'completa desde el' : 'último avance el'} ${fecha(Date.parse(u), false)}</small></span></li>`).join('')}</ul></header>
  <div class="barra-pag"><nav class="pestanas">${Object.entries(PEST).map(([k, n]) => `<a href="${base}${k === 'perfil' ? '' : '?t=' + k}" class="${k === t ? 'activo' : ''}">${n}</a>`).join('')}</nav>${ultima ? `<span class="vacio">Último registro ${hace(Date.parse(peleas[peleas.length - 1].fecha))}</span>` : ''}<a class="btn peq" href="#/subir">Subir un registro</a></div>
  ${{ perfil, miembros: roster, jefes: jefesV, addons: () => puntosG }[t]()}`;
  if (t !== 'jefes') return;
  const pintar = () => {
    const j = porJefe.get($('#jefe').value);
    const fin = j.primera ? j.intentos.indexOf(j.primera) + 1 : j.intentos.length;
    const tramo = j.intentos.slice(0, fin);
    const pts = tramo.map((p, i) => [i + 1, p.resultado === 'muerte' ? 0 : Math.round((p.jefe_vida ?? 1) * 100)]);
    grafLineas($('#g'), [{ nombre: 'Vida restante del jefe', color: PALETA[2], puntos: pts }], { formatoX: (x) => 'Intento ' + Math.round(x), formatoY: (v) => Math.round(v) + '%', yMax: 100, puntos: true, area: true });
    const mejora = pts.length > 1 ? pts[0][1] - pts[pts.length - 1][1] : 0;
    $('#g-resumen').innerHTML = `<p>${j.primera ? `Murió en el intento <b>${fin}</b>` : `Aún vivo tras <b>${tramo.length}</b> intentos`}. La banda bajó la vida restante ${mejora} puntos desde el primer intento.${tramo.some(p => p.jefe_vida != null && p.resultado !== 'muerte') ? '' : ' (Sin datos de vida en los wipes.)'}</p>`;
  };
  $('#jefe').onchange = pintar;
  pintar();
}

// RaiderPoints de sus miembros (los que dicen ser de la guild o han venido a sus bandas) y su campaña de este mes
async function deAddons(ctx, nombre, reino, asisten) {
  const min = (x) => (x || '').toLowerCase(), [rp, temps] = await Promise.all([ctx.db.rp(), ctx.db.temporadas()].map(p => p.catch(() => [])));
  const l = rp.filter(x => min(x.reino) === min(reino) && x.estado !== 'alterado' && (min(x.guild) === min(nombre) || asisten.has(min(x.personaje)))).sort((a, b) => b.rp - a.rp), media = l.length ? l.slice(0, 25).reduce((a, x) => a + x.rp, 0) / Math.min(25, l.length) : 0;
  const gs = temps[0] ? guildsCdg(await ctx.db.cdg(temps[0].temporada).catch(() => [])) : [], i = gs.findIndex(g => min(g.guild) === min(nombre) && min(g.reino) === min(reino)), g = gs[i];
  if (!l.length && !g) return '';
  return `<div class="por-cols dos"><div class="panel"><h3>RaiderPoints de la guild</h3>${l.length ? `<p class="vacio" style="margin-top:-6px">Media de sus ${Math.min(25, l.length)} mejores: ${insigniaRp(Math.round(media))}</p><ol class="top">${l.slice(0, 10).map((x, k) => `<li><b>${k + 1}</b><span>${nombreJugador(x)} ${selloRp(x.estado)} ${textoProgreso(x.progreso)}</span>${insigniaRp(x.rp)}</li>`).join('')}</ol>` : '<p class="vacio">Nadie de la guild ha subido sus puntos.</p>'}</div>
    <div class="panel"><h3>Campañas de Guerra</h3>${g ? `<p><b>${mesDe(temps[0].temporada)}</b>: ${num(g.puntos)} puntos${g.puntos ? `, ${i + 1}.ª de ${gs.filter(x => x.puntos).length} guilds` : ''}.</p><p class="vacio">${num(g.n)} ${g.n === 1 ? 'miembro' : 'miembros'} en el frente, ${num(g.bajas)} bajas y ${num(g.capturas)} capturas.</p>` : '<p class="vacio">Sin actividad este mes.</p>'}<a href="#/campanas">Ver la campaña</a></div></div>`;
}

async function buscar(app, ctx) {
  const q = param('buscar') || '';
  app.innerHTML = `<div class="titulo-pag"><h1>Guilds y personajes</h1><a class="btn peq" href="#/rankings?v=guilds">Progreso de las guilds</a><a class="btn peq" href="#/versus">Cara a cara</a></div>
  <div class="panel"><form id="fb" class="filtros"><div class="campo" style="min-width:280px"><label for="q">Personaje o guild</label><input id="q" value="${esc(q)}"></div><button class="btn prim">Buscar</button></form></div>
  <div class="dos-col" ${q.length < 2 ? 'hidden' : ''}><div class="panel"><h3>Guilds</h3><div id="rg" class="lista-res"></div></div><div class="panel"><h3>Personajes</h3><div id="rp" class="lista-res"></div></div></div><div id="todas"></div>`;
  $('#fb').onsubmit = (e) => { e.preventDefault(); location.hash = '#/guilds?buscar=' + encodeURIComponent($('#q').value.trim()); };
  if (q.length < 2) { // sin buscar nada, las guilds que han subido algo hace poco
    const caja = $('#todas'), m = new Map();
    for (const r of await ctx.db.listarInformes({ limite: 200 })) if (r.guild) { const k = r.guild.toLowerCase() + '|' + (r.reino || '').toLowerCase(), x = m.get(k) || { guild: r.guild, reino: r.reino || '', n: 0, jefes: 0, ult: 0 }; x.n++; x.jefes += r.muertes_n || 0; x.ult = Math.max(x.ult, Date.parse(r.fecha_log) || 0); m.set(k, x); }
    const l = [...m.values()].sort((a, b) => b.ult - a.ult || b.n - a.n).slice(0, 60);
    if (caja) caja.innerHTML = `<div class="panel"><h2>Guilds con registros recientes</h2>${l.length ? `<ul class="guilds-l">${l.map(x => `<li>${escudo(x.guild, '')}<span><a href="#/guild/${encodeURIComponent(x.reino)}/${encodeURIComponent(x.guild)}">${esc(x.guild)}</a><small>${esc(x.reino)} · ${num(x.n)} ${x.n === 1 ? 'registro' : 'registros'}, ${num(x.jefes)} jefes muertos</small></span></li>`).join('')}</ul>` : '<p class="vacio">Todavía no hay registros. <a href="#/subir">Sube el primero</a>.</p>'}</div>`;
    return;
  }
  const r = await ctx.db.buscar(q);
  $('#rg').innerHTML = r.guilds.map(g => `<a href="#/guild/${encodeURIComponent(g.reino || '')}/${encodeURIComponent(g.guild)}">${esc(g.guild)} <span class="vacio">${esc(g.reino || '')}</span></a>`).join('') || '<p class="vacio">Nada.</p>';
  $('#rp').innerHTML = r.personajes.map(p => `<div>${nombreJugador(p)} <span class="vacio">${esc(p.reino || '')}</span> ${p.spec ? etiquetaSpec(p) : ''}</div>`).join('') || '<p class="vacio">Nada.</p>';
}
