// WargamesLogs - equipo de los personajes: lo apunta el addon (WGRegistroDB.jugadores[...].equipo). Las mismas reglas están en wg_subir_equipos.
export const RANURAS = { 1: 'Cabeza', 2: 'Cuello', 3: 'Hombros', 15: 'Espalda', 5: 'Pecho', 9: 'Muñecas', 10: 'Manos', 6: 'Cintura', 7: 'Piernas', 8: 'Pies', 11: 'Anillo', 12: 'Anillo', 13: 'Abalorio', 14: 'Abalorio', 16: 'Mano derecha', 17: 'Mano izquierda', 18: 'A distancia' };
export const ORDEN = [1, 2, 3, 15, 5, 9, 10, 6, 7, 8, 11, 12, 13, 14, 16, 17, 18];
export const CALIDAD = ['#9d9d9d', '#ffffff', '#1eff00', '#3b8cff', '#b866f0', '#ff8000', '#e6cc80', '#e6cc80'];
const ENCANTABLES = new Set([1, 3, 15, 5, 9, 10, 7, 8, 16]); // en 3.3.5; los anillos solo los encantadores
const NOMBRE = /^[^\s\d\x00-\x1f\x7f<>"`,;|~]{2,24}$/, LUGAR = /^[^<>"`\x00-\x1f\x7f]{1,60}$/, OBJETO = /^[^<>"`\x00-\x1f\x7f]{1,80}$/, entre = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;
export function revisarEquipo(x, ahora = Date.now() / 1000) {
  if (!x || !NOMBRE.test(x.personaje) || !LUGAR.test(x.reino) || !entre(x.t, 1, 4102444800) || x.t >= ahora + 7200 || !entre(x.nivel ?? 0, 0, 1000) || !/^[A-Z]{4,12}$/.test(x.clase ?? 'MAGE') || !/^[a-z]{2,12}$/.test(x.spec ?? 'fire')) return null;
  const de = new Map();
  for (const z of x.piezas || []) if (!de.has(z.r) && entre(z.r, 1, 18) && entre(z.i, 1, 400000) && OBJETO.test(z.n) && entre(z.v, 0, 1000) && entre(z.c, 0, 7) && entre(z.h ?? 0, 0, 6) && entre(z.g ?? 0, 0, 6)) de.set(z.r, { r: z.r, i: z.i, n: z.n, v: z.v, c: z.c, e: !!z.e, h: z.h ?? 0, g: z.g ?? 0 });
  if (de.size < 5) return null;
  return { personaje: x.personaje, reino: x.reino, clase: x.clase || null, spec: x.spec || null, nivel: x.nivel ?? null, piezas: [...de.values()].sort((a, b) => a.r - b.r), hora: new Date(x.t * 1000).toISOString() };
}
// de la base de datos del addon a las filas que se suben
export function leerEquipos(db, reinoPorDefecto) {
  return Object.values((db && db.jugadores) || {}).filter(j => j && j.equipo && j.nombre).map(j => ({ personaje: j.nombre, reino: j.reino || db.reino || reinoPorDefecto, clase: j.clase || null, spec: j.spec || null, nivel: j.nivelObjeto || null, t: j.equipoHora || j.visto,
    piezas: Object.values(j.equipo).map(z => ({ r: z.r, i: z.i, n: z.n, v: z.v, c: z.c, e: !!z.e, h: z.h || 0, g: z.g || 0 })) })).filter(x => revisarEquipo(x));
}
// lo que se puede mejorar: huecos sin gema y piezas sin encantar (solo azules o mejores)
export function carencias(piezas) {
  return { gemas: piezas.reduce((a, z) => a + Math.max(0, z.h - z.g), 0), encantos: piezas.filter(z => ENCANTABLES.has(z.r) && !z.e && z.c >= 3).map(z => z.r) };
}
