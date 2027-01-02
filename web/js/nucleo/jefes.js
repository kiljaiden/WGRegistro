// WargamesLogs - base de encuentros de banda.
// Cada encuentro: clave única, expansión (2=TBC 2.4.3, 3=WotLK 3.3.5, 4=Cata 4.3.4, 5=MoP 5.4.8),
// banda, nombre canónico, npcs que inician el encuentro y npcs que deben morir para la victoria.
// El nombre que se muestra en la web es el que trae el propio log (idioma del cliente).
// En 7.3.5 (y donde exista ENCOUNTER_START) el encuentro viene en el log y no hace falta esta lista.

const B = {
  // 2.4.3
  kara: 'Karazhan', gruul: 'Guarida de Gruul', mag: 'Guarida de Magtheridon',
  ssc: 'Caverna Santuario Serpiente', tk: 'El Castillo de la Tempestad', hyjal: 'La Batalla del Monte Hyjal',
  bt: 'El Templo Oscuro', za: "Zul'Aman", swp: 'Meseta de La Fuente del Sol',
  // 3.3.5
  naxx: 'Naxxramas', os: 'El Sagrario Obsidiana', eoe: 'El Ojo de la Eternidad', voa: 'La Cámara de Archavon',
  uld: 'Ulduar', toc: 'Prueba del Cruzado', ony: 'Guarida de Onyxia', icc: 'Ciudadela de la Corona de Hielo',
  rs: 'El Sagrario Rubí',
  // 4.3.4
  bwd: 'Descenso de Alanegra', bot: 'El Bastión del Crepúsculo', tfw: 'Trono de los Cuatro Vientos',
  fl: 'Tierras de Fuego', ds: 'Alma de Dragón', bh: 'Bastión de Baradin',
  // 5.4.8
  msv: "Cámaras Mogu'shan", hof: 'Corazón del Miedo', toes: 'Veranda de la Primavera Eterna',
  tot: 'Solio del Trueno', soo: 'Asedio de Orgrimmar',
};

