// WargamesLogs - utilidades de la interfaz.
import { casilla, COLUMNAS } from './nucleo/iconos335.js';
import { CASILLA_JEFE, COLUMNAS_JEFES, CON_FONDO } from './nucleo/arteJefes.js';
import { CASILLA_U, COLUMNAS_U } from './nucleo/arteUnidades.js';
import { CLASES, colorClase, nombreSpec } from './nucleo/clases.js';
import { nombreRaza, razaValida } from './nucleo/razas.js';

export const $ = (sel, raiz = document) => raiz.querySelector(sel);
export const $$ = (sel, raiz = document) => [...raiz.querySelectorAll(sel)];

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
export function num(n, dec = 0) {
  if (n == null || !Number.isFinite(n)) return '-';
  return n.toLocaleString('es-PE', { maximumFractionDigits: dec, minimumFractionDigits: dec });
}
export function corto(n) {
  if (n == null || !Number.isFinite(n)) return '-';
  const a = Math.abs(n);
  if (a >= 1e9) return (n / 1e9).toFixed(2) + ' mil M';
  if (a >= 1e6) return (n / 1e6).toFixed(2) + ' M';
  if (a >= 1e4) return (n / 1e3).toFixed(1) + ' k';
  return num(n);
}
export function tiempo(ms) {
  if (ms == null) return '-';
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
export function fecha(ms, conHora = true) {
  if (!ms) return '-';
  const d = new Date(ms);
  const f = d.toLocaleDateString('es-PE', { timeZone: 'UTC', day: '2-digit', month: 'short', year: 'numeric' });
  if (!conHora) return f;
  return f + ' ' + d.toLocaleTimeString('es-PE', { timeZone: 'UTC', hour: '2-digit', minute: '2-digit' });
}
export function pct(x, dec = 0) { return x == null ? '-' : (x * 100).toFixed(dec) + '%'; }

export function nombreJugador(f, enlace = true, reino = '') {
  const color = colorClase(f.clase);
  const n = esc(f.nombre || f.personaje);
  const r = reino || f.reino || '';
  return `<span class="cj">${avatar(f)}${!enlace || !r ? `<span class="jug" style="color:${color}">${n}</span>` : `<a class="jug" style="color:${color}" href="#/personaje/${encodeURIComponent(r)}/${encodeURIComponent(f.nombre || f.personaje)}">${n}</a>`}</span>`;
}
// dibujo de una clase («MAGE»), especialización («MAGE:fire»), raza («orc-f») o función («tanque»), de la hoja img/unidades.webp. El tamaño lo pone el estilo.
const FILAS_U = Math.ceil(Object.keys(CASILLA_U).length / COLUMNAS_U);
export function iconoUnidad(clave, titulo = '', clase = '', estilo = '') {
  const c = CASILLA_U[clave];
  return c == null ? '' : `<i class="iu ${clase}" style="background-position:${(c % COLUMNAS_U / (COLUMNAS_U - 1) * 100).toFixed(3)}% ${(Math.floor(c / COLUMNAS_U) / (FILAS_U - 1) * 100).toFixed(3)}%;${estilo}"${titulo ? ` role="img" aria-label="${esc(titulo)}" title="${esc(titulo)}"` : ' aria-hidden="true"'}></i>`;
}
export const iconoClase = (clase, x = '') => iconoUnidad(clase, CLASES[clase] ? CLASES[clase].nombre : '', x);
export function iconoRaza(raza, x = '') { return razaValida(raza) ? iconoUnidad(raza.includes('-') ? raza : raza + '-m', nombreRaza(raza), x) : ''; }
// la cara del personaje: su raza con el icono de la clase en la esquina; si no se sabe la raza, el icono de la clase
export function avatar(f, x = '') {
  const c = CLASES[f.clase], r = iconoRaza(f.raza), k = iconoClase(f.clase);
  return r || k ? `<span class="av ${r && k ? 'dos' : ''} ${x}" style="--cl:${c ? c.color : '#46525e'}">${r}${k}</span>` : `<span class="av nadie ${x}">?</span>`;
}
export function etiquetaSpec(f) {
  const c = CLASES[f.clase];
  if (!c) return '<span class="spec">?</span>';
  return `<span class="spec" title="${esc(c.nombre)}">${iconoUnidad(f.clase + ':' + f.spec)}${esc(nombreSpec(f.clase, f.spec))}</span>`;
}
export const NOMBRE_ROL = { tanque: 'Tanque', sanador: 'Sanador', dps: 'Daño' };
export function icono(rol) {
  return iconoUnidad(rol, NOMBRE_ROL[rol] || '', 'rol');
}
// dibujo del hechizo, de la hoja img/iconos.webp
export function iconoHechizo(id, lado = 22) {
  const c = casilla(id);
  return `<i class="ih" style="width:${lado}px;height:${lado}px;background-size:${COLUMNAS * lado}px auto;background-position:-${c % COLUMNAS * lado}px -${Math.floor(c / COLUMNAS) * lado}px"></i>`;
}
// cara del jefe (img/jefes.webp) o su inicial si no hay dibujo
export function iconoJefe(clave, nombre, lado = 44) {
  const c = CASILLA_JEFE[clave];
  if (c == null) return `<i class="ij letra" style="width:${lado}px;height:${lado}px;font-size:${Math.round(lado * .5)}px">${esc((nombre || '?')[0])}</i>`;
  return `<i class="ij" style="width:${lado}px;height:${lado}px;background-size:${COLUMNAS_JEFES * lado}px auto;background-position:-${c % COLUMNAS_JEFES * lado}px -${Math.floor(c / COLUMNAS_JEFES) * lado}px"></i>`;
}
export const fondoBanda = (claves) => claves.filter(c => CON_FONDO.has(c)).map(c => `<i style="background-image:url(img/bandas/${c}.webp)"></i>`).join('');
export const enlaceGuild = (g, r) => g ? `<a href="#/guild/${encodeURIComponent(r || '')}/${encodeURIComponent(g)}">${esc(g)}</a>` : '<span class="vacio">Sin guild</span>';
// cuánto hace: «hace 3 h»
export function hace(ms) { const s = Math.max(0, (Date.now() - ms) / 1000); return s < 3600 ? `hace ${Math.max(1, Math.round(s / 60))} min` : s < 86400 ? `hace ${Math.round(s / 3600)} h` : `hace ${Math.round(s / 86400)} d`; }
export function html(raiz, contenido) { raiz.innerHTML = contenido; return raiz; }

export function avisar(texto, tipo = 'info') {
  const d = document.createElement('div');
  d.className = 'aviso ' + tipo;
  d.textContent = texto;
  document.body.appendChild(d);
  setTimeout(() => d.classList.add('ver'), 10);
  setTimeout(() => { d.classList.remove('ver'); setTimeout(() => d.remove(), 400); }, 4200);
}

export function param(nombre) {
  const q = location.hash.split('?')[1] || '';
  return new URLSearchParams(q).get(nombre);
}

// Lector de tablas Lua (para el archivo SavedVariables del addon WargamesLogs)
export function leerLua(texto) {
  let i = 0;
  const n = texto.length;
  const esp = () => {
    for (;;) {
      while (i < n && /\s/.test(texto[i])) i++;
      if (texto.startsWith('--', i)) { const f = texto.indexOf('\n', i); i = f < 0 ? n : f + 1; continue; }
      break;
    }
  };
  const cadena = () => {
    const q = texto[i++]; let s = '';
    while (i < n && texto[i] !== q) {
      if (texto[i] === '\\') { i++; const c = texto[i++]; s += c === 'n' ? '\n' : c === 't' ? '\t' : c; }
      else s += texto[i++];
    }
    i++; return s;
  };
  const valor = () => {
    esp();
    const c = texto[i];
    if (c === '{') return tabla();
    if (c === '"' || c === "'") return cadena();
    if (texto.startsWith('true', i)) { i += 4; return true; }
    if (texto.startsWith('false', i)) { i += 5; return false; }
    if (texto.startsWith('nil', i)) { i += 3; return null; }
    const m = /^-?(0x[0-9a-fA-F]+|\d+(\.\d+)?([eE][-+]?\d+)?)/.exec(texto.slice(i, i + 40));
    if (m) { i += m[0].length; return Number(m[0]); }
    throw new Error('Lua: valor inesperado en ' + i);
  };
  const tabla = () => {
    i++; const obj = {}; const arr = []; let esArr = true;
    for (;;) {
      esp();
      if (texto[i] === '}') { i++; break; }
      let clave = null;
      if (texto[i] === '[') {
        i++; clave = valor(); esp(); i++; esp(); i++; // ] =
      } else {
        const m = /^[A-Za-z_][A-Za-z0-9_]*\s*=/.exec(texto.slice(i, i + 80));
        if (m) { clave = m[0].replace(/\s*=$/, ''); i += m[0].length; }
      }
      const v = valor();
      if (clave === null) arr.push(v);
      else { esArr = false; obj[clave] = v; }
      esp();
      if (texto[i] === ',' || texto[i] === ';') i++;
    }
    if (esArr && arr.length) return arr;
    arr.forEach((v, k) => { obj[k + 1] = v; });
    return obj;
  };
  const res = {};
  while (i < n) {
    esp();
    const m = /^[A-Za-z_][A-Za-z0-9_]*\s*=/.exec(texto.slice(i, i + 80));
    if (!m) break;
    i += m[0].length;
    res[m[0].replace(/\s*=$/, '')] = valor();
  }
  return res;
}
