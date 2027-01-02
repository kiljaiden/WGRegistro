// RaiderPoints: la clasificación del addon (puntos de banda RP y de mazmorra DP)
import { $, esc, num, hace, param, nombreJugador, enlaceGuild } from '../util.js';
import { CLASES } from '../nucleo/clases.js';
import { RANGOS_RP, RANGOS_DP, rangoDe, progresoRp, ESTADOS } from '../nucleo/addons.js';

export const insigniaRp = (p, lista = RANGOS_RP) => `<strong class="rp" style="color:${rangoDe(lista, p).color}">${num(p)}</strong>`;
export const selloRp = (e) => `<span class="sello ${esc(e)}" title="${esc((ESTADOS[e] || [])[1])}">${esc((ESTADOS[e] || [e])[0])}</span>`;
export const textoProgreso = (s) => progresoRp(s).map(x => `<span class="chip">${x.banda} ${x.jefes}/${x.total} ${esc(x.modo)}</span>`).join(' ');
// blasón del rango, teñido con su color (arte del addon)
// escudo del rango, de la hoja img/rp/rangos.webp (arriba RaiderPoints, abajo mazmorras)
export function blason(r, lado = 40) {
  const d = RANGOS_DP.findIndex(x => x.nombre === r.nombre), x = d < 0 ? Math.max(0, RANGOS_RP.findIndex(z => z.nombre === r.nombre)) : d, t = Math.round(lado * 1.25);
  return `<i class="blason" style="width:${t}px;height:${t}px;background-position:${(x / 12 * 100).toFixed(3)}% ${d < 0 ? 0 : 100}%" title="${esc(r.nombre)}"></i>`;
}
const falta = (r, p) => r.sig ? 100 * (p - r.min) / (r.sig.min - r.min) : 100;
const POR_PAG = 100;