// [clave, exp, banda, nombre, npcs, muerte?(por defecto = npcs), opciones?]
// opciones.sinMuerte: el jefe no muere (se rinde o se vuelve amistoso); la victoria se estima.
// opciones.victoria: hechizo que el propio jefe solo lanza cuando la banda gana (señal segura, sin estimar).
// opciones.restoVida: parte de la vida con la que el jefe se da por vencido (el Rey Exánime, 10 %).
// opciones.cualquiera: basta con que muera uno de la lista (a Halion se le registra por su controlador).
// opciones.todos: gana quien mata a todos los que han salido (los Campeones de facción cambian según el tamaño y el bando).
// opciones.nave: las dos naves de la Batalla naval; va del primer al último cañonazo de la banda a la nave enemiga.
// opciones.fijo: se usa siempre nuestro nombre, no el del primer enemigo que aparezca.
// opciones.sinMarca: cuenta como jefe muerto, pero no entra en los rankings de daño y sanación.
// opciones.intervieneEn: peleas de otros jefes en las que este aparece sin que empiece la suya.
const LISTA = [
  // ---------- 2.4.3 ----------
  ['kara-attumen', 2, 'kara', 'Attumen the Huntsman', [16152, 16151], [16152]],
  ['kara-moroes', 2, 'kara', 'Moroes', [15687]],
  ['kara-maiden', 2, 'kara', 'Maiden of Virtue', [16457]],
  ['kara-opera-wolf', 2, 'kara', 'Opera: The Big Bad Wolf', [17521]],
  ['kara-opera-rj', 2, 'kara', 'Opera: Romulo and Julianne', [17533, 17534]],
  ['kara-opera-oz', 2, 'kara', 'Opera: The Crone', [18168]],
  ['kara-curator', 2, 'kara', 'The Curator', [15691]],
  ['kara-illhoof', 2, 'kara', 'Terestian Illhoof', [15688]],
  ['kara-aran', 2, 'kara', 'Shade of Aran', [16524]],
  ['kara-netherspite', 2, 'kara', 'Netherspite', [15689]],
  ['kara-prince', 2, 'kara', 'Prince Malchezaar', [15690]],
  ['kara-nightbane', 2, 'kara', 'Nightbane', [17225]],
  ['gruul-maulgar', 2, 'gruul', 'High King Maulgar', [18831]],
  ['gruul-gruul', 2, 'gruul', 'Gruul the Dragonkiller', [19044]],
  ['mag-mag', 2, 'mag', 'Magtheridon', [17257]],
  ['ssc-hydross', 2, 'ssc', 'Hydross the Unstable', [21216]],
  ['ssc-lurker', 2, 'ssc', 'The Lurker Below', [21217]],
  ['ssc-leotheras', 2, 'ssc', 'Leotheras the Blind', [21215]],
  ['ssc-karathress', 2, 'ssc', 'Fathom-Lord Karathress', [21214]],
  ['ssc-morogrim', 2, 'ssc', 'Morogrim Tidewalker', [21213]],
  ['ssc-vashj', 2, 'ssc', 'Lady Vashj', [21212]],
  ['tk-alar', 2, 'tk', "Al'ar", [19514]],
  ['tk-voidreaver', 2, 'tk', 'Void Reaver', [19516]],
  ['tk-solarian', 2, 'tk', 'High Astromancer Solarian', [18805]],
  ['tk-kaelthas', 2, 'tk', "Kael'thas Sunstrider", [19622]],
  ['hyjal-winterchill', 2, 'hyjal', 'Rage Winterchill', [17767]],
  ['hyjal-anetheron', 2, 'hyjal', 'Anetheron', [17808]],
  ['hyjal-kazrogal', 2, 'hyjal', "Kaz'rogal", [17888]],
  ['hyjal-azgalor', 2, 'hyjal', 'Azgalor', [17842]],
  ['hyjal-archimonde', 2, 'hyjal', 'Archimonde', [17968]],
  ['bt-najentus', 2, 'bt', "High Warlord Naj'entus", [22887]],
  ['bt-supremus', 2, 'bt', 'Supremus', [22898]],
  ['bt-akama', 2, 'bt', 'Shade of Akama', [22841]],
  ['bt-teron', 2, 'bt', 'Teron Gorefiend', [22871]],
  ['bt-gurtogg', 2, 'bt', 'Gurtogg Bloodboil', [22948]],
  ['bt-reliquary', 2, 'bt', 'Reliquary of Souls', [23420]],
  ['bt-shahraz', 2, 'bt', 'Mother Shahraz', [22947]],
  ['bt-council', 2, 'bt', 'The Illidari Council', [22949, 22950, 22951, 22952]],
  ['bt-illidan', 2, 'bt', 'Illidan Stormrage', [22917]],
  ['za-nalorakk', 2, 'za', 'Nalorakk', [23576]],
  ['za-akilzon', 2, 'za', "Akil'zon", [23574]],
  ['za-janalai', 2, 'za', "Jan'alai", [23578]],
  ['za-halazzi', 2, 'za', 'Halazzi', [23577]],
  ['za-hexlord', 2, 'za', 'Hex Lord Malacrass', [24239]],
  ['za-zuljin', 2, 'za', "Zul'jin", [23863]],
  ['swp-kalecgos', 2, 'swp', 'Kalecgos', [24850, 24892], [24892]],
  ['swp-brutallus', 2, 'swp', 'Brutallus', [24882]],
  ['swp-felmyst', 2, 'swp', 'Felmyst', [25038]],
  ['swp-twins', 2, 'swp', 'The Eredar Twins', [25166, 25165]],
  ['swp-muru', 2, 'swp', "M'uru", [25741, 25840], [25840]],
  ['swp-kiljaeden', 2, 'swp', "Kil'jaeden", [25315]],

  // ---------- 3.3.5 ----------
  ['naxx-anub', 3, 'naxx', "Anub'Rekhan", [15956]],
  ['naxx-faerlina', 3, 'naxx', 'Grand Widow Faerlina', [15953]],
  ['naxx-maexxna', 3, 'naxx', 'Maexxna', [15952]],
  ['naxx-noth', 3, 'naxx', 'Noth the Plaguebringer', [15954]],
  ['naxx-heigan', 3, 'naxx', 'Heigan the Unclean', [15936]],
  ['naxx-loatheb', 3, 'naxx', 'Loatheb', [16011]],
  ['naxx-razuvious', 3, 'naxx', 'Instructor Razuvious', [16061]],
  ['naxx-gothik', 3, 'naxx', 'Gothik the Harvester', [16060]],
  ['naxx-horsemen', 3, 'naxx', 'The Four Horsemen', [16064, 16065, 30549, 16063]],
  ['naxx-patchwerk', 3, 'naxx', 'Patchwerk', [16028]],
  ['naxx-grobbulus', 3, 'naxx', 'Grobbulus', [15931]],
  ['naxx-gluth', 3, 'naxx', 'Gluth', [15932]],
  ['naxx-thaddius', 3, 'naxx', 'Thaddius', [15928]],
  ['naxx-sapphiron', 3, 'naxx', 'Sapphiron', [15989]],
  ['naxx-kelthuzad', 3, 'naxx', "Kel'Thuzad", [15990]],
  ['os-sartharion', 3, 'os', 'Sartharion', [28860]],
  ['eoe-malygos', 3, 'eoe', 'Malygos', [28859]],
  ['voa-archavon', 3, 'voa', 'Archavon the Stone Watcher', [31125]],
  ['voa-emalon', 3, 'voa', 'Emalon the Storm Watcher', [33993]],
  ['voa-koralon', 3, 'voa', 'Koralon the Flame Watcher', [35013]],
  ['voa-toravon', 3, 'voa', 'Toravon the Ice Watcher', [38433]],
  ['ony-onyxia', 3, 'ony', 'Onyxia', [10184]],
  ['uld-leviathan', 3, 'uld', 'Flame Leviathan', [33113]],
  ['uld-ignis', 3, 'uld', 'Ignis the Furnace Master', [33118]],
  ['uld-razorscale', 3, 'uld', 'Razorscale', [33186]],
  ['uld-xt002', 3, 'uld', 'XT-002 Deconstructor', [33293]],
  ['uld-assembly', 3, 'uld', 'The Assembly of Iron', [32867, 32927, 32857]],
  ['uld-kologarn', 3, 'uld', 'Kologarn', [32930]],
  ['uld-auriaya', 3, 'uld', 'Auriaya', [33515]],
  ['uld-hodir', 3, 'uld', 'Hodir', [32845], [], { sinMuerte: true }],
  ['uld-thorim', 3, 'uld', 'Thorim', [32865], [], { sinMuerte: true }],
  ['uld-freya', 3, 'uld', 'Freya', [32906], [], { sinMuerte: true }],
  ['uld-mimiron', 3, 'uld', 'Mimiron', [33350, 33432, 33651, 33670], [], { sinMuerte: true }],
  ['uld-vezax', 3, 'uld', 'General Vezax', [33271]],
  ['uld-yogg', 3, 'uld', 'Yogg-Saron', [33288, 33134, 33136], [33288]],
  ['uld-algalon', 3, 'uld', 'Algalon the Observer', [32871], [], { sinMuerte: true }],
  ['toc-beasts', 3, 'toc', 'The Beasts of Northrend', [34796, 35144, 34799, 34797], [34797]],
  ['toc-jaraxxus', 3, 'toc', 'Lord Jaraxxus', [34780]],
  ['toc-champions', 3, 'toc', 'Faction Champions', [34441, 34444, 34445, 34447, 34448, 34449, 34450, 34451, 34453, 34454, 34455, 34456, 34458, 34459,
    34460, 34461, 34463, 34465, 34466, 34467, 34468, 34469, 34470, 34471, 34472, 34473, 34474, 34475], null, { todos: 6, fijo: true }],
  ['toc-twins', 3, 'toc', "The Twin Val'kyr", [34497, 34496]],
  ['toc-anubarak', 3, 'toc', "Anub'arak", [34564]],
  ['icc-marrowgar', 3, 'icc', 'Lord Marrowgar', [36612]],
  ['icc-deathwhisper', 3, 'icc', 'Lady Deathwhisper', [36855]],
  ['icc-gunship', 3, 'icc', 'Icecrown Gunship Battle', [37215, 37540], [], { sinMuerte: true, nave: true, fijo: true, sinMarca: true }],
  ['icc-saurfang', 3, 'icc', 'Deathbringer Saurfang', [37813]],
  ['icc-festergut', 3, 'icc', 'Festergut', [36626]],
  ['icc-rotface', 3, 'icc', 'Rotface', [36627]],
  ['icc-putricide', 3, 'icc', 'Professor Putricide', [36678], null, { intervieneEn: ['icc-festergut', 'icc-rotface'] }],
  ['icc-council', 3, 'icc', 'Blood Prince Council', [37970, 37972, 37973]],
  ['icc-lanathel', 3, 'icc', "Blood-Queen Lana'thel", [37955]],
  ['icc-valithria', 3, 'icc', 'Valithria Dreamwalker', [36789], [], { sinMuerte: true, curacion: true, victoria: 71189 }],
  ['icc-sindragosa', 3, 'icc', 'Sindragosa', [36853]],
  ['icc-lichking', 3, 'icc', 'The Lich King', [36597], [36597], { victoria: 72350, restoVida: 0.1 }],
  ['rs-baltharus', 3, 'rs', 'Baltharus the Warborn', [39751]],
  ['rs-saviana', 3, 'rs', 'Saviana Ragefire', [39747]],
  ['rs-zarithrian', 3, 'rs', 'General Zarithrian', [39746]],
  ['rs-halion', 3, 'rs', 'Halion', [39863, 40142], [40146, 39863], { cualquiera: true }],

  // ---------- 4.3.4 ----------
  ['bwd-magmaw', 4, 'bwd', 'Magmaw', [41570]],
  ['bwd-omnotron', 4, 'bwd', 'Omnotron Defense System', [42166, 42179, 42178, 42180]],
  ['bwd-maloriak', 4, 'bwd', 'Maloriak', [41378]],
  ['bwd-atramedes', 4, 'bwd', 'Atramedes', [41442]],
  ['bwd-chimaeron', 4, 'bwd', 'Chimaeron', [43296]],
  ['bwd-nefarian', 4, 'bwd', "Nefarian's End", [41376]],
  ['bot-halfus', 4, 'bot', 'Halfus Wyrmbreaker', [44600]],
  ['bot-valiona', 4, 'bot', 'Valiona and Theralion', [45992, 45993]],
  ['bot-council', 4, 'bot', 'Ascendant Council', [43687, 43686, 43688, 43689, 43735], [43735]],
  ['bot-chogall', 4, 'bot', "Cho'gall", [43324]],
  ['bot-sinestra', 4, 'bot', 'Sinestra', [45213]],
  ['tfw-conclave', 4, 'tfw', 'Conclave of Wind', [45870, 45871, 45872], [], { sinMuerte: true }],
  ['tfw-alakir', 4, 'tfw', "Al'Akir", [46753]],
  ['fl-bethtilac', 4, 'fl', "Beth'tilac", [52498]],
  ['fl-rhyolith', 4, 'fl', 'Lord Rhyolith', [52558]],
  ['fl-alysrazor', 4, 'fl', 'Alysrazor', [52530]],
  ['fl-shannox', 4, 'fl', 'Shannox', [53691]],
  ['fl-baleroc', 4, 'fl', 'Baleroc', [53494]],
  ['fl-staghelm', 4, 'fl', 'Majordomo Staghelm', [52571]],
  ['fl-ragnaros', 4, 'fl', 'Ragnaros', [52409], [], { sinMuerte: true }],
  ['ds-morchok', 4, 'ds', 'Morchok', [55265]],
  ['ds-zonozz', 4, 'ds', "Warlord Zon'ozz", [55308]],
  ['ds-yorsahj', 4, 'ds', "Yor'sahj the Unsleeping", [55312]],
  ['ds-hagara', 4, 'ds', 'Hagara the Stormbinder', [55689]],
  ['ds-ultraxion', 4, 'ds', 'Ultraxion', [55294]],
  ['ds-blackhorn', 4, 'ds', 'Warmaster Blackhorn', [56427]],
  ['ds-madness', 4, 'ds', 'Madness of Deathwing', [56173], [], { sinMuerte: true }],
  ['bh-argaloth', 4, 'bh', 'Argaloth', [47120]],
  ['bh-occuthar', 4, 'bh', "Occu'thar", [52363]],
  ['bh-alizabal', 4, 'bh', 'Alizabal', [55869]],

  // ---------- 5.4.8 ----------
  ['msv-stoneguard', 5, 'msv', 'The Stone Guard', [60051, 60043, 59915, 60047], [], { sinMuerte: true }],
  ['msv-feng', 5, 'msv', 'Feng the Accursed', [60009]],
  ['msv-garajal', 5, 'msv', "Gara'jal the Spiritbinder", [60143]],
  ['msv-kings', 5, 'msv', 'The Spirit Kings', [60701, 60708, 60709, 60710], [], { sinMuerte: true }],
  ['msv-elegon', 5, 'msv', 'Elegon', [60410]],
  ['msv-will', 5, 'msv', 'Will of the Emperor', [60399, 60400], [], { sinMuerte: true }],
  ['hof-zorlok', 5, 'hof', "Imperial Vizier Zor'lok", [62980]],
  ['hof-tayak', 5, 'hof', "Blade Lord Ta'yak", [62543]],
  ['hof-garalon', 5, 'hof', 'Garalon', [62164]],
  ['hof-meljarak', 5, 'hof', "Wind Lord Mel'jarak", [62397]],
  ['hof-unsok', 5, 'hof', "Amber-Shaper Un'sok", [62511]],
  ['hof-shekzeer', 5, 'hof', "Grand Empress Shek'zeer", [62837]],
  ['toes-protectors', 5, 'toes', 'Protectors of the Endless', [60585, 60583, 60586], [], { sinMuerte: true }],
  ['toes-tsulong', 5, 'toes', 'Tsulong', [62442], [], { sinMuerte: true }],
  ['toes-leishi', 5, 'toes', 'Lei Shi', [62983], [], { sinMuerte: true }],
  ['toes-shaoffear', 5, 'toes', 'Sha of Fear', [60999]],
  ['tot-jinrokh', 5, 'tot', 'Jin\'rokh the Breaker', [69465]],
  ['tot-horridon', 5, 'tot', 'Horridon', [68476]],
  ['tot-council', 5, 'tot', 'Council of Elders', [69131, 69134, 69078, 69132]],
  ['tot-tortos', 5, 'tot', 'Tortos', [67977]],
  ['tot-jikun', 5, 'tot', 'Ji-Kun', [69712]],
  ['tot-durumu', 5, 'tot', 'Durumu the Forgotten', [68036]],
  ['tot-primordius', 5, 'tot', 'Primordius', [69017]],
  ['tot-animus', 5, 'tot', 'Dark Animus', [69427]],
  ['tot-qon', 5, 'tot', 'Iron Qon', [68078]],
  ['tot-consorts', 5, 'tot', 'Twin Consorts', [68905, 68904]],
  ['tot-leishen', 5, 'tot', 'Lei Shen', [68397]],
  ['tot-raden', 5, 'tot', 'Ra-den', [69473], [], { sinMuerte: true }],
  ['soo-immerseus', 5, 'soo', 'Immerseus', [71543], [], { sinMuerte: true }],
  ['soo-protectors', 5, 'soo', 'The Fallen Protectors', [71475, 71479, 71480]],
  ['soo-norushen', 5, 'soo', 'Norushen', [72276]],
  ['soo-pride', 5, 'soo', 'Sha of Pride', [71734]],
  ['soo-galakras', 5, 'soo', 'Galakras', [72249]],
  ['soo-juggernaut', 5, 'soo', 'Iron Juggernaut', [71466]],
  ['soo-shamans', 5, 'soo', "Kor'kron Dark Shaman", [71859, 71858]],
  ['soo-nazgrim', 5, 'soo', 'General Nazgrim', [71515]],
  ['soo-malkorok', 5, 'soo', 'Malkorok', [71454]],
  ['soo-thok', 5, 'soo', 'Thok the Bloodthirsty', [71529]],
  ['soo-blackfuse', 5, 'soo', 'Siegecrafter Blackfuse', [71504]],
  ['soo-garrosh', 5, 'soo', 'Garrosh Hellscream', [71865]],
];

