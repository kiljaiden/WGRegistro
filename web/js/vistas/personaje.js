// Página de personaje: sus marcas en cada banda comparadas con hoy, y cómo le va con el tiempo
import { $, esc, num, fecha, tiempo, etiquetaSpec, icono, iconoJefe, avatar, fondoBanda, NOMBRE_ROL, param } from '../util.js';
import { grafLineas, PALETA } from '../graficas.js';
import { colorClase, CLASES, nombreSpec } from '../nucleo/clases.js';
import { nombreRaza } from '../nucleo/razas.js';
import { ENCUENTROS } from '../nucleo/jefes.js';
import { colorPercentil, letra } from '../nucleo/nota.js';
import { cuantil } from '../nucleo/estadisticas.js';
import { celdaPerc } from './rankings.js';
import { rangoDe, RANGOS_RP, RANGOS_DP, RANGOS_CDG, FACCION, puntosCdg, mesDe } from '../nucleo/addons.js';
import { logros } from '../nucleo/logros.js';
import { panelLogros, panelEquipo } from './ficha.js';
import { blason, insigniaRp, selloRp, textoProgreso } from './raiderpoints.js';

const media = (a) => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
const igual = (a, b) => (a || '').toLowerCase() === (b || '').toLowerCase();
// lo que dicen sus addons: RaiderPoints, mazmorras y Campañas de Guerra
async function deAddons(ctx, nombre, reino) {
  const [rp, hojas, cdg] = await Promise.all([ctx.db.rp(), ctx.db.hojas(), ctx.db.cdg()].map(p => p.catch(() => []))), mia = (x) => igual(x.personaje, nombre) && igual(x.reino, reino);
  const r = rp.find(mia), h = hojas.find(mia), c = cdg.filter(mia).sort((a, b) => b.temporada - a.temporada)[0], limpios = rp.filter(x => x.estado !== 'alterado' && igual(x.reino, reino));
  const puesto = (k) => r.estado === 'alterado' ? 'fuera de la clasificación' : `n.º ${num(1 + limpios.filter(x => x[k] > r[k]).length)} de ${num(limpios.length)} en ${esc(r.reino)}`;
  const avance = (l, p) => { const g = rangoDe(l, p); return `<div class="avance"><i style="width:${g.sig ? (100 * (p - g.min) / (g.sig.min - g.min)).toFixed(1) : 100}%;background:${g.color}"></i></div><div class="s">${g.sig ? `faltan ${num(g.sig.min - p)} para ${esc(g.sig.nombre)}` : 'rango más alto'}</div>`; };
  const clase = (r && r.clase) || (c && c.clase) || null, html = !r && !h && !c ? '' : `<div class="rejilla r4" style="margin-bottom:18px">
    ${r ? `<div class="tarjeta"><div class="t">RaiderPoints ${selloRp(r.estado)}</div><div class="v">${blason(rangoDe(RANGOS_RP, r.rp), 38)} ${insigniaRp(r.rp)} <small style="color:${rangoDe(RANGOS_RP, r.rp).color}">${esc(rangoDe(RANGOS_RP, r.rp).nombre)}</small></div>${avance(RANGOS_RP, r.rp)}<div class="s">${puesto('rp')}</div></div>
      <div class="tarjeta"><div class="t">Progreso según RaiderPoints</div><div class="v chips">${textoProgreso(r.progreso) || '-'}</div><div class="s">${num(r.jefes)} jefes muertos</div></div>
      <div class="tarjeta"><div class="t">Mazmorras</div><div class="v">${blason(rangoDe(RANGOS_DP, r.dp), 38)} ${insigniaRp(r.dp, RANGOS_DP)} <small style="color:${rangoDe(RANGOS_DP, r.dp).color}">${esc(rangoDe(RANGOS_DP, r.dp).nombre)}</small></div>${avance(RANGOS_DP, r.dp)}</div>` : ''}
    ${h || c ? `<div class="tarjeta"><div class="t">Campañas de Guerra · ${FACCION[(h || c).faccion]}</div><div class="v">${esc(RANGOS_CDG[Math.max((h || c).rango, (c || h).rango) - 1].nombre)}</div><div class="s">${h ? `${num(h.gloria)} de gloria, ${num(h.bajas)} bajas, ${num(h.capturas)} capturas` : ''}${c ? `${h ? '<br>' : ''}${mesDe(c.temporada)}: ${num(puntosCdg(c))} puntos` : ''}</div></div>` : ''}</div>`;
  return { html, clase, guild: (c && c.guild) || (r && r.guild) || null, nombre: (r || h || c || {}).personaje };
}
const deZona = (x) => [x.exp, x.banda, x.tam, x.dificultad].join('|');

