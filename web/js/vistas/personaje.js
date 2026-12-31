// Página de personaje: cómo le va con el tiempo
import { $, esc, num, corto, fecha, tiempo, etiquetaSpec, icono } from '../util.js';
import { grafLineas, PALETA } from '../graficas.js';
import { colorClase, CLASES } from '../nucleo/clases.js';
import { colorPercentil, letra } from '../nucleo/nota.js';

export async function render(app, params, ctx) {
  const [reino, nombre] = params;
  const ps = await ctx.db.personaje(nombre, reino);
  if (!ps.length) { app.innerHTML = `<div class="panel"><h2>${esc(nombre)}</h2><p class="vacio">No hay parses de este personaje todavía.</p></div>`; return; }
  const ult = ps[ps.length - 1];
  const color = colorClase(ult.clase);
  const kills = ps.filter(x => x.resultado === 'muerte');
  const media = (a) => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
  const notaMedia = media(ps.map(x => x.nota || 0));
  const percs = kills.filter(x => x.percentil != null).map(x => x.percentil);
  // mejor por jefe
  const porJefe = new Map();
  for (const x of kills) {
    const k = x.clave + '|' + x.tam + '|' + x.dificultad;
    const met = x.metrica || 'dps';
    const a = porJefe.get(k);
    if (!a || x[met] > a[met]) porJefe.set(k, { ...x, intentos: (a ? a.intentos : 0) + 1 });
    else a.intentos++;
  }
  const sanador = ult.rol === 'sanador';
  const met = sanador ? 'hps' : 'dps';
  app.innerHTML = `
  <div class="titulo-pag"><h1 style="color:${color}">${esc(nombre)}</h1><span>${etiquetaSpec(ult)} · ${icono(ult.rol)} ${esc(ult.rol)}</span>
    ${ult.guild ? `<a class="chip oro" href="#/guild/${encodeURIComponent(reino)}/${encodeURIComponent(ult.guild)}">${esc(ult.guild)}</a>` : ''}<span class="chip">${esc(reino)}</span>
    <span class="vacio">${CLASES[ult.clase] ? CLASES[ult.clase].nombre : ''}</span></div>
  <div class="rejilla r4" style="margin-bottom:18px">
    <div class="tarjeta"><div class="t">Nota WG media</div><div class="v">${num(notaMedia)} <span class="nota ${letra(notaMedia)}">${letra(notaMedia)}</span></div><div class="s">en ${ps.length} intentos</div></div>
    <div class="tarjeta"><div class="t">Percentil medio</div><div class="v" style="color:${colorPercentil(percs.length ? media(percs) : null)}">${percs.length ? num(media(percs)) : '-'}</div><div class="s">en ${kills.length} jefes muertos</div></div>
    <div class="tarjeta"><div class="t">Mejor ${met.toUpperCase()}</div><div class="v">${num(Math.max(...ps.map(x => x[met] || 0)))}</div><div class="s">en cualquier jefe</div></div>
    <div class="tarjeta"><div class="t">Muertes</div><div class="v">${ps.reduce((x, y) => x + (y.muertes || 0), 0)}</div><div class="s">${num(media(ps.map(x => x.activo || 0)), 1)}% activo de media</div></div>
  </div>
  <div class="panel"><h3>Cómo te va: ${met.toUpperCase()} por jefe en el tiempo</h3><div id="g1"></div></div>
  <div class="panel"><h3>Nota WG y percentil en el tiempo</h3><div id="g2"></div></div>
  <div class="panel"><h3>Mejor intento por jefe</h3><div class="desplaza"><table class="tabla"><thead><tr><th>Jefe</th><th class="n">${met.toUpperCase()}</th><th class="n">Percentil</th><th class="n">Nota</th><th class="n">Muertos</th><th>Fecha</th><th></th></tr></thead><tbody>
    ${[...porJefe.values()].map(x => `<tr><td>${esc(x.encuentro)} <span class="vacio">${x.tam} ${esc(x.dificultad)}</span></td><td class="n">${num(x[x.metrica || 'dps'])}</td>
      <td class="n perc" style="color:${colorPercentil(x.percentil)}">${x.percentil ?? '-'}</td><td class="n"><span class="nota ${letra(x.nota || 0)}">${x.nota ?? '-'}</span></td><td class="n">${x.intentos}</td>
      <td class="vacio">${fecha(Date.parse(x.fecha), false)}</td><td><a href="#/informe/${encodeURIComponent(x.informe_id)}/${x.pelea_id}">Ver</a></td></tr>`).join('')}
  </tbody></table></div></div>
  <div class="panel"><h3>Últimos intentos</h3><div class="desplaza"><table class="tabla"><thead><tr><th>Fecha</th><th>Jefe</th><th>Resultado</th><th class="n">DPS</th><th class="n">HPS</th><th class="n">Activo</th><th class="n">Nota</th><th></th></tr></thead><tbody>
    ${ps.slice(-30).reverse().map(x => `<tr><td class="vacio">${fecha(Date.parse(x.fecha))}</td><td>${esc(x.encuentro)}</td><td><span class="chip ${x.resultado}">${x.resultado === 'muerte' ? 'Muerto' : 'Wipe'}</span> ${tiempo(x.duracion)}</td>
      <td class="n">${num(x.dps)}</td><td class="n">${num(x.hps)}</td><td class="n">${num(x.activo, 1)}%</td><td class="n"><span class="nota ${letra(x.nota || 0)}">${x.nota ?? '-'}</span></td>
      <td><a href="#/informe/${encodeURIComponent(x.informe_id)}/${x.pelea_id}">Ver</a></td></tr>`).join('')}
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
    { nombre: 'Percentil', color: '#b07ce0', puntos: kills.filter(x => x.percentil != null).map(x => [dia(x), x.percentil]) },
  ], { formatoX: fmtDia, formatoY: (v) => num(v), yMax: 100, puntos: true });
  void corto;
}
