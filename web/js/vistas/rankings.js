// Rankings: por jefe, puntos de banda, especializaciones y progreso de las guilds
import { $, $$, esc, num, tiempo, fecha, nombreJugador, etiquetaSpec, param, enlaceGuild, iconoJefe } from '../util.js';
import { CLASES, colorClase, nombreSpec } from '../nucleo/clases.js';
import { ENCUENTROS, EXPANSIONES, bandasActuales, jefesDe, nombreJefe } from '../nucleo/jefes.js';
import { clasificar, tablaCarrera, porVelocidad } from '../nucleo/estadisticas.js';
import { colorPercentil } from '../nucleo/nota.js';

const METRICAS = { dps: 'DPS', hps: 'HPS', nota: 'Nota WG', interrupciones: 'Interrupciones', disipaciones: 'Disipaciones', activo: 'Tiempo activo' };
const VISTAS = { jefes: 'Por jefe', puntos: 'Puntos de banda', specs: 'Especializaciones', velocidad: 'Velocidad', guilds: 'Progreso de guilds' };
const POR_PAG = 100;
export const celdaPerc = (p) => `<td class="n perc" style="color:${colorPercentil(p)}">${p == null ? '-' : Math.floor(p)}</td>`;
const enlace = (x, t) => `<a href="#/informe/${encodeURIComponent(x.informe_id)}/${x.pelea_id}">${t}</a>`;
const opciones = (l, sel) => l.map(([k, t]) => `<option value="${esc(k)}" ${String(k) === String(sel) ? 'selected' : ''}>${esc(t)}</option>`).join('');