export async function render(app, params, ctx) {
  const [reino, nombre] = params, aqui = location.hash;
  const [todos, otros, equipo] = await Promise.all([ctx.db.personaje(nombre, reino), deAddons(ctx, nombre, reino), ctx.db.equipo(nombre, reino).catch(() => null)]), cara = `<a class="btn peq sig" href="#/versus?p=${encodeURIComponent(reino + '/' + nombre)}">Comparar con otro</a>`;
  if (!todos.length) {
    if (location.hash !== aqui) return;
    app.innerHTML = `<div class="titulo-pag">${otros.clase ? avatar({ clase: otros.clase }, 'grande') : ''}<h1 style="color:${colorClase(otros.clase)}">${esc(otros.nombre || nombre)}</h1><span class="chip">${esc(reino)}</span>${otros.guild ? `<a class="chip oro" href="#/guild/${encodeURIComponent(reino)}/${encodeURIComponent(otros.guild)}">${esc(otros.guild)}</a>` : ''}${otros.html ? cara : ''}</div>${otros.html}${panelEquipo(equipo)}
      <div class="panel"><p class="vacio">No hay registros públicos de este personaje todavía. Cuando alguien suba un registro de una banda en la que estuvo, aquí saldrán sus marcas.</p></div>`;
    return;
  }
  const ult = todos[todos.length - 1], color = colorClase(ult.clase), raza = ([...todos].reverse().find(x => x.raza) || {}).raza;
  // una pestaña por banda, tamaño y dificultad: primero la más reciente
  const zonas = new Map();
  for (const x of [...todos].reverse()) { if (!zonas.has(deZona(x))) zonas.set(deZona(x), x); }
  const zona = zonas.has(param('z')) ? param('z') : [...zonas.keys()].find(z => todos.some(x => deZona(x) === z && x.resultado === 'muerte')) || deZona(ult), Z = zonas.get(zona);
  const enZona = todos.filter(x => deZona(x) === zona);
  const specs = [...new Set(enZona.map(x => x.spec || ''))], spec = specs.includes(param('s')) ? param('s') : null;
  const ps = spec == null ? enZona : enZona.filter(x => (x.spec || '') === spec), kills = ps.filter(x => x.resultado === 'muerte');
  // percentiles de hoy, no los del día en que se subió
  const hoy = await ctx.db.posiciones(kills.map(x => ({ ...pedir(x), personaje: x.personaje, reino: x.reino }))).catch(() => null);
  // las primeras muertes registradas de cada jefe en su reino, para el logro de pionero
  const primeras = new Map(), exps = [...new Set(todos.filter(x => x.resultado === 'muerte').map(x => x.exp))];
  for (const l of await Promise.all(exps.map(exp => ctx.db.carrera({ exp, reino }).catch(() => [])))) for (const x of l) { const k = [x.clave, x.tam, x.dificultad].join('|'), v = primeras.get(k); if (!v || x.primera.fecha < v.fecha) primeras.set(k, x.primera); }
  const L = logros(todos, new Set([...primeras.values()].map(x => x.informe_id + '|' + x.pelea_id)));
  if (location.hash !== aqui) return;
  kills.forEach((x, i) => { x.hoy = hoy && hoy[i] ? hoy[i] : { percentil: x.percentil, pos: null, n: null, puntos: null }; });
  const porJefe = new Map();
  for (const x of kills) { if (!porJefe.has(x.clave)) porJefe.set(x.clave, []); porJefe.get(x.clave).push(x); }
  const filas = [...porJefe].map(([clave, l]) => {
    const mejor = l.reduce((a, b) => (b.hoy.percentil ?? -1) > (a.hoy.percentil ?? -1) || ((b.hoy.percentil ?? -1) === (a.hoy.percentil ?? -1) && b[b.metrica] > a[a.metrica]) ? b : a);
    return { clave, l, mejor, mediana: cuantil(l.map(x => x.hoy.percentil).filter(x => x != null), 0.5), rapida: l.reduce((a, b) => b.duracion < a.duracion ? b : a) };
  });
  const orden = ENCUENTROS.filter(e => e.banda === Z.banda && e.exp === Z.exp), puesto = (c) => { const i = orden.findIndex(e => e.clave === c); return i < 0 ? 99 : i; };
  filas.sort((a, b) => puesto(a.clave) - puesto(b.clave));
  const faltan = orden.filter(e => !porJefe.has(e.clave));
  const mejorP = media(filas.map(x => x.mejor.hoy.percentil).filter(x => x != null)), medianaP = media(filas.map(x => x.mediana).filter(x => x != null));
  const puntos = filas.reduce((a, x) => a + (x.mejor.hoy.puntos || 0), 0), notaMedia = media(ps.map(x => x.nota || 0)) || 0;
  const met = ult.rol === 'sanador' ? 'hps' : 'dps';
  const base = `#/personaje/${encodeURIComponent(reino)}/${encodeURIComponent(nombre)}`, url = (z, e) => `${base}?z=${encodeURIComponent(z)}${e != null ? '&s=' + encodeURIComponent(e) : ''}`;
  const perc = (p) => `<div class="v" style="color:${colorPercentil(p)}">${p == null ? '-' : num(Math.floor(p * 10) / 10, 1)}</div>`;
  app.innerHTML = `
  <header class="g-cab p-cab" style="--cl:${color}"><div class="fondos">${fondoBanda([ult.clave.split('-')[0]])}</div>${avatar({ clase: ult.clase, raza }, 'grande')}
    <div><h1 style="color:${color}">${esc(ult.personaje)}</h1><p class="chips-l"><span>${[nombreRaza(raza), CLASES[ult.clase] ? CLASES[ult.clase].nombre : ''].filter(Boolean).join(' · ')}</span>${etiquetaSpec(ult)}<span class="cj">${icono(ult.rol)}${NOMBRE_ROL[ult.rol] || ''}</span></p>
      <p class="chips-l">${ult.guild ? `<a href="#/guild/${encodeURIComponent(reino)}/${encodeURIComponent(ult.guild)}"><b>${esc(ult.guild)}</b></a>` : ''}<span>${esc(reino)}</span></p></div>${cara}</header>
  ${otros.html}
  ${panelLogros(L)}
  <nav class="pestanas">${[...zonas].map(([z, x]) => `<a href="${url(z)}" class="${z === zona ? 'activo' : ''}">${esc(x.banda)} ${x.tam} ${esc(x.dificultad)}</a>`).join('')}</nav>
  ${specs.length > 1 ? `<p class="juntas"><a class="alterna ${spec == null ? 'act' : ''}" href="${url(zona)}">Todas</a> ${specs.map(e => `<a class="alterna ${spec === e ? 'act' : ''}" href="${url(zona, e)}">${esc(nombreSpec(ult.clase, e))}</a>`).join(' ')}</p>` : ''}
  <div class="rejilla r4" style="margin-bottom:18px">
    <div class="tarjeta"><div class="t">Mejor percentil medio</div>${perc(mejorP)}<div class="s">tu mejor intento en cada jefe</div></div>
    <div class="tarjeta"><div class="t">Mediana</div>${perc(medianaP)}<div class="s">lo que sueles hacer</div></div>
    <div class="tarjeta"><div class="t">Puntos de banda</div><div class="v">${num(puntos, 1)}</div><div class="s">de ${num((Math.max(orden.length, filas.length) - orden.filter(e => e.sinMarca).length) * 100)} posibles · ${filas.length}${orden.length ? '/' + Math.max(orden.length, filas.length) : ''} jefes</div></div>
    <div class="tarjeta"><div class="t">Nota WG media</div><div class="v">${num(notaMedia)} <span class="nota ${letra(notaMedia)}">${letra(notaMedia)}</span></div><div class="s">en ${ps.length} intentos · ${ps.reduce((x, y) => x + (y.muertes || 0), 0)} muertes</div></div>
  </div>
  <div class="panel"><h3>Jefes</h3>${filas.length ? `<div class="desplaza"><table class="tabla"><thead><tr><th>Jefe</th><th class="n">Percentil</th><th class="n">Mediana</th><th class="n">Mejor marca</th><th class="n">Puesto</th><th class="n">Puntos</th><th class="n">Veces muerto</th><th class="n">Más rápida</th><th>Fecha</th></tr></thead><tbody>
    ${filas.map(({ l, mejor: x, mediana, rapida }) => `<tr><td>${iconoJefe(x.clave, x.encuentro, 28)} <a href="${ver(x)}">${esc(x.encuentro)}</a>${specs.length > 1 && spec == null ? ' ' + etiquetaSpec(x) : ''}</td>${celdaPerc(x.hoy.percentil)}${celdaPerc(mediana)}
      <td class="n">${x.metrica ? `<b>${num(x[x.metrica])}</b> <span class="vacio">${x.metrica}</span>` : '-'}</td><td class="n">${x.hoy.pos ? `${num(x.hoy.pos)} <span class="vacio">de ${num(x.hoy.n)}</span>` : '-'}</td><td class="n">${x.hoy.puntos == null ? '-' : num(x.hoy.puntos, 1)}</td>
      <td class="n">${l.length}</td><td class="n"><a href="${ver(rapida)}">${tiempo(rapida.duracion)}</a></td><td class="vacio">${fecha(Date.parse(x.fecha), false)}</td></tr>`).join('')}
  </tbody></table></div>` : '<p class="vacio">Aún no mató a ningún jefe aquí.</p>'}${faltan.length && filas.length ? `<p class="vacio">Le faltan: ${faltan.map(e => esc(e.nombre)).join(', ')}.</p>` : ''}
    <p class="vacio">El percentil y el puesto son los de hoy, frente a los demás de su especialización; cambian cuando se suben registros nuevos. Sale «-» si aún no hay con quién comparar.</p></div>
  ${panelEquipo(equipo)}
  <div class="panel"><h3>${met.toUpperCase()} por jefe en el tiempo</h3><div id="g1"></div></div>
  <div class="panel"><h3>Nota WG y percentil en el tiempo</h3><div id="g2"></div></div>
  <div class="panel"><h3>Últimos intentos</h3><div class="desplaza"><table class="tabla"><thead><tr><th>Fecha</th><th>Jefe</th><th>Resultado</th><th class="n">DPS</th><th class="n">HPS</th><th class="n">Percentil</th><th class="n">Activo</th><th class="n">Nota</th></tr></thead><tbody>
    ${ps.slice(-30).reverse().map(x => `<tr><td class="vacio">${fecha(Date.parse(x.fecha))}</td><td>${iconoJefe(x.clave, x.encuentro, 24)} <a href="${ver(x)}">${esc(x.encuentro)}</a></td><td><span class="chip ${x.resultado}">${x.resultado === 'muerte' ? 'Muerto' : 'Wipe'}</span> ${tiempo(x.duracion)}</td>
      <td class="n">${num(x.dps)}</td><td class="n">${num(x.hps)}</td>${celdaPerc(x.hoy ? x.hoy.percentil : null)}<td class="n">${num(x.activo, 1)}%</td><td class="n"><span class="nota ${letra(x.nota || 0)}">${x.nota ?? '-'}</span></td></tr>`).join('')}
  </tbody></table></div></div>`;

  // gráfica 1: una línea por jefe
  const t0 = Date.parse(ps[0].fecha);
  const dia = (x) => (Date.parse(x.fecha) - t0) / 86400000;
  const jefes = new Map();
  for (const x of kills) { const k = x.encuentro; if (!jefes.has(k)) jefes.set(k, []); jefes.get(k).push([dia(x), x[met]]); }
  const fmtDia = (d) => fecha(t0 + d * 86400000, false);
  const series = [...jefes].slice(0, 10).map(([n, pts], i) => ({ nombre: n, color: PALETA[i % PALETA.length], puntos: pts }));
  grafLineas($('#g1'), series, { formatoX: fmtDia, puntos: true, leyenda: true });
  grafLineas($('#g2'), [
    { nombre: 'Nota WG', color: '#e0b84a', puntos: ps.map(x => [dia(x), x.nota || 0]) },
    { nombre: 'Percentil', color: '#b07ce0', puntos: kills.filter(x => x.hoy.percentil != null).map(x => [dia(x), x.hoy.percentil]) },
  ], { formatoX: fmtDia, formatoY: (v) => num(v), yMax: 100, puntos: true });
}
const ver = (x) => `#/informe/${encodeURIComponent(x.informe_id)}/${x.pelea_id}`;
const pedir = ({ clave, tam, dificultad, clase, spec, metrica, ...x }) => ({ clave, tam, dificultad, clase, spec: spec || '', metrica, valor: x[metrica] });
