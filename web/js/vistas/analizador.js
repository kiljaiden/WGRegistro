// Informe con eventos: tablas, gráfica y filtros de quién, objetivo y tramo, sobre una pelea o varias juntas.
import { $, $$, esc, num, corto, tiempo, fecha, pct, iconoClase, iconoHechizo, iconoJefe, etiquetaSpec, avisar, param } from '../util.js';
import { grafLineas } from '../graficas.js';
import { colorClase } from '../nucleo/clases.js';
import { K, M, T } from '../nucleo/eventos.js';
import { FALLOS } from '../nucleo/lector.js';
import { casilla, NADIE } from '../nucleo/iconos335.js';
import { esEvitable } from '../nucleo/evitables.js';
import { fasesDe } from '../nucleo/fases.js';
import { fallosDe, preparacion } from '../nucleo/fallos.js';
import { unirPeleas, cantidades, actividad, auras, lanzamientos, cortes, actoresDe, listar, duracionDe, juntar } from '../nucleo/analisis.js';

const PESTANAS = [['resumen', 'Resumen'], ['fallos', 'Fallos'], ['dano', 'Daño hecho'], ['recibido', 'Daño recibido'], ['sanacion', 'Sanación'], ['beneficios', 'Beneficios'], ['perjuicios', 'Perjuicios'],
  ['muertes', 'Muertes'], ['preparacion', 'Preparación'], ['cortes', 'Interrupciones'], ['disipar', 'Disipaciones'], ['lanzar', 'Lanzamientos'], ['eventos', 'Eventos']];
const GRUPOS = { todo: ['Todas las peleas', () => true], muertes: ['Jefes muertos', p => p.resultado === 'muerte'], wipes: ['Wipes', p => p.resultado !== 'muerte'] };
export const esGrupo = (x) => x in GRUPOS || x.startsWith('jefe-');
export const conEventos = (inf) => inf.peleas.length > 0 && inf.peleas.every(p => p.eventos || p.ev);
const reloj = (ms) => { const s = ms / 1000; return `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`; };

async function traer(ctx, meta, pelea) {
  if (pelea.ev) return pelea.ev.t ? pelea.ev : null;
  ctx.evCache ||= new Map();
  if (ctx.evInforme !== meta.id) { ctx.evCache.clear(); ctx.evInforme = meta.id; }
  if (!ctx.evCache.has(pelea.id)) {
    const q = ctx.db.obtenerEventos(meta, pelea.id);
    ctx.evCache.set(pelea.id, q);
    q.catch(() => ctx.evCache.delete(pelea.id));
  }
  return ctx.evCache.get(pelea.id);
}

