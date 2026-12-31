// Genera web/js/nucleo/dificultad335.js desde el SpellDifficulty.dbc de un cliente 3.3.5.
// Uso: node herramientas/generar-dificultad.cjs <SpellDifficulty.dbc>   (se saca de los MPQ del cliente con cualquier visor de MPQ)
// Cada fila: [10 normal, 25 normal, 10 heroico, 25 heroico]. Solo quedan los hechizos que pertenecen a una única dificultad.
const fs = require('fs'), path = require('path');
const b = fs.readFileSync(process.argv[2]);
const n = b.readUInt32LE(4), z = b.readUInt32LE(12), donde = new Map();
for (let i = 0; i < n; i++) {
  const ids = [1, 2, 3, 4].map(k => b.readUInt32LE(20 + i * z + k * 4));
  if (!ids[0] || !ids[1]) continue;
  const doble = !ids[2] && !ids[3]; // solo distingue 10 de 25: sirve para el tamaño, no para normal o heroico
  ids.forEach((id, k) => { if (id) donde.set(id, (donde.get(id) || 0) | (1 << (doble ? k + 4 : k))); });
}
const G = [[], [], [], [], [], []];
for (const [id, m] of donde) { const k = [1, 2, 4, 8, 16, 32].indexOf(m); if (k >= 0) G[k].push(id); }
const difs = a => a.sort((x, y) => x - y).map((x, i) => (i ? x - a[i - 1] : x).toString(36)).join(' ');
fs.writeFileSync(path.join(__dirname, '../web/js/nucleo/dificultad335.js'), `// WG Registro - dificultad de cada hechizo de jefe en 3.3.5. Generado con herramientas/generar-dificultad.cjs; no editar a mano.
// Los registros de 3.3.5 no dicen la dificultad, pero cada una usa números de hechizo distintos.
const G = [
${G.map(a => "  '" + difs(a) + "',").join('\n')}
];
// grupo: 0 = 10 normal, 1 = 25 normal, 2 = 10 heroico, 3 = 25 heroico, 4 = 10 (sin saber cuál), 5 = 25 (sin saber cuál)
// votos: cuántas veces apareció cada grupo en una pelea -> { tam, dificultad } (null = no se sabe)
export function deducirModo(v) {
  const de10 = v[0] + v[2] + v[4], de25 = v[1] + v[3] + v[5], heroico = v[2] + v[3], normal = v[0] + v[1];
  return {
    tam: Math.max(de10, de25) >= 3 ? (de25 > de10 ? 25 : 10) : 0,
    dificultad: heroico >= 3 && heroico * 4 > normal ? 'Heroico' : normal >= 3 ? 'Normal' : null,
  };
}
const M = new Map();
G.forEach((s, k) => { let a = 0; for (const x of s.split(' ')) { a += parseInt(x, 36); M.set(a, k); } });
export function modoDeHechizo(id) { return M.get(id); }
`);
console.log('filas', n, 'únicos', G.map(a => a.length).join(' '));
