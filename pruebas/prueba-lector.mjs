// Pruebas del lector de WoWCombatLog (sin dependencias). Uso: node pruebas/prueba-lector.mjs
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import assert from 'node:assert/strict';
import { crearLector, dividirCampos, separarNoches } from '../web/js/nucleo/lector.js';
import { calcularNota } from '../web/js/nucleo/nota.js';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0;
const prueba = (nombre, fn) => { fn(); ok++; console.log('  ✓', nombre); };

console.log('Lector de combat log');

prueba('divide campos con comillas y comas', () => {
  assert.deepEqual(dividirCampos('SPELL_DAMAGE,0x1,"Uno, dos",0x514,"",nil'), ['SPELL_DAMAGE', '0x1', 'Uno, dos', '0x514', '', 'nil']);
});

// ---- log de ejemplo 3.3.5
const lector = crearLector({ anio: 2026 });
for (const l of readFileSync(join(raiz, 'ejemplos/WoWCombatLog-ejemplo.txt'), 'utf8').split('\n')) lector.linea(l);
const inf = lector.fin();

prueba('detecta la versión 3.3.5', () => assert.equal(inf.exp, 3));
prueba('encuentra 3 intentos: Marrowgar muerto, Deathwhisper wipe y muerto', () => {
  assert.equal(inf.peleas.length, 3);
  assert.deepEqual(inf.peleas.map(p => [p.clave, p.resultado]), [['icc-marrowgar', 'muerte'], ['icc-deathwhisper', 'wipe'], ['icc-deathwhisper', 'muerte']]);
  assert.equal(inf.peleas[1].intento, 1);
  assert.equal(inf.peleas[2].intento, 2);
});
prueba('usa el nombre del jefe que trae el log', () => assert.equal(inf.peleas[0].nombre, 'Lord Tuétano'));
prueba('10 jugadores, tamaño 10', () => { assert.equal(inf.jugadores.length, 10); assert.equal(inf.peleas[0].tam, 10); });
const M = inf.peleas[0];
const j = (n, p = M) => p.jugadores.find(x => x.nombre === n);
prueba('deduce clases y especializaciones', () => {
  const esperado = { Brontar: 'WARRIOR:prot', Osiris: 'PALADIN:prot', Lumina: 'PRIEST:disc', Raizverde: 'DRUID:resto', Aguamar: 'SHAMAN:resto', Kiljaiden: 'MAGE:fire', Sombranegra: 'WARLOCK:affli', Flechazo: 'HUNTER:mm', Navaja: 'ROGUE:combat', Escarcha: 'DEATHKNIGHT:frost' };
  for (const [n, cs] of Object.entries(esperado)) assert.equal(j(n).clase + ':' + j(n).spec, cs, n);
});
prueba('roles: 2 tanques, 3 sanadores', () => {
  assert.equal(M.jugadores.filter(f => f.rol === 'tanque').length, 2);
  assert.equal(M.jugadores.filter(f => f.rol === 'sanador').length, 3);
});
prueba('suma el daño de la mascota al cazador', () => assert.ok(j('Flechazo').danoMascotas > 100000));
prueba('Fingir muerte no cuenta como muerte', () => assert.equal(j('Flechazo').muertes, 0));
prueba('muerte de Navaja con su golpe final evitable', () => {
  assert.equal(M.muertes.length, 1);
  assert.equal(M.muertes[0].nombre, 'Navaja');
  assert.equal(M.muertes[0].golpe.id, 69146);
  assert.ok(M.muertes[0].eventos.length > 0);
});
prueba('resurrección en combate del druida', () => assert.equal(j('Raizverde').resurrecciones, 1));
prueba('poción previa al pull', () => assert.equal(j('Kiljaiden').pociones, 1));
prueba('wipe: muere toda la banda y se estima la vida del jefe', () => {
  const w = inf.peleas[1];
  assert.equal(w.muertes.length, 10);
  assert.ok(w.jefeVida > 0 && w.jefeVida < 1);
  assert.equal(w.primeraMuerte.nombre, 'Brontar');
});
prueba('interrupciones y disipaciones', () => {
  const p = inf.peleas[2];
  assert.ok(j('Navaja', p).interrupciones > 0);
  assert.ok(j('Lumina', p).disipaciones > 0);
});
prueba('daño evitable contado', () => assert.ok(M.jugadores.some(f => f.evitable > 0)));
prueba('tramos de la gráfica cubren la pelea', () => {
  const f = j('Kiljaiden');
  assert.ok(Math.abs(f.tD.length * 5000 - M.duracion) < 10000);
  assert.ok(Math.abs(f.tD.reduce((a, b) => a + b, 0) - f.dano) < 1);
});
prueba('Nota WG entre 0 y 100', () => {
  for (const f of M.jugadores) {
    const n = calcularNota(f, M, null);
    assert.ok(n.total >= 0 && n.total <= 100, f.nombre + ' ' + n.total);
  }
});