export async function render(app, meta, inf, sel, ctx, evit, piezas) {
  const grupo = esGrupo(sel);
  const clave = sel.startsWith('jefe-') ? sel.slice(5) : null;
  const peleas = grupo ? inf.peleas.filter(clave ? p => p.clave === clave : GRUPOS[sel][1]) : inf.peleas.filter(p => String(p.id) === sel);
  if (!peleas.length) throw new Error('No hay peleas de ese tipo en el informe.');
  const una = peleas.length === 1 ? peleas[0] : null;
  const aqui = location.hash;
  if (grupo && !(ctx.evInforme === meta.id && peleas.every(p => ctx.evCache.has(p.id)))) app.innerHTML = `<p class="cargando">Abriendo ${peleas.length} peleas…</p>`;
  const listos = new Map(), cola = [...peleas];
  await Promise.all([1, 2, 3, 4].map(async () => { while (cola.length) { const p = cola.shift(); listos.set(p.id, await traer(ctx, meta, p)); } }));
  if (location.hash !== aqui) return; // ya se fue a otra página mientras se abría
  const U = unirPeleas(peleas.map(p => ({ pelea: p, ev: listos.get(p.id) })));

  // ---------------- estado (va en la dirección, para poder compartirla)
  const tab = PESTANAS.some(x => x[0] === param('tab')) ? param('tab') : 'resumen';
  const e = { tab, j: param('j') || '', o: param('o') || '', por: param('por') || '', v: param('v') || '', h: param('h') || '', q: param('q') || '', c: param('c') || '', pag: Math.max(0, parseInt(param('pag'), 10) || 0), t: param('t') || '' };
  const mt = /^(\d+(?:\.\d+)?)-(\d+(?:\.\d+)?)$/.exec(e.t);
  let t0 = null, t1 = null;
  if (mt) { t0 = Math.min(U.dur, mt[1] * 1000); t1 = Math.min(U.dur, mt[2] * 1000); if (t1 - t0 < 100) t0 = t1 = null; }
  const base = `#/informe/${encodeURIComponent(meta.id)}/${encodeURIComponent(sel)}`;
  const url = (cambio = {}) => {
    const q = new URLSearchParams();
    for (const [k, x] of Object.entries({ ...e, ...cambio })) if (x && !(k === 'tab' && x === 'resumen')) q.set(k, x);
    return base + (String(q) ? '?' + q : '');
  };
  const ir = (c) => { location.hash = url(c); };
  const act = actoresDe(U);
  const fases = una ? fasesDe(una, U.partes[0].ev) : [];
  const nombreDe = (c) => (U.jug.get(c) || {}).nombre || c.replace(/^n:/, '');
  const color = (c) => U.jug.has(c) ? colorClase(U.jug.get(c).clase) : '#c9835a';
  const quien = (c, nombre) => U.jug.has(c) ? `<span class="cj">${iconoClase(U.jug.get(c).clase)}<span class="jug" style="color:${color(c)}">${esc(nombreDe(c))}</span></span>` : `<span class="npc">${esc(nombre || nombreDe(c))}</span>`;
  const X = { app, meta, inf, U, e, una, peleas, t0, t1, url, ir, act, fases, evit, piezas, ctx, quien, color, nombreDe, sel, f: { t0, t1 } };

  const i = una ? inf.peleas.indexOf(una) : -1, ant = i > 0 && inf.peleas[i - 1], sig = i >= 0 && inf.peleas[i + 1];
  const otraPelea = (p) => { const q = new URLSearchParams(); if (e.tab !== 'resumen') q.set('tab', e.tab); if (e.j) q.set('j', e.j); return `#/informe/${encodeURIComponent(meta.id)}/${p.id || p}${String(q) ? '?' + q : ''}`; };
  const titulo = una ? una.nombre : clave ? peleas[0].nombre + ', todos los intentos' : GRUPOS[sel][0];
  app.innerHTML = `
  <div class="migas"><a href="#/informes">Registros</a> › <a href="#/informe/${encodeURIComponent(meta.id)}">${esc(meta.titulo || 'Banda')}</a> › ${esc(titulo)}</div>
  <div class="ana">
    <details class="ana-lista" ${window.innerWidth > 1000 ? 'open' : ''}><summary>Peleas</summary>${lista(X, otraPelea)}</details>
    <section class="ana-cuerpo">
      <div class="titulo-pag">${una || clave ? iconoJefe(peleas[0].clave, peleas[0].nombre, 56) : ''}<h1>${esc(titulo)}</h1>
        ${una ? `<span class="chip ${una.resultado}">${una.resultado === 'muerte' ? 'Muerto' : 'Wipe'}${una.resultado !== 'muerte' && una.jefeVida != null ? ' al ' + pct(una.jefeVida) : ''}</span><span class="chip">Intento ${una.intento}</span><span class="chip">${una.tam} · ${esc(una.dificultad)}</span>` : `<span class="chip">${peleas.length} peleas</span>`}
        <span class="chip">${tiempo(U.dur)}</span><span class="vacio">${fecha(peleas[0].inicio)}</span>
        <span class="sig">${ant ? `<a class="btn peq" href="${otraPelea(ant)}" title="${esc(ant.nombre)} #${ant.intento}">← Anterior</a>` : ''} ${sig ? `<a class="btn peq" href="${otraPelea(sig)}" title="${esc(sig.nombre)} #${sig.intento}">Siguiente →</a>` : ''}</span></div>
      <nav class="pestanas ana-tabs">${PESTANAS.map(([k, t]) => `<a href="${url({ tab: k, por: '', v: '', h: '', q: '', c: '', pag: '' })}" class="${k === tab ? 'activo' : ''}">${t}</a>`).join('')}</nav>
      <div class="ana-filtros">
        <label>Jugador <select id="f-j" class="sel"><option value="">Todos</option>${act.jugadores.map(j => `<option value="${esc(j.guid)}" ${j.guid === e.j ? 'selected' : ''}>${esc(j.nombre)}</option>`).join('')}</select></label>
        <label>${tab === 'recibido' ? 'Atacante' : 'Objetivo'} <select id="f-o" class="sel"><option value="">Todos</option><optgroup label="Enemigos">${opciones(act.enemigos.map(x => [x.clave, x.nombre]), e.o)}</optgroup><optgroup label="Jugadores">${opciones(act.jugadores.map(x => [x.guid, x.nombre]), e.o)}</optgroup></select></label>
        ${fases.length ? `<span class="grupo">${fases.map(x => { const v = `${(x.t0 / 1000).toFixed(1)}-${(x.t1 / 1000).toFixed(1)}`; return `<a class="alterna ${e.t === v ? 'act' : ''}" href="${url({ t: e.t === v ? '' : v, pag: '' })}" title="${tiempo(x.t0)} a ${tiempo(x.t1)}">${esc(x.nombre)}</a>`; }).join('')}</span>` : ''}
        ${t0 !== null ? `<a class="chip oro" href="${url({ t: '', pag: '' })}" title="Volver a la pelea entera">${tiempo(t0)} a ${tiempo(t1)} ✕</a>` : ''}
        ${e.j || e.o ? `<a class="chip" href="${url({ j: '', o: '', pag: '' })}">Quitar filtros ✕</a>` : ''}
        ${una && e.j && U.jug.has(e.j) ? `<a class="btn peq" href="#/informe/${encodeURIComponent(meta.id)}/${una.id}/${encodeURIComponent(e.j)}">Ficha y Nota WG de ${esc(nombreDe(e.j))}</a>` : ''}
      </div>
      <div id="cuerpo"></div>
    </section>
  </div>`;
  $('#f-j').onchange = (x) => ir({ j: x.target.value, pag: '' });
  $('#f-o').onchange = (x) => ir({ o: x.target.value, pag: '' });
  X.c = $('#cuerpo');
  VISTAS[tab](X);
  $$('tr[data-ir]', X.c).forEach(tr => { tr.onclick = (ev) => { if (!ev.target.closest('a,button')) location.hash = tr.dataset.ir; }; });
}

const opciones = (l, act) => l.map(([k, n]) => `<option value="${esc(k)}" ${k === act ? 'selected' : ''}>${esc(n)}</option>`).join('');

function lista({ inf, sel }, otra) {
  const porJefe = new Map();
  for (const p of inf.peleas) { if (!porJefe.has(p.clave)) porJefe.set(p.clave, []); porJefe.get(p.clave).push(p); }
  const hay = (k) => inf.peleas.some(GRUPOS[k][1]);
  return `<div class="ana-grupos">${Object.entries(GRUPOS).filter(([k]) => hay(k)).map(([k, [n]]) => `<a href="${otra(k)}" class="${sel === k ? 'act' : ''}">${n}</a>`).join('')}</div>
  ${[...porJefe.values()].map(l => `<div class="ana-jefe"><a class="n ${sel === 'jefe-' + l[0].clave ? 'act' : ''}" ${l.length > 1 ? `href="${otra('jefe-' + l[0].clave)}" title="Ver todos sus intentos juntos"` : ''}>${iconoJefe(l[0].clave, l[0].nombre, 26)}${esc(l[0].nombre)}</a>
    <div>${l.map(p => `<a href="${otra(p)}" class="int ${p.resultado} ${sel === String(p.id) ? 'act' : ''}" title="${p.tam} ${esc(p.dificultad)}"><b>${p.resultado === 'muerte' ? 'Muerto' : p.jefeVida != null ? pct(p.jefeVida) : 'Wipe'}</b> ${tiempo(p.duracion)}</a>`).join('')}</div></div>`).join('')}`;
}

