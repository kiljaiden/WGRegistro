// WargamesLogs - Nota WG: una sola cifra (0-100) que mezcla rendimiento, actividad, supervivencia y utilidad.
// No es solo el daño: premia estar siempre activo, no morir, esquivar mecánicas y ayudar a la banda.

import { esEvitable } from './evitables.js';

export const PESOS = { rendimiento: 50, actividad: 20, supervivencia: 20, utilidad: 10 };

// percentil: 0..100 frente a otros de la misma especialización y jefe (o null si no hay datos)
export function calcularNota(fila, pelea, percentil, evitablesPropios) {
  const dur = pelea.duracion;
  const sanador = fila.rol === 'sanador';
  const tanque = fila.rol === 'tanque';

  // 1. Rendimiento: percentil en la base de datos; si no hay, comparado con la propia banda.
  let rend = percentil;
  if (rend == null) {
    const mismos = pelea.jugadores.filter(f => f.rol === fila.rol);
    const val = (f) => sanador ? f.hps : f.dps;
    const mejor = Math.max(...mismos.map(val), 1);
    rend = Math.min(100, (val(fila) / mejor) * 100);
  }
  if (tanque && percentil == null) rend = Math.max(rend, 60);

  // 2. Actividad: tiempo lanzando o atacando.
  const act = Math.min(100, (fila.activoPct || 0) * 100 / 0.9); // 90% activo ya es nota máxima

  // 3. Supervivencia: morir pronto pesa más que morir al final; el daño evitable resta.
  let sup = 100;
  const muertes = (pelea.muertes || []).filter(m => m.guid === fila.guid);
  for (const m of muertes) sup -= 60 * (1 - Math.min(1, m.t / dur)) + 20;
  const evit = danoEvitable(fila, evitablesPropios);
  if (fila.recibido > 0) sup -= Math.min(40, (evit / Math.max(1, fila.recibido)) * 100);
  sup = Math.max(0, sup);

  // 4. Utilidad: interrupciones, disipaciones y resurrecciones en combate.
  const util = Math.min(100, fila.interrupciones * 20 + fila.disipaciones * 8 + fila.resurrecciones * 40 + (tanque ? 40 : 0));

  const total = (rend * PESOS.rendimiento + act * PESOS.actividad + sup * PESOS.supervivencia + util * PESOS.utilidad) / 100;
  return {
    total: Math.round(total),
    letra: letra(total),
    partes: { rendimiento: Math.round(rend), actividad: Math.round(act), supervivencia: Math.round(sup), utilidad: Math.round(util) },
    evitable: evit,
  };
}

export function danoEvitable(fila, propios) {
  if (!fila.recibidoPor) return fila.evitable || 0;
  let t = 0;
  for (const r of fila.recibidoPor) if (esEvitable(r.id, propios)) t += r.total;
  return t;
}

export function letra(n) {
  if (n >= 95) return 'S';
  if (n >= 85) return 'A';
  if (n >= 70) return 'B';
  if (n >= 50) return 'C';
  return 'D';
}

export function colorPercentil(p) {
  if (p == null) return '#9aa4b2';
  if (p >= 99) return '#e5cc80';
  if (p >= 95) return '#ff8000';
  if (p >= 75) return '#a335ee';
  if (p >= 50) return '#0070ff';
  if (p >= 25) return '#1eff00';
  return '#9d9d9d';
}

// Medallas del intento (se muestran junto al jugador)
export function medallas(fila, pelea, propios) {
  const m = [];
  const muerto = (pelea.muertes || []).some(x => x.guid === fila.guid);
  if (!muerto && danoEvitable(fila, propios) === 0 && fila.recibido > 0) m.push({ k: 'intocable', t: 'Intocable', d: 'Sin daño evitable y sin morir' });
  if ((fila.activoPct || 0) >= 0.95 && fila.rol !== 'tanque') m.push({ k: 'activo', t: 'Siempre activo', d: '95% o más del tiempo lanzando' });
  if (fila.interrupciones >= 5) m.push({ k: 'corta', t: 'Cortahechizos', d: '5 o más interrupciones' });
  if (fila.resurrecciones > 0) m.push({ k: 'brez', t: 'Salvavidas', d: 'Resucitó a alguien en combate' });
  if (pelea.resultado === 'wipe') {
    const vivos = pelea.jugadores.filter(f => !(pelea.muertes || []).some(x => x.guid === f.guid));
    if (vivos.length === 1 && vivos[0].guid === fila.guid) m.push({ k: 'ultimo', t: 'Último en pie', d: 'Fue el último vivo del intento' });
  }
  return m;
}
