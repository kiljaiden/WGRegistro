// Genera un WoWCombatLog.txt de ejemplo con formato 3.3.5 (Warmane) para probar WargamesLogs sin entrar al juego.
// Banda de 10: Lord Marrowgar (muerte), Lady Deathwhisper (wipe y luego muerte).
// Uso: node herramientas/generar-log.mjs ejemplos/WoWCombatLog-ejemplo.txt

import { writeFileSync } from 'node:fs';

let semilla = 1234567;
const rnd = () => { semilla = (semilla * 1103515245 + 12345) & 0x7fffffff; return semilla / 0x7fffffff; };
const entre = (a, b) => Math.floor(a + rnd() * (b - a + 1));
const elegir = (arr) => arr[Math.floor(rnd() * arr.length)];

const hex = (n, w) => n.toString(16).toUpperCase().padStart(w, '0');
const guidJug = (i) => '0x07000000' + hex(0x100000 + i, 8).slice(-8);
const guidNpc = (npc, spawn) => '0xF13000' + hex(npc, 4) + hex(spawn, 6);
const guidPet = (i) => '0xF1400' + hex(0x2A000 + i, 5) + '000' + hex(i, 3);
const NADIE = '0x0000000000000000';

const FJ = '0x514', FMIO = '0x511', FPET = '0x1114', FNPC = '0xa48';