// ------------------------------------------------------------------ gráfica
function grafica(X, series, opc = {}) {
  const { U, una, fases, t0, t1, ir } = X;
  const caja = $('#g', X.c); if (!caja) return;
  const a = t0 ?? 0, b = t1 ?? U.dur;
  const marcas = [];
  if (una) {
    const m = una.muertes.filter(x => x.t >= a && x.t <= b);
    m.forEach((x) => marcas.push({ x: x.t / 1000, texto: m.length > 6 ? '✝' : '✝ ' + x.nombre }));
    fases.slice(1).forEach(x => { if (x.t0 > a && x.t0 < b) marcas.push({ x: x.t0 / 1000, texto: x.nombre, color: '#e0b84a' }); });
  } else U.partes.slice(1).forEach(p => { if (p.ini > a && p.ini < b) marcas.push({ x: p.ini / 1000, texto: '', color: '#3a4560' }); });
  grafLineas(caja, series, { alto: 230, marcas, ...opc, alElegir: (x, y) => ir({ t: `${Math.max(0, x).toFixed(1)}-${Math.min(U.dur / 1000, y).toFixed(1)}`, pag: '' }) });
}
function puntos(serie, r, a) { // media de 5 tramos por segundo
  const n = Math.max(1, Math.ceil(r.dur / r.paso)), l = [];
  for (let i = 0; i < n; i++) { let s = 0, c = 0; for (let k = i - 2; k <= i + 2; k++) if (k >= 0 && k < n) { s += serie[k]; c++; } l.push([(a + i * r.paso) / 1000, s / c / (r.paso / 1000)]); }
  return l;
}

const celdaHechizo = (h) => `<td class="hz">${iconoHechizo(h.id)} ${esc(h.nombre)}${h.mascota ? ` <span class="vacio">${esc(h.mascota)}</span>` : ''}</td>`;
const barra = (v, max, tot, col) => `<td class="bar"><div><i style="width:${(max > 0 ? Math.max(.5, v / max * 100) : 0).toFixed(1)}%;background:${col}"></i><span>${pct(tot > 0 ? v / tot : 0, 1)}</span></div></td>`;
const tabla = (cab, filas, vacio = 'Nada con estos filtros.') => filas.length ? `<div class="desplaza"><table class="tabla densa"><thead><tr>${cab.map(c => `<th class="${c[1] || ''}" ${c[2] ? `title="${c[2]}"` : ''}>${c[0]}</th>`).join('')}</tr></thead><tbody>${filas.join('')}</tbody></table></div>` : `<p class="vacio">${vacio}</p>`;

// ------------------------------------------------------------------ daño, daño recibido y sanación
function tablaCantidades(modo) {
  return (X) => {
    const { e, U, f, url, t0, color, quien } = X;
    const rec = modo === 'recibido', san = modo === 'sanacion', ps = san ? 'HPS' : rec ? 'DRPS' : 'DPS';
    const r = cantidades(U, modo, rec ? { ...f, de: e.o, a: e.j } : { ...f, de: e.j, a: e.o });
    const porQue = e.por || (e.j ? 'hechizo' : 'jugador');
    const act = rec ? null : actividad(U, f);
    const s = r.dur / 1000, T0 = r.total.total;
    const col = san ? '#5cc46c' : rec ? '#e0533d' : '#e0b84a';
    const segs = [['jugador', 'Por jugador'], ['hechizo', 'Por hechizo'], ['otro', rec ? 'Por atacante' : 'Por objetivo']];
    let cab, filas;
    const media = (x) => x.golpes ? corto(x.total / x.golpes) : '-';
    if (porQue === 'jugador') {
      const max = r.actores.length ? r.actores[0].total : 0;
      cab = [['Jugador'], ['Especialización'], [san ? 'Sanación' : 'Daño', 'n'], ['Parte del total'], [ps, 'n'], ...(rec ? [['Absorbido', 'n'], ['Golpes', 'n']] : [['Activo', 'n', 'Tiempo atacando, sanando o lanzando']]), ...(san ? [['Sobresanación', 'n'], ['Escudos', 'n', 'Lo que absorbieron sus escudos (calculado)']] : [])];
      filas = r.actores.map(a => `<tr class="clic" data-ir="${url({ j: U.jug.has(a.clave) ? a.clave : '', por: '' })}"><td>${quien(a.clave, a.nombre)}</td><td>${U.jug.has(a.clave) ? etiquetaSpec(U.jug.get(a.clave)) : ''}</td><td class="n">${corto(a.total)}</td>${barra(a.total, max, T0, color(a.clave))}<td class="n"><b>${num(a.total / s)}</b></td>
        ${rec ? `<td class="n">${corto(a.absorbido)}</td><td class="n">${a.golpes}</td>` : `<td class="n">${pct(act.get(a.clave) || 0)}</td>`}${san ? `<td class="n">${pct(a.sobre / Math.max(1, a.total + a.sobre))}</td><td class="n">${a.escudo ? corto(a.escudo) : ''}</td>` : ''}</tr>`);
    } else if (porQue === 'hechizo') {
      const max = r.hechizos.length ? r.hechizos[0].total : 0;
      cab = [['Hechizo'], ...(rec ? [['De']] : []), [san ? 'Sanación' : 'Daño', 'n'], ['Parte del total'], [ps, 'n'], ['Golpes', 'n'], ['Media', 'n'], ['Mayor', 'n'], ['Crítico', 'n'], ...(san ? [['Sobresanación', 'n']] : [['Fallos', 'n', 'Fallado, esquivado, parado, resistido o absorbido entero']]), ...(rec ? [['Jugadores', 'n'], ['¿Evitable?']] : [])];
      filas = r.hechizos.map(h => `<tr>${celdaHechizo(h)}${rec ? `<td class="vacio">${esc(h.fuente || '')}</td>` : ''}<td class="n">${corto(h.total)}</td>${barra(h.total, max, T0, e.j ? color(e.j) : col)}<td class="n"><b>${num(h.total / s)}</b></td><td class="n">${h.golpes}</td><td class="n">${media(h)}</td><td class="n">${corto(h.max)}</td><td class="n">${h.golpes ? pct(h.crits / h.golpes) : '-'}</td>
        ${san ? `<td class="n">${pct(h.sobre / Math.max(1, h.total + h.sobre))}</td>` : `<td class="n">${h.fallos ? pct(h.fallos / (h.golpes + h.fallos)) : ''}</td>`}${rec ? `<td class="n">${h.quienes.size}</td><td>${h.id > 1 ? `<button class="alterna ${esEvitable(h.id, X.evit) ? 'si' : ''}" data-h="${h.id}">${esEvitable(h.id, X.evit) ? 'Evitable' : 'No'}</button>` : ''}</td>` : ''}</tr>`);
    } else {
      const max = r.otros.length ? r.otros[0].total : 0;
      cab = [[rec ? 'Atacante' : 'Objetivo'], [san ? 'Sanación' : 'Daño', 'n'], ['Parte del total'], [ps, 'n'], ['Golpes', 'n']];
      filas = r.otros.map(o => `<tr class="clic" data-ir="${url({ o: o.clave, por: 'jugador' })}"><td>${quien(o.clave, o.nombre)}</td><td class="n">${corto(o.total)}</td>${barra(o.total, max, T0, color(o.clave))}<td class="n"><b>${num(o.total / s)}</b></td><td class="n">${o.golpes}</td></tr>`);
    }
    X.c.innerHTML = `<div class="panel"><div id="g"></div><div class="leyenda elegir" id="ley"></div><p class="pista">Arrastra sobre la gráfica para mirar solo un tramo.</p></div>
    <div class="panel"><div class="ana-barra"><span class="grupo">${segs.map(([k, n]) => `<a class="alterna ${k === porQue ? 'act' : ''}" href="${url({ por: k })}">${n}</a>`).join('')}</span>
      <span><b>${corto(T0)}</b> · ${num(T0 / s)} ${ps}${san && r.total.escudo ? ` · ${corto(r.total.escudo)} son escudos (calculado)` : ''}</span></div>${tabla(cab, filas)}</div>`;
    // líneas: el total y los jugadores marcados
    const cand = e.j ? [] : r.actores.filter(a => U.jug.has(a.clave)).slice(0, 25), vistos = new Set(cand.slice(0, 5).map(a => a.clave));
    const a0 = t0 ?? 0;
    const pintar = () => grafica(X, [{ nombre: 'Total', color: col, puntos: puntos(r.serie, r, a0), grueso: 2.5 }, ...cand.filter(a => vistos.has(a.clave)).map(a => ({ nombre: a.nombre, color: color(a.clave), puntos: puntos(a.serie, r, a0), grueso: 1.4 }))], { sinLeyenda: true });
    $('#ley', X.c).innerHTML = cand.map(a => `<button class="alterna ${vistos.has(a.clave) ? 'act' : ''}" data-l="${esc(a.clave)}"><i style="background:${color(a.clave)}"></i>${esc(a.nombre)}</button>`).join('');
    $$('[data-l]', X.c).forEach(b => { b.onclick = () => { const k = b.dataset.l; vistos.has(k) ? vistos.delete(k) : vistos.add(k); b.classList.toggle('act'); pintar(); }; });
    $$('button[data-h]', X.c).forEach(b => { b.onclick = async () => {
      const id = +b.dataset.h, nuevo = !esEvitable(id, X.evit);
      try { await X.ctx.db.marcarEvitable(id, nuevo); X.evit.set(id, nuevo); b.classList.toggle('si', nuevo); b.textContent = nuevo ? 'Evitable' : 'No'; avisar(nuevo ? 'Marcado como evitable' : 'Marcado como no evitable', 'ok'); }
      catch (err) { avisar(err.message || String(err), 'error'); }
    }; });
    pintar();
  };
}

