// Calendario de bandas: los miembros ponen las próximas de su guild y cada uno se apunta con su personaje
import { $, $$, esc, avisar, enlaceGuild, fondoBanda, icono, iconoUnidad } from '../util.js';
import { CLASES, ROL_SPEC, colorClase, nombreSpec } from '../nucleo/clases.js';
import { BANDAS, NOMBRE_BANDA } from '../nucleo/jefes.js';
export const pestanasGente = (act) => `<nav class="pestanas"><a href="#/reclutamiento" class="${act === 'anuncios' ? 'activo' : ''}">Guilds que buscan gente</a><a href="#/calendario" class="${act === 'calendario' ? 'activo' : ''}">Calendario de bandas</a></nav>`;
const hora = (f) => new Date(f).toLocaleTimeString('es-PE', { hour: 'numeric', minute: '2-digit' }), dia = (f) => { const t = new Date(f).toLocaleDateString('es-PE', { weekday: 'long', day: 'numeric', month: 'long' }); return t[0].toUpperCase() + t.slice(1); };
const rolDe = (a) => ROL_SPEC[a.clase + ':' + a.spec] || 'dps', ESTADO = { voy: 'Voy', duda: 'Tal vez', no: 'No puedo' };
const local = (f) => { const d = new Date(f); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
export async function render(app, _p, ctx) {
  const aqui = location.hash, [salidas, { usuario, miembro, moderador }] = await Promise.all([ctx.db.salidas(), ctx.db.sesion()]), ap = salidas.length ? await ctx.db.apuntes(salidas.map(x => x.id)) : [], yo = usuario && usuario.id;
  if (location.hash !== aqui) return;
  const dias = new Map(); for (const s of salidas) { const k = dia(s.fecha); if (!dias.has(k)) dias.set(k, []); dias.get(k).push(s); }
  const g = (k) => esc(localStorage.getItem('wg-' + k) || ''), manana = new Date(Date.now() + 864e5); manana.setHours(21, 0, 0, 0);
  const specs = (sel) => Object.entries(CLASES).map(([k, c]) => `<optgroup label="${c.nombre}">${Object.entries(c.specs).map(([s, n]) => `<option value="${k}:${s}" ${sel === k + ':' + s ? 'selected' : ''}>${n}, ${c.nombre}</option>`).join('')}</optgroup>`).join('');
  const una = (s) => {
    const l = ap.filter(a => a.salida === s.id), mio = l.find(a => a.autor === yo), van = l.filter(a => a.estado !== 'no'), clave = Object.keys(NOMBRE_BANDA).find(k => NOMBRE_BANDA[k] === s.banda) || '', paso = Date.parse(s.fecha) < Date.now() - 3 * 36e5;
    const grupo = (r, n) => { const q = van.filter(a => rolDe(a) === r); return q.length ? `<div><h4>${icono(r)} ${n} <b>${q.length}</b></h4>${q.map(a => `<span class="ap ${a.estado}" title="${ESTADO[a.estado]}">${iconoUnidad(a.clase + ':' + a.spec)}<span style="color:${colorClase(a.clase)}">${esc(a.personaje)}</span>${a.estado === 'duda' ? '<small>tal vez</small>' : ''}</span>`).join('')}</div>` : ''; };
    return `<article class="panel salida"><div class="fondos">${clave ? fondoBanda([clave]) : ''}</div><header><time datetime="${esc(s.fecha)}">${hora(s.fecha)}</time><div><h3>${esc(s.banda)} ${s.tam} ${esc(s.dificultad)}</h3><span>${enlaceGuild(s.guild, s.reino)} <span class="vacio">${esc(s.reino)}</span></span></div><strong>${van.filter(a => a.estado === 'voy').length}<small>/${s.tam}</small></strong></header>
      ${s.nota ? `<p>${esc(s.nota)}</p>` : ''}<div class="apuntados">${grupo('tanque', 'Tanques')}${grupo('sanador', 'Sanadores')}${grupo('dps', 'Daño')}${van.length ? '' : '<p class="vacio">Nadie apuntado todavía.</p>'}</div>
      ${miembro && !paso ? `<form class="apuntar" data-s="${esc(s.id)}"><input aria-label="Tu personaje" placeholder="Tu personaje" maxlength="24" required value="${mio ? esc(mio.personaje) : g('pj')}"><select class="sel" aria-label="Especialización">${specs(mio ? mio.clase + ':' + mio.spec : localStorage.getItem('wg-spec'))}</select>
        <span class="juntas">${Object.entries(ESTADO).map(([k, n]) => `<button class="btn peq ${mio && mio.estado === k ? 'prim' : ''}" value="${k}">${n}</button>`).join('')}${mio ? '<button class="btn peq" type="button" data-salir>Quitarme</button>' : ''}</span></form>` : ''}
      ${s.autor === yo || moderador ? `<p class="der"><button class="btn peq" data-borrar="${esc(s.id)}">Cancelar esta banda</button></p>` : ''}</article>`;
  };
  app.innerHTML = `<div class="titulo-pag"><h1>Calendario de bandas</h1></div>${pestanasGente('calendario')}
  ${[...dias].map(([d, l]) => `<section class="seccion"><div class="tit"><h2>${d}</h2></div><div class="salidas">${l.map(una).join('')}</div></section>`).join('') || '<div class="panel"><p class="vacio">No hay bandas anunciadas. Pon la próxima de tu guild.</p></div>'}
  ${miembro ? `<form class="panel" id="s-form"><h2>Anuncia una banda</h2><div class="campos"><div class="campo"><label for="s-guild">Guild</label><input id="s-guild" required minlength="2" maxlength="60" value="${g('guild')}"></div><div class="campo"><label for="s-reino">Reino</label><input id="s-reino" required maxlength="60" value="${g('reino') || esc(ctx.config.reinoPorDefecto || '')}"></div>
    <div class="campo"><label for="s-banda">Banda</label><select id="s-banda">${[...BANDAS[3]].reverse().map(k => `<option ${k === 'icc' ? 'selected' : ''}>${esc(NOMBRE_BANDA[k])}</option>`).join('')}</select></div><div class="campo"><label for="s-tam">Tamaño</label><select id="s-tam"><option>25</option><option>10</option></select></div>
    <div class="campo"><label for="s-dif">Dificultad</label><select id="s-dif"><option>Normal</option><option>Heroico</option></select></div><div class="campo"><label for="s-fecha">Día y hora (la tuya)</label><input id="s-fecha" type="datetime-local" required value="${local(manana)}"></div>
    <div class="campo"><label for="s-rep">Repetir</label><select id="s-rep"><option value="1">Solo ese día</option><option value="4">Cada semana, 4 semanas</option></select></div></div>
    <div class="campo"><label for="s-nota">Nota (opcional)</label><input id="s-nota" maxlength="300" placeholder="GearScore mínimo, reservas, punto de encuentro"></div><p><button class="btn prim">Anunciar</button> <span class="vacio">Cada uno la ve en su hora.</span></p></form>`
    : `<div class="panel"><p>Para anunciar una banda o apuntarte tienes que ser miembro de ${esc(ctx.config.comunidad || 'la comunidad')}. ${usuario ? '' : '<button class="btn prim peq" id="s-entrar">Entrar con Discord</button>'}</p></div>`}`;
  const hacer = async (f, bien) => { try { await f(); avisar(bien, 'ok'); await render(app, _p, ctx); } catch (e) { avisar('No se pudo: ' + (e.message || e), 'error'); } };
  if ($('#s-entrar')) $('#s-entrar').onclick = () => ctx.pedirEntrada();
  $$('[data-borrar]').forEach(b => { b.onclick = () => confirm('¿Cancelar esta banda? Se borran también los apuntados.') && hacer(() => ctx.db.borrarSalida(b.dataset.borrar), 'Banda cancelada'); });
  $$('.apuntar').forEach(f => {
    f.onsubmit = (e) => { e.preventDefault(); const personaje = f.querySelector('input').value.trim(), v = f.querySelector('select').value, [clase, spec] = v.split(':'), estado = (e.submitter && e.submitter.value) || 'voy'; localStorage.setItem('wg-pj', personaje); localStorage.setItem('wg-spec', v); hacer(() => ctx.db.apuntarse(f.dataset.s, { personaje, clase, spec, estado }), estado === 'no' ? 'Apuntado que no puedes' : 'Apuntado'); };
    const q = f.querySelector('[data-salir]'); if (q) q.onclick = () => hacer(() => ctx.db.desapuntarse(f.dataset.s), 'Ya no estás apuntado');
  });
  if ($('#s-form')) $('#s-form').onsubmit = (e) => {
    e.preventDefault(); const t = new Date($('#s-fecha').value).getTime(); if (!(t > Date.now())) return avisar('Esa hora ya pasó.', 'error');
    const x = { guild: $('#s-guild').value.trim(), reino: $('#s-reino').value.trim(), banda: $('#s-banda').value, tam: +$('#s-tam').value, dificultad: $('#s-dif').value, nota: $('#s-nota').value.trim() };
    hacer(async () => { for (let i = 0; i < +$('#s-rep').value; i++) { const d = new Date(t); d.setDate(d.getDate() + 7 * i); await ctx.db.guardarSalida({ ...x, fecha: d.toISOString() }); } }, 'Banda anunciada');
  };
}
