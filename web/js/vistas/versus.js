// Cara a cara: hasta cuatro personajes en las bandas del momento
import { $, esc, num, param, nombreJugador, etiquetaSpec, iconoJefe } from '../util.js';
import { EXPANSIONES, bandasActuales, jefesDe } from '../nucleo/jefes.js';
import { rangoDe, RANGOS_RP, RANGOS_CDG } from '../nucleo/addons.js';
import { insigniaRp } from './raiderpoints.js';

const igual = (a, b) => (a || '').toLowerCase() === (b || '').toLowerCase();
export async function render(app, _p, ctx) {
  const aqui = location.hash, quienes = (param('p') || '').split(',').filter(Boolean).slice(0, 4).map(x => { const i = x.indexOf('/'); return i < 0 ? { reino: ctx.config.reinoPorDefecto || '', nombre: x } : { reino: x.slice(0, i), nombre: x.slice(i + 1) }; });
  const [rp, hojas, ...marcas] = await Promise.all([ctx.db.rp().catch(() => []), ctx.db.hojas().catch(() => []), ...quienes.map(q => ctx.db.personaje(q.nombre, q.reino).catch(() => []))]);
  if (location.hash !== aqui) return;
  const exps = [...new Set(marcas.flat().map(x => x.exp))], exp = EXPANSIONES[param('exp')] ? +param('exp') : exps.includes(3) || !exps.length ? 3 : exps[0], bandas = bandasActuales(exp);
  const P = quienes.map((q, i) => {
    const l = marcas[i], mia = (t) => t.find(x => igual(x.personaje, q.nombre) && igual(x.reino, q.reino)), kills = l.filter(x => x.resultado === 'muerte' && x.exp === exp && bandas.includes(x.banda)), u = l[l.length - 1] || mia(rp);
    return { ...q, u, rp: mia(rp), hoja: mia(hojas), kills, jefes: new Set(kills.map(x => x.clave)).size, nota: l.length ? l.reduce((a, x) => a + (x.nota || 0), 0) / l.length : null, muertes: l.length ? l.reduce((a, x) => a + (x.muertes || 0), 0) / l.length : null };
  });
  const jefes = jefesDe(exp, bandas, P.flatMap(p => p.kills)), base = (l) => '#/versus' + (l.length ? '?p=' + encodeURIComponent(l.map(x => x.reino + '/' + x.nombre).join(',')) : '');
  // resalta al mejor de la fila
  const fila = (t, v, pinta, menos) => { const n = P.map(v), b = n.filter(x => x != null), m = new Set(b).size > 1 ? (menos ? Math.min(...b) : Math.max(...b)) : null; return `<tr><td>${t}</td>${n.map((x, i) => `<td class="c ${x != null && x === m ? 'gana' : ''}">${x == null ? '<span class="falto">-</span>' : pinta(x, P[i])}</td>`).join('')}</tr>`; };
  const mejor = (p, clave, met) => { const l = p.kills.filter(x => x.clave === clave && x.metrica === met).map(x => x[met]); return l.length ? Math.max(...l) : null; };
  const filasJefe = (met) => jefes.filter(j => P.some(p => mejor(p, j.clave, met) != null)).map(j => fila(`${iconoJefe(j.clave, j.nombre, 24)} ${esc(j.nombre)} <span class="vacio">${met.toUpperCase()}</span>`, p => mejor(p, j.clave, met), x => num(x))).join('');
  app.innerHTML = `<div class="titulo-pag"><h1>Cara a cara</h1></div>
  <form class="panel filtros" id="v-form"><div class="campo"><label for="v-nombre">Personaje</label><input id="v-nombre" required></div><div class="campo"><label for="v-reino">Reino</label><input id="v-reino" value="${esc((quienes[0] || {}).reino || ctx.config.reinoPorDefecto || '')}" required></div><button class="btn prim" ${P.length > 3 ? 'disabled' : ''}>Añadir</button><span class="vacio">Hasta cuatro personajes.</span></form>
  ${P.length ? `<div class="panel desplaza"><table class="tabla versus"><thead><tr><th></th>${P.map((p, i) => `<th class="c">${p.u ? `${nombreJugador({ personaje: p.u.personaje, clase: p.u.clase, raza: p.u.raza, reino: p.u.reino })}<br>${p.u.spec ? etiquetaSpec(p.u) : ''}` : `${esc(p.nombre)}<br><span class="vacio">sin datos</span>`}<br><a class="quitar" href="${base(quienes.filter((_, k) => k !== i))}">Quitar</a></th>`).join('')}</tr></thead><tbody>
    ${fila('RaiderPoints', p => p.rp ? p.rp.rp : null, x => insigniaRp(x) + ` <small>${esc(rangoDe(RANGOS_RP, x).nombre)}</small>`)}${fila('Puntos de mazmorra', p => p.rp ? p.rp.dp : null, x => num(x))}
    ${fila(`Jefes de ${bandas.map(esc).join(' + ')}`, p => p.kills.length ? p.jefes : null, x => `${x}/${jefes.length}`)}${fila('Nota WG media', p => p.nota, x => num(x))}${fila('Muertes por intento', p => p.muertes, x => num(x, 2), true)}
    ${fila('Gloria en Campañas', p => p.hoja ? p.hoja.gloria : null, (x, p) => `${num(x)} <small>${esc(RANGOS_CDG[p.hoja.rango - 1].nombre)}</small>`)}
    ${filasJefe('dps')}${filasJefe('hps')}</tbody></table><p class="vacio">En cada jefe sale la mejor marca de cada uno en cualquier tamaño y dificultad.</p></div>` : '<p class="vacio">Añade dos o más personajes para compararlos.</p>'}`;
  $('#v-form').onsubmit = (e) => { e.preventDefault(); const limpio = (s) => s.trim().replace(/[,/]/g, ''); location.hash = base([...quienes, { nombre: limpio($('#v-nombre').value), reino: limpio($('#v-reino').value) }]); };
}