// ---- 7.3.5 con ENCOUNTER_START, COMBATANT_INFO y registro avanzado
prueba('lee un log de 7.3.5 con registro avanzado', () => {
  const l = crearLector({ anio: 2026 });
  const P = 'Player-1234-0A1B2C3D', B = 'Creature-0-3019-1712-12345-122450-00002ABCDE';
  const adv = (g, hp, max) => [g, '0000000000000000', hp, max, 1000, 2000, 3000, 0, 100, 100, 0, '1.0', '2.0', '0', '3.14', 960].join(',');
  const lineas = [
    '12/30 21:00:00.000  COMBAT_LOG_VERSION,4,ADVANCED_LOG_ENABLED,1,BUILD_VERSION,7.3.5,PROJECT_ID,1',
    '12/30 21:00:01.000  ENCOUNTER_START,2076,"Garothi Worldbreaker",15,20,1712',
    `12/30 21:00:01.100  COMBATANT_INFO,${P},1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,63,(1,2,3)`,
    `12/30 21:00:02.000  SPELL_CAST_SUCCESS,${P},"Kil-Realm",0x514,0x0,${B},"Garothi Worldbreaker",0xa48,0x0,133,"Fireball",0x4,${adv(P, 100, 100)}`,
    `12/30 21:00:02.500  SPELL_DAMAGE,${P},"Kil-Realm",0x514,0x0,${B},"Garothi Worldbreaker",0xa48,0x0,133,"Fireball",0x4,${adv(B, 600, 1000)},50000,-1,4,0,0,0,1,nil,nil,nil`,
    `12/30 21:00:20.000  SPELL_DAMAGE,${P},"Kil-Realm",0x514,0x0,${B},"Garothi Worldbreaker",0xa48,0x0,133,"Fireball",0x4,${adv(B, 400, 1000)},50000,-1,4,0,0,0,nil,nil,nil,nil`,
    `12/30 21:00:21.000  SPELL_HEAL,${P},"Kil-Realm",0x514,0x0,${P},"Kil-Realm",0x514,0x0,12345,"Heal",0x2,${adv(P, 90, 100)},1000,200,0,nil`,
    '12/30 21:01:00.000  ENCOUNTER_END,2076,"Garothi Worldbreaker",15,20,0',
  ];
  for (const x of lineas) l.linea(x);
  const r = l.fin();
  assert.equal(r.exp, 7);
  assert.equal(r.peleas.length, 1);
  const p = r.peleas[0];
  assert.equal(p.nombre, 'Garothi Worldbreaker');
  assert.equal(p.banda, 'Antorus, el Trono Ardiente');
  assert.equal(p.dificultad, 'Heroico');
  assert.equal(p.resultado, 'wipe');
  assert.equal(p.tam, 20);
  assert.ok(Math.abs(p.jefeVida - 0.4) < 0.001);
  const f = p.jugadores[0];
  assert.equal(f.clase + ':' + f.spec, 'MAGE:fire');
  assert.equal(f.dano, 100000);
  assert.equal(f.sanacion, 800);
});

