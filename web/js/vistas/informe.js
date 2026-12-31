// Informe, pelea y detalle de jugador
import { $, $$, esc, num, corto, tiempo, fecha, pct, nombreJugador, etiquetaSpec, icono, avisar, param } from '../util.js';
import { grafLineas, grafBarras, barra, anillo, PALETA } from '../graficas.js';
import { colorClase } from '../nucleo/clases.js';
import { EXPANSIONES } from '../nucleo/jefes.js';
import { calcularNota, medallas, colorPercentil, danoEvitable } from '../nucleo/nota.js';
import { esEvitable } from '../nucleo/evitables.js';

const PASO = 5;

export async function cargarInforme(ctx, id) {
  if (ctx.cache.has(id)) return ctx.cache.get(id);
  const r = await ctx.db.obtenerInforme(id);
  if (!r) throw new Error('No encontré ese informe.');
  ctx.cache.set(id, r);
  return r;
}
export async function evitables(ctx) {
  if (!ctx.evitables) ctx.evitables = await ctx.db.evitables().catch(() => new Map());
  return ctx.evitables;
}

export async function render(app, params, ctx) {
  const [id, peleaId, guid] = params;
  const { meta, informe } = await cargarInforme(ctx, id);
  const ev = await evitables(ctx);
  if (!peleaId) return vistaInforme(app, meta, informe, ctx, ev);
  const pelea = informe.peleas.find(p => String(p.id) === peleaId);
  if (!pelea) throw new Error('Esa pelea no existe en el informe.');
  if (guid) return vistaJugador(app, meta, informe, pelea, guid, ctx, ev);
  return vistaPelea(app, meta, informe, pelea, ctx, ev);
}

function notaDe(f, p, ev) { return calcularNota(f, p, f.percentil ?? null, ev); }
function chipNota(n) { return `<span class="nota ${n.letra}" title="Rendimiento ${n.partes.rendimiento} · Actividad ${n.partes.actividad} · Supervivencia ${n.partes.supervivencia} · Utilidad ${n.partes.utilidad}">${n.letra} ${n.total}</span>`; }
const reinoDe = (meta) => meta.reino || '';

