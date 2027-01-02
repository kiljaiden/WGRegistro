// Partes de la ficha de personaje: logros y equipo
import { esc, num, hace, fecha, icono, iconoJefe } from '../util.js';
import { NIVEL } from '../nucleo/logros.js';
import { RANURAS, ORDEN, CALIDAD, carencias } from '../nucleo/equipo.js';
const LETRA = { jefes: 'J', intacto: 'I', constante: 'C', brillante: 'B', silencio: 'S', primero: '1' };
export function panelLogros(l) {
  if (!l.length) return '';
  const n = (k) => l.filter(x => x.nivel === k).length;
  return `<div class="panel"><div class="cab"><h3>Logros</h3><span class="vacio">${[3, 2, 1].filter(n).map(k => `${n(k)} de ${NIVEL[k].toLowerCase()}`).join(' · ')}</span></div><ul class="logros">${l.map(x => `<li class="n${x.nivel}" title="${NIVEL[x.nivel]}"><span class="medalla">${x.clave ? iconoJefe(x.clave, x.nombre, 38) : `<i>${x.id.startsWith('todo-') ? '★' : LETRA[x.id] || '★'}</i>`}</span>
    <div><b>${esc(x.nombre)}</b><span>${esc(x.como)}</span><small>${x.avance ? `${num(x.avance[0])} de ${num(x.avance[1])} para el siguiente` : fecha(Date.parse(x.fecha), false)}</small></div></li>`).join('')}</ul></div>`;
}
export function panelEquipo(e) {
  if (!e || !e.piezas || !e.piezas.length) return '';
  const de = new Map(e.piezas.map(z => [z.r, z])), c = carencias(e.piezas), pieza = (r) => { const z = de.get(r); if (!z) return ''; const pide = c.encantos.includes(r);
    return `<li style="--c:${CALIDAD[z.c] || '#fff'}"><small>${RANURAS[r]}</small><b>${esc(z.n)}</b><span>${z.v || ''}</span><em>${z.h ? `<i class="${z.g >= z.h ? 'bien' : 'malo'}">${Math.min(z.g, z.h)}/${z.h} gemas</i>` : ''}${z.e ? '<i class="bien">encantado</i>' : pide ? '<i class="malo">sin encantar</i>' : ''}</em></li>`; };
  const falta = [c.gemas ? `${c.gemas} ${c.gemas === 1 ? 'hueco sin gema' : 'huecos sin gema'}` : '', c.encantos.length ? `${c.encantos.length} ${c.encantos.length === 1 ? 'pieza sin encantar' : 'piezas sin encantar'}` : ''].filter(Boolean);
  return `<div class="panel"><div class="cab"><h3>Equipo</h3><span class="vacio">visto ${hace(Date.parse(e.hora))}</span></div><p>${e.nivel ? `Nivel de objeto <b>${num(e.nivel)}</b>. ` : ''}${falta.length ? `<span class="malo">Le falta: ${falta.join(' y ')}.</span>` : '<span class="bien">Todo con gemas y encantado.</span>'}</p><ul class="equipo">${ORDEN.map(pieza).join('')}</ul></div>`;
}