// ---- 4.3.4 (raid flags) detectado por los jefes
prueba('lee un log de 4.3.4 y detecta la versión por los jefes', () => {
  const l = crearLector({ anio: 2026 });
  const P = '0x0380000004A1B2C3';
  const R = '0xF130' + (52409).toString(16).toUpperCase() + '00001234'; // Ragnaros (4.x: npc en 7-10)
  const out = [];
  for (let i = 0; i < 40; i++) {
    const s = String(i).padStart(2, '0');
    out.push(`12/30 21:00:${s}.000  SPELL_DAMAGE,${P},"Kiljaiden",0x514,0x0,${R},"Ragnaros",0xa48,0x0,133,"Bola de Fuego",0x4,30000,0,4,0,0,0,nil,nil,nil`);
    out.push(`12/30 21:00:${s}.500  SPELL_DAMAGE,0x0380000004A1B2C4,"Otro",0x514,0x0,${R},"Ragnaros",0xa48,0x0,133,"Bola de Fuego",0x4,20000,0,4,0,0,0,nil,nil,nil`);
  }
  for (const x of out) l.linea(x);
  const r = l.fin();
  assert.equal(r.exp, 4);
  assert.equal(r.peleas.length, 1);
  assert.equal(r.peleas[0].clave, 'fl-ragnaros');
});

// ---- 2.4.3 (sin sobremuerte)
prueba('lee un log de 2.4.3 (campos de daño sin sobremuerte)', () => {
  const l = crearLector({ anio: 2026 });
  const G = '0xF1300045FC001234'; // Gruul 19044 = 0x4A64? (se calcula abajo)
  const npc = (19044).toString(16).toUpperCase().padStart(4, '0');
  const g = '0xF13000' + npc + '001234';
  void G;
  for (let i = 0; i < 20; i++) {
    const s = String(i).padStart(2, '0');
    l.linea(`12/30 21:00:${s}.000  SWING_DAMAGE,0x0000000000ABCDEF,"Tanque",0x514,${g},"Gruul el Asesino de Dragones",0xa48,2000,1,0,0,0,nil,nil,nil`);
    l.linea(`12/30 21:00:${s}.500  SPELL_DAMAGE,0x0000000000ABCDE0,"Mago",0x514,${g},"Gruul el Asesino de Dragones",0xa48,27072,"Descarga de Escarcha",0x10,4000,16,0,0,0,1,nil,nil`);
  }
  l.linea(`12/30 21:00:21.000  UNIT_DIED,0x0000000000000000,nil,0x80000000,${g},"Gruul el Asesino de Dragones",0xa48`);
  const r = l.fin();
  assert.equal(r.exp, 2);
  assert.equal(r.peleas.length, 1);
  assert.equal(r.peleas[0].resultado, 'muerte');
  assert.equal(r.peleas[0].nombre, 'Gruul el Asesino de Dragones');
  const mago = r.peleas[0].jugadores.find(f => f.nombre === 'Mago');
  assert.equal(mago.dano, 80000);
  assert.equal(mago.clase, 'MAGE');
});

