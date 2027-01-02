// WargamesLogs - gráficas propias en SVG (sin librerías).
import { esc, corto, tiempo } from './util.js';

const NS = 'http://www.w3.org/2000/svg';

function escalaBonita(max) {
  if (max <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(max)));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= max) return m * p;
  return 10 * p;
}

// series: [{ nombre, color, puntos: [[x, y], ...], grueso?, discontinua? }]
// opc: { alto, formatoX(x), formatoY(y), marcas: [{x, texto, color}], area: bool, yMax, titulo }
export function grafLineas(cont, series, opc = {}) {
  const ancho = Math.max(320, cont.clientWidth || 800);
  const alto = opc.alto || 260;
  const m = { i: 56, d: 14, s: 14, b: 30 };
  const fx = opc.formatoX || ((x) => tiempo(x * 1000));
  const fy = opc.formatoY || corto;
  let xMin = Infinity, xMax = -Infinity, yMax = opc.yMax || 0;
  for (const s of series) for (const [x, y] of s.puntos) {
    if (x < xMin) xMin = x; if (x > xMax) xMax = x;
    if (!opc.yMax && y > yMax) yMax = y;
  }
  if (!Number.isFinite(xMin)) { cont.innerHTML = '<p class="vacio">Sin datos para la gráfica.</p>'; return; }
  if (xMax === xMin) xMax = xMin + 1;
  const yTope = opc.yMax || escalaBonita(yMax * 1.05);
  const X = (x) => m.i + (x - xMin) / (xMax - xMin) * (ancho - m.i - m.d);
  const Y = (y) => alto - m.b - (y / yTope) * (alto - m.s - m.b);
  let svg = `<svg xmlns="${NS}" class="graf" viewBox="0 0 ${ancho} ${alto}" width="100%" height="${alto}" role="img" aria-label="${esc(opc.titulo || 'Gráfica')}">`;
  // rejilla
  for (let k = 0; k <= 4; k++) {
    const v = yTope * k / 4, y = Y(v);
    svg += `<line x1="${m.i}" x2="${ancho - m.d}" y1="${y}" y2="${y}" class="rej"/><text x="${m.i - 6}" y="${y + 4}" class="eje" text-anchor="end">${esc(fy(v))}</text>`;
  }
  const pasos = Math.min(8, Math.max(2, Math.floor((ancho - 80) / 90)));
  let previo = null; // con pocos puntos (intentos) no se repite el mismo rótulo
  for (let k = 0; k <= pasos; k++) {
    const v = xMin + (xMax - xMin) * k / pasos;
    if (fx(v) === previo) continue;
    previo = fx(v);
    svg += `<text x="${X(v)}" y="${alto - 10}" class="eje" text-anchor="middle">${esc(fx(v))}</text>`;
  }
  for (const mk of opc.marcas || []) {
    const x = X(mk.x);
    svg += `<line x1="${x}" x2="${x}" y1="${m.s}" y2="${alto - m.b}" class="marca" stroke="${mk.color || '#e0533d'}"/><text x="${x + 3}" y="${m.s + 10}" class="marca-t" fill="${mk.color || '#e0533d'}">${esc(mk.texto)}</text>`;
  }
  for (const s of series) {
    if (!s.puntos.length) continue;
    const d = s.puntos.map(([x, y], i) => `${i ? 'L' : 'M'}${X(x).toFixed(1)},${Y(y).toFixed(1)}`).join('');
    if (opc.area) {
      const a = d + `L${X(s.puntos[s.puntos.length - 1][0]).toFixed(1)},${Y(0)}L${X(s.puntos[0][0]).toFixed(1)},${Y(0)}Z`;
      svg += `<path d="${a}" fill="${s.color}" opacity="0.12"/>`;
    }
    svg += `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="${s.grueso || 2}" ${s.discontinua ? 'stroke-dasharray="6 4"' : ''} stroke-linejoin="round"/>`;
    if (opc.puntos) for (const [x, y] of s.puntos) svg += `<circle cx="${X(x)}" cy="${Y(y)}" r="3.5" fill="${s.color}"/>`;
  }
  if (opc.alElegir) svg += `<rect class="tramo" x="0" y="${m.s}" width="0" height="${alto - m.s - m.b}"/>`;
  svg += `<line class="cursor" x1="0" x2="0" y1="${m.s}" y2="${alto - m.b}" visibility="hidden"/>`;
  svg += `<rect class="captura" x="${m.i}" y="${m.s}" width="${ancho - m.i - m.d}" height="${alto - m.s - m.b}" fill="transparent"/></svg>`;
  const leyenda = !opc.sinLeyenda && (series.length > 1 || opc.leyenda) ? `<div class="leyenda">${series.map(s => `<span><i style="background:${s.color}"></i>${esc(s.nombre)}</span>`).join('')}</div>` : '';
  cont.innerHTML = `<div class="graf-caja">${svg}<div class="tip" hidden></div></div>${leyenda}`;
  const caja = cont.querySelector('.graf-caja');
  const tip = caja.querySelector('.tip');
  const cursor = caja.querySelector('.cursor');
  const svgEl = caja.querySelector('svg');
  caja.querySelector('.captura').addEventListener('mousemove', (e) => {
    const r = svgEl.getBoundingClientRect();
    const px = (e.clientX - r.left) * (ancho / r.width);
    const xv = xMin + (px - m.i) / (ancho - m.i - m.d) * (xMax - xMin);
    let filas = '';
    for (const s of series) {
      let mejor = null, dm = Infinity;
      for (const p of s.puntos) { const dd = Math.abs(p[0] - xv); if (dd < dm) { dm = dd; mejor = p; } }
      if (mejor) filas += `<div><i style="background:${s.color}"></i>${esc(s.nombre)}: <b>${esc(fy(mejor[1]))}</b></div>`;
    }
    tip.innerHTML = `<div class="tip-t">${esc(fx(xv))}</div>${filas}`;
    tip.hidden = false;
    const izq = e.clientX - r.left;
    tip.style.left = Math.min(r.width - 190, izq + 12) + 'px';
    tip.style.top = '8px';
    cursor.setAttribute('x1', px); cursor.setAttribute('x2', px); cursor.setAttribute('visibility', 'visible');
  });
  if (opc.alElegir) { // arrastrar sobre la gráfica elige un tramo
    const zona = caja.querySelector('.captura'), tramo = caja.querySelector('.tramo');
    zona.style.cursor = 'crosshair'; zona.style.touchAction = 'pan-y';
    const en = (e) => { const r = svgEl.getBoundingClientRect(); return Math.max(m.i, Math.min(ancho - m.d, (e.clientX - r.left) * (ancho / r.width))); };
    const aX = (px) => xMin + (px - m.i) / (ancho - m.i - m.d) * (xMax - xMin);
    let a = null;
    zona.addEventListener('pointerdown', (e) => { if (e.button) return; a = en(e); zona.setPointerCapture(e.pointerId); });
    zona.addEventListener('pointermove', (e) => { if (a === null) return; const b = en(e); tramo.setAttribute('x', Math.min(a, b)); tramo.setAttribute('width', Math.abs(b - a)); });
    zona.addEventListener('pointerup', (e) => { if (a === null) return; const b = en(e), i = a; a = null; tramo.setAttribute('width', 0); if (Math.abs(b - i) > 6) opc.alElegir(aX(Math.min(i, b)), aX(Math.max(i, b))); });
    zona.addEventListener('pointercancel', () => { a = null; tramo.setAttribute('width', 0); });
  }
  caja.querySelector('.captura').addEventListener('mouseleave', () => { tip.hidden = true; cursor.setAttribute('visibility', 'hidden'); });
}

