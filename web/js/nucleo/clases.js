// WargamesLogs - clases, especializaciones y detección por hechizos.
// Los logs de 2.4.3 a 5.4.8 no dicen la clase: se deduce por los hechizos que usa cada jugador.
// IDs de rango máximo de cada expansión y el ID base (que usan 4.x+ y el rango 1 de 2.4.3).
// En 7.3.5 COMBATANT_INFO trae la especialización exacta.

export const CLASES = {
  WARRIOR: { nombre: 'Guerrero', color: '#C79C6E', specs: { arms: 'Armas', fury: 'Furia', prot: 'Protección' } },
  PALADIN: { nombre: 'Paladín', color: '#F58CBA', specs: { holy: 'Sagrado', prot: 'Protección', ret: 'Reprensión' } },
  HUNTER: { nombre: 'Cazador', color: '#ABD473', specs: { bm: 'Bestias', mm: 'Puntería', sv: 'Supervivencia' } },
  ROGUE: { nombre: 'Pícaro', color: '#FFF569', specs: { assa: 'Asesinato', combat: 'Combate', sub: 'Sutileza' } },
  PRIEST: { nombre: 'Sacerdote', color: '#FFFFFF', specs: { disc: 'Disciplina', holy: 'Sagrado', shadow: 'Sombra' } },
  DEATHKNIGHT: { nombre: 'Caballero de la Muerte', color: '#E0405A', specs: { blood: 'Sangre', frost: 'Escarcha', unholy: 'Profano' } },
  SHAMAN: { nombre: 'Chamán', color: '#3A93F2', specs: { ele: 'Elemental', enh: 'Mejora', resto: 'Restauración' } },
  MAGE: { nombre: 'Mago', color: '#69CCF0', specs: { arcane: 'Arcano', fire: 'Fuego', frost: 'Escarcha' } },
  WARLOCK: { nombre: 'Brujo', color: '#9482C9', specs: { affli: 'Aflicción', demo: 'Demonología', destro: 'Destrucción' } },
  DRUID: { nombre: 'Druida', color: '#FF7D0A', specs: { balance: 'Equilibrio', feral: 'Feral', guardian: 'Guardián', resto: 'Restauración' } },
  MONK: { nombre: 'Monje', color: '#00FF96', specs: { brew: 'Maestro cervecero', mw: 'Tejedor de niebla', ww: 'Viajero del viento' } },
  DEMONHUNTER: { nombre: 'Cazador de demonios', color: '#BE5FE0', specs: { havoc: 'Devastación', veng: 'Venganza' } },
};

export const ROL_SPEC = {
  'WARRIOR:prot': 'tanque', 'PALADIN:prot': 'tanque', 'DEATHKNIGHT:blood': 'tanque', 'DRUID:guardian': 'tanque',
  'MONK:brew': 'tanque', 'DEMONHUNTER:veng': 'tanque',
  'PALADIN:holy': 'sanador', 'PRIEST:disc': 'sanador', 'PRIEST:holy': 'sanador', 'SHAMAN:resto': 'sanador',
  'DRUID:resto': 'sanador', 'MONK:mw': 'sanador',
};
export const PUEDE_SANAR = new Set(['PALADIN', 'PRIEST', 'SHAMAN', 'DRUID', 'MONK']);

// specID de 7.x (COMBATANT_INFO) -> clase:spec
export const SPEC_ID = {
  62: 'MAGE:arcane', 63: 'MAGE:fire', 64: 'MAGE:frost', 65: 'PALADIN:holy', 66: 'PALADIN:prot', 70: 'PALADIN:ret',
  71: 'WARRIOR:arms', 72: 'WARRIOR:fury', 73: 'WARRIOR:prot', 102: 'DRUID:balance', 103: 'DRUID:feral',
  104: 'DRUID:guardian', 105: 'DRUID:resto', 250: 'DEATHKNIGHT:blood', 251: 'DEATHKNIGHT:frost',
  252: 'DEATHKNIGHT:unholy', 253: 'HUNTER:bm', 254: 'HUNTER:mm', 255: 'HUNTER:sv', 256: 'PRIEST:disc',
  257: 'PRIEST:holy', 258: 'PRIEST:shadow', 259: 'ROGUE:assa', 260: 'ROGUE:combat', 261: 'ROGUE:sub',
  262: 'SHAMAN:ele', 263: 'SHAMAN:enh', 264: 'SHAMAN:resto', 265: 'WARLOCK:affli', 266: 'WARLOCK:demo',
  267: 'WARLOCK:destro', 268: 'MONK:brew', 269: 'MONK:ww', 270: 'MONK:mw', 577: 'DEMONHUNTER:havoc',
  581: 'DEMONHUNTER:veng',
};