// ------------------------------------------------------------------ beneficios y perjuicios
function franjas(tr, a, dur, col) {
  const n = (x) => ((x - a) / dur * 1000).toFixed(1);
  return `<svg class="franjas" viewBox="0 0 1000 10" preserveAspectRatio="none"><path fill="${col}" d="${tr.map(([x, y]) => `M${n(x)},0H${Math.max(+n(y), +n(x) + 1).toFixed(1)}V10H${n(x)}Z`).join('')}"/></svg>`;
}
function vistaAuras(perj) {
  return (X) => {
    const { e, U, f, url, quien, act } = X;
    const banda = !perj || e.v === 'banda', a0 = f.t0 ?? 0, dur = duracionDe(U, f);
    // en los perjuicios del enemigo se mira primero al que más daño recibió: suele ser el jefe
    const objetivo = banda ? e.j : e.v === 'todos' ? '' : e.o || (act.enemigos[0] || {}).clave || '';
    const l = auras(U, banda ? { ...f, a: e.j, de: e.o } : { ...f, de: e.j, a: objetivo }, perj, banda ? (x) => x.tipo === T.JUGADOR : (x) => x.tipo === T.ENEMIGO);
    const n = U.jug.size, uno = banda ? !!e.j : true;
    const parte = (r) => uno ? r.ms / dur : r.objetivos.reduce((x, o) => x + o.ms, 0) / (dur * Math.max(1, n));
    if (!uno) l.sort((x, y) => parte(y) - parte(x));
    const col = perj ? '#b07ce0' : '#4aa3e0';
    const filas = l.map(r => {
      const abierta = e.h === String(r.id);
      return `<tr class="clic ${abierta ? 'abierta' : ''}" data-ir="${url({ h: abierta ? '' : String(r.id) })}">${celdaHechizo(r)}<td class="n">${r.veces || ''}</td>${uno ? '' : `<td class="n">${r.objetivos.length}</td>`}<td class="n"><b>${pct(parte(r))}</b></td><td class="fr">${franjas(juntar(r.objetivos.flatMap(o => o.tramos)), a0, dur, col)}</td></tr>
      ${abierta ? `<tr class="detalle"><td colspan="5"><p class="vacio">Puesto por: ${r.de.slice(0, 12).map(([q, v]) => `${esc(q)}${v ? ` (${v})` : ''}`).join(', ')}</p><table class="tabla densa">${r.objetivos.slice(0, 60).map(o => `<tr><td class="hz">${quien(o.clave, o.nombre)}</td><td class="n">${o.veces || ''}</td><td class="n">${pct(o.ms / dur)}</td><td class="fr">${franjas(o.tramos, a0, dur, col)}</td></tr>`).join('')}</table></td></tr>` : ''}`;
    });
    X.c.innerHTML = `<div class="panel"><div class="ana-barra">${perj ? `<span class="grupo"><a class="alterna ${!banda && objetivo ? 'act' : ''}" href="${url({ v: '', h: '' })}">En ${esc(objetivo ? X.nombreDe(objetivo) : 'el jefe')}</a><a class="alterna ${!banda && !objetivo ? 'act' : ''}" href="${url({ v: 'todos', o: '', h: '' })}">En cualquier enemigo</a><a class="alterna ${banda ? 'act' : ''}" href="${url({ v: 'banda', h: '' })}">En la banda</a></span>` : '<span></span>'}
      <span class="vacio">${uno ? 'Tiempo puesto durante la pelea.' : 'Media de toda la banda; la franja marca cuándo lo tenía alguien.'} Pulsa una fila para ver a cada uno.</span></div>
      ${tabla([['Hechizo'], ['Veces', 'n', 'Veces que se puso durante la pelea'], ...(uno ? [] : [['Jugadores', 'n']]), ['Tiempo', 'n'], ['A lo largo de la pelea']], filas)}</div>`;
  };
}

