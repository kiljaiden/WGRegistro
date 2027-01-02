// Reclutamiento: cada miembro puede tener un anuncio de su guild
import { $, $$, esc, hace, param, avisar, enlaceGuild, iconoUnidad, iconoClase } from '../util.js';
import { pestanasGente } from './calendario.js';
import { CLASES, colorClase, nombreSpec } from '../nucleo/clases.js';

export const nombreBusca = (b) => { const [c, s] = b.split(':'); return CLASES[c] ? `<span class="chip con-i" style="color:${colorClase(c)}">${iconoUnidad(s ? b : c)}${esc(s ? nombreSpec(c, s) + ' · ' : '')}${esc(CLASES[c].nombre)}</span>` : ''; };
export const contacto = (t) => /^https:\/\/(discord\.gg|discord\.com\/invite)\/[\w-]+$/.test(t) ? `<a class="btn peq" href="${esc(t)}" target="_blank" rel="noopener">Discord de la guild</a>` : `<span>${esc(t)}</span>`;
export async function render(app, _p, ctx) {
  const [todos, { usuario, miembro, moderador }] = await Promise.all([ctx.db.anuncios(), ctx.db.sesion()]), clase = CLASES[param('clase')] ? param('clase') : '', yo = usuario && usuario.id;
  const mio = todos.find(a => a.autor === yo), vigentes = todos.filter(a => Date.now() - Date.parse(a.actualizado) < 30 * 864e5 || a === mio), l = vigentes.filter(a => !clase || !a.busca.length || a.busca.some(b => b.split(':')[0] === clase)), v = mio || { guild: localStorage.getItem('wg-guild') || '', reino: localStorage.getItem('wg-reino') || ctx.config.reinoPorDefecto || '', objetivo: 'ICC 25 heroico', dias: '', texto: '', contacto: '', busca: [] };
  const campo = (id, t, max, pista = '') => `<div class="campo"><label for="a-${id}">${t}</label><input id="a-${id}" maxlength="${max}" required value="${esc(v[id])}" placeholder="${pista}"></div>`;
  app.innerHTML = `<div class="titulo-pag"><h1>Guilds que buscan gente</h1><select id="a-clase" class="sel sig" aria-label="Mi clase" style="width:auto"><option value="">Cualquier clase</option>${Object.entries(CLASES).map(([k, c]) => `<option value="${k}" ${k === clase ? 'selected' : ''}>${c.nombre}</option>`).join('')}</select></div>
  ${pestanasGente('anuncios')}
  <section class="anuncios">${l.map(a => `<article class="panel anuncio"><div class="cab"><h2>${enlaceGuild(a.guild, a.reino)}</h2><span class="vacio">${esc(a.reino)} · ${hace(Date.parse(a.actualizado))}</span></div>
    <p><b>${esc(a.objetivo)}</b> · ${esc(a.dias)}</p><p>${esc(a.texto)}</p><p>${a.busca.length ? a.busca.map(nombreBusca).join(' ') : '<span class="chip">Todas las clases</span>'}</p>
    <p class="juntas">${contacto(a.contacto)}${a.autor === yo || moderador ? `<button class="btn peq" data-borrar="${esc(a.autor)}">Quitar anuncio</button>` : ''}</p></article>`).join('') || '<div class="panel"><p class="vacio">No hay anuncios con esa clase.</p></div>'}</section>
  ${miembro ? `<form class="panel" id="a-form"><h2>${mio ? 'Tu anuncio' : 'Publica el de tu guild'}</h2><div class="campos">${campo('guild', 'Guild', 60)}${campo('reino', 'Reino', 60)}${campo('objetivo', 'Qué banda hacéis', 80)}${campo('dias', 'Días y hora', 80, 'Martes y jueves, 9 p. m. (Perú)')}${campo('contacto', 'Contacto', 120, 'Enlace de Discord o personaje')}</div>
    <div class="campo"><label for="a-texto">Cuenta cómo sois</label><textarea id="a-texto" maxlength="600" rows="3" required>${esc(v.texto)}</textarea></div>
    <fieldset class="busca"><legend>A quién buscáis (sin marcar nada, a todos)</legend>${Object.entries(CLASES).map(([k, c]) => `<div><b class="cj" style="color:${c.color}">${iconoClase(k)}${c.nombre}</b>${Object.entries(c.specs).map(([s, n]) => `<label><input type="checkbox" value="${k}:${s}" ${v.busca.includes(k + ':' + s) ? 'checked' : ''}> ${iconoUnidad(k + ':' + s)} ${n}</label>`).join('')}</div>`).join('')}</fieldset>
    <p><button class="btn prim">${mio ? 'Guardar cambios' : 'Publicar anuncio'}</button> <span class="vacio">El anuncio se ve durante 30 días; al guardarlo se renueva.</span></p></form>` : `<div class="panel"><p>Para publicar un anuncio tienes que ser miembro de ${esc(ctx.config.comunidad || 'la comunidad')}. ${usuario ? '' : '<button class="btn prim peq" id="a-entrar">Entrar con Discord</button>'}</p></div>`}`;
  $('#a-clase').onchange = (e) => { location.hash = '#/reclutamiento' + (e.target.value ? '?clase=' + e.target.value : ''); };
  if ($('#a-entrar')) $('#a-entrar').onclick = () => ctx.pedirEntrada();
  $$('[data-borrar]').forEach(b => b.onclick = async () => { if (!confirm('¿Quitar este anuncio?')) return; try { await ctx.db.borrarAnuncio(b.dataset.borrar); avisar('Anuncio quitado', 'ok'); render(app, _p, ctx); } catch (e) { avisar('No se pudo quitar: ' + (e.message || e), 'error'); } });
  if ($('#a-form')) $('#a-form').onsubmit = async (e) => {
    e.preventDefault(); const d = Object.fromEntries(['guild', 'reino', 'objetivo', 'dias', 'texto', 'contacto'].map(k => [k, $('#a-' + k).value.trim()]));
    d.busca = $$('#a-form .busca input').filter(x => x.checked).map(x => x.value);
    try { await ctx.db.guardarAnuncio(d); avisar('Anuncio publicado', 'ok'); render(app, _p, ctx); } catch (x) { avisar('No se pudo publicar: ' + (x.message || x), 'error'); }
  };
}