// clase -> { spec: [ids], '': [ids de la clase sin spec] }
const T = {
  WARRIOR: {
    arms: [12294, 30330, 47485, 47486, 46924, 7384, 86346],
    fury: [23881, 30335, 23880, 29801, 85288, 100130],
    prot: [23922, 30356, 47487, 47488, 20243, 30022, 47498, 46968, 57823, 6572, 2565],
    '': [78, 47450, 47449, 845, 47520, 5308, 47471, 6673, 47436, 469, 47440, 1464, 47475, 772, 47465, 7386, 57755, 34428, 12721, 1680, 20230, 1719, 6552, 18499],
  },
  PALADIN: {
    holy: [20473, 33072, 48825, 48821, 48820, 53563, 48782, 48785, 635, 19750, 27136, 85222, 82326, 31842, 53652],
    prot: [31935, 32700, 48827, 53595, 20925, 48952, 61411, 53600, 31850],
    ret: [35395, 53385, 20424, 61840, 85256, 59578, 84963],
    '': [24275, 48806, 20271, 26573, 48819, 48801, 879, 31801, 31803, 53736, 53742, 54428, 53408, 20217, 25898, 19740, 48932, 1022, 642, 498, 62124, 96231],
  },
  HUNTER: {
    bm: [19574, 19577, 34026, 82692],
    mm: [53209, 19434, 49050, 34490, 19506, 63468],
    sv: [53301, 60051, 60052, 60053, 3674, 63672, 49012, 19386],
    '': [75, 56641, 34120, 49052, 1978, 27016, 49001, 3044, 27019, 49045, 2643, 27021, 49048, 53351, 61006, 1130, 53338, 58434, 34477, 61847, 3045, 5384, 77767, 13813, 49067, 49065, 136, 48990, 34953],
  },
  ROGUE: {
    assa: [1329, 34413, 48666, 48665, 5374, 27576, 48664, 51662, 32645, 57993, 79140],
    combat: [1752, 26862, 48638, 51690, 13750, 13877, 84617],
    sub: [16511, 26864, 48660, 51713, 36554, 51701, 53, 26863, 48657],
    '': [1943, 26867, 48672, 2098, 26865, 48668, 5171, 6774, 2818, 2819, 27187, 57970, 57973, 8680, 26890, 57965, 13218, 57975, 51723, 57934, 8647, 1856, 26889, 1766, 703, 48676, 703, 2983],
  },
  PRIEST: {
    disc: [47540, 53005, 53006, 53007, 47750, 52983, 52998, 52999, 53000, 47757, 47753, 33206, 10060, 81751, 94472],
    holy: [34861, 48089, 48088, 47788, 88684, 724, 48087],
    shadow: [15407, 25387, 48155, 48156, 58381, 34914, 34917, 48160, 15473, 15286, 47585, 53022, 48045, 73510, 87532],
    '': [17, 48066, 33076, 48113, 589, 25368, 48125, 8092, 25375, 48127, 2944, 25467, 48300, 32379, 32996, 48158, 21562, 48162, 586, 527, 988, 34433, 64901, 588, 48168, 596, 25308, 48072, 32546, 48120, 585, 48123, 14914, 48135, 139, 48068, 2061, 25235, 48071, 2060, 25213, 48063, 32375, 6346],
  },
  DEATHKNIGHT: {
    blood: [55050, 55262, 55258, 48982, 49028, 55233, 49016],
    frost: [49143, 55268, 51416, 49184, 51411, 49203, 51209, 51271, 66196],
    unholy: [55090, 55271, 49206, 49222, 50536, 85948, 63560],
    '': [48263, 45477, 49909, 45462, 49921, 45902, 49930, 49020, 51425, 49998, 49924, 47541, 49895, 48721, 49941, 50842, 43265, 49938, 55095, 55078, 57330, 57623, 42650, 46584, 47568, 47528, 48792, 48266, 48265, 56815, 45524, 49576],
  },
  SHAMAN: {
    ele: [51490, 59159, 16166, 30706, 57722, 61882, 51505, 60043],
    enh: [17364, 60103, 51533, 30823, 32175, 32176],
    resto: [61295, 61301, 974, 32594, 49284, 16190, 55459, 1064, 25423, 331, 49273, 8004, 49276, 73920],
    '': [403, 25449, 49238, 421, 25442, 49271, 8050, 25457, 49233, 8042, 25454, 49231, 8056, 49236, 57994, 32182, 2825, 25504, 58790, 324, 49281, 52127, 57960, 1535, 61657, 58734, 3599, 58704, 8170, 58643, 3738, 2894],
  },
  MAGE: {
    arcane: [44425, 44781, 12042, 12043, 30451, 42897, 5143, 42846, 42845, 7268],
    fire: [44457, 55360, 55362, 11366, 33938, 42891, 11129, 48108, 31661, 42950, 11113, 42945, 2948, 42859, 12654],
    frost: [44572, 11426, 43039, 12472, 31687, 11958, 30455, 42914, 31707],
    '': [44614, 47610, 133, 38692, 42833, 116, 27072, 42842, 2136, 42873, 2120, 42926, 10, 42940, 1449, 42921, 1459, 43002, 2139, 55342, 12051, 66, 30482, 43046, 43024, 6117, 45438, 1953],
  },
  WARLOCK: {
    affli: [48181, 59164, 30108, 30405, 47843, 47841, 103103, 18265],
    demo: [47241, 103958, 47193, 50589, 30146, 71521],
    destro: [116858, 50796, 59172, 17962, 30283, 47847],
    '': [29722, 32231, 47838, 6353, 47825, 5676, 47815, 1122, 18540, 1120, 47855, 686, 27209, 47809, 348, 27215, 47811, 172, 27216, 47813, 980, 27218, 47864, 603, 47867, 1490, 47865, 1454, 57946, 27243, 47836, 47834, 1949, 47823, 28176, 47893, 29858, 47883, 755, 47856, 698],
  },
  DRUID: {
    balance: [53201, 48505, 24858, 33831, 61384, 5570, 48468, 27013, 78674, 93402, 2912, 26986, 48465, 5176, 26985, 48461],
    feral: [33876, 33983, 48566, 5221, 27002, 48572, 1079, 49800, 1822, 48574, 52610, 22568, 48577, 50334, 768, 50213, 62078, 49376],
    guardian: [33878, 33987, 48564, 6807, 26996, 48480, 33745, 48568, 779, 48562, 5487, 9634, 61336, 77758, 106830],
    resto: [48438, 53251, 18562, 33891, 50464, 33763, 48451, 33778, 774, 26982, 48441, 8936, 26980, 48443, 5185, 48378, 740, 48447],
    '': [8921, 26988, 48463, 770, 16857, 1126, 21849, 48470, 29166, 20484, 48477, 22812, 16914, 48467, 467, 53307, 2782, 2893],
  },
  MONK: {
    brew: [121253, 115295, 115308, 115181],
    mw: [115175, 115151, 124682, 116670, 116849, 115310],
    ww: [107428, 113656, 115080, 122470, 137639],
    '': [100780, 100787, 100784, 101546, 116694, 116705, 109132, 115098],
  },
  DEMONHUNTER: {
    havoc: [162243, 162794, 198013, 195072, 188499, 191427, 201427],
    veng: [228477, 203782, 204596, 187827, 203720, 178740],
    '': [183752, 198793, 185123, 196718],
  },
};