export const ENCUENTROS = LISTA.map(([clave, exp, banda, nombre, npcs, muerte, opc]) => ({
  clave, exp, banda: B[banda] || banda, nombre, npcs,
  muerte: muerte && muerte.length ? muerte : (opc && opc.sinMuerte ? [] : npcs),
  sinMuerte: !!(opc && opc.sinMuerte),
  curacion: !!(opc && opc.curacion),
  victoria: (opc && opc.victoria) || 0,
  restoVida: (opc && opc.restoVida) || 0,
  cualquiera: !!(opc && opc.cualquiera),
  todos: (opc && opc.todos) || 0, nave: !!(opc && opc.nave), fijo: !!(opc && opc.fijo), sinMarca: !!(opc && opc.sinMarca),
  intervieneEn: (opc && opc.intervieneEn) || [],
}));

export const ENCUENTRO = Object.fromEntries(ENCUENTROS.map(e => [e.clave, e]));

// npc -> encuentros (por expansión)
const PorNpc = {};
for (const e of ENCUENTROS) {
  for (const n of e.npcs) {
    (PorNpc[e.exp] ||= new Map()).set(n, e);
  }
}
export function encuentroPorNpc(exp, npc) {
  const m = PorNpc[exp];
  return m ? m.get(npc) : undefined;
}
export function npcsDeExp(exp) { return PorNpc[exp] || new Map(); }