export async function render(app, _p, ctx) {
  const aqui = location.hash;
  const [claves, vistos] = await Promise.all([ctx.db.claves().catch(() => []), ctx.db.vistos().catch(() => [])]);
  const vista = VISTAS[param('v')] ? param('v') : 'jefes', porBanda = vista !== 'jefes';
  const exp = param('exp') || String((vistos[0] || claves[0] || {}).exp || 3);
  // sin elegir nada se abren las bandas del momento (ICC y Sagrario Rubí en 3.3.5), en su modo con más jefes muertos
  const deExp = vistos.filter(x => String(x.exp) === exp), ahora = bandasActuales(exp), pedida = param('banda') || (porBanda ? 'actual' : '');
  const pide = (x) => (!pedida || (pedida === 'actual' ? ahora.includes(x.banda) : x.banda === pedida)) && (!param('tam') || x.tam === +param('tam'));
  const def = deExp.find(pide) || {};
  const f = {
    exp, clave: param('jefe') || '', banda: pedida, tam: param('tam') || (porBanda && vista !== 'guilds' ? def.tam || 25 : ''),
    dificultad: param('dif') || (porBanda && vista !== 'guilds' ? def.dificultad || 'Normal' : ''), clase: param('clase') || '', spec: param('spec') || '',
    metrica: METRICAS[param('m')] ? param('m') : 'dps', reino: param('reino') || '', pag: Math.max(0, parseInt(param('pag'), 10) || 0),
  };
  if (!CLASES[f.clase]) f.clase = f.spec = '';
  if ((vista === 'puntos' || vista === 'specs') && f.metrica !== 'hps') f.metrica = 'dps';
  const jefes = new Map(claves.map(v => [v.clave, { clave: v.clave, nombre: v.encuentro, banda: v.banda, exp: v.exp }]));
  for (const e of ENCUENTROS) if (!jefes.has(e.clave)) jefes.set(e.clave, e);
  const lista = [...jefes.values()].filter(j => String(j.exp) === f.exp);
  const bandas = [...new Set([...deExp.map(x => x.banda), ...lista.map(j => j.banda)])].filter(Boolean);
  if (porBanda && !f.banda) f.banda = bandas[0] || '';
  const tieneJefe = vista === 'jefes' || vista === 'specs' || vista === 'velocidad', bandasF = f.banda === 'actual' ? ahora : f.banda ? [f.banda] : null;
  const deBanda = porBanda ? lista.filter(j => bandasF.includes(j.banda)) : lista;
  if (!tieneJefe || !deBanda.some(j => j.clave === f.clave)) f.clave = '';

  const campo = (id, t, dentro, ancho) => `<div class="campo" ${ancho ? `style="min-width:${ancho}px"` : ''}><label for="${id}">${t}</label>${dentro}</div>`;
  const sel = (id, l, v, vacio) => `<select id="${id}" class="sel">${vacio ? `<option value="">${vacio}</option>` : ''}${opciones(l, v)}</select>`;
  const mets = Object.entries(METRICAS).filter(([k]) => vista === 'jefes' || k === 'dps' || k === 'hps');
  app.innerHTML = `<div class="titulo-pag"><h1>Rankings</h1></div>
  <nav class="pestanas">${Object.entries(VISTAS).map(([k, t]) => `<a href="#/rankings?v=${k}&exp=${f.exp}" class="${k === vista ? 'activo' : ''}">${t}</a>`).join('')}</nav>
  <div class="panel"><div class="filtros">
    ${campo('f-exp', 'Versión', sel('f-exp', Object.entries(EXPANSIONES).map(([k, v]) => [k, v.cliente]), f.exp))}
    ${porBanda ? campo('f-banda', 'Banda', sel('f-banda', [...(ahora.length > 1 ? [['actual', ahora.length + ' bandas del momento']] : ahora.length ? [['actual', ahora[0]]] : []), ...bandas.filter(b => ahora.length !== 1 || b !== ahora[0]).map(b => [b, b])], f.banda), 220) : ''}
    ${tieneJefe ? campo('f-jefe', 'Jefe', `<select id="f-jefe" class="sel"><option value="">${porBanda ? 'Toda la banda' : 'Todos'}</option>${agrupar(deBanda, f.clave)}</select>`, 220) : ''}
    ${campo('f-tam', 'Tamaño', sel('f-tam', [10, 25, 20, 30].map(t => [t, t]), f.tam, vista === 'jefes' || vista === 'guilds' ? 'Todos' : ''))}
    ${vista === 'guilds' ? '' : campo('f-dif', 'Dificultad', sel('f-dif', ['Normal', 'Heroico', 'Mítico', 'Buscador'].map(d => [d, d]), f.dificultad, vista === 'jefes' ? 'Todas' : ''))}
    ${vista === 'jefes' || vista === 'puntos' ? campo('f-clase', 'Clase', sel('f-clase', Object.entries(CLASES).map(([k, c]) => [k, c.nombre]), f.clase, 'Todas')) + campo('f-spec', 'Especialización', sel('f-spec', f.clase ? Object.entries(CLASES[f.clase].specs) : [], f.spec, 'Todas')) : ''}
    ${vista === 'guilds' || vista === 'velocidad' ? '' : campo('f-m', 'Métrica', sel('f-m', mets, f.metrica))}
    ${vista === 'specs' ? '' : campo('f-reino', 'Reino', `<input id="f-reino" value="${esc(f.reino)}" placeholder="Todos">`)}
  </div></div>
  <div class="panel" id="tabla"><p class="cargando">Cargando…</p></div>
  ${vista === 'jefes' ? '<div class="panel"><h3>Muertes más rápidas</h3><div id="rapidas"><p class="cargando">Cargando…</p></div></div>' : ''}`;
  const url = (pag) => {
    const v = (id) => { const e = $(id); return e ? e.value.trim() : ''; };
    const q = new URLSearchParams({ v: vista, exp: v('#f-exp'), banda: v('#f-banda'), jefe: v('#f-jefe'), tam: v('#f-tam'), dif: v('#f-dif'), clase: v('#f-clase'), spec: v('#f-spec'), m: v('#f-m'), reino: v('#f-reino'), pag: pag || '' });
    for (const [k, x] of [...q]) if (!x) q.delete(k);
    return '#/rankings?' + q;
  };
  $$('.filtros select, .filtros input').forEach(s => s.onchange = () => {
    if (s.id === 'f-clase') $('#f-spec').value = '';
    if (s.id === 'f-exp') { if ($('#f-banda')) $('#f-banda').value = ''; }
    if ((s.id === 'f-exp' || s.id === 'f-banda') && $('#f-jefe')) $('#f-jefe').value = '';
    location.hash = url();
  });
  const paginas = (total) => total > POR_PAG ? `<p class="paginas">${f.pag ? `<a class="btn peq" href="${url(f.pag - 1)}">← Anteriores</a>` : ''} <span class="vacio">${num(f.pag * POR_PAG + 1)} a ${num(Math.min(total, (f.pag + 1) * POR_PAG))} de ${num(total)}</span> ${(f.pag + 1) * POR_PAG < total ? `<a class="btn peq" href="${url(f.pag + 1)}">Siguientes →</a>` : ''}</p>` : '';
  const filtro = { exp: +f.exp };
  for (const k of ['clave', 'dificultad', 'clase', 'spec', 'reino']) if (f[k]) filtro[k] = f[k];
  if (f.tam) filtro.tam = +f.tam;
  if (porBanda && f.banda) { if (f.banda === 'actual') filtro.bandas = ahora; else filtro[vista === 'velocidad' ? 'bandas' : 'banda'] = vista === 'velocidad' ? [f.banda] : f.banda; }
  if (vista !== 'guilds' && vista !== 'velocidad') Object.assign(filtro, { metrica: f.metrica, desde: f.pag * POR_PAG, limite: POR_PAG });
  const html = await ({ jefes: tablaJefes, puntos, specs, velocidad, guilds }[vista])(ctx, filtro, f, paginas);
  if (location.hash !== aqui) return; // ya eligió otra cosa mientras cargaba
  $('#tabla').innerHTML = html;
  if (vista !== 'jefes') return;
  const rap = await ctx.db.rapidas(filtro).catch(() => []);
  if (location.hash !== aqui) return;
  $('#rapidas').innerHTML = rap.length ? `<div class="desplaza"><table class="tabla"><thead><tr><th class="n">#</th><th>Guild</th><th>Jefe</th><th class="n">Duración</th><th>Fecha</th></tr></thead><tbody>
    ${rap.map((x, i) => `<tr><td class="n">${i + 1}</td><td>${enlaceGuild(x.guild, x.reino)}</td><td>${esc(x.encuentro)} <span class="vacio">${x.tam} ${esc(x.dificultad)}</span></td><td class="n">${enlace(x, tiempo(x.duracion))}</td><td class="vacio">${fecha(Date.parse(x.fecha), false)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="vacio">Sin datos.</p>';
}

async function tablaJefes(ctx, filtro, f, paginas) {
  const { total, filas } = await ctx.db.ranking(filtro), col = f.metrica, perc = col === 'dps' || col === 'hps';
  if (!filas.length) return '<p class="vacio">Todavía no hay jefes muertos con estos filtros.</p>';
  return `<p class="vacio">El mejor intento de cada personaje en jefes muertos.${perc ? ' El percentil lo compara con los demás de su especialización en ese jefe, tamaño y dificultad.' : ''}</p>
  <div class="desplaza"><table class="tabla"><thead><tr><th class="n">#</th><th>Personaje</th><th>Spec</th><th>Guild</th><th class="n">${METRICAS[col]}</th>${perc ? '<th class="n">Percentil</th>' : ''}<th>Jefe</th><th class="n">Duración</th><th>Fecha</th></tr></thead><tbody>
    ${filas.map(x => `<tr><td class="n">${x.rango}</td><td>${nombreJugador(x)}</td><td>${etiquetaSpec(x)}</td><td>${enlaceGuild(x.guild, x.reino)}</td>
      <td class="n"><b>${col === 'activo' ? num(x.valor, 1) + '%' : num(x.valor)}</b></td>${perc ? celdaPerc(x.percentilVivo) : ''}
      <td>${enlace(x, esc(x.encuentro))} <span class="vacio">${x.tam} ${esc(x.dificultad)}</span></td><td class="n">${tiempo(x.duracion)}</td><td class="vacio">${fecha(Date.parse(x.fecha), false)}</td></tr>`).join('')}
  </tbody></table></div>${paginas(total)}`;
}

async function puntos(ctx, filtro, f, paginas) {
  const { total, filas } = await ctx.db.puntos(filtro);
  if (!filas.length) return '<p class="vacio">Todavía no hay jefes muertos con estos filtros.</p>';
  return `<p class="vacio">En cada jefe, 100 puntos son la mejor marca de tu especialización; los tuyos salen en proporción y se suman los de toda la banda.</p>
  <div class="desplaza"><table class="tabla"><thead><tr><th class="n">#</th><th>Personaje</th><th>Spec</th><th>Guild</th><th class="n">Puntos</th><th class="n">Jefes</th><th class="n">Percentil medio</th></tr></thead><tbody>
    ${filas.map(x => `<tr><td class="n">${x.rango}</td><td>${nombreJugador(x)}</td><td>${etiquetaSpec(x)}</td><td>${enlaceGuild(x.guild, x.reino)}</td><td class="n"><b>${num(x.puntos, 1)}</b></td><td class="n">${x.jefes}</td>${celdaPerc(x.media)}</tr>`).join('')}
  </tbody></table></div>${paginas(total)}`;
}

async function specs(ctx, filtro, f) {
  const l = await ctx.db.specs(filtro);
  if (!l.length) return '<p class="vacio">Todavía no hay jefes muertos con estos filtros.</p>';
  const tope = Math.max(...l.map(x => x.max), 1), v = (x) => f.clave ? num(x) : num(x, 1) + '%', w = (x) => (100 * x / tope).toFixed(2) + '%';
  return `<p class="vacio">La mejor marca de cada personaje${f.clave ? ` en ${f.metrica.toUpperCase()}` : ', en tanto por ciento de la mejor marca de cada jefe'}. La barra va del 25 al 75% de los jugadores, la raya es la mediana y el punto, el mejor.</p>
  <div class="desplaza"><table class="tabla"><thead><tr><th>Especialización</th><th class="reparto-th">Reparto</th><th class="n">Mediana</th><th class="n">Percentil 95</th><th class="n">El mejor</th><th class="n">${f.clave ? 'Jugadores' : 'Marcas'}</th></tr></thead><tbody>
  ${l.map(x => `<tr><td style="color:${colorClase(x.clase)}"><b>${esc(nombreSpec(x.clase, x.spec))}</b> <span class="vacio">${esc((CLASES[x.clase] || {}).nombre || '')}</span></td>
    <td><div class="reparto"><i style="left:${w(x.p25)};width:${w(x.p75 - x.p25)};background:${colorClase(x.clase)}"></i><b style="left:${w(x.p50)}"></b><u style="left:${w(x.max)};background:${colorClase(x.clase)}"></u></div></td>
    <td class="n"><b>${v(x.p50)}</b></td><td class="n">${v(x.p95)}</td><td class="n">${v(x.max)}</td><td class="n">${num(x.n)}${x.n < 5 ? ' <span class="vacio" title="Con menos de 5 no dice mucho">pocos</span>' : ''}</td></tr>`).join('')}</tbody></table></div>`;
}

// las guilds más rápidas: con un jefe, su mejor tiempo; con la banda entera, la suma de sus mejores tiempos
async function velocidad(ctx, filtro, f) {
  const filas = (await ctx.db.carrera(filtro)).filter(x => x.guild), t = porVelocidad(tablaCarrera(filas)), jefes = jefesDe(f.exp, filtro.bandas || [], filas).filter(j => !f.clave || j.clave === f.clave);
  if (!t.length) return '<p class="vacio">Todavía no hay jefes muertos con estos filtros.</p>';
  const mejor = new Map(jefes.map(j => [j.clave, Math.min(...filas.filter(x => x.clave === j.clave).map(x => x.mejor.duracion))]));
  return `<p class="vacio">${f.clave ? 'La muerte más rápida de cada guild.' : 'Se suman los mejores tiempos de cada guild. Van primero las que tienen más jefes muertos. En dorado, el récord de ese jefe.'}</p>
  <div class="desplaza"><table class="tabla veloz"><thead><tr><th class="n">#</th><th>Guild</th>${f.clave ? '<th class="n">Tiempo</th><th class="n">Veces muerto</th><th>Fecha</th>' : `<th class="n">Total</th><th class="n">Jefes</th>${jefes.map(j => `<th class="c" title="${esc(j.nombre)}">${iconoJefe(j.clave, j.nombre, 26)}</th>`).join('')}`}</tr></thead><tbody>
  ${t.map(g => { const u = [...g.jefes.values()][0]; return `<tr><td class="n">${g.rango}</td><td>${enlaceGuild(g.guild, g.reino)} <span class="vacio">${esc(g.reino || '')}</span></td>${f.clave
    ? `<td class="n"><b>${enlace(u.mejor, tiempo(u.mejor.duracion))}</b></td><td class="n">${num(u.n)}</td><td class="vacio">${fecha(Date.parse(u.mejor.fecha), false)}</td>`
    : `<td class="n"><b>${tiempo(g.suma)}</b></td><td class="n">${g.jefes.size}/${jefes.length}</td>${jefes.map(j => { const x = g.jefes.get(j.clave); return `<td class="c">${x ? `<a href="#/informe/${encodeURIComponent(x.mejor.informe_id)}/${x.mejor.pelea_id}" class="${x.mejor.duracion === mejor.get(j.clave) ? 'record' : ''}">${tiempo(x.mejor.duracion)}</a>` : '<span class="falto">·</span>'}</td>`; }).join('')}`}</tr>`; }).join('')}</tbody></table></div>`;
}

async function guilds(ctx, filtro, f) {
  const l = clasificar(await ctx.db.progreso(filtro));
  if (!l.length) return '<p class="vacio">Ninguna guild tiene jefes muertos registrados en esta banda.</p>';
  const total = jefesDe(f.exp, filtro.bandas || [f.banda]).length;
  const difs = ['Mítico', 'Heroico', 'Normal', 'Buscador'].filter(d => l.some(x => x.por[d]));
  return `<p class="vacio">Cuentan los jefes distintos en la dificultad más alta; si empatan, va primero quien llegó antes.</p>
  <div class="desplaza"><table class="tabla"><thead><tr><th class="n">#</th><th>Guild</th><th>Reino</th>${difs.map(d => `<th class="n">${d}</th>`).join('')}<th>Último jefe nuevo</th></tr></thead><tbody>
  ${l.map(x => `<tr><td class="n">${x.rango}</td><td>${enlaceGuild(x.guild, x.reino)}</td><td class="vacio">${esc(x.reino || '')}</td>${difs.map(d => `<td class="n">${x.por[d] ? `<b>${x.por[d].jefes}</b>${total ? '/' + Math.max(total, x.por[d].jefes) : ''}` : '-'}</td>`).join('')}<td class="vacio">${fecha(Date.parse(x.ultima), false)}</td></tr>`).join('')}</tbody></table></div>`;
}

function agrupar(lista, sel) {
  const porBanda = new Map();
  for (const j of lista) { if (!porBanda.has(j.banda)) porBanda.set(j.banda, []); porBanda.get(j.banda).push(j); }
  return [...porBanda].map(([b, js]) => `<optgroup label="${esc(b || 'Banda')}">${opciones(js.map(j => [j.clave, nombreJefe(j.clave, j.nombre)]), sel)}</optgroup>`).join('');
}