// ------------------------------------------------------------------ lanzamientos
function vistaLanzar(X) {
  const { e, U, f, url, quien, color } = X, a0 = f.t0 ?? 0, dur = duracionDe(U, f), min = dur / 60000;
  const enem = e.v === 'enemigos';
  const l = lanzamientos(U, { ...f, de: enem ? e.o : e.j, a: enem ? e.j : e.o }, enem);
  const elegido = enem ? e.o : e.j;
  const cab = `<div class="ana-barra"><span class="grupo"><a class="alterna ${enem ? '' : 'act'}" href="${url({ v: '', o: '' })}">De la banda</a><a class="alterna ${enem ? 'act' : ''}" href="${url({ v: 'enemigos', j: '' })}">De los enemigos</a></span><span class="vacio">${elegido ? 'Cada marca es un lanzamiento. Los que tardan en lanzarse se cuentan al empezar, aunque alguno se cancelara.' : 'Pulsa una fila para ver su línea de tiempo.'}</span></div>`;
  if (!elegido) {
    X.c.innerHTML = `<div class="panel">${cab}${tabla([[enem ? 'Enemigo' : 'Jugador'], ['Lanzamientos', 'n'], ['Por minuto', 'n'], ['Lo que más lanza']], l.map(r => `<tr class="clic" data-ir="${url(enem ? { o: r.clave } : { j: r.clave })}"><td>${quien(r.clave, r.nombre)}</td><td class="n">${r.total}</td><td class="n"><b>${num(r.total / min, 1)}</b></td>
      <td>${r.hechizos.slice(0, 8).map(h => `<span class="mini" title="${esc(h.nombre)}">${iconoHechizo(h.id, 20)} ${h.veces.length}</span>`).join('')}</td></tr>`))}</div>`;
    return;
  }
  const r = l[0];
  X.c.innerHTML = `<div class="panel">${cab}${tabla([['Hechizo'], ['Veces', 'n'], ['Por minuto', 'n'], ['Cada', 'n', 'Tiempo medio entre uno y otro'], ['A lo largo de la pelea']], (r ? r.hechizos : []).map(h => {
    const n = h.veces.length, x = (t) => ((t - a0) / dur * 1000).toFixed(1);
    return `<tr>${celdaHechizo(h)}<td class="n">${n}</td><td class="n">${num(n / min, 1)}</td><td class="n">${n > 1 ? num((h.veces[n - 1] - h.veces[0]) / (n - 1) / 1000, 1) + ' s' : ''}</td><td class="fr"><svg class="franjas alta" viewBox="0 0 1000 10" preserveAspectRatio="none"><path stroke="${color(elegido)}" stroke-width="2" vector-effect="non-scaling-stroke" d="${h.veces.map(t => `M${x(t)},1V9`).join('')}"/></svg></td></tr>`;
  }))}</div>`;
}

// ------------------------------------------------------------------ interrupciones y disipaciones
function vistaCortes(disipar) {
  return (X) => {
    const { e, U, f, quien, url } = X, l = cortes(U, { ...f, de: e.j, a: e.o }, disipar);
    const por = new Map(); for (const r of l) for (const x of r.lista) { const p = por.get(x.de) || { clave: x.de, nombre: x.deNombre, n: 0, h: new Map() }; p.n++; const k = p.h.get(x.con.id) || { ...x.con, n: 0 }; k.n++; p.h.set(x.con.id, k); por.set(x.de, p); }
    const gente = [...por.values()].sort((a, b) => b.n - a.n), max = gente.length ? gente[0].n : 0, tot = gente.reduce((x, p) => x + p.n, 0);
    const que = disipar ? 'disipaciones' : 'interrupciones';
    X.c.innerHTML = `<div class="dos-col"><div class="panel"><h3>${disipar ? 'Efectos quitados' : 'Hechizos cortados'}</h3>${tabla([['Hechizo'], ...(disipar ? [['Veces', 'n']] : [['Empezados', 'n'], ['Cortados', 'n'], ['Sin cortar', 'n', 'Los que nadie cortó']])], l.map(r => {
      const ab = e.h === String(r.id);
      return `<tr class="clic ${ab ? 'abierta' : ''}" data-ir="${url({ h: ab ? '' : String(r.id) })}">${celdaHechizo(r)}${disipar ? '' : `<td class="n">${r.empezo || ''}</td>`}<td class="n"><b>${r.lista.length}</b></td>${disipar ? '' : `<td class="n ${r.libres ? 'malo' : ''}">${r.libres}</td>`}</tr>
      ${ab ? `<tr class="detalle"><td colspan="4"><table class="tabla densa">${r.lista.slice(0, 150).map(x => `<tr><td class="vacio">${reloj(x.t)}</td><td>${quien(x.de, x.deNombre)}</td><td class="hz">${iconoHechizo(x.con.id, 18)} ${esc(x.con.nombre)}</td><td>${quien(x.aClave, x.a)}</td></tr>`).join('')}</table></td></tr>` : ''}`;
    }), `No hubo ${que} con estos filtros.`)}</div>
    <div class="panel"><h3>Quién</h3>${tabla([['Jugador'], ['Veces', 'n'], ['Parte del total'], ['Con qué']], gente.map(p => `<tr><td>${quien(p.clave, p.nombre)}</td><td class="n"><b>${p.n}</b></td>${barra(p.n, max, tot, X.color(p.clave))}<td>${[...p.h.values()].sort((a, b) => b.n - a.n).map(h => `<span class="mini" title="${esc(h.nombre)}">${iconoHechizo(h.id, 20)} ${h.n}</span>`).join('')}</td></tr>`), `No hubo ${que} con estos filtros.`)}</div></div>`;
  };
}