// Bandas de 7.3.5 por instanceID (ENCOUNTER_START trae el encuentro y su nombre).
export const INSTANCIAS = {
  1520: 'La Pesadilla Esmeralda', 1648: 'Prueba del Valor', 1530: 'El Bastión Nocturno',
  1676: 'Tumba de Sargeras', 1712: 'Antorus, el Trono Ardiente',
};

export const DIFICULTADES = {
  1: 'Normal', 2: 'Heroico', 3: 'Normal', 4: 'Normal', 5: 'Heroico', 6: 'Heroico',
  7: 'Buscador', 14: 'Normal', 15: 'Heroico', 16: 'Mítico', 17: 'Buscador',
};

export const EXPANSIONES = {
  2: { nombre: 'The Burning Crusade', cliente: '2.4.3' },
  3: { nombre: 'Wrath of the Lich King', cliente: '3.3.5' },
  4: { nombre: 'Cataclysm', cliente: '4.3.4' },
  5: { nombre: 'Mists of Pandaria', cliente: '5.4.8' },
  7: { nombre: 'Legion', cliente: '7.3.5' },
};

// La banda del momento en cada versión: lo que abre la portada, la carrera y los rankings.
export const ACTUAL = { 3: ['icc', 'rs'], 2: ['swp'], 4: ['ds'], 5: ['soo'], 7: ['antorus'] };
export const NOMBRE_BANDA = { ...B, antorus: INSTANCIAS[1712], tos: INSTANCIAS[1676], nighthold: INSTANCIAS[1530], tov: INSTANCIAS[1648], en: INSTANCIAS[1520] };
// Todas las bandas de cada versión, de la más nueva a la más vieja.
export const BANDAS = { 2: ['swp', 'bt', 'hyjal', 'tk', 'ssc', 'za', 'mag', 'gruul', 'kara'], 3: ['icc', 'rs', 'toc', 'ony', 'uld', 'eoe', 'os', 'naxx', 'voa'],
  4: ['ds', 'fl', 'bwd', 'bot', 'tfw', 'bh'], 5: ['soo', 'tot', 'toes', 'hof', 'msv'], 7: ['antorus', 'tos', 'nighthold', 'tov', 'en'] };
