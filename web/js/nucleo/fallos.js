// WargamesLogs - fallos por jefe: lo que se podía evitar, quién lo hizo, cuántas veces y cuándo.
// Los números de cada dificultad salen de SpellDifficulty.dbc del cliente 3.3.5; las mecánicas se comprobaron con registros reales de ICC, El Sagrario Rubí y TOC.
// tipo: golpe (le hizo daño), aura (le cayó), grupo (golpeó a dos o más a la vez), npc (le pegó ese enemigo), dosis (acumuló n o más), tumba y esporas (reglas propias).
// tanque: false = a los tanques les toca, no cuenta. junta: los golpes separados por menos de esos ms son el mismo fallo.
import { K, M, T } from './eventos.js';
import { EVITABLES_BASE } from './evitables.js';
const r = (k, tipo, h, nombre, consejo, x = {}) => ({ k, tipo, h, nombre, consejo, junta: 3000, tanque: true, ...x });
const MOCO = [72297, 72548, 72549, 72550, 70853, 72458, 72873, 72874];
const maleable = (q) => r('maleable', 'golpe', MOCO, 'Moco maleable', q || 'Muévete del círculo verde antes de que caiga.');
export const REGLAS = {
  'icc-marrowgar': [r('llama', 'golpe', [69146, 70823, 70824, 70825], 'Llama fría', 'Las líneas de fuego azul se esquivan dando un paso al lado.')],
  'icc-deathwhisper': [r('muerte', 'golpe', [71001, 72108, 72109, 72110], 'Muerte y descomposición', 'Sal del suelo verde en cuanto aparezca.')],
  'icc-saurfang': [r('bestia', 'npc', [38508], 'Bestia de sangre', 'Las bestias no deben tocar a nadie: ralentízalas y mátalas de lejos.', { tanque: false }),
    r('nova', 'grupo', [72380, 72438, 72439, 72440], 'Nova de sangre compartida', 'Quedaos a más de 12 metros unos de otros: si golpea a dos, da poder al jefe.')],
  'icc-festergut': [r('esporas', 'esporas', [69195, 71219, 73031, 73032], 'Añublo acre sin 3 esporas', 'Ponte junto a una espora en las tres rondas: con tres inoculaciones casi no duele.'), maleable()],
  'icc-rotface': [r('explosion', 'golpe', [69833, 71209, 73029, 73030], 'Explosión de moco inestable', 'Cuando el moco grande canaliza, muévete de donde estabas.'),
    r('rociada', 'golpe', [69507, 71213, 73189, 73190], 'Pulverizador de babosa', 'Cuando el jefe se gira y canaliza, sal de delante.', { junta: 8000, tanque: false }),
    r('charco', 'golpe', [69778, 71208], 'Moco pegajoso', 'No pises los charcos que dejan los mocos.'), maleable()],
  'icc-putricide': [r('charco', 'golpe', [70346, 72456, 72868, 72869], 'Charco de baba', 'Aléjate de los charcos verdes; crecen con el tiempo.'), maleable(),
    r('gas', 'aura', [71278, 72460, 72619, 72620, 71279, 72459, 72621, 72622], 'Gas asfixiante', 'Las botellas naranjas explotan: que nadie pelee junto a ellas.')],
  'icc-council': [r('vortice', 'golpe', [71944, 72812, 72813, 72814], 'Vórtice de choque', 'Sal del remolino del suelo.'),
    r('bomba', 'golpe', [72052, 72800, 72801, 72802], 'Bomba cinética', 'Alguien de alcance debe mantener las bombas en el aire.', { banda: true })],
  'icc-lanathel': [r('sombras', 'golpe', [71268, 72635, 72636, 72637], 'Sombras enjambradoras', 'Quien las lleva corre pegado a la pared; los demás no pisan el rastro.'),
    r('salpica', 'grupo', [71447, 71481, 71482, 71483], 'Pegado en el vuelo', 'Cuando vuela, separaos 6 metros: la descarga salta al de al lado.', { junta: 9000 }),
    r('frenesi', 'aura', [70923, 70924, 73015], 'No mordió a tiempo', 'Al llegar la sed de sangre hay 10 o 15 segundos para morder a otro.')],
  'icc-valithria': [r('vacio', 'golpe', [71086, 71743, 72029, 72030], 'Vacío de maná', 'Sal del charco morado: quita maná.'),
    r('columna', 'golpe', [70702, 71746, 72019, 72020], 'Columna de Escarcha', 'Aparta los pies del círculo azul antes de que te lance al aire.')],
  'icc-sindragosa': [r('frio', 'golpe', [70123, 71047, 71048, 71049], 'Frío virulento', 'Tras el tirón, corre lejos del jefe en menos de 5 segundos.'),
    r('tumba', 'tumba', [70157], 'Atrapado en la tumba de otro', 'Si no llevas la señal azul, aléjate de quien la lleva.'),
    r('bomba', 'golpe', [69845, 71053, 71054, 71055], 'Bomba de Escarcha', 'Ponte detrás de una tumba de hielo antes de que caiga.'),
    r('inestable', 'dosis', [69766], 'Demasiada inestabilidad', 'Con magia desencadenada, deja de lanzar hechizos unos segundos.', { n: 6, junta: 8000 }),
    r('cola', 'golpe', [71077], 'Machaque de cola', 'No te pongas detrás del jefe.')],
  'icc-lichking': [r('profanar', 'golpe', [72754, 73708, 73709, 73710], 'Profanar', 'Sal al instante: cada golpe agranda el charco para todos.', { grave: true }),
    r('trampa', 'golpe', [73529], 'Trampa de sombras', 'El círculo morado te lanza fuera de la plataforma.', { grave: true }),
    r('chillido', 'golpe', [69242, 73800, 73801, 73802], 'Chillido de alma', 'No te pongas delante de los espíritus enfurecidos.', { tanque: false }),
    r('invierno', 'golpe', [68983, 73791, 73792, 73793], 'Invierno sin remordimientos', 'Corre al borde antes de que empiece la transición.'),
    r('orbe', 'golpe', [69108, 73773, 73774, 73775], 'Estallido de esfera de hielo', 'Mata las esferas antes de que te toquen.'),
    r('ola', 'golpe', [72149, 73794, 73795, 73796], 'Ola de choque', 'Solo el tanque va delante de los horrores.', { tanque: false })],
  'rs-halion': [r('cortador', 'golpe', [74769, 77844, 77845, 77846], 'Cortador crepuscular', 'Gira con el jefe y no cruces la línea entre las esferas.', { grave: true }),
    r('meteoro', 'golpe', [74648, 75877, 75878, 75879], 'Golpe de meteorito', 'Sal del círculo de fuego antes de que caiga.'),
    r('aliento', 'golpe', [74525, 74526, 74527, 74528, 74806, 75954, 75955, 75956], 'Aliento de frente', 'Solo los tanques van delante del jefe.', { tanque: false }),
    r('rajar', 'golpe', [74524], 'Rajar', 'Solo los tanques van delante del jefe.', { tanque: false }),
    r('cola', 'golpe', [74531], 'Latigazo de cola', 'No te pongas detrás del jefe.')],
  'toc-beasts': [r('bomba', 'golpe', [66320, 67472, 67473, 67475], 'Bomba de fuego', 'Sal del fuego que lanzan los snobolds.'), r('charco', 'golpe', [66883, 67641, 67642, 67643], 'Charco de baba', 'Aléjate de los charcos verdes de los jormungar.'),
    r('aliento', 'golpe', [66689, 67650, 67651, 67652], 'Aliento ártico', 'No te pongas delante de Aullahielo.', { tanque: false }), r('pisoton', 'golpe', [66734, 67865, 67866, 67870], 'Arrollado por Aullahielo', 'Cuando te mira y ruge, quítate de su camino.', { grave: true })],
  'toc-jaraxxus': [r('llama', 'golpe', [66877, 67070, 67071, 67072], 'Llama de la Legión', 'Si te toca, corre sin parar; los demás no pisan el rastro.')],
};
// -> { reglas: [{ ...regla, veces, dano, quienes: [{ guid, veces, golpes, dano, momentos: [t], letal }] }], porJugador: Map(guid -> { veces, graves, letal }) }
export function fallosDe(pelea, E) {
  const jug = new Map(pelea.jugadores.map(f => [f.guid, f]));
  const reglas = REGLAS[pelea.clave] || genericas(E), por = new Map();
  E.hechizos.forEach((h, i) => { for (const x of reglas) if (x.tipo !== 'npc' && x.h.includes(h[0])) (por.get(i) || por.set(i, []).get(i)).push(x); });
  const npcs = reglas.filter(x => x.tipo === 'npc'), R = new Map(reglas.map(x => [x, new Map()]));
  const guid = (i) => { const a = E.actores[i]; return a[1] === T.JUGADOR && jug.has(a[3]) ? a[3] : null; };
  const apuntar = (x, g, t, v, golpes = 1) => {
    if (!x.tanque && jug.get(g).rol === 'tanque') return;
    const m = R.get(x); let q = m.get(g);
    if (!q) m.set(g, q = { guid: g, veces: 0, golpes: 0, dano: 0, momentos: [], ult: -1e9, letal: 0 });
    if (t - q.ult > x.junta) { q.veces++; q.momentos.push(t); }
    q.ult = t; q.golpes += golpes; q.dano += v;
  };
  const SENAL = E.hechizos.findIndex(h => h[0] === 70126), INOC = new Set(E.hechizos.map((h, i) => [69291, 72101, 72102, 72103].includes(h[0]) ? i : -1).filter(i => i >= 0));
  const senal = new Map(), esporas = new Map(), ronda = []; let grupo = null, hayEsporas = false;
  const soltar = () => { if (grupo && grupo.l.size > 1) for (const [g, v] of grupo.l) apuntar(grupo.x, g, grupo.t, v); grupo = null; };
  for (let i = 0; i < E.n; i++) {
    const k = E.k[i], t = E.t[i], h = E.h[i];
    if (grupo && t - grupo.t > 250) soltar();
    if (h === SENAL && k === K.AURA) { const g = guid(E.d[i]); if (g) senal.set(g, t); }
    if (INOC.has(h)) { const g = guid(E.d[i]); if (g) { if (k === K.AURA) { esporas.set(g, [Math.max(1, (esporas.get(g) || [0])[0]), t]); hayEsporas = true; } else if (k === K.DOSIS) esporas.set(g, [E.v[i], t]); else if (k === K.AURA_FIN) esporas.set(g, [0, t, (esporas.get(g) || [0])[0]]); } }
    if (npcs.length && k === K.DANO && (E.f[i] & M.SUFRIDO)) for (const x of npcs) if (x.h.includes(E.actores[E.s[i]][3])) { const g = guid(E.d[i]); if (g) apuntar(x, g, t, E.v[i]); }
    const xs = por.get(h); if (!xs) continue;
    const g = guid(E.d[i]); if (!g) continue;
    for (const x of xs) {
      const dano = k === K.DANO && (E.f[i] & M.SUFRIDO);
      if (x.tipo === 'golpe') { if (dano) apuntar(x, g, t, E.v[i]); }
      else if (x.tipo === 'aura') { if ((k === K.AURA || k === K.DOSIS) && t > 0) apuntar(x, g, t, 0); }
      else if (x.tipo === 'dosis') { if (k === K.DOSIS && E.v[i] >= x.n) apuntar(x, g, t, 0); }
      else if (x.tipo === 'grupo') { if (dano) { if (grupo && grupo.x !== x) soltar(); grupo ||= { x, t, l: new Map() }; grupo.l.set(g, (grupo.l.get(g) || 0) + E.v[i]); } }
      else if (x.tipo === 'tumba') { if (k === K.AURA && t > 0 && t - (senal.get(g) ?? -1e9) > 12000) apuntar(x, g, t, 0); }
      else if (x.tipo === 'esporas' && dano) ronda.push([x, g, t, E.v[i], esporasAl(esporas.get(g), t)]);
    }
  }
  soltar();
  if (hayEsporas) for (const [x, g, t, v, n] of ronda) if (n < 3) apuntar(x, g, t, v);
  for (const m of pelea.muertes || []) {
    let u = null;
    for (const [x, q] of R) { const y = q.get(m.guid); if (y) for (const t of [...y.momentos, y.ult]) if (t <= m.t + 300 && m.t - t < 4000 && (!u || t > u[1])) u = [y, t]; }
    if (u) u[0].letal++;
  }
  const porJugador = new Map(), l = [];
  for (const [x, m] of R) {
    if (!m.size) continue;
    const quienes = [...m.values()].sort((a, b) => b.veces - a.veces || b.dano - a.dano);
    l.push({ ...x, veces: quienes.reduce((a, q) => a + q.veces, 0), dano: quienes.reduce((a, q) => a + q.dano, 0), quienes });
    if (!x.banda) for (const q of quienes) { const p = porJugador.get(q.guid) || { veces: 0, graves: 0, letal: 0 }; p.veces += q.veces; if (x.grave) p.graves += q.veces; p.letal += q.letal; porJugador.set(q.guid, p); }
  }
  return { reglas: l.sort((a, b) => !!b.grave - !!a.grave || b.veces - a.veces), porJugador, conocido: !!REGLAS[pelea.clave] };
}
const esporasAl = (e, t) => !e ? 0 : e[0] || (t - e[1] < 400 ? e[2] || 0 : 0); // el añublo quita las inoculaciones en el mismo instante
// Jefes sin reglas propias: la lista general de daño evitable.
function genericas(E) { const l = []; for (const h of E.hechizos) if (EVITABLES_BASE.has(h[0]) && !l.some(x => x.nombre === h[1])) l.push(r('h' + h[0], 'golpe', E.hechizos.filter(y => y[1] === h[1]).map(y => y[0]), h[1], 'Se puede esquivar.')); return l; }