// ------------------------------------------------------------------ muertes
function vistaMuertes(X) {
  const { e, U, f, una, piezas, evit, url, meta } = X, l = [];
  for (const p of U.partes) for (const m of p.pelea.muertes) { const t = p.ini + m.t; if ((!e.j || m.guid === e.j) && (f.t0 === null || (t >= f.t0 && t <= f.t1))) l.push({ m, p: p.pelea, t }); }
  X.c.innerHTML = (una ? piezas.causaWipe(una, evit) : '') + `<div class="panel"><h3>${l.length} ${l.length === 1 ? 'muerte' : 'muertes'}</h3>${l.length ? tabla([['Momento'], ['Jugador'], ['Golpe final'], ['Cantidad', 'n'], ['De'], ...(una ? [] : [['Pelea']]), ['']], l.map(({ m, p, t }) => {
    const g = m.golpe, ab = e.h === p.id + '.' + m.t + '.' + m.guid;
    return `<tr class="clic ${ab ? 'abierta' : ''}" data-ir="${url({ h: ab ? '' : p.id + '.' + m.t + '.' + m.guid })}"><td>${tiempo(m.t)}</td><td>${X.quien(m.guid, m.nombre)}</td>${g ? celdaHechizo({ id: g.id, nombre: g.n }) : '<td class="vacio">Sin daño a la vista</td>'}<td class="n">${g ? corto(g.v) : ''}</td><td class="vacio">${esc(g && g.f || '')} ${g && esEvitable(g.id, evit) ? '<span class="chip wipe">Evitable</span>' : ''}</td>
      ${una ? '' : `<td><a href="#/informe/${encodeURIComponent(meta.id)}/${p.id}?tab=muertes">${esc(p.nombre)} #${p.intento}</a></td>`}<td class="n"><a href="${url({ tab: 'eventos', j: '', o: m.guid, h: '', t: `${Math.max(0, (t - 15000) / 1000).toFixed(1)}-${(t / 1000 + .1).toFixed(1)}` })}">Últimos 15 s</a></td></tr>
      ${ab ? `<tr class="detalle"><td colspan="7">${piezas.bloqueMuerte(m, evit)}</td></tr>` : ''}`;
  })) : '<p class="vacio">Nadie murió.</p>'}</div>`;
}

// ------------------------------------------------------------------ fallos
const dibujo = (x) => x.tipo === 'npc' ? 72446 : x.h.find(i => casilla(i) !== NADIE) || x.h[0];
function vistaFallos(X) {
  const { e, U, f, una, url, quien, color } = X, dentro = (t) => f.t0 === null || (t >= f.t0 && t <= f.t1);
  const reglas = new Map(), gente = new Map(), intentos = [];
  for (const p of U.partes) {
    const r = fallosDe(p.pelea, p.ev), de = new Map();
    for (const x of r.reglas) for (const q of x.quienes) {
      if (e.j && q.guid !== e.j) continue;
      const mom = q.momentos.map(t => p.ini + t).filter(dentro); if (!mom.length) continue;
      const k = p.pelea.clave + x.k; let R = reglas.get(k); if (!R) reglas.set(k, R = { ...x, jefe: p.pelea.nombre, clave: p.pelea.clave, veces: 0, dano: 0, letal: 0, q: new Map() });
      const y = R.q.get(q.guid) || { guid: q.guid, veces: 0, dano: 0, letal: 0, mom: [] }; y.veces += mom.length; y.dano += q.dano; y.letal += q.letal; y.mom.push(...mom); R.q.set(q.guid, y);
      R.veces += mom.length; R.dano += q.dano; R.letal += q.letal;
      if (x.banda) continue;
      const g = gente.get(q.guid) || { guid: q.guid, veces: 0, dano: 0, letal: 0, de: new Map() }; g.veces += mom.length; g.dano += q.dano; g.letal += q.letal; g.de.set(x.nombre, [(g.de.get(x.nombre) || [0])[0] + mom.length, dibujo(x)]); gente.set(q.guid, g);
      de.set(q.guid, (de.get(q.guid) || 0) + mom.length);
    }
    intentos.push({ p: p.pelea, n: [...de.values()].reduce((a, b) => a + b, 0), de: [...de].sort((a, b) => b[1] - a[1]) });
  }
  const l = [...reglas.values()].sort((a, b) => b.letal - a.letal || !!b.grave - !!a.grave || b.veces - a.veces), G = [...gente.values()].sort((a, b) => b.letal - a.letal || b.veces - a.veces || b.dano - a.dano), max = Math.max(1, ...G.map(g => g.veces));
  const veces = (n) => `${n} ${n === 1 ? 'vez' : 'veces'}`, muertos = (n) => n ? `<span class="chip wipe">${n} ${n === 1 ? 'muerte' : 'muertes'}</span>` : '';
  const limpios = e.j ? [] : [...U.jug.values()].filter(j => !gente.has(j.guid));
  X.c.innerHTML = !l.length ? `<div class="panel"><p class="vacio">${e.j ? 'Sin fallos: lo hizo limpio.' : 'No hay fallos conocidos en esta pelea.'}</p></div>` : `
  <div class="fallos">${l.map(x => { const q = [...x.q.values()].sort((a, b) => b.letal - a.letal || b.veces - a.veces); return `<article class="panel fallo ${x.letal ? 'letal' : ''}"><header>${iconoHechizo(dibujo(x), 36)}<div><h3>${esc(x.nombre)}</h3><span class="vacio">${una ? '' : esc(x.jefe) + ' · '}${veces(x.veces)}${x.dano ? ` · ${corto(x.dano)} de daño` : ''}</span></div>${muertos(x.letal)}</header>
    <p>${esc(x.consejo)}</p>${x.banda ? `<p class="vacio">Es de toda la banda, no cuenta para nadie. Le dio a ${q.length}.</p>` : `<div class="quienes">${q.slice(0, e.h === x.k + x.clave ? 99 : 8).map(y => `<a href="${url({ tab: 'eventos', j: '', o: y.guid, h: '', t: `${Math.max(0, y.mom[0] / 1000 - 5).toFixed(1)}-${(y.mom[0] / 1000 + 5).toFixed(1)}` })}" title="Ver qué pasó (${reloj(y.mom[0])})">${quien(y.guid)}<b>${y.veces}</b>${y.letal ? '<i title="Le costó la vida">✝</i>' : ''}</a>`).join('')}${q.length > 8 && e.h !== x.k + x.clave ? `<a href="${url({ h: x.k + x.clave })}">y ${q.length - 8} más</a>` : ''}</div>`}</article>`; }).join('')}</div>
  <div class="panel"><h3>${e.j ? 'Sus fallos' : 'Por jugador'}</h3>${tabla([['Jugador'], ['Fallos', 'n'], ['', ''], ['Le costaron la vida', 'n', 'Murió en los 4 segundos siguientes'], ['Daño', 'n'], ['En qué']], G.map(g => `<tr class="clic" data-ir="${url({ j: e.j ? '' : g.guid, h: '' })}"><td>${quien(g.guid)}</td><td class="n"><b>${g.veces}</b></td><td class="bar"><div><i style="width:${(g.veces / max * 100).toFixed(1)}%;background:${color(g.guid)}"></i></div></td><td class="n ${g.letal ? 'malo' : ''}">${g.letal || ''}</td><td class="n">${g.dano ? corto(g.dano) : ''}</td><td>${[...g.de].sort((a, b) => b[1][0] - a[1][0]).map(([n, [v, id]]) => `<span class="mini" title="${esc(n)}">${iconoHechizo(id, 20)} ${v}</span>`).join('')}</td></tr>`))}
    ${limpios.length ? `<p class="limpios"><b>Sin ningún fallo:</b> ${limpios.map(j => quien(j.guid)).join(' ')}</p>` : ''}</div>
  ${una ? '' : `<div class="panel"><h3>Intento por intento</h3>${tabla([['Pelea'], ['Duración', 'n'], ['Fallos', 'n'], ['Quién más']], intentos.map(x => `<tr class="clic" data-ir="#/informe/${encodeURIComponent(X.meta.id)}/${x.p.id}?tab=fallos"><td>${iconoJefe(x.p.clave, x.p.nombre, 22)} ${esc(x.p.nombre)} #${x.p.intento} <span class="chip ${x.p.resultado}">${x.p.resultado === 'muerte' ? 'Muerto' : 'Wipe'}</span></td><td class="n">${tiempo(x.p.duracion)}</td><td class="n"><b>${x.n}</b></td><td>${x.de.slice(0, 3).map(([g, n]) => `${quien(g)} ${n}`).join(' · ')}</td></tr>`))}</div>`}
  <p class="pista">Varios golpes seguidos del mismo charco cuentan como un fallo. A los tanques no se les apunta lo que les toca recibir.</p>`;
}