const MAPA = new Map(); // spellId -> [clase, spec|'']
for (const [clase, specs] of Object.entries(T)) {
  for (const [spec, ids] of Object.entries(specs)) {
    for (const id of ids) {
      if (!MAPA.has(id) || spec) MAPA.set(id, [clase, spec]);
    }
  }
}
export function claseDeHechizo(id) { return MAPA.get(id); }

// Votos acumulados por jugador -> { clase, spec, rol }
export function crearVotos() { return { c: Object.create(null), s: Object.create(null) }; }
export function votar(v, spellId, peso = 1) {
  const r = MAPA.get(spellId);
  if (!r) return;
  v.c[r[0]] = (v.c[r[0]] || 0) + peso;
  if (r[1]) { const k = r[0] + ':' + r[1]; v.s[k] = (v.s[k] || 0) + peso; }
}
export function resolverClase(v) {
  let clase = null, mejor = 0;
  for (const [c, n] of Object.entries(v.c)) if (n > mejor) { mejor = n; clase = c; }
  if (!clase) return { clase: null, spec: null };
  let spec = null, ms = 0;
  for (const [k, n] of Object.entries(v.s)) {
    if (!k.startsWith(clase + ':')) continue;
    if (n > ms) { ms = n; spec = k.split(':')[1]; }
  }
  return { clase, spec };
}

export function nombreSpec(clase, spec) {
  const c = CLASES[clase];
  if (!c) return 'Desconocido';
  return spec && c.specs[spec] ? c.specs[spec] : c.nombre;
}
export function colorClase(clase) { return (CLASES[clase] || {}).color || '#9aa4b2'; }

// Pociones y consumibles usados en combate (se cuentan en el informe).
export const POCIONES = new Set([
  53908, 53909, 53762, 43186, 43185, 53750, 53761, 28507, 28508, 28499, 28495, 17531, 28494,
  79476, 79475, 79634, 79633, 105702, 105697, 105706, 105704, 188027, 188028, 188017, 229206,
]);

// Hechizos de dueño a mascota: sirven para saber de quién es cada mascota.
export const HECHIZOS_DUENO_MASCOTA = new Set([
  136, 27046, 48989, 48990, 34953, 34027, 6991, 755, 27259, 47856, 47193, 54181, 25228, 63560, 19574,
]);