// en 3.3.5 solo estas tienen dificultad heroica; las demás, normal de 10 y de 25
export const CON_HEROICO = new Set(['icc', 'rs', 'toc']);
// la banda pedida en la dirección o, si no, las del momento: { clave, claves, bandas, ranking }
export function elegirBanda(exp, pedida) {
  const clave = (BANDAS[exp] || []).includes(pedida) ? pedida : '', claves = clave ? [clave] : ACTUAL[exp] || [];
  return { clave, claves, bandas: claves.map(k => NOMBRE_BANDA[k]), ranking: clave ? NOMBRE_BANDA[clave] : 'actual' };
}
export const claveBanda = (nombre) => Object.keys(NOMBRE_BANDA).find(k => NOMBRE_BANDA[k] === nombre) || '';
export const bandasActuales = (exp) => (ACTUAL[exp] || []).map(k => NOMBRE_BANDA[k]);
const ES = {
  'icc-marrowgar': 'Lord Tuétano', 'icc-deathwhisper': 'Lady Susurramuerte', 'icc-saurfang': 'Libramorte Colmillosauro', 'icc-festergut': 'Panzachancro',
  'icc-rotface': 'Carapútrea', 'icc-putricide': 'Profesor Putricidio', 'icc-council': 'Príncipes de Sangre', 'icc-lanathel': "Reina Lana'thel",
  'icc-valithria': 'Valithria Caminasueños', 'icc-lichking': 'El Rey Exánime', 'rs-baltharus': 'Baltharus', 'rs-saviana': 'Saviana Furia Ardiente',
  'icc-gunship': 'Batalla naval', 'toc-beasts': 'Bestias de Rasganorte', 'toc-champions': 'Campeones de facción', 'toc-twins': "Gemelas Val'kyr",
  'uld-leviathan': 'Leviatán de llamas', 'uld-ignis': 'Ignis', 'uld-razorscale': 'Tajoescama', 'uld-xt002': 'Desarmador XA-002', 'uld-assembly': 'La Asamblea de Hierro',
  'uld-algalon': 'Algalon el Observador', 'naxx-faerlina': 'Gran Viuda Faerlina', 'naxx-noth': 'Noth el Pesteador', 'naxx-heigan': 'Heigan el Impuro', 'naxx-razuvious': 'Instructor Razuvious',
  'naxx-gothik': 'Gothik el Cosechador', 'naxx-horsemen': 'Los Cuatro Jinetes', 'naxx-patchwerk': 'Remendejo',
  'voa-archavon': 'Archavon', 'voa-emalon': 'Emalon', 'voa-koralon': 'Koralon', 'voa-toravon': 'Toravon',
};
export const nombreJefe = (clave, delLog) => ES[clave] || delLog || (ENCUENTRO[clave] || {}).nombre || clave;
// jefes de unas bandas, en su orden; «vistos» son los que traen las filas (en 7.3.5 la lista sale de los registros)
export function jefesDe(exp, bandas, vistos = []) {
  const l = ENCUENTROS.filter(e => e.exp === +exp && bandas.includes(e.banda)).map(e => ({ clave: e.clave, banda: e.banda, nombre: nombreJefe(e.clave) }));
  l.sort((a, b) => bandas.indexOf(a.banda) - bandas.indexOf(b.banda));
  for (const v of vistos) if (!l.some(e => e.clave === v.clave)) l.push({ clave: v.clave, banda: v.banda, nombre: nombreJefe(v.clave, v.encuentro) });
  return l;
}