// ------------------------------------------------------------------ informe
function vistaInforme(app, meta, inf, ctx, ev) {
  const kills = inf.peleas.filter(p => p.resultado === 'muerte');
  const tiempoTotal = inf.peleas.reduce((x, p) => x + p.duracion, 0);
  const muertes = inf.peleas.reduce((x, p) => x + p.muertes.length, 0);
  const porJefe = new Map();
  for (const p of inf.peleas) { if (!porJefe.has(p.clave)) porJefe.set(p.clave, []); porJefe.get(p.clave).push(p); }
  // jugadores: media de nota
  const jug = new Map();
  for (const p of inf.peleas) for (const f of p.jugadores) {
    let j = jug.get(f.guid);
    if (!j) { j = { ...f, notas: [], muertesT: 0, dpsK: [], hpsK: [], n: 0 }; jug.set(f.guid, j); }
    j.n++; j.notas.push(notaDe(f, p, ev).total); j.muertesT += f.muertes;
    if (p.resultado === 'muerte') { j.dpsK.push(f.dps); j.hpsK.push(f.hps); }
  }
  const media = (a) => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
  const filasJ = [...jug.values()].sort((a, b) => media(b.notas) - media(a.notas));

  app.innerHTML = `
  <div class="migas"><a href="#/informes">Informes</a> › ${esc(meta.titulo || 'Banda')}</div>
  <div class="titulo-pag"><h1>${esc(meta.titulo || 'Banda')}</h1>
    ${meta.guild ? `<a class="chip oro" href="#/guild/${encodeURIComponent(reinoDe(meta))}/${encodeURIComponent(meta.guild)}">${esc(meta.guild)}</a>` : ''}
    <span class="chip">${esc(reinoDe(meta))}</span><span class="chip">${esc((EXPANSIONES[inf.exp] || {}).cliente || '')}</span>
    <span class="vacio">${fecha(inf.inicio)}</span>
    <span style="margin-left:auto"><button class="btn peq" id="exportar">Descargar JSON</button> <button class="btn peq" id="borrar" hidden>Borrar</button></span></div>
  <div class="rejilla r4" style="margin-bottom:18px">
    <div class="tarjeta"><div class="t">Jefes muertos</div><div class="v">${kills.length}</div><div class="s">de ${porJefe.size} jefes probados</div></div>
    <div class="tarjeta"><div class="t">Intentos</div><div class="v">${inf.peleas.length}</div><div class="s">${inf.peleas.length - kills.length} wipes</div></div>
    <div class="tarjeta"><div class="t">Tiempo en combate</div><div class="v">${tiempo(tiempoTotal)}</div><div class="s">de ${tiempo(inf.fin - inf.inicio)} de log</div></div>
    <div class="tarjeta"><div class="t">Muertes</div><div class="v">${muertes}</div><div class="s">${inf.jugadores.length} jugadores</div></div>
  </div>
  <div class="panel"><h3>Curva de la noche</h3><p class="vacio" style="margin-top:-6px">Cuánto avanzó la banda en cada intento (100% = jefe muerto).</p><div id="curva"></div></div>
  <div class="dos-col">
    <div class="panel"><h3>Jefes</h3>
      ${[...porJefe.values()].map(l => `<div style="margin-bottom:12px"><b>${esc(l[0].nombre)}</b> <span class="vacio">${esc(l[0].banda)}</span>
        ${l.map(p => filaPelea(meta, p)).join('')}</div>`).join('')}
    </div>
    <div class="panel"><h3>Jugadores</h3><div class="desplaza"><table class="tabla"><thead><tr><th>Jugador</th><th>Spec</th><th class="n">Nota media</th><th class="n">DPS en kills</th><th class="n">Muertes</th></tr></thead><tbody>
      ${filasJ.map(j => `<tr><td>${icono(j.rol)} ${nombreJugador(j, true, reinoDe(meta))}</td><td>${etiquetaSpec(j)}</td>
        <td class="n">${num(media(j.notas))}</td><td class="n">${corto(media(j.rol === 'sanador' ? j.hpsK : j.dpsK))}${j.rol === 'sanador' ? ' hps' : ''}</td><td class="n">${j.muertesT}</td></tr>`).join('')}
    </tbody></table></div></div>
  </div>`;
  grafBarras($('#curva'), inf.peleas.map(p => ({
    etiqueta: `${abreviar(p.nombre)} ${p.intento}`,
    valor: p.resultado === 'muerte' ? 100 : Math.round((1 - (p.jefeVida ?? 1)) * 100),
    color: p.resultado === 'muerte' ? '#5cc46c' : '#e0533d',
    titulo: `${p.nombre} #${p.intento}: ${p.resultado === 'muerte' ? 'muerto' : 'wipe'}${p.jefeVida != null && p.resultado !== 'muerte' ? `, le quedaba ${pct(p.jefeVida)}${p.jefeVidaEstimada ? ' (estimado)' : ''}` : ''} · ${tiempo(p.duracion)}`,
  })), { yMax: 100, formatoY: (v) => v + '%' });
  $('#exportar').onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify({ meta, informe: inf })], { type: 'application/json' }));
    a.download = (meta.titulo || 'informe').replace(/[^\w-]+/g, '_') + '.json';
    a.click();
  };
  ctx.db.sesion().then(({ usuario, moderador }) => { const b = $('#borrar'); if (b) b.hidden = !(moderador || (usuario && (ctx.db.tipo === 'local' || usuario.id === meta.autor))); });
  $('#borrar').onclick = async () => {
    if (!confirm('¿Borrar este informe y sus parses? No se puede deshacer.')) return;
    try { await ctx.db.borrarInforme(meta.id); ctx.cache.delete(meta.id); avisar('Informe borrado', 'ok'); location.hash = '#/informes'; }
    catch (e) { avisar('No se pudo borrar: ' + (e.message || e), 'error'); }
  };
}

function abreviar(n) { return (n || '').split(/[\s,]+/).filter(Boolean).map(x => x[0]).join('').slice(0, 3).toUpperCase(); }

function filaPelea(meta, p) {
  const dps = p.jugadores.reduce((x, f) => x + f.dps, 0);
  return `<a class="pelea-fila" href="#/informe/${encodeURIComponent(meta.id)}/${p.id}">
    <span class="nom">Intento ${p.intento}</span>
    <span class="chip ${p.resultado}">${p.resultado === 'muerte' ? 'Muerto' : 'Wipe'}${p.estimado ? ' (estimado)' : ''}</span>
    <span>${tiempo(p.duracion)}</span>
    <span>${p.resultado === 'wipe' && p.jefeVida != null ? `<div class="vida" title="Vida que le quedaba${p.jefeVidaEstimada ? ' (estimada)' : ''}: ${pct(p.jefeVida)}"><div style="width:${(p.jefeVida * 100).toFixed(0)}%"></div></div>` : `${corto(dps)} dps`}</span>
    <span class="vacio">${p.tam} ${esc(p.dificultad)}</span></a>`;
}

