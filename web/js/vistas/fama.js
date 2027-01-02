// Lo mejor de la semana (en la portada) y el salón de la fama, mes a mes
import { esc, num, tiempo, param, avatar, etiquetaSpec, enlaceGuild, iconoJefe, NOMBRE_ROL } from '../util.js';
import { mesDe } from '../nucleo/addons.js';
import { nombreJefe } from '../nucleo/jefes.js';
import { colorClase } from '../nucleo/clases.js';
import { escudo } from './mapa.js';
const ROLES = ['dps', 'sanador', 'tanque'], dia = (d, mas = 0) => new Date(Date.parse(d) + mas * 864e5).toLocaleDateString('es-PE', { timeZone: 'UTC', day: 'numeric', month: 'long' });
export const nombrePeriodo = (x, tipo) => tipo === 'month' ? mesDe(+x.desde.slice(0, 4) * 12 + +x.desde.slice(5, 7) - 1) : `Del ${dia(x.desde)} al ${dia(x.desde, 6)}`;
export function campeones(x) {
  const r = x.record, g = x.guild;
  return `<div class="campeones">${ROLES.map(k => { const j = x.jugadores[k], t = `Mejor ${k === 'dps' ? 'daño' : NOMBRE_ROL[k].toLowerCase()}`;
    return j ? `<article class="campeon">${avatar(j, 'grande')}<div><small class="rot">${t}</small><b><a style="color:${colorClase(j.clase)}" href="#/personaje/${encodeURIComponent(j.reino || '')}/${encodeURIComponent(j.personaje)}">${esc(j.personaje)}</a></b><span>${etiquetaSpec(j)}</span><span class="vacio">Nota ${num(j.nota, 1)} en ${j.n} jefes</span></div></article>` : `<article class="campeon libre"><div><small class="rot">${t}</small><b>Vacante</b><span class="vacio">Hacen falta 4 jefes muertos.</span></div></article>`; }).join('')}
    <article class="campeon ${g ? '' : 'libre'}">${g ? escudo(g.guild, '') : ''}<div><small class="rot">Guild</small><b>${g ? enlaceGuild(g.guild, g.reino) : 'Vacante'}</b><span class="vacio">${g ? `${num(g.n)} ${g.n === 1 ? 'jefe muerto' : 'jefes muertos'}` : 'Pon el nombre de tu guild al subir.'}</span></div></article>
    <article class="campeon ${r ? '' : 'libre'}">${r ? iconoJefe(r.clave, r.encuentro, 52) : ''}<div><small class="rot">Récord</small><b>${r ? `<a href="#/informe/${encodeURIComponent(r.informe_id)}/${r.pelea_id}">${esc(nombreJefe(r.clave, r.encuentro))} en ${tiempo(r.duracion)}</a>` : 'Sin batir'}</b><span class="vacio">${r ? `${r.tam} ${esc(r.dificultad)}, antes ${tiempo(r.antes)}` : 'Nadie mejoró una marca.'}</span></div></article></div>`;
}
export async function render(app, _p, ctx) {
  const tipo = param('v') === 'semanas' ? 'week' : 'month', aqui = location.hash, l = await ctx.db.periodos({ tipo, exp: 3, limite: 12 });
  if (location.hash !== aqui) return;
  app.innerHTML = `<div class="titulo-pag"><h1>Salón de la fama</h1></div><nav class="pestanas"><a href="#/fama" class="${tipo === 'month' ? 'activo' : ''}">Por mes</a><a href="#/fama?v=semanas" class="${tipo === 'week' ? 'activo' : ''}">Por semana</a></nav>
  ${l.map(x => `<section class="seccion"><div class="tit"><h2>${nombrePeriodo(x, tipo)}</h2><span class="vacio">${num(x.jefes)} jefes muertos en ${num(x.noches)} ${x.noches === 1 ? 'noche' : 'noches'}</span></div>${campeones(x)}</section>`).join('') || '<div class="panel"><p class="vacio">Aún no hay campeones. <a href="#/subir">Sube tu noche</a> y estrena el salón.</p></div>'}
  <p class="pista">Gana quien tenga la mejor Nota WG media, con al menos 4 jefes muertos. El récord es la marca que más mejoró a la anterior.</p>`;
}