// ------------------------------------------------------------------ preparación
// Frascos y elixires de 3.3.5 (el beneficio que se ve puesto) y comida. El registro solo enseña lo que se puso con el registro ya encendido.
export const FRASCOS = new Set([53752, 53755, 53758, 53760, 54212, 62380, 67016, 67017, 67018, 67019, 17626, 17627, 17628, 17629, 28518, 28519, 28520, 28521, 28540, 42735]);
export const ELIXIRES = new Set([53746, 53747, 53748, 53749, 53751, 53763, 53764, 60340, 60341, 60343, 60344, 60345, 60346, 60347, 28497, 33720, 33721, 33726, 28491, 28493, 28501, 28502, 28503, 28509, 28514, 39625, 39626, 39627, 39628, 11348, 11349, 11371, 11390, 11405, 11406, 17538, 17539, 24361, 24363]);
const COMIDA = /^(bien alimentad[oa]|well fed|bem alimentado)/i;
// Cuánto puede durar puesto (los alquimistas doblan la duración); 0 = no es un consumible
export const duraConsumible = (id, nombre) => FRASCOS.has(id) || ELIXIRES.has(id) ? 7300000 : COMIDA.test(nombre) ? 3700000 : 0;
export function preparacion(pelea, E) {
  const jug = new Map(pelea.jugadores.map(f => [f.guid, { guid: f.guid, frasco: null, elixires: [], comida: null, pociones: f.pociones || 0 }]));
  for (let i = 0; i < E.n; i++) {
    const k = E.k[i]; if (k !== K.AURA && k !== K.AURA_FIN) continue;
    const a = E.actores[E.d[i]], p = a[1] === T.JUGADOR && jug.get(a[3]); if (!p) continue;
    const h = E.hechizos[E.h[i]], antes = k === K.AURA_FIN || E.t[i] < 5000; if (!antes) continue; // si se le acabó, lo llevaba
    if (FRASCOS.has(h[0])) p.frasco ||= h; else if (ELIXIRES.has(h[0])) { if (!p.elixires.some(x => x[0] === h[0])) p.elixires.push(h); } else if (COMIDA.test(h[1])) p.comida ||= h;
  }
  return [...jug.values()];
}