// Barras verticales (ej. intentos de un jefe). datos: [{ etiqueta, valor, color, titulo }]
export function grafBarras(cont, datos, opc = {}) {
  const ancho = Math.max(320, cont.clientWidth || 800);
  const alto = opc.alto || 220;
  const m = { i: 48, d: 10, s: 14, b: 36 };
  if (!datos.length) { cont.innerHTML = '<p class="vacio">Sin datos.</p>'; return; }
  const yTope = opc.yMax || escalaBonita(Math.max(...datos.map(d => d.valor)) * 1.05);
  const fy = opc.formatoY || corto;
  const bw = (ancho - m.i - m.d) / datos.length;
  let svg = `<svg xmlns="${NS}" class="graf" viewBox="0 0 ${ancho} ${alto}" width="100%" height="${alto}">`;
  for (let k = 0; k <= 4; k++) {
    const v = yTope * k / 4, y = alto - m.b - v / yTope * (alto - m.s - m.b);
    svg += `<line x1="${m.i}" x2="${ancho - m.d}" y1="${y}" y2="${y}" class="rej"/><text x="${m.i - 6}" y="${y + 4}" class="eje" text-anchor="end">${esc(fy(v))}</text>`;
  }
  datos.forEach((d, k) => {
    const h = Math.max(1, d.valor / yTope * (alto - m.s - m.b));
    const x = m.i + k * bw + bw * 0.15;
    svg += `<rect x="${x}" y="${alto - m.b - h}" width="${bw * 0.7}" height="${h}" rx="3" fill="${d.color || '#c9a227'}"><title>${esc(d.titulo || d.etiqueta + ': ' + fy(d.valor))}</title></rect>`;
    if (bw > 26) svg += `<text x="${x + bw * 0.35}" y="${alto - m.b + 14}" class="eje" text-anchor="middle">${esc(d.etiqueta)}</text>`;
    if (d.texto && bw > 30) svg += `<text x="${x + bw * 0.35}" y="${alto - m.b - h - 4}" class="eje" text-anchor="middle">${esc(d.texto)}</text>`;
  });
  svg += '</svg>';
  cont.innerHTML = svg;
}

// Barra horizontal tipo medidor (HTML)
export function barra(valor, max, color, texto, extra = '') {
  const w = max > 0 ? Math.max(0.5, valor / max * 100) : 0;
  return `<div class="medidor"><div class="relleno" style="width:${w.toFixed(2)}%;background:${color}"></div><span>${texto}</span>${extra}</div>`;
}

// Anillo de la Nota WG
export function anillo(valor, color, etiqueta) {
  const r = 26, c = 2 * Math.PI * r, v = Math.max(0, Math.min(100, valor || 0));
  return `<svg class="anillo" viewBox="0 0 64 64" width="64" height="64"><circle cx="32" cy="32" r="${r}" class="anillo-f"/><circle cx="32" cy="32" r="${r}" fill="none" stroke="${color}" stroke-width="6" stroke-dasharray="${(c * v / 100).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 32 32)" stroke-linecap="round"/><text x="32" y="37" text-anchor="middle" class="anillo-t">${esc(etiqueta)}</text></svg>`;
}

export const PALETA = ['#e0b84a', '#4aa3e0', '#e0533d', '#6cc46c', '#b07ce0', '#e08a3d', '#3dd0c4', '#e05ba8', '#9aa4b2', '#c4d04a'];