// ------------------------------------------------------------------ pelea
const PESTANAS = [['resumen', 'Resumen'], ['dano', 'Daño'], ['sanacion', 'Sanación'], ['recibido', 'Daño recibido'], ['muertes', 'Muertes'], ['utilidad', 'Utilidad'], ['linea', 'Línea de tiempo']];

function cabeceraPelea(meta, inf, p) {
  const i = inf.peleas.indexOf(p);
  const ant = inf.peleas[i - 1], sig = inf.peleas[i + 1];
  return `<div class="migas"><a href="#/informes">Informes</a> › <a href="#/informe/${encodeURIComponent(meta.id)}">${esc(meta.titulo || 'Banda')}</a> › ${esc(p.nombre)} #${p.intento}</div>
  <div class="titulo-pag"><h1>${esc(p.nombre)}</h1>
    <span class="chip ${p.resultado}">${p.resultado === 'muerte' ? 'Muerto' : 'Wipe'}${p.estimado ? ' (estimado)' : ''}</span>
    <span class="chip">Intento ${p.intento}</span><span class="chip">${tiempo(p.duracion)}</span>
    <span class="chip">${p.tam} · ${esc(p.dificultad)}</span><span class="vacio">${esc(p.banda)} · ${fecha(p.inicio)}</span>
    <span style="margin-left:auto">${ant ? `<a class="btn peq" href="#/informe/${encodeURIComponent(meta.id)}/${ant.id}">← ${esc(ant.nombre)} #${ant.intento}</a>` : ''}
    ${sig ? `<a class="btn peq" href="#/informe/${encodeURIComponent(meta.id)}/${sig.id}">${esc(sig.nombre)} #${sig.intento} →</a>` : ''}</span></div>`;
}

function vistaPelea(app, meta, inf, p, ctx, ev) {
  const tab = param('tab') || 'resumen';
  const base = `#/informe/${encodeURIComponent(meta.id)}/${p.id}`;
  app.innerHTML = cabeceraPelea(meta, inf, p) +
    `<nav class="pestanas">${PESTANAS.map(([k, t]) => `<a href="${base}?tab=${k}" class="${k === tab ? 'activo' : ''}">${t}</a>`).join('')}</nav><div id="cuerpo"></div>`;
  const cuerpo = $('#cuerpo');
  const ir = (f) => `${base}/${encodeURIComponent(f.guid)}`;
  ({ resumen, dano, sanacion, recibido, muertes, utilidad, linea }[tab] || resumen)(cuerpo, meta, p, ev, ir, ctx);
}

function causaWipe(p, ev) {
  if (p.resultado !== 'wipe') return '';
  const pm = p.primeraMuerte;
  const vida = p.jefeVida != null ? `Al jefe le quedaba <b>${pct(p.jefeVida)}</b>${p.jefeVidaEstimada ? ' (estimado con el intento en que murió)' : ''}. ` : '';
  // muertes en cadena: cuántas en los 20 s siguientes a la primera
  let cadena = '';
  if (pm) {
    const n = p.muertes.filter(m => m.t - pm.t <= 20000).length;
    if (n >= 3) cadena = ` Después cayeron ${n - 1} más en 20 segundos.`;
  }
  const evit = p.muertes.filter(m => m.golpe && esEvitable(m.golpe.id, ev)).length;
  return `<div class="causa"><b>Por qué se perdió el intento:</b> ${vida}
    ${pm ? `La primera muerte fue <b>${esc(pm.nombre)}</b> a los ${tiempo(pm.t)}${pm.por ? ` por <b>${esc(pm.por)}</b>` : ''}.` : 'Nadie murió: probablemente se reinició el jefe.'}${cadena}
    ${evit ? ` ${evit} de ${p.muertes.length} muertes fueron por daño evitable.` : ''}</div>`;
}

function serieBanda(p, campo) {
  const tot = [];
  for (const f of p.jugadores) f[campo].forEach((v, i) => { tot[i] = (tot[i] || 0) + v; });
  return [...tot].map((v, i) => [i * PASO + PASO / 2, (v || 0) / PASO]);
}

