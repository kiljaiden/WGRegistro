// WargamesLogs - razas. El registro de combate no las dice: se deducen por las habilidades raciales, y el addon las apunta con el sexo.
// Se guardan como «orc», «orc-m» u «orc-f».
export const RAZAS = {
  human: 'Humano', dwarf: 'Enano', nightelf: 'Elfo de la noche', gnome: 'Gnomo', draenei: 'Draenei', worgen: 'Huargen', pandaren: 'Pandaren',
  orc: 'Orco', scourge: 'No-muerto', tauren: 'Tauren', troll: 'Trol', bloodelf: 'Elfo de sangre', goblin: 'Goblin',
};
const FEMENINO = { human: 'Humana', dwarf: 'Enana', nightelf: 'Elfa de la noche', gnome: 'Gnoma', orc: 'Orca', scourge: 'No-muerta', bloodelf: 'Elfa de sangre' };
// de 2.4.3 a 7.3.5; solo habilidades que ninguna otra raza, objeto ni encantamiento usa
const HECHIZOS = {
  human: [59752], dwarf: [20594, 65116], nightelf: [58984, 20580], gnome: [20589], draenei: [28880, 59542, 59543, 59544, 59545, 59547, 59548, 121093], worgen: [68992, 87840], pandaren: [107079],
  orc: [20572, 33697, 33702], scourge: [7744, 20577], tauren: [20549], troll: [20554, 26296, 26297], bloodelf: [28730, 25046, 50613, 69179, 80483, 129597, 155145, 202719], goblin: [69041, 69070, 69046],
};
const DE = new Map(Object.entries(HECHIZOS).flatMap(([r, l]) => l.map(id => [id, r])));
export const razaDeHechizo = (id) => DE.get(id);
export const razaValida = (r) => typeof r === 'string' && /^[a-z]+(-[mf])?$/.test(r) && !!RAZAS[r.split('-')[0]];
export function nombreRaza(r) { if (!razaValida(r)) return ''; const [b, s] = r.split('-'); return (s === 'f' && FEMENINO[b]) || RAZAS[b]; }