const lineas = [];
function fecha(t) {
  const d = new Date(t);
  const p2 = (n) => String(n).padStart(2, '0');
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()} ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}:${p2(d.getUTCSeconds())}.${String(d.getUTCMilliseconds()).padStart(3, '0')}`;
}
function q(s) { return `"${s}"`; }
function ev(t, nombre, src, dst, ...resto) {
  const s = src ? [src.g, q(src.n), src.f] : [NADIE, 'nil', '0x80000000'];
  const d = dst ? [dst.g, q(dst.n), dst.f] : [NADIE, 'nil', '0x80000000'];
  lineas.push([t, lineas.length, `${fecha(t)}  ${[nombre, ...s, ...d, ...resto].join(',')}`]);
}
const sp = (id, nombre, esc = '0x1') => [id, q(nombre), esc];
const dano = (v, sobre = -1, esc = 1, crit = false) => [v, sobre, esc, 0, 0, 0, crit ? 1 : 'nil', 'nil', 'nil'];
const cura = (v, sobre, crit = false) => [v, sobre, 0, crit ? 1 : 'nil'];

// ---------------------------------------------------------------- banda
const B = [
  { n: 'Brontar', clase: 'WARRIOR', rol: 't', hech: [[47488, 'Embate con escudo', 4200, 6800], [47498, 'Devastar', 2500, 4200], [57823, 'Revancha', 3000, 4500]], cast: 47488 },
  { n: 'Osiris', clase: 'PALADIN', rol: 't2', hech: [[53595, 'Martillo del honrado', 3000, 5200], [61411, 'Escudo de rectitud', 3500, 6000], [48819, 'Consagración', 1200, 1800]] },
  { n: 'Lumina', clase: 'PRIEST', rol: 'h', curas: [[48066, 'Palabra de poder: escudo'], [53007, 'Penitencia', 4500, 7000], [48071, 'Sanación relámpago', 4000, 6500]] },
  { n: 'Raizverde', clase: 'DRUID', rol: 'h', curas: [[53251, 'Crecimiento salvaje', 2000, 3200], [48441, 'Rejuvenecimiento', 1800, 2800], [50464, 'Nutrir', 4000, 6000]] },
  { n: 'Aguamar', clase: 'SHAMAN', rol: 'h', curas: [[61301, 'Mareas Vivas', 3500, 5000], [55459, 'Sanación en cadena', 3000, 5200], [49284, 'Escudo de tierra', 2000, 2500]] },
  { n: 'Kiljaiden', clase: 'MAGE', rol: 'd', hech: [[42833, 'Bola de Fuego', 9000, 14000], [42891, 'Piroexplosión', 12000, 19000], [55362, 'Bomba viva', 6000, 9000], [12654, 'Ignición', 1500, 3000]], f: FMIO, mult: 1.1 },
  { n: 'Sombranegra', clase: 'WARLOCK', rol: 'd', hech: [[47809, 'Descarga de las Sombras', 7000, 11000], [59164, 'Devastar', 8000, 11000], [47843, 'Aflicción inestable', 2500, 3500], [47813, 'Corrupción', 2000, 3200]], mult: 1.0 },
  { n: 'Flechazo', clase: 'HUNTER', rol: 'd', hech: [[53209, 'Disparo de quimera', 8000, 12000], [49050, 'Disparo apuntado', 9000, 13000], [49052, 'Disparo firme', 4500, 6500], [75, 'Disparo automático', 3000, 4500]], mult: 0.95, mascota: 'Garra' },
  { n: 'Navaja', clase: 'ROGUE', rol: 'd', hech: [[48638, 'Golpe siniestro', 4500, 7000], [48668, 'Eviscerar', 9000, 14000], [57965, 'Veneno instantáneo', 1800, 2800], [51690, 'Matanza', 5000, 8000]], mult: 0.9 },
  { n: 'Escarcha', clase: 'DEATHKNIGHT', rol: 'd', hech: [[55268, 'Golpe de Escarcha', 6000, 10000], [51425, 'Arrasar', 8000, 13000], [51411, 'Explosión aullante', 5000, 8000], [55095, 'Fiebre de Escarcha', 1500, 2500]], mult: 0.85 },
];
B.forEach((j, i) => { j.g = guidJug(i + 1); j.f = j.f || FJ; });
const tanque = B[0];
const pet = { g: guidPet(1), n: 'Garra', f: FPET };
const cazador = B.find(j => j.mascota);

// ---------------------------------------------------------------- simulación de un intento
function intento(t0, jefe, duracion, opc) {
  const vivos = new Set(B.map(j => j.n));
  const muertes = opc.muertes || {}; // nombre -> segundo
  const fin = t0 + duracion * 1000;
  // pull: pociones y mascota
  ev(t0 - 1500, 'SPELL_CAST_SUCCESS', cazador, pet, ...sp(48990, 'Aliviar mascota', '0x1'));
  ev(t0 - 1500, 'SPELL_AURA_APPLIED', cazador, pet, ...sp(48990, 'Aliviar mascota', '0x1'), 'BUFF');
  for (const j of B.filter(x => x.rol === 'd').slice(0, 3)) ev(t0 - 800, 'SPELL_CAST_SUCCESS', j, null, ...sp(53908, 'Velocidad'));
  let resucitado = false;
  for (let t = t0; t < fin; t += 500) {
    const seg = (t - t0) / 1000;
    for (const j of B) {
      if (!vivos.has(j.n)) continue;
      if (muertes[j.n] !== undefined && seg >= muertes[j.n]) {
        // golpe mortal
        const sp2 = opc.mortal(j);
        ev(t, 'SPELL_DAMAGE', jefe, j, ...sp(sp2[0], sp2[1], '0x20'), ...dano(25000, 4321, 32));
        ev(t + 10, 'UNIT_DIED', null, j);
        vivos.delete(j.n);
        continue;
      }
      // ¿le toca actuar? (cada ~1.5 s)
      if (rnd() > 0.34) continue;
      if (j.hech) {
        const h = elegir(j.hech);
        const crit = rnd() < 0.3;
        let v = entre(h[2], h[3]) * (j.mult || 1) * (crit ? 2 : 1);
        v = Math.round(v);
        if (h[0] !== 75 && h[0] !== 12654 && h[0] !== 55095 && h[0] !== 57965) ev(t, 'SPELL_CAST_SUCCESS', j, jefe, ...sp(h[0], h[1], '0x4'));
        if (rnd() < 0.05) ev(t + 5, 'SPELL_MISSED', j, jefe, ...sp(h[0], h[1], '0x4'), 'RESIST');
        else ev(t + 5, h[0] === 75 ? 'RANGE_DAMAGE' : 'SPELL_DAMAGE', j, jefe, ...sp(h[0], h[1], '0x4'), ...dano(v, 0, 4, crit));
      } else if (j.curas) {
        const h = elegir(j.curas);
        const obj = rnd() < 0.5 ? tanque : elegir(B.filter(x => vivos.has(x.n)));
        ev(t, 'SPELL_CAST_SUCCESS', j, obj, ...sp(h[0], h[1], '0x2'));
        if (h[2]) {
          const v = entre(h[2], h[3]); const sobre = rnd() < 0.4 ? entre(0, v * 0.6) : 0;
          ev(t + 5, 'SPELL_HEAL', j, obj, ...sp(h[0], h[1], '0x2'), ...cura(v, Math.round(sobre), rnd() < 0.25));
        } else {
          ev(t + 5, 'SPELL_AURA_APPLIED', j, obj, ...sp(h[0], h[1], '0x2'), 'BUFF');
        }
        if (rnd() < 0.15) ev(t + 7, 'SPELL_DAMAGE', j, jefe, ...sp(48123, 'Castigo', '0x2'), ...dano(entre(1500, 2500)));
      }
    }
    // mascota del cazador
    if (vivos.has(cazador.n) && rnd() < 0.3) ev(t + 3, 'SWING_DAMAGE', pet, jefe, ...dano(entre(1200, 2200)));
    // el jefe pega al tanque
    if (t % 2000 === 0) {
      if (rnd() < 0.25) ev(t + 1, 'SWING_MISSED', jefe, tanque, elegir(['DODGE', 'PARRY', 'BLOCK']));
      else ev(t + 1, 'SWING_DAMAGE', jefe, tanque, ...dano(entre(9000, 16000)));
    }
    // mecánicas
    if (t % 3000 === 0 && rnd() < 0.5) {
      const obj = elegir(B.filter(x => vivos.has(x.n) && x !== tanque));
      if (obj) {
        const m = elegir(opc.mecanicas);
        ev(t + 2, m[2] ? 'SPELL_DAMAGE' : 'SPELL_PERIODIC_DAMAGE', jefe, obj, ...sp(m[0], m[1], '0x20'), ...dano(entre(m[3], m[4]), 0, 32));
      }
    }
    // interrupciones y disipaciones
    if (opc.adds && t % 10000 === 0 && seg > 5) {
      const add = { g: guidNpc(37949, 0x100 + seg), n: 'Partidario del Culto', f: FNPC };
      const quien = elegir([B[8], B[4], B[5]].filter(x => vivos.has(x.n)));
      if (quien) {
        const corte = quien.n === 'Navaja' ? [1766, 'Patada'] : quien.n === 'Aguamar' ? [57994, 'Corte de viento'] : [2139, 'Contrahechizo'];
        ev(t + 100, 'SPELL_CAST_START', add, null, ...sp(71420, 'Descarga de Escarcha', '0x10'));
        ev(t + 400, 'SPELL_CAST_SUCCESS', quien, add, ...sp(corte[0], corte[1], '0x1'));
        ev(t + 400, 'SPELL_INTERRUPT', quien, add, ...sp(corte[0], corte[1], '0x1'), 71420, q('Descarga de Escarcha'), '0x10');
      }
      const disp = B[2];
      if (vivos.has(disp.n)) {
        const obj = elegir(B.filter(x => vivos.has(x.n)));
        ev(t + 600, 'SPELL_DISPEL', disp, obj, ...sp(988, 'Disipar magia', '0x2'), 71237, q('Maldición de letargo'), '0x20', 'DEBUFF');
      }
    }
    // Fingir muerte del cazador (no es una muerte real)
    if (opc.fingir && seg === opc.fingir) {
      ev(t, 'SPELL_CAST_SUCCESS', cazador, null, ...sp(5384, 'Fingir muerte'));
      ev(t + 20, 'UNIT_DIED', null, cazador);
    }
    // resurrección en combate
    if (opc.brez && !resucitado && muertes[opc.brez] !== undefined && seg >= muertes[opc.brez] + 15) {
      const druida = B[3]; const obj = B.find(x => x.n === opc.brez);
      ev(t, 'SPELL_CAST_SUCCESS', druida, obj, ...sp(48477, 'Renacer', '0x8'));
      ev(t + 10, 'SPELL_RESURRECT', druida, obj, ...sp(48477, 'Renacer', '0x8'));
      vivos.add(obj.n); delete muertes[opc.brez]; resucitado = true;
    }
    if (vivos.size === 0) return t;
  }
  if (opc.muere) ev(fin, 'UNIT_DIED', null, jefe);
  return fin;
}

// ---------------------------------------------------------------- guion
let t = Date.UTC(2026, 11, 29, 21, 0, 0, 0);
// basura antes del primer jefe
const basura = { g: guidNpc(37007, 0x10), n: 'Deathbound Ward', f: FNPC };
for (let i = 0; i < 40; i++) {
  ev(t + i * 700, 'SPELL_DAMAGE', B[5], basura, ...sp(42833, 'Bola de Fuego', '0x4'), ...dano(entre(9000, 14000)));
}
ev(t + 30000, 'UNIT_DIED', null, basura);
t += 90000;

const marrowgar = { g: guidNpc(36612, 0x2A1), n: 'Lord Tuétano', f: FNPC };
const mecMarrow = [[69146, 'Llama fría', false, 6000, 9000], [69075, 'Tormenta ósea', true, 3000, 5000], [69057, 'Púa ósea', true, 7000, 9000]];
t = intento(t, marrowgar, 185, {
  muere: true, mecanicas: mecMarrow, muertes: { Navaja: 120 }, brez: 'Navaja', fingir: 100,
  mortal: () => [69146, 'Llama fría'],
});
t += 240000;

const dw = { g: guidNpc(36855, 0x2B5), n: 'Lady Susurramuerte', f: FNPC };
const mecDw = [[71001, 'Muerte y descomposición', false, 4500, 6500], [71254, 'Descarga de las Sombras', true, 6000, 8000]];
// wipe: muere toda la banda
const muertesWipe = {};
B.forEach((j, i) => { muertesWipe[j.n] = 150 + i * 3; });
t = intento(t, dw, 200, { mecanicas: mecDw, adds: true, muertes: muertesWipe, mortal: () => [71001, 'Muerte y descomposición'] });
t += 300000;
// muerte
t = intento(t, dw, 230, { muere: true, mecanicas: mecDw, adds: true, muertes: { Escarcha: 200 }, mortal: () => [71254, 'Descarga de las Sombras'] });

const salida = process.argv[2] || 'WoWCombatLog-ejemplo.txt';
lineas.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
writeFileSync(salida, lineas.map(x => x[2]).join('\r\n') + '\r\n');
console.log(`Escritas ${lineas.length} líneas en ${salida}`);
