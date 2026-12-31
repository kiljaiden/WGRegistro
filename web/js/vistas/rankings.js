// Rankings por jefe, especialización y métrica
import { $, $$, esc, num, tiempo, fecha, nombreJugador, etiquetaSpec, icono, param } from '../util.js';
import { CLASES } from '../nucleo/clases.js';
import { ENCUENTROS, EXPANSIONES } from '../nucleo/jefes.js';
import { colorPercentil } from '../nucleo/nota.js';

const METRICAS = { dps: 'DPS', hps: 'HPS', nota: 'Nota WG', interrupciones: 'Interrupciones', disipaciones: 'Disipaciones', activo: 'Tiempo activo' };

export async function render(app, _p, ctx) {
  const vistos = await ctx.db.claves().catch(() => []);
  // jefes: los vistos en la base de datos primero, luego el resto de la lista
  const jefes = new Map();
  for (const v of vistos) jefes.set(v.clave, { clave: v.clave, nombre: v.encuentro, banda: v.banda, exp: v.exp, visto: true });
  for (const e of ENCUENTROS) if (!jefes.has(e.clave)) jefes.set(e.clave, { clave: e.clave, nombre: e.nombre, banda: e.banda, exp: e.exp });
  const f = {
    exp: param('exp') || String((vistos[0] || {}).exp || 3), clave: param('jefe') || '', tam: param('tam') || '',
    dificultad: param('dif') || '', clase: param('clase') || '', spec: param('spec') || '', metrica: param('m') || 'dps', reino: param('reino') || '',
  };
  const lista = [...jefes.values()].filter(j => String(j.exp) === f.exp);
  const opcClases = Object.entries(CLASES).map(([k, c]) => `<option value="${k}" ${f.clase === k ? 'selected' : ''}>${c.nombre}</option>`).join('');
  const specs = f.clase ? Object.entries(CLASES[f.clase].specs).map(([k, n]) => `<option value="${k}" ${f.spec === k ? 'selected' : ''}>${n}</option>`).join('') : '';
  app.innerHTML = `<div class="titulo-pag"><h1>Rankings</h1><span class="vacio">El mejor intento de cada personaje en jefes muertos.</span></div>
  <div class="panel"><div class="filtros">
    <div class="campo"><label>Versión</label><select id="f-exp" class="sel">${Object.entries(EXPANSIONES).map(([k, v]) => `<option value="${k}" ${f.exp === k ? 'selected' : ''}>${v.cliente}</option>`).join('')}</select></div>
    <div class="campo" style="min-width:240px"><label>Jefe</label><select id="f-jefe" class="sel"><option value="">Todos</option>${agrupar(lista, f.clave)}</select></div>
    <div class="campo"><label>Tamaño</label><select id="f-tam" class="sel"><option value="">Todos</option>${[10, 25, 20, 30].map(t => `<option ${f.tam == t ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
    <div class="campo"><label>Dificultad</label><select id="f-dif" class="sel"><option value="">Todas</option>${['Normal', 'Heroico', 'Mítico', 'Buscador'].map(d => `<option ${f.dificultad === d ? 'selected' : ''}>${d}</option>`).join('')}</select></div>
    <div class="campo"><label>Clase</label><select id="f-clase" class="sel"><option value="">Todas</option>${opcClases}</select></div>
    <div class="campo"><label>Especialización</label><select id="f-spec" class="sel"><option value="">Todas</option>${specs}</select></div>
    <div class="campo"><label>Métrica</label><select id="f-m" class="sel">${Object.entries(METRICAS).map(([k, n]) => `<option value="${k}" ${f.metrica === k ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
    <div class="campo"><label>Reino</label><input id="f-reino" value="${esc(f.reino)}" placeholder="Todos"></div>
  </div></div>
  <div class="panel" id="tabla"><p class="cargando">Cargando…</p></div>
  <div class="panel"><h3>Muertes más rápidas</h3><div id="rapidas"><p class="cargando">Cargando…</p></div></div>`;
  const aplicar = () => {
    const q = new URLSearchParams({ exp: $('#f-exp').value, jefe: $('#f-jefe').value, tam: $('#f-tam').value, dif: $('#f-dif').value, clase: $('#f-clase').value, spec: $('#f-spec').value, m: $('#f-m').value, reino: $('#f-reino').value.trim() });
    for (const [k, v] of [...q]) if (!v) q.delete(k);
    location.hash = '#/rankings?' + q;
  };
  $$('.filtros select').forEach(s => s.onchange = () => { if (s.id === 'f-clase') $('#f-spec').value = ''; if (s.id === 'f-exp') $('#f-jefe').value = ''; aplicar(); });
  $('#f-reino').onchange = aplicar;

  const filas = await ctx.db.ranking({ exp: +f.exp, clave: f.clave || null, tam: f.tam ? +f.tam : null, dificultad: f.dificultad || null, clase: f.clase || null, spec: f.spec || null, metrica: f.metrica, reino: f.reino || null, rol: f.metrica === 'hps' ? 'sanador' : null, limite: 200 });
  const col = f.metrica;
  const fmt = (x) => col === 'activo' ? num(x[col], 1) + '%' : num(x[col]);
  $('#tabla').innerHTML = filas.length ? `<div class="desplaza"><table class="tabla"><thead><tr><th class="n">#</th><th>Personaje</th><th>Spec</th><th>Guild</th><th class="n">${METRICAS[col]}</th><th class="n">Percentil</th><th>Jefe</th><th class="n">Duración</th><th>Fecha</th><th></th></tr></thead><tbody>
    ${filas.map(x => `<tr><td class="n">${x.rango}</td><td>${icono(x.rol)} ${nombreJugador(x)}</td><td>${etiquetaSpec(x)}</td>
      <td>${x.guild ? `<a href="#/guild/${encodeURIComponent(x.reino || '')}/${encodeURIComponent(x.guild)}">${esc(x.guild)}</a>` : ''}</td>
      <td class="n"><b>${fmt(x)}</b></td><td class="n perc" style="color:${colorPercentil(x.percentilVivo)}">${x.percentilVivo}</td>
      <td>${esc(x.encuentro)} <span class="vacio">${x.tam} ${esc(x.dificultad)}</span></td><td class="n">${tiempo(x.duracion)}</td><td class="vacio">${fecha(Date.parse(x.fecha), false)}</td>
      <td><a href="#/informe/${encodeURIComponent(x.informe_id)}/${x.pelea_id}">Ver</a></td></tr>`).join('')}
  </tbody></table></div>` : '<p class="vacio">Todavía no hay parses con estos filtros. Sube un log con ese jefe muerto.</p>';

  // muertes más rápidas: una por informe y jefe
  const rap = await ctx.db.rapidas({ exp: +f.exp, clave: f.clave || null, tam: f.tam ? +f.tam : null, dificultad: f.dificultad || null, reino: f.reino || null }).catch(() => []);
  $('#rapidas').innerHTML = rap.length ? `<table class="tabla"><thead><tr><th class="n">#</th><th>Guild</th><th>Jefe</th><th class="n">Duración</th><th>Fecha</th></tr></thead><tbody>
    ${rap.map((x, i) => `<tr><td class="n">${i + 1}</td><td>${esc(x.guild || 'Sin guild')}</td><td>${esc(x.encuentro)} <span class="vacio">${x.tam} ${esc(x.dificultad)}</span></td><td class="n"><a href="#/informe/${encodeURIComponent(x.informe_id)}/${x.pelea_id}">${tiempo(x.duracion)}</a></td><td class="vacio">${fecha(Date.parse(x.fecha), false)}</td></tr>`).join('')}</tbody></table>` : '<p class="vacio">Sin datos.</p>';
}

function agrupar(lista, sel) {
  const porBanda = new Map();
  for (const j of lista) { if (!porBanda.has(j.banda)) porBanda.set(j.banda, []); porBanda.get(j.banda).push(j); }
  return [...porBanda].map(([b, js]) => `<optgroup label="${esc(b || 'Banda')}">${js.map(j => `<option value="${esc(j.clave)}" ${sel === j.clave ? 'selected' : ''}>${esc(j.nombre)}</option>`).join('')}</optgroup>`).join('');
}
