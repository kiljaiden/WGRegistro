// Guilds: búsqueda, progreso y curva de aprendizaje
import { $, esc, num, fecha, tiempo, pct, nombreJugador, etiquetaSpec, icono, param } from '../util.js';
import { grafLineas, PALETA } from '../graficas.js';
import { ENCUENTROS } from '../nucleo/jefes.js';
import { letra } from '../nucleo/nota.js';

export async function render(app, params, ctx, ruta) {
  if (ruta === 'guilds' || !params[1]) return buscar(app, ctx);
  const [reino, nombre] = params;
  const peleas = await ctx.db.guild(nombre, reino);
  if (!peleas.length) { app.innerHTML = `<div class="panel"><h2>${esc(nombre)}</h2><p class="vacio">No hay informes de esta guild todavía.</p></div>`; return; }
  const parses = await ctx.db.parsesGuild(nombre, reino).catch(() => []);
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
      const total = ENCUENTROS.filter(e => e.banda === j.banda).length || null;
      bandas.set(k, { banda: j.banda, tam: j.tam, dificultad: j.dificultad, jefes: [], total });
    }
    bandas.get(k).jefes.push(j);
  }
  // miembros
  const miembros = new Map();
  for (const x of parses) {
    const k = x.personaje;
    if (!miembros.has(k)) miembros.set(k, { nombre: x.personaje, personaje: x.personaje, reino: x.reino, clase: x.clase, spec: x.spec, rol: x.rol, notas: [], n: 0 });
    const m = miembros.get(k); m.n++; m.notas.push(x.nota || 0); m.clase = x.clase; m.spec = x.spec; m.rol = x.rol;
  }
  const media = (a) => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
  const listaM = [...miembros.values()].sort((a, b) => media(b.notas) - media(a.notas));

  app.innerHTML = `
  <div class="titulo-pag"><h1>${esc(nombre)}</h1><span class="chip">${esc(reino)}</span><span class="vacio">${peleas.length} intentos registrados desde ${fecha(Date.parse(peleas[0].fecha), false)}</span></div>
  <div class="rejilla r3" style="margin-bottom:18px">${[...bandas.values()].map(b => {
    const muertos = b.jefes.filter(j => j.primera).length;
    return `<div class="tarjeta"><div class="t">${esc(b.banda)} · ${b.tam} ${esc(b.dificultad)}</div><div class="v">${muertos}${b.total ? '/' + b.total : ''}</div><div class="s">jefes muertos</div></div>`;
  }).join('')}</div>
  <div class="panel"><h3>Curva de aprendizaje</h3><p class="vacio" style="margin-top:-6px">Vida que le quedaba al jefe en cada intento, hasta la primera muerte (0% = muerto).</p>
    <select id="jefe" class="sel" style="max-width:360px;margin-bottom:10px">${[...porJefe.entries()].map(([k, j]) => `<option value="${esc(k)}">${esc(j.nombre)} (${j.tam} ${esc(j.dificultad)})</option>`).join('')}</select>
    <div id="g"></div><div id="g-resumen"></div></div>
  <div class="dos-col">
    <div class="panel"><h3>Jefes</h3><div class="desplaza"><table class="tabla"><thead><tr><th>Jefe</th><th class="n">Intentos</th><th class="n">Wipes hasta la 1.ª</th><th>Primera muerte</th><th class="n">Más rápida</th></tr></thead><tbody>
      ${[...porJefe.values()].map(j => {
        const antes = j.primera ? j.intentos.indexOf(j.primera) : j.intentos.length;
        return `<tr><td>${esc(j.nombre)} <span class="vacio">${j.tam} ${esc(j.dificultad)}</span></td><td class="n">${j.intentos.length}</td><td class="n">${antes}</td>
          <td class="vacio">${j.primera ? fecha(Date.parse(j.primera.fecha), false) : 'Aún no'}</td>
          <td class="n">${j.mejor ? `<a href="#/informe/${encodeURIComponent(j.mejor.informe_id)}/${j.mejor.pelea_id}">${tiempo(j.mejor.duracion)}</a>` : '-'}</td></tr>`;
      }).join('')}
    </tbody></table></div></div>
    <div class="panel"><h3>Miembros</h3><div class="desplaza"><table class="tabla"><thead><tr><th>Personaje</th><th>Spec</th><th class="n">Intentos</th><th class="n">Nota media</th></tr></thead><tbody>
      ${listaM.map(m => `<tr><td>${icono(m.rol)} ${nombreJugador(m)}</td><td>${etiquetaSpec(m)}</td><td class="n">${m.n}</td><td class="n"><span class="nota ${letra(media(m.notas))}">${num(media(m.notas))}</span></td></tr>`).join('')}
    </tbody></table></div></div>
  </div>`;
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
  void pct;
}

async function buscar(app, ctx) {
  const q = param('buscar') || '';
  app.innerHTML = `<div class="titulo-pag"><h1>Buscar</h1></div>
  <div class="panel"><form id="fb" class="filtros"><div class="campo" style="min-width:280px"><label for="q">Personaje o guild</label><input id="q" value="${esc(q)}"></div><button class="btn prim">Buscar</button></form></div>
  <div class="dos-col"><div class="panel"><h3>Guilds</h3><div id="rg" class="lista-res"></div></div><div class="panel"><h3>Personajes</h3><div id="rp" class="lista-res"></div></div></div>`;
  $('#fb').onsubmit = (e) => { e.preventDefault(); location.hash = '#/guilds?buscar=' + encodeURIComponent($('#q').value.trim()); };
  const r = await ctx.db.buscar(q);
  $('#rg').innerHTML = r.guilds.map(g => `<a href="#/guild/${encodeURIComponent(g.reino || '')}/${encodeURIComponent(g.guild)}">${esc(g.guild)} <span class="vacio">${esc(g.reino || '')}</span></a>`).join('') || '<p class="vacio">Nada.</p>';
  $('#rp').innerHTML = r.personajes.map(p => `<div>${nombreJugador(p)} <span class="vacio">${esc(p.reino || '')}</span> ${etiquetaSpec(p)}</div>`).join('') || '<p class="vacio">Nada.</p>';
}