// ---- casos sacados de un registro real de ICC y Sagrario Rubí (nombres inventados)
const npcG = (n, k = 1) => '0xF13000' + n.toString(16).toUpperCase().padStart(4, '0') + String(k).padStart(6, '0');
const pjG = (i) => '0x' + (0x1000 + i).toString(16).toUpperCase().padStart(16, '0');
function guion(n = 10) {
  const l = crearLector({ anio: 2026 }); let t0 = Date.UTC(2026, 11, 8, 21, 0, 0);
  const hora = (s) => { const d = new Date(t0 + s * 1000); return `${d.getUTCMonth() + 1}/${d.getUTCDate()} ${d.toISOString().slice(11, 23)}  `; };
  const o = {
    salto: (h) => { t0 += h * 3600000; },
    pega: (s, npc, nom, quienes = n) => { for (let i = 0; i < quienes; i++) l.linea(`${hora(s + i / 100)}SPELL_DAMAGE,${pjG(i)},"Pj${i}",0x514,${npcG(npc)},"${nom}",0xa48,42842,"Descarga de Escarcha",0x10,5000,0,16,0,0,0,nil,nil,nil`); },
    lanza: (s, npc, nom, id, hz) => l.linea(`${hora(s)}SPELL_CAST_START,${npcG(npc)},"${nom}",0xa48,0x0000000000000000,nil,0x80000000,${id},"${hz}",0x10`),
    golpea: (s, npc, nom, id, hz) => l.linea(`${hora(s)}SPELL_DAMAGE,${npcG(npc)},"${nom}",0xa48,${pjG(0)},"Pj0",0x514,${id},"${hz}",0x10,900,0,16,0,0,0,nil,nil,nil`),
    muere: (s, npc, nom) => l.linea(`${hora(s)}UNIT_DIED,0x0000000000000000,nil,0x80000000,${npcG(npc)},"${nom}",0xa48`),
    caen: (s) => { for (let i = 0; i < n; i++) l.linea(`${hora(s + i / 100)}UNIT_DIED,0x0000000000000000,nil,0x80000000,${pjG(i)},"Pj${i}",0x514`); },
    fin: () => l.fin(),
  };
  return o;
}
prueba('Putricidio interviene en Carapútrea sin partir la pelea', () => {
  const g = guion();
  for (let s = 0; s < 100; s += 2) { g.pega(s, 36627, 'Carapútrea'); if (s % 10 === 0) g.golpea(s + 1, 36678, 'Profesor Putricidio', 72550, 'Moco maleable'); }
  g.muere(100, 36627, 'Carapútrea');
  const r = g.fin();
  assert.deepEqual(r.peleas.map(p => [p.clave, p.resultado]), [['icc-rotface', 'muerte']]);
  assert.ok(r.peleas[0].duracion > 95000);
});
prueba('si Putricidio ya estaba activo, Panzachancro empieza igual', () => {
  const g = guion();
  g.golpea(0, 36678, 'Profesor Putricidio', 72550, 'Moco maleable');
  for (let s = 1; s < 60; s += 2) { g.pega(s, 36626, 'Panzachancro'); g.golpea(s + 1, 36678, 'Profesor Putricidio', 72550, 'Moco maleable'); }
  g.muere(60, 36626, 'Panzachancro');
  assert.deepEqual(g.fin().peleas.map(p => [p.clave, p.resultado]), [['icc-festergut', 'muerte']]);
});
prueba('Rey Exánime: Furia de la Agonía de Escarcha es la victoria, no un wipe', () => {
  const g = guion();
  for (let s = 0; s < 60; s += 2) g.pega(s, 36597, 'El Rey Exánime');
  g.lanza(60, 36597, 'El Rey Exánime', 72350, 'Furia de la Agonía de Escarcha'); g.caen(63);
  for (let s = 210; s < 260; s += 2) g.pega(s, 36597, 'El Rey Exánime');
  g.muere(260, 36597, 'El Rey Exánime');
  const r = g.fin();
  assert.equal(r.peleas.length, 1); assert.equal(r.peleas[0].resultado, 'muerte'); assert.equal(r.peleas[0].muertes.length, 0);
});
prueba('Rey Exánime: un intento abandonado no cuenta como victoria', () => {
  const g = guion();
  for (let s = 0; s < 60; s += 2) g.pega(s, 36597, 'El Rey Exánime');
  assert.equal(g.fin().peleas[0].resultado, 'wipe');
});
prueba('Halion muere cuando muere su controlador', () => {
  const g = guion();
  for (let s = 0; s < 60; s += 2) g.pega(s, s < 30 ? 39863 : 40142, 'Halion');
  g.muere(60, 40146, 'Controlador de Halion');
  assert.deepEqual(g.fin().peleas.map(p => [p.clave, p.resultado]), [['rs-halion', 'muerte']]);
});
prueba('Valithria: gana al lanzar Ira de Caminasueños y se ignoran los tanteos', () => {
  const g = guion();
  for (let s = 0; s < 20; s += 2) g.pega(s, 36789, 'Valithria Caminasueños', 3);
  for (let s = 80; s < 140; s += 2) g.pega(s, 36789, 'Valithria Caminasueños');
  g.lanza(140, 36789, 'Valithria Caminasueños', 71189, 'Ira de Caminasueños');
  const r = g.fin();
  assert.equal(r.peleas.length, 1); assert.equal(r.peleas[0].resultado, 'muerte'); assert.equal(r.peleas[0].estimado, false);
});
prueba('deduce tamaño y dificultad por los hechizos del jefe', () => {
  for (const [id, tam, dif] of [[69146, 10, 'Normal'], [70823, 25, 'Normal'], [70824, 10, 'Heroico'], [70825, 25, 'Heroico']]) {
    const g = guion();
    for (let s = 0; s < 40; s += 2) { g.pega(s, 36612, 'Lord Tuétano'); g.golpea(s + 1, 36612, 'Lord Tuétano', id, 'Llama fría'); }
    g.muere(40, 36612, 'Lord Tuétano');
    const p = g.fin().peleas[0];
    assert.deepEqual([p.tam, p.dificultad, p.dificultadDelLog], [tam, dif, true]);
  }
});
prueba('la Marca del cazador antes del combate no arranca el reloj', () => {
  const l = crearLector({ anio: 2026 }), J = npcG(36612);
  const marca = (h) => l.linea(`12/8 ${h}  SPELL_AURA_APPLIED,${pjG(0)},"Pj0",0x514,${J},"Lord Tuétano",0xa48,53338,"Marca del cazador",0x1,DEBUFF`);
  marca('21:00:00.000'); marca('21:00:25.000');
  for (let s = 40; s < 60; s++) for (const i of [0, 1]) l.linea(`12/8 21:00:${s}.000  SPELL_DAMAGE,${pjG(i)},"Pj${i}",0x514,${J},"Lord Tuétano",0xa48,42842,"Descarga de Escarcha",0x10,5000,0,16,0,0,0,nil,nil,nil`);
  l.linea(`12/8 21:01:00.000  UNIT_DIED,0x0000000000000000,nil,0x80000000,${J},"Lord Tuétano",0xa48`);
  const r = l.fin();
  assert.equal(r.peleas.length, 1); assert.equal(r.peleas[0].duracion, 20000);
});
// ---- Batalla naval y Campeones de facción: nadie que se llame jefe muere o no se sabe cuáles saldrán
const naval = (caen, trasTocar) => {
  const l = crearLector({ anio: 2026 }), M = '0xF13000915F000001', R = '0xF1300092A4000001', C = '0xF150008FE7000001';
  const h = (s) => `12/8 21:${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}.000  `, fin = ',0x1,900,0,1,0,0,0,nil,nil,nil';
  for (let s = 0; s < 150; s++) {
    if (s % 5 === 0) l.linea(h(s) + `SPELL_DAMAGE,0xF130009072000001,"Soldado mortero",0xa48,${M},"Martillo de Orgrim",0xa18,70383,"Brea ardiente"${fin}`);
    if (s >= 20 && s <= 140 && s % 8 === 4) l.linea(h(s) + `SPELL_DAMAGE,${C},"Cañón de nave de guerra de la Horda",0x1114,${R},"El Rompecielos",0xa18,70173,"Disparo de cañón"${fin}`);
    l.linea(h(s) + `SPELL_DAMAGE,${pjG(s % 10)},"Pj${s % 10}",0x514,0xF130009072000001,"Soldado mortero",0xa48,42842,"Descarga de Escarcha",0x10,5000,0,16,0,0,0,nil,nil,nil`);
  }
  for (let i = 0; i < caen; i++) l.linea(h(151) + `UNIT_DIED,0x0000000000000000,nil,0x80000000,${pjG(i)},"Pj${i}",0x514`);
  // la banda sigue pegando a otros enemigos: no alarga la pelea
  for (let s = 152; s < 200; s += 2) l.linea(h(s) + `SPELL_DAMAGE,${pjG(9)},"Pj9",0x514,0xF130009072000002,"Otro",0xa48,42842,"Descarga de Escarcha",0x10,5000,0,16,0,0,0,nil,nil,nil`);
  return l.fin().peleas;
};
prueba('la Batalla naval va del primer al último cañonazo y cuenta como ganada', () => {
  const r = naval(1); assert.equal(r.length, 1);
  assert.deepEqual([r[0].clave, r[0].nombre, r[0].resultado, r[0].duracion, r[0].estimado, r[0].banda], ['icc-gunship', 'Batalla naval', 'muerte', 120000, true, 'Ciudadela de la Corona de Hielo']);
});
prueba('si la nave de la banda explota, es un wipe', () => assert.deepEqual(naval(10).map(p => [p.clave, p.resultado]), [['icc-gunship', 'wipe']]));
const { construirFilas } = await import('../web/js/nucleo/filas.js'), filasNave = await construirFilas({ exp: 3, peleas: naval(1) }, { id: 'x' }, () => 50, new Set());
prueba('la Batalla naval cuenta como jefe muerto, sin entrar en los rankings de daño', () => { assert.equal(filasNave.peleas[0].resultado, 'muerte'); assert.ok(filasNave.parses.length === 10 && filasNave.parses.every(x => x.metrica === null && x.percentil === null && x.nota > 0)); });
prueba('los Campeones de facción acaban cuando caen todos los que salieron', () => {
  const ids = [34461, 34465, 34467, 34468, 34469, 34470, 34472], g = guion();
  for (let s = 0; s < 60; s++) g.pega(s, ids[s % ids.length], 'Campeón ' + s % ids.length);
  ids.slice(0, 6).forEach((n, i) => g.muere(60 + i, n, 'Campeón ' + i)); g.pega(70, ids[6], 'Campeón 6'); g.muere(80, ids[6], 'Campeón 6');
  const r = g.fin().peleas; assert.deepEqual(r.map(p => [p.clave, p.nombre, p.resultado, p.duracion]), [['toc-champions', 'Campeones de facción', 'muerte', 80000]]);
});
prueba('deduce la raza por las habilidades raciales, y el addon pone el sexo', () => {
  const lineas = readFileSync(join(raiz, 'ejemplos/WoWCombatLog-ejemplo.txt'), 'utf8').split('\n'), i = lineas.findIndex(x => /SPELL_DAMAGE,0x[0-9A-F]+,"Navaja"/.test(x)), k = lineas.findIndex(x => /SPELL_DAMAGE,0x[0-9A-F]+,"Brontar"/.test(x));
  const racial = (x, id, n) => x.replace(/SPELL_DAMAGE,(.*?),(".*?"),(0x\w+),.*$/s, `SPELL_CAST_SUCCESS,$1,$2,$3,0x0000000000000000,nil,0x80000000,${id},"${n}",0x1`);
  lineas.splice(i, 0, racial(lineas[i], 20572, 'Furia sangrienta')); lineas.splice(k + (k > i), 0, racial(lineas[k + (k > i)], 20549, 'Pisotón de guerra'));
  const lee = (addon) => { const l = crearLector({ anio: 2026 }); lineas.forEach(x => l.linea(x)); if (addon) l.aplicarAddon(addon); return l.fin(); };
  const de = (x, n) => x.peleas[0].jugadores.find(f => f.nombre === n).raza, a = lee(), b = lee({ jugadores: [{ nombre: 'Navaja', raza: 'orc', sexo: 'f' }, { nombre: 'Brontar', raza: 'human', sexo: 'm' }, { nombre: 'Lumina', raza: 'draenei', sexo: 'f' }, { nombre: 'Osiris', raza: '<b>', sexo: 'f' }] });
  assert.deepEqual(['Navaja', 'Brontar', 'Lumina'].map(n => de(a, n)), ['orc', 'tauren', null]);
  assert.deepEqual(['Navaja', 'Brontar', 'Lumina', 'Osiris'].map(n => de(b, n)), ['orc-f', 'tauren', 'draenei-f', null]); // si no cuadran, manda lo que se vio esa noche
  assert.equal(a.jugadores.find(x => x.nombre === 'Navaja').raza, 'orc');
});
prueba('separa las noches de un mismo archivo', () => {
  const g = guion();
  const pelea = () => { for (let s = 0; s < 40; s += 2) g.pega(s, 36612, 'Lord Tuétano'); g.caen(40); };
  pelea(); g.salto(1); pelea(); g.salto(48); pelea();
  const n = separarNoches(g.fin());
  assert.deepEqual(n.map(x => x.peleas.map(p => [p.id, p.intento])), [[[1, 1], [2, 2]], [[1, 1]]]);
  assert.equal(n[1].jugadores.length, 10); assert.ok(n[1].inicio > n[0].fin);
});

console.log(`\n${ok} pruebas correctas.`);
