// La barra de avance de las guilds y el mapa de la banda por alas, con las primeras guilds de cada jefe
import { esc, num, fecha, tiempo, enlaceGuild, iconoJefe, fondoBanda } from '../util.js';
import { tablaCarrera } from '../nucleo/estadisticas.js';
import { NOMBRE_BANDA, jefesDe } from '../nucleo/jefes.js';

// banda -> tramos en orden; en cada tramo, las alas que se pueden hacer a la vez: [nombre, jefes]
const ALAS = {
  icc: [[['La Ciudadela Inferior', 'marrowgar deathwhisper gunship saurfang']], [['Los Talleres de la Peste', 'festergut rotface putricide'], ['La Sala Carmesí', 'council lanathel'], ['Las Cámaras de Alaescarcha', 'valithria sindragosa']], [['El Trono Helado', 'lichking']]],
  rs: [[['Los guardianes', 'baltharus saviana']], [['El general', 'zarithrian']], [['El Crepúsculo', 'halion']]],
  toc: [[['El coliseo', 'beasts jaraxxus champions twins']], [['Las profundidades', 'anubarak']]],
  uld: [[['El Asedio', 'leviathan ignis razorscale xt002']], [['La Antecámara', 'assembly kologarn auriaya']], [['Los Guardianes', 'hodir thorim freya mimiron']], [['El Descenso a la Locura', 'vezax yogg'], ['El Planetario Celestial', 'algalon']]],
  naxx: [[['El Arrabal Arácnido', 'anub faerlina maexxna'], ['El Arrabal de la Peste', 'noth heigan loatheb'], ['El Arrabal Militar', 'razuvious gothik horsemen'], ['El Arrabal de los Ensamblajes', 'patchwerk grobbulus gluth thaddius']], [['La Guarida de Escarchavermis', 'sapphiron kelthuzad']]],
  voa: [[['La Cámara', 'archavon emalon koralon toravon']]], ony: [[['La guarida', 'onyxia']]], os: [[['El sagrario', 'sartharion']]], eoe: [[['El Ojo', 'malygos']]],
  swp: [[['Las puertas', 'kalecgos brutallus felmyst']], [['El santuario', 'twins muru']], [['La Fuente del Sol', 'kiljaeden']]],
  ds: [[['El Templo del Reposo del Dragón', 'morchok zonozz yorsahj hagara']], [['La caída de Alamuerte', 'ultraxion blackhorn madness']]],
  soo: [[['El Valle de la Flor Eterna', 'immerseus protectors norushen pride']], [['Las puertas de Orgrimmar', 'galakras juggernaut shamans nazgrim']], [['Los bajos fondos', 'malkorok thok']], [['La caída', 'blackfuse garrosh']]],
};
const llegada = (a, b) => a.primera.fecha < b.primera.fecha ? -1 : 1;
const ver = (x) => `#/informe/${encodeURIComponent(x.informe_id)}/${x.pelea_id}`;
// quién mató primero a cada jefe, en orden
const primeras = (filas, clave) => filas.filter(x => x.clave === clave && x.guild).sort(llegada);

// escudo propio de la guild: sus iniciales, siempre del mismo color
export function escudo(g, rotulo = 'Primera guild: ') {
  let h = 0; for (const c of g.toLowerCase()) h = (h * 31 + c.codePointAt(0)) % 360;
  const i = g.split(/\s+/).filter(Boolean), ini = (i.length > 1 ? [...i[0]][0] + [...i[1]][0] : [...g].slice(0, 2).join('')).toUpperCase();
  return `<span class="escudo" style="--t:${h}" title="${rotulo}${esc(g)}">${esc(ini)}</span>`;
}

export function avance(exp, clave, filas, enlaces) {
  const banda = NOMBRE_BANDA[clave], f = filas.filter(x => x.banda === banda), jefes = jefesDe(exp, [banda], f), t = tablaCarrera(f), n = jefes.length, max = t.length ? t[0].jefes.size : 0;
  if (!n) return '';
  return `<section class="panel avance-g"><div class="cab"><h2>${esc(banda)}</h2>${enlaces}<b class="tope">${max}/${n}</b></div>
  <div class="desplaza"><ol style="--n:${n};--v:${(100 * max / n).toFixed(2)}%">${jefes.map((j, i) => {
    const p = primeras(f, j.clave)[0], aqui = t.filter(g => g.jefes.size === i + 1);
    return `<li class="${p ? '' : 'sin'} ${i < max ? 'hecho' : ''}"><div class="alto">${p ? escudo(p.guild) : ''}</div><a href="${p ? ver(p.primera) : '#/carrera?exp=' + exp}" title="${esc(j.nombre)}${p ? ': ' + esc(p.guild) + ', ' + fecha(Date.parse(p.primera.fecha), false) : ', aún sin matar'}">${iconoJefe(j.clave, j.nombre, 54)}</a><small class="paso">${i + 1}/${n}</small><i class="hito"></i><div class="quien">${aqui.slice(0, 3).map(g => enlaceGuild(g.guild, g.reino)).join('')}${aqui.length > 3 ? `<small>y ${aqui.length - 3} más</small>` : ''}</div></li>`;
  }).join('')}</ol></div></section>`;
}

export function mapa(exp, clave, filas) {
  const banda = NOMBRE_BANDA[clave], f = filas.filter(x => x.banda === banda), jefes = jefesDe(exp, [banda], f);
  if (!jefes.length) return '';
  const tramos = (ALAS[clave] || []).map(t => t.map(([nombre, l]) => [nombre, l.split(' ').map(x => jefes.find(j => j.clave === clave + '-' + x)).filter(Boolean)]));
  const puestos = new Set(tramos.flat().flatMap(a => a[1].map(j => j.clave))), resto = jefes.filter(j => !puestos.has(j.clave));
  if (resto.length) tramos.push([[tramos.length ? 'Otros jefes' : 'Jefes', resto]]);
  const jefe = (j) => {
    const l = primeras(f, j.clave), total = f.filter(x => x.clave === j.clave).reduce((a, x) => a + x.n, 0);
    return `<div class="mj ${total ? '' : 'sin'}">${iconoJefe(j.clave, j.nombre, 56)}<b>${esc(j.nombre)}</b><small><em>${num(total)}</em> ${total === 1 ? 'muerte' : 'muertes'}</small>
      <ol>${l.slice(0, 5).map(x => `<li>${enlaceGuild(x.guild, x.reino)}<a class="cu" href="${ver(x.primera)}" title="${fecha(Date.parse(x.primera.fecha))}, duró ${tiempo(x.primera.duracion)}" aria-label="Ver la pelea">›</a></li>`).join('') || '<li class="nadie">sin dueño</li>'}</ol></div>`;
  };
  return `<section class="mapa"><h2>${esc(banda)}</h2><div class="lienzo"><div class="fondos">${fondoBanda([clave])}</div>
    ${tramos.map((t, i) => `${i ? `<i class="union ${tramos[i - 1].length > 1 ? 'cierra' : ''} ${t.length > 1 ? 'abre' : ''}"></i>` : ''}<div class="tramo">${t.map(([nombre, l]) => `<article class="ala"><h3>${esc(nombre)}</h3><div style="--c:${l.length > 3 || (tramos.length > 3 && l.length > 2) ? 2 : l.length}">${l.map(jefe).join('')}</div></article>`).join('')}</div>`).join('')}</div></section>`;
}