function resumen(c, meta, p, ev, ir) {
  const filas = p.jugadores.map(f => ({ f, n: notaDe(f, p, ev), m: medallas(f, p, ev) })).sort((a, b) => b.n.total - a.n.total);
  c.innerHTML = causaWipe(p, ev) + `
  <div class="panel"><h3>Daño y sanación de la banda</h3><div id="g1"></div></div>
  <div class="panel"><h3>Nota WG del intento</h3><div class="desplaza"><table class="tabla"><thead><tr>
    <th>Jugador</th><th>Spec</th><th class="n">Nota</th><th class="n">Percentil</th><th class="n">DPS</th><th class="n">HPS</th><th class="n">Activo</th><th class="n">Muertes</th><th>Medallas</th></tr></thead><tbody>
    ${filas.map(({ f, n, m }) => `<tr class="clic" data-ir="${ir(f)}"><td>${icono(f.rol)} ${nombreJugador(f, false)}</td><td>${etiquetaSpec(f)}</td>
      <td class="n">${chipNota(n)}</td><td class="n perc" style="color:${colorPercentil(f.percentil)}">${f.percentil == null ? '-' : Math.round(f.percentil)}</td>
      <td class="n">${num(f.dps)}</td><td class="n">${num(f.hps)}</td><td class="n">${pct(f.activoPct)}</td><td class="n">${f.muertes || ''}</td>
      <td>${m.map(x => `<span class="medalla" title="${esc(x.d)}">${esc(x.t)}</span>`).join('')}</td></tr>`).join('')}
  </tbody></table></div></div>`;
  clicFilas(c);
  const marcas = p.muertes.map(m => ({ x: m.t / 1000, texto: '✝ ' + m.nombre, color: '#e0533d' }));
  grafLineas($('#g1'), [
    { nombre: 'Daño por segundo', color: '#e0b84a', puntos: serieBanda(p, 'tD') },
    { nombre: 'Sanación por segundo', color: '#5cc46c', puntos: serieBanda(p, 'tH') },
    { nombre: 'Daño recibido por segundo', color: '#e0533d', puntos: (p.recibidoBanda || []).map((v, i) => [i * PASO + PASO / 2, v / PASO]), discontinua: true },
  ], { marcas, area: true });
}

function clicFilas(c) { $$('tr[data-ir]', c).forEach(tr => tr.onclick = () => { location.hash = tr.dataset.ir; }); }

function medidor(c, p, filas, valor, texto, ir) {
  const max = Math.max(...filas.map(valor), 1);
  c.innerHTML += `<div class="panel">${filas.map(f => `<a href="${ir(f)}" style="display:block;margin-bottom:5px;text-decoration:none;color:inherit">
    ${barra(valor(f), max, colorClase(f.clase), `${icono(f.rol)} <b>${esc(f.nombre)}</b> · ${texto(f)}`)}</a>`).join('')}</div>`;
}

function dano(c, meta, p, ev, ir) {
  const filas = p.jugadores.filter(f => f.dano > 0).sort((a, b) => b.dano - a.dano);
  const total = filas.reduce((x, f) => x + f.dano, 0);
  c.innerHTML = `<p class="vacio">Daño total ${corto(total)} · ${corto(total / (p.duracion / 1000))} DPS de banda.</p>`;
  medidor(c, p, filas, f => f.dano, f => `${corto(f.dano)} (${num(f.dps)} dps, ${pct(f.dano / total, 1)})${f.danoMascotas ? ` · mascotas ${corto(f.danoMascotas)}` : ''}`, ir);
}
function sanacion(c, meta, p, ev, ir) {
  const filas = p.jugadores.filter(f => f.sanacion > 0).sort((a, b) => b.sanacion - a.sanacion);
  const total = filas.reduce((x, f) => x + f.sanacion, 0);
  c.innerHTML = `<p class="vacio">Sanación efectiva ${corto(total)} · ${corto(total / (p.duracion / 1000))} HPS de banda. Entre paréntesis, la sobresanación.</p>`;
  medidor(c, p, filas, f => f.sanacion, f => `${corto(f.sanacion)} (${num(f.hps)} hps, sobre ${pct(f.sobresanacion / Math.max(1, f.sanacion + f.sobresanacion))})`, ir);
}