// ------------------------------------------------------------------ preparación
function vistaPreparacion(X) {
  const { e, U, una, quien } = X, R = new Map();
  for (const p of U.partes) for (const x of preparacion(p.pelea, p.ev)) { const r = R.get(x.guid) || { guid: x.guid, n: 0, fr: 0, co: 0, po: 0, sin: 0, x }; r.n++; r.fr += x.frasco || x.elixires.length ? 1 : 0; r.co += x.comida ? 1 : 0; r.po += x.pociones; r.sin += x.pociones ? 0 : 1; R.set(x.guid, r); }
  const l = [...R.values()].filter(r => !e.j || r.guid === e.j).sort((a, b) => (a.fr + a.co) / a.n - (b.fr + b.co) / b.n || a.po - b.po);
  const n = l.length || 1, parte = (v, m) => `<b class="${v === m ? 'bien' : v ? '' : 'malo'}">${v}</b> de ${m}`, hz = (h) => `<span class="mini">${iconoHechizo(h[0], 20)} ${esc(h[1])}</span>`, no = '<span class="malo">No se vio</span>';
  const con = (k) => l.reduce((a, r) => a + r[k], 0), tot = l.reduce((a, r) => a + r.n, 0) || 1;
  X.c.innerHTML = `<div class="prep"><div><b>${pct(con('fr') / tot)}</b><span>con frasco o elixires</span></div><div><b>${pct(con('co') / tot)}</b><span>con comida</span></div><div><b>${num(con('po') / tot, 1)}</b><span>pociones por jugador y pelea</span></div></div>
  <div class="panel">${tabla([['Jugador'], ['Frasco o elixires'], ['Comida'], ['Pociones', 'n']], l.map(r => `<tr><td>${quien(r.guid)}</td>${una ? `<td>${r.x.frasco ? hz(r.x.frasco) : r.x.elixires.length ? r.x.elixires.map(hz).join(' ') : no}</td><td>${r.x.comida ? '<span class="bien">Sí</span>' : no}</td><td class="n ${r.po ? '' : 'malo'}">${r.po}</td>` : `<td>${parte(r.fr, r.n)}</td><td>${parte(r.co, r.n)}</td><td class="n">${r.po}</td>`}</tr>`))}
  <p class="pista">«No se vio» no siempre es que no lo llevara: el registro solo lo apunta si se lo tomó con el registro ya encendido. Enciéndelo antes de repartir el banquete.</p></div>`;
}

// ------------------------------------------------------------------ resumen
function vistaResumen(X) {
  const { una, U, f, e, piezas, evit, meta, url, quien } = X;
  if (una && f.t0 === null && !e.o && !e.j) {
    piezas.resumen(X.c, meta, una, evit, (j) => url({ tab: j.rol === 'sanador' ? 'sanacion' : 'dano', j: j.guid }), X.ctx, (caja, series) => { caja.id = 'g'; grafica(X, series, { area: true }); });
    return;
  }
  const d = cantidades(U, 'dano', { ...f, de: e.j, a: e.o }), h = cantidades(U, 'sanacion', { ...f, de: e.j, a: e.o }), r = cantidades(U, 'recibido', { ...f, a: e.j, de: e.o }), act = actividad(U, f);
  const de = (x) => new Map(x.actores.map(a => [a.clave, a.total])), D = de(d), H = de(h), R = de(r), s = d.dur / 1000, mu = new Map();
  for (const p of U.partes) for (const m of p.pelea.muertes) if (f.t0 === null || (p.ini + m.t >= f.t0 && p.ini + m.t <= f.t1)) mu.set(m.guid, (mu.get(m.guid) || 0) + 1);
  const js = [...U.jug.values()].filter(j => !e.j || j.guid === e.j).map(j => ({ j, d: D.get(j.guid) || 0, h: H.get(j.guid) || 0, r: R.get(j.guid) || 0 })).sort((a, b) => Math.max(b.d, b.h) - Math.max(a.d, a.h));
  X.c.innerHTML = `<div class="panel"><div id="g"></div><p class="pista">Arrastra sobre la gráfica para mirar solo un tramo.</p></div><div class="panel">${tabla([['Jugador'], ['Especialización'], ['DPS', 'n'], ['HPS', 'n'], ['Daño', 'n'], ['Sanación', 'n'], ['Recibido', 'n'], ['Activo', 'n'], ['Muertes', 'n']],
    js.map(x => `<tr class="clic" data-ir="${url({ tab: x.j.rol === 'sanador' ? 'sanacion' : 'dano', j: x.j.guid })}"><td>${quien(x.j.guid)}</td><td>${etiquetaSpec(x.j)}</td><td class="n"><b>${num(x.d / s)}</b></td><td class="n"><b>${num(x.h / s)}</b></td><td class="n">${corto(x.d)}</td><td class="n">${corto(x.h)}</td><td class="n">${corto(x.r)}</td><td class="n">${pct(act.get(x.j.guid) || 0)}</td><td class="n">${mu.get(x.j.guid) || ''}</td></tr>`))}</div>`;
  const a0 = f.t0 ?? 0;
  grafica(X, [{ nombre: 'Daño por segundo', color: '#e0b84a', puntos: puntos(d.serie, d, a0) }, { nombre: 'Sanación por segundo', color: '#5cc46c', puntos: puntos(h.serie, h, a0) }, { nombre: 'Daño recibido por segundo', color: '#e0533d', puntos: puntos(r.serie, r, a0), discontinua: true }], { area: true });
}