export async function render(app, _p, ctx) {
  const todos = await ctx.db.rp(), por = param('por') === 'dp' ? 'dp' : 'rp', clase = CLASES[param('clase')] ? param('clase') : '', reino = param('reino') || '', solo = param('sello') === '1', pag = Math.max(0, parseInt(param('pag'), 10) || 0);
  const lista = por === 'dp' ? RANGOS_DP : RANGOS_RP, validos = todos.filter(x => x.estado !== 'alterado' && x[por] > 0);
  const filtrados = validos.filter(x => (!clase || x.clase === clase) && (!reino || x.reino === reino) && (!solo || x.estado === 'ok')).sort((a, b) => b[por] - a[por] || a.personaje.localeCompare(b.personaje));
  const reinos = [...new Set(todos.map(x => x.reino))].sort(), vista = filtrados.slice(pag * POR_PAG, (pag + 1) * POR_PAG);
  const url = (x) => { const q = new URLSearchParams({ por, clase, reino, sello: solo ? '1' : '', pag: '', ...x }); for (const [k, v] of [...q]) if (!v || (k === 'por' && v === 'rp')) q.delete(k); return '#/raiderpoints' + (q.size ? '?' + q : ''); };
  // cuántos puntos hacen falta para estar entre los mejores
  const orden = validos.filter(x => !reino || x.reino === reino).map(x => x[por]).sort((a, b) => b - a), corte = (p) => orden[Math.max(0, Math.ceil(orden.length * p) - 1)];
  const deRango = lista.map((r, i) => ({ ...r, n: orden.filter(p => rangoDe(lista, p).n === i + 1).length })), topeR = Math.max(1, ...deRango.map(r => r.n));
  const porClase = Object.entries(CLASES).map(([k, c]) => { const l = validos.filter(x => x.clase === k && (!reino || x.reino === reino)).map(x => x[por]); return { k, c, n: l.length, m: l.length ? l.reduce((a, b) => a + b, 0) / l.length : 0, max: Math.max(0, ...l) }; }).filter(x => x.n).sort((a, b) => b.m - a.m), topeC = Math.max(1, ...porClase.map(x => x.max));
  const podio = pag || clase || solo ? [] : filtrados.slice(0, 3), U = por.toUpperCase();
  const puesto = ([x, i]) => { const r = rangoDe(lista, x[por]); return `<li class="p${i + 1}" style="--c:${r.color}">${blason(r, i ? 74 : 98)}<b class="num">${i + 1}</b><div>${nombreJugador(x)}<small>${x.guild ? enlaceGuild(x.guild, x.reino) : esc(x.reino)}</small></div><strong>${num(x[por])} <small>${U}</small></strong><em style="color:${r.color}">${esc(r.nombre)}</em></li>`; };
  app.innerHTML = `<header class="heroe-rp"><div><h1>RaiderPoints</h1><p>Cada jefe y cada mazmorra suman. El addon lleva la cuenta y aquí se ve quién manda.</p>
    <form id="r-yo" class="busca-yo"><label for="r-nombre">¿Cómo voy?</label><input id="r-nombre" list="r-todos" placeholder="Nombre de tu personaje" autocomplete="off"><datalist id="r-todos">${validos.slice(0, 500).map(x => `<option value="${esc(x.personaje)}">`).join('')}</datalist><button class="btn prim">Mirar</button></form><div id="r-sitio" aria-live="polite"></div></div>
    <img src="img/rp/logo.webp" alt="" width="480" height="480"></header>
  <div class="barra-pag"><nav class="pestanas"><a class="${por === 'rp' ? 'activo' : ''}" href="${url({ por: 'rp' })}">Bandas (RP)</a><a class="${por === 'dp' ? 'activo' : ''}" href="${url({ por: 'dp' })}">Mazmorras (DP)</a></nav><span class="juntas"><a class="btn" href="#/descargas">Descargar el addon</a><a class="btn" href="#/subir?con=addons">Subir mis puntos</a></span></div>
  ${todos.length ? '' : '<div class="panel"><p>Todavía no hay puntos. Salen del addon RaiderPoints: juega, cierra el juego y <a href="#/subir?con=addons">sube su archivo</a>.</p></div>'}
  ${orden.length ? `${podio.length > 2 ? `<ol class="podio-rp">${[[podio[1], 1], [podio[0], 0], [podio[2], 2]].map(puesto).join('')}</ol>` : ''}
  <section class="escalera"><h2>La escalera de rangos</h2><div class="desplaza"><ol style="--n:${deRango.length}">${deRango.map(r => `<li class="${r.n ? '' : 'nadie'}">${blason(r, 50)}<b style="color:${r.color}">${esc(r.nombre)}</b><small>desde ${num(r.min)}</small><span class="col"><i style="height:${(100 * r.n / topeR).toFixed(1)}%;background:${r.color}"></i></span><em>${num(r.n)}</em></li>`).join('')}</ol></div></section>
  <div class="por-cols dos">
    <div class="panel"><div class="filtros">
      <div class="campo"><label for="r-clase">Clase</label><select id="r-clase" class="sel"><option value="">Todas</option>${Object.entries(CLASES).map(([k, c]) => `<option value="${k}" ${k === clase ? 'selected' : ''}>${c.nombre}</option>`).join('')}</select></div>
      <div class="campo"><label for="r-reino">Reino</label><select id="r-reino" class="sel"><option value="">Todos</option>${reinos.map(r => `<option ${r === reino ? 'selected' : ''}>${esc(r)}</option>`).join('')}</select></div>
      <label class="marcar"><input type="checkbox" id="r-sello" ${solo ? 'checked' : ''}> Solo verificados</label></div>
      ${vista.length ? `<ol class="lista-rp" start="${pag * POR_PAG + 1}">${vista.map((x, i) => { const r = rangoDe(lista, x[por]); return `<li data-p="${esc(x.personaje.toLowerCase())}"><b class="pos">${pag * POR_PAG + i + 1}</b>${blason(r, 34)}<div class="quien">${nombreJugador(x)} ${selloRp(x.estado)}<small>${x.guild ? enlaceGuild(x.guild, x.reino) + ' · ' : ''}${esc(x.reino)} · ${hace(Date.parse(x.hora))}</small></div><div class="hechos">${por === 'rp' ? textoProgreso(x.progreso) : ''}</div>
        <div class="pts"><strong style="color:${r.color}">${num(x[por])}</strong><span class="hasta" title="${r.sig ? `Faltan ${num(r.sig.min - x[por])} para ${esc(r.sig.nombre)}` : 'Rango máximo'}"><i style="width:${falta(r, x[por]).toFixed(1)}%;background:${r.color}"></i></span><small>${esc(r.nombre)}</small></div></li>`; }).join('')}</ol>
      ${filtrados.length > POR_PAG ? `<p class="paginas">${pag ? `<a class="btn peq" href="${url({ pag: pag - 1 || '' })}">← Anteriores</a>` : ''}<span class="vacio">${num(filtrados.length)} personajes</span>${(pag + 1) * POR_PAG < filtrados.length ? `<a class="btn peq" href="${url({ pag: pag + 1 })}">Siguientes →</a>` : ''}</p>` : ''}` : '<p class="vacio">Nadie con estos filtros.</p>'}</div>
    <div>
      <div class="panel"><h2>Para estar arriba</h2><ul class="cortes">${[[0.01, '1 %'], [0.05, '5 %'], [0.1, '10 %'], [0.25, '25 %'], [0.5, '50 %']].map(([p, t]) => `<li><span>${t} mejor</span>${insigniaRp(corte(p), lista)}</li>`).join('')}</ul><p class="vacio">Entre ${num(orden.length)} personajes${reino ? ' de ' + esc(reino) : ''}.</p></div>
      <div class="panel"><h2>Media por clase</h2>${porClase.map(x => `<div class="barra-h"><span style="color:${x.c.color}">${esc(x.c.nombre)}</span><div><i style="width:${(100 * x.m / topeC).toFixed(1)}%;background:${x.c.color}"></i></div><b>${num(x.m)}</b></div>`).join('')}</div>
    </div></div>` : todos.length ? `<p class="vacio">Nadie tiene todavía ${U}.</p>` : ''}
  <p class="vacio">Los puntos los calcula el addon dentro del juego. «Verificado» quiere decir que su sello cuadra; es difícil de falsificar, no imposible. Los personajes con datos alterados no entran en la clasificación.</p>`;
  $('#r-yo').onsubmit = (e) => {
    e.preventDefault(); const q = $('#r-nombre').value.trim().toLowerCase(), l = [...validos].sort((a, b) => b[por] - a[por]), i = l.findIndex(x => x.personaje.toLowerCase() === q), x = l[i], r = x && rangoDe(lista, x[por]);
    $('#r-sitio').innerHTML = !q ? '' : !x ? `<p>No hay ${U} de ese personaje. <a href="#/subir?con=addons">Sube su archivo</a> y saldrá aquí.</p>` : `<div class="mi-sitio">${blason(r, 54)}<div><b>${nombreJugador(x)}, ${i + 1}.º de ${num(l.length)}</b><span>${num(x[por])} ${U} · ${esc(r.nombre)}${r.sig ? ` · faltan ${num(r.sig.min - x[por])} para ${esc(r.sig.nombre)}` : ''}</span><span class="hasta"><i style="width:${falta(r, x[por]).toFixed(1)}%;background:${r.color}"></i></span></div></div>`;
  };
  for (const [id, k] of [['#r-clase', 'clase'], ['#r-reino', 'reino']]) if ($(id)) $(id).onchange = (e) => { location.hash = url({ [k]: e.target.value }); };
  if ($('#r-sello')) $('#r-sello').onchange = (e) => { location.hash = url({ sello: e.target.checked ? '1' : '' }); };
}