function recibido(c, meta, p, ev, ir, ctx) {
  const porH = new Map();
  for (const f of p.jugadores) for (const r of f.recibidoPor || []) {
    let h = porH.get(r.id);
    if (!h) { h = { id: r.id, nombre: r.nombre, fuente: r.fuente, total: 0, n: 0, jug: new Set() }; porH.set(r.id, h); }
    h.total += r.total; h.n += r.n; h.jug.add(f.guid);
  }
  const lista = [...porH.values()].sort((a, b) => b.total - a.total);
  const filasJ = [...p.jugadores].sort((a, b) => b.recibido - a.recibido);
  c.innerHTML = `<div class="dos-col"><div class="panel"><h3>Por hechizo</h3>
    <p class="vacio" style="margin-top:-6px">Marca lo que se puede esquivar: cambia el daño evitable y la Nota WG${ctx.db.tipo === 'supabase' ? ' (tu voto se guarda en la base de datos)' : ''}.</p>
    <div class="desplaza"><table class="tabla"><thead><tr><th>Hechizo</th><th>Fuente</th><th class="n">Total</th><th class="n">Golpes</th><th class="n">Jugadores</th><th>¿Evitable?</th></tr></thead><tbody>
    ${lista.map(h => `<tr><td>${esc(h.nombre)} <span class="vacio">${h.id > 1 ? h.id : ''}</span></td><td class="vacio">${esc(h.fuente || '')}</td><td class="n">${corto(h.total)}</td><td class="n">${h.n}</td><td class="n">${h.jug.size}</td>
      <td>${h.id > 1 ? `<button class="alterna ${esEvitable(h.id, ev) ? 'si' : ''}" data-h="${h.id}">${esEvitable(h.id, ev) ? 'Evitable' : 'No'}</button>` : ''}</td></tr>`).join('')}
    </tbody></table></div></div><div id="pj"></div></div>`;
  const pj = $('#pj');
  medidor(pj, p, filasJ, f => f.recibido, f => `${corto(f.recibido)} · evitable ${corto(danoEvitable(f, ev))}`, ir);
  $$('button[data-h]', c).forEach(b => b.onclick = async () => {
    const id = +b.dataset.h, nuevo = !esEvitable(id, ev);
    try {
      await ctx.db.marcarEvitable(id, nuevo);
      ev.set(id, nuevo);
      avisar(nuevo ? 'Marcado como evitable' : 'Marcado como no evitable', 'ok');
      recibido(c, meta, p, ev, ir, ctx);
    } catch (e) { avisar(e.message || String(e), 'error'); }
  });
}