// ------------------------------------------------------------------ eventos
const CLASES_EV = { dano: ['Daño', [K.DANO, K.FALLO]], cura: ['Sanación', [K.CURA, K.ESCUDO]], aura: ['Beneficios y perjuicios', [K.AURA, K.AURA_FIN, K.DOSIS]], lanza: ['Lanzamientos', [K.LANZA, K.EMPIEZA]], corta: ['Interrupciones y disipaciones', [K.CORTA, K.DISIPA]], muere: ['Muertes y resurrecciones', [K.MUERE, K.REVIVE]] };
const FALLO_ES = { MISS: 'falla', DODGE: 'esquivado', PARRY: 'parado', BLOCK: 'bloqueado', RESIST: 'resistido', IMMUNE: 'inmune', ABSORB: 'absorbido', EVADE: 'evadido', DEFLECT: 'desviado', REFLECT: 'reflejado' };
function vistaEventos(X) {
  const { e, U, f, url, ir, quien } = X, POR = 200;
  const r = listar(U, { ...f, de: e.j, a: e.o }, CLASES_EV[e.c] ? new Set(CLASES_EV[e.c][1]) : null, e.q, e.pag * POR, POR);
  const texto = (x) => {
    const h = `${iconoHechizo(x.h[0], 18)} ${esc(x.h[1])}`, s = quien(x.s.clave, x.s.nombre), d = quien(x.d.clave, x.d.nombre), am = x.s.esMascota ? ` <span class="vacio">(${esc(x.s.amoNombre)})</span>` : '';
    const cr = x.f & M.CRIT ? ' <b class="crit">crítico</b>' : '', ab = x.a ? ` <span class="vacio">(${num(x.a)} absorbido)</span>` : '';
    switch (x.k) {
      case K.DANO: return `${s}${am} ${h} → ${d} <b class="d">${num(x.v)}</b>${cr}${ab}${x.x ? ` <span class="vacio">(${num(x.x)} de sobra)</span>` : ''}`;
      case K.FALLO: return `${s}${am} ${h} → ${d} <span class="vacio">${FALLO_ES[FALLOS[x.x]] || 'falla'}${x.a ? ' ' + num(x.a) : ''}</span>`;
      case K.CURA: return `${s}${am} ${h} → ${d} <b class="h">+${num(x.v - x.x)}</b>${cr}${x.x ? ` <span class="vacio">(${num(x.x)} de sobra)</span>` : ''}`;
      case K.ESCUDO: return `${s} ${h} absorbe a ${d} <b class="h">${num(x.v)}</b>`;
      case K.AURA: return `${d} recibe ${h} <span class="vacio">de</span> ${s}`;
      case K.AURA_FIN: return `${d} pierde ${h} <span class="vacio">de</span> ${s}`;
      case K.DOSIS: return `${d} acumula ${h} <b>×${x.v}</b>`;
      case K.LANZA: return `${s} lanza ${h}${x.d.nombre && x.d.nombre !== 'nil' ? ` → ${d}` : ''}`;
      case K.EMPIEZA: return `${s} empieza a lanzar ${h}`;
      case K.CORTA: return `${s} corta a ${d} ${x.otro ? `${iconoHechizo(x.otro[0], 18)} ${esc(x.otro[1])}` : ''} <span class="vacio">con</span> ${h}`;
      case K.DISIPA: return `${s} ${x.f & M.ROBO ? 'roba' : 'quita'} ${x.otro ? `${iconoHechizo(x.otro[0], 18)} ${esc(x.otro[1])}` : ''} a ${d} <span class="vacio">con</span> ${h}`;
      case K.MUERE: return `<b class="d">✝</b> ${d} muere`;
      case K.REVIVE: return `${s} resucita a ${d} ${h}`;
    }
    return '';
  };
  const pags = Math.max(1, Math.ceil(r.total / POR));
  X.c.innerHTML = `<div class="panel"><div class="ana-barra"><span class="grupo"><select id="ev-c" class="sel"><option value="">Todo</option>${opciones(Object.entries(CLASES_EV).map(([k, x]) => [k, x[0]]), e.c)}</select><input id="ev-q" class="sel" type="search" placeholder="Buscar un hechizo" value="${esc(e.q)}"></span>
    <span>${num(r.total)} eventos ${pags > 1 ? `· ${e.pag ? `<a href="${url({ pag: String(e.pag - 1) })}">← Antes</a> ` : ''}página ${e.pag + 1} de ${num(pags)}${e.pag + 1 < pags ? ` <a href="${url({ pag: String(e.pag + 1) })}">Después →</a>` : ''}` : ''}</span></div>
    ${r.lista.length ? `<div class="ana-ev">${r.lista.map(x => `<div><time>${reloj(x.t)}</time><span>${texto(x)}</span></div>`).join('')}</div>` : '<p class="vacio">Nada con estos filtros.</p>'}</div>`;
  $('#ev-c').onchange = (x) => ir({ c: x.target.value, pag: '' });
  $('#ev-q').onchange = (x) => ir({ q: x.target.value.trim(), pag: '' });
}

const VISTAS = { fallos: vistaFallos, preparacion: vistaPreparacion, resumen: vistaResumen, dano: tablaCantidades('dano'), recibido: tablaCantidades('recibido'), sanacion: tablaCantidades('sanacion'), beneficios: vistaAuras(false), perjuicios: vistaAuras(true),
  muertes: vistaMuertes, cortes: vistaCortes(false), disipar: vistaCortes(true), lanzar: vistaLanzar, eventos: vistaEventos };