function bloqueMuerte(m, ev) {
  const g = m.golpe;
  const evit = g && esEvitable(g.id, ev);
  const evs = m.eventos.slice(-14);
  return `<div class="muerte"><div class="cab"><b>${esc(m.nombre)}</b><span class="chip">${tiempo(m.t)}</span>
    ${g ? `<span>Golpe final: <b>${esc(g.n)}</b> de ${esc(g.f || '?')} (${corto(g.v)}${g.o > 0 ? `, ${corto(g.o)} de sobra` : ''})</span>` : ''}
    ${evit ? '<span class="chip wipe">Evitable</span>' : ''}</div>
    <div class="recap">${evs.map((e, i) => `<div class="${e.k} ${i === evs.length - 1 && e.k === 'd' ? 'ult' : ''}"><span>${(e.t / 1000).toFixed(1)} s</span>
      <span>${e.k === 'd' ? '−' : '+'} ${esc(e.n)} <span class="vacio">${esc(e.f || '')}</span></span><span class="n">${corto(e.v)}</span></div>`).join('')}</div></div>`;
}
function muertes(c, meta, p, ev) {
  c.innerHTML = causaWipe(p, ev) + (p.muertes.length
    ? `<div class="panel"><h3>${p.muertes.length} muertes</h3>${p.muertes.map(m => bloqueMuerte(m, ev)).join('')}</div>`
    : '<div class="panel"><p class="vacio">Nadie murió en este intento. 🎉</p></div>');
}
function utilidad(c, meta, p, ev, ir) {
  const filas = [...p.jugadores].sort((a, b) => (b.interrupciones * 3 + b.disipaciones * 2 + b.resurrecciones * 5) - (a.interrupciones * 3 + a.disipaciones * 2 + a.resurrecciones * 5));
  c.innerHTML = `<div class="panel"><h3>Utilidad</h3><div class="desplaza"><table class="tabla"><thead><tr><th>Jugador</th><th class="n">Interrupciones</th><th class="n">Disipaciones</th><th class="n">Resurrecciones en combate</th><th class="n">Pociones</th><th class="n">Absorbido</th></tr></thead><tbody>
    ${filas.map(f => `<tr class="clic" data-ir="${ir(f)}"><td>${icono(f.rol)} ${nombreJugador(f, false)}</td><td class="n">${f.interrupciones || ''}</td><td class="n">${f.disipaciones || ''}</td><td class="n">${f.resurrecciones || ''}</td><td class="n">${f.pociones || ''}</td><td class="n">${f.absorbido ? corto(f.absorbido) : ''}</td></tr>`).join('')}
  </tbody></table></div></div>`;
  clicFilas(c);
}
function linea(c, meta, p) {
  const ord = [...p.jugadores].sort((a, b) => (b.dano + b.sanacion) - (a.dano + a.sanacion));
  const elegidos = new Set(ord.slice(0, 5).map(f => f.guid));
  c.innerHTML = `<div class="panel"><div class="filtros" style="margin-bottom:10px"><div class="campo"><label for="met">Métrica</label>
    <select id="met" class="sel"><option value="tD">Daño por segundo</option><option value="tH">Sanación por segundo</option></select></div></div>
    <div id="sel" style="margin-bottom:12px">${ord.map(f => `<label class="chip" style="cursor:pointer;margin:2px"><input type="checkbox" value="${esc(f.guid)}" ${elegidos.has(f.guid) ? 'checked' : ''}> <span style="color:${colorClase(f.clase)}">${esc(f.nombre)}</span></label>`).join('')}</div>
    <div id="g"></div></div>`;
  const pintar = () => {
    const met = $('#met').value;
    const sel = $$('#sel input:checked').map(i => i.value);
    const series = ord.filter(f => sel.includes(f.guid)).map((f, i) => ({
      nombre: f.nombre, color: colorUnico(f, i),
      puntos: suavizar(f[met]).map((v, k) => [k * PASO + PASO / 2, v / PASO]),
    }));
    grafLineas($('#g'), series, { alto: 320, marcas: p.muertes.map(m => ({ x: m.t / 1000, texto: '✝ ' + m.nombre })) });
  };
  $('#met').onchange = pintar;
  $$('#sel input').forEach(i => i.onchange = pintar);
  pintar();
}
function colorUnico(f, i) { return i < 1 ? colorClase(f.clase) : PALETA[i % PALETA.length]; }
export function suavizar(a, v = 1) {
  return a.map((_, i) => { let s = 0, n = 0; for (let k = i - v; k <= i + v; k++) if (k >= 0 && k < a.length) { s += a[k]; n++; } return s / n; });
}

// ------------------------------------------------------------------ jugador
function vistaJugador(app, meta, inf, p, guid, ctx, ev) {
  const f = p.jugadores.find(x => x.guid === guid);
  if (!f) throw new Error('Ese jugador no está en esta pelea.');
  const n = notaDe(f, p, ev);
  const m = medallas(f, p, ev);
  const sanador = f.rol === 'sanador';
  const hech = f.hechizos.filter(h => (sanador ? h.tipo === 'h' : h.tipo === 'd') || h.total > 0);
  const totD = hech.filter(h => h.tipo === 'd').reduce((x, h) => x + h.total, 0) || 1;
  const totH = hech.filter(h => h.tipo === 'h').reduce((x, h) => x + h.total, 0) || 1;
  const misMuertes = p.muertes.filter(x => x.guid === guid);
  const colorN = { S: '#ffd76a', A: '#d59cff', B: '#7cc0ff', C: '#8be39a', D: '#b5bcc8' }[n.letra];
  app.innerHTML = cabeceraPelea(meta, inf, p) + `
  <div class="panel"><div class="titulo-pag" style="margin:0">${anillo(n.total, colorN, n.letra)}
    <div><h2 style="margin:0">${nombreJugador(f, true, reinoDe(meta))}</h2><div>${etiquetaSpec(f)} · ${icono(f.rol)} ${esc(f.rol)}
      ${f.fuenteSpec === 'hechizos' ? '<span class="vacio" title="Deducida por sus hechizos">(especialización deducida)</span>' : ''}</div>
      <div>${m.map(x => `<span class="medalla" title="${esc(x.d)}">${esc(x.t)}</span>`).join('')}</div></div>
    <span style="margin-left:auto"><a class="btn" href="#/comparar?a=${encodeURIComponent(meta.id + ':' + p.id + ':' + guid)}">👻 Comparar con el mejor</a></span></div>
    <div class="partes" style="margin-top:14px">
      <div><b>${n.partes.rendimiento}</b><span>Rendimiento${f.percentil == null ? ' (frente a la banda)' : ''}</span></div>
      <div><b>${n.partes.actividad}</b><span>Actividad (${pct(f.activoPct)})</span></div>
      <div><b>${n.partes.supervivencia}</b><span>Supervivencia</span></div>
      <div><b>${n.partes.utilidad}</b><span>Utilidad</span></div></div></div>
  <div class="rejilla r4" style="margin-bottom:18px">
    <div class="tarjeta"><div class="t">DPS</div><div class="v">${num(f.dps)}</div><div class="s">${corto(f.dano)} de daño${f.danoMascotas ? `, ${corto(f.danoMascotas)} de mascotas` : ''}</div></div>
    <div class="tarjeta"><div class="t">HPS</div><div class="v">${num(f.hps)}</div><div class="s">sobresanación ${pct(f.sobresanacion / Math.max(1, f.sanacion + f.sobresanacion))}</div></div>
    <div class="tarjeta"><div class="t">Daño recibido</div><div class="v">${corto(f.recibido)}</div><div class="s">evitable ${corto(n.evitable)}</div></div>
    <div class="tarjeta"><div class="t">Percentil</div><div class="v" style="color:${colorPercentil(f.percentil)}">${f.percentil == null ? '-' : Math.round(f.percentil)}</div><div class="s">${f.percentil == null ? 'Sin datos aún (o fue un wipe)' : 'frente a su especialización'}</div></div>
  </div>
  <div class="panel"><h3>A lo largo del intento</h3><div id="g"></div></div>
  <div class="dos-col">
    <div class="panel"><h3>Hechizos</h3><div class="desplaza"><table class="tabla"><thead><tr><th>Hechizo</th><th class="n">Total</th><th class="n">%</th><th class="n">Golpes</th><th class="n">Crít.</th><th class="n">Lanz.</th><th class="n">Media</th></tr></thead><tbody>
      ${hech.map(h => `<tr><td>${h.tipo === 'h' ? '✚' : '⚔'} ${esc(h.nombre)}</td><td class="n">${corto(h.total)}</td><td class="n">${pct(h.total / (h.tipo === 'h' ? totH : totD), 1)}</td><td class="n">${h.golpes}</td><td class="n">${h.golpes ? pct(h.crits / h.golpes) : '-'}</td><td class="n">${h.lanz || ''}</td><td class="n">${h.golpes ? corto(h.total / h.golpes) : '-'}</td></tr>`).join('')}
    </tbody></table></div></div>
    <div><div class="panel"><h3>Daño recibido</h3><div class="desplaza"><table class="tabla"><thead><tr><th>Hechizo</th><th class="n">Total</th><th class="n">Golpes</th><th></th></tr></thead><tbody>
      ${(f.recibidoPor || []).map(r => `<tr><td>${esc(r.nombre)} <span class="vacio">${esc(r.fuente || '')}</span></td><td class="n">${corto(r.total)}</td><td class="n">${r.n}</td><td>${esEvitable(r.id, ev) ? '<span class="chip wipe">Evitable</span>' : ''}</td></tr>`).join('') || '<tr><td class="vacio">Nada</td></tr>'}
    </tbody></table></div></div>
    ${misMuertes.length ? `<div class="panel"><h3>Muertes</h3>${misMuertes.map(x => bloqueMuerte(x, ev)).join('')}</div>` : ''}</div>
  </div>`;
  const series = [];
  if (f.dano > 0) series.push({ nombre: 'Daño por segundo', color: colorClase(f.clase), puntos: suavizar(f.tD).map((v, k) => [k * PASO + PASO / 2, v / PASO]) });
  if (f.sanacion > 0) series.push({ nombre: 'Sanación por segundo', color: '#5cc46c', puntos: suavizar(f.tH).map((v, k) => [k * PASO + PASO / 2, v / PASO]) });
  grafLineas($('#g'), series, { area: true, marcas: misMuertes.map(x => ({ x: x.t / 1000, texto: '✝ muerte' })), leyenda: true });
}
