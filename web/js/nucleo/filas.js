// WargamesLogs - convierte un informe en filas para la base de datos (peleas y parses).
import { calcularNota, danoEvitable } from './nota.js';
import { ENCUENTRO } from './jefes.js';

export function metricaDe(rol) { return rol === 'sanador' ? 'hps' : 'dps'; }

// con qué se compara a un jugador en un jefe muerto
export function paraPosicion(p, f, reino) {
  const metrica = metricaDe(f.rol);
  return { clave: p.clave, tam: p.tam, dificultad: p.dificultad, clase: f.clase, spec: f.spec || '', metrica, valor: Math.round(f[metrica]), personaje: f.nombre, reino: reino || '' };
}

// percentilDe(pelea, jugador) -> 0..100 o null (puede ser async)
export async function construirFilas(informe, meta, percentilDe, evitables) {
  const peleas = [];
  const parses = [];
  for (const p of informe.peleas) {
    peleas.push({
      informe_id: meta.id, pelea_id: p.id, clave: p.clave, encuentro: p.nombre, banda: p.banda,
      exp: informe.exp, tam: p.tam, dificultad: p.dificultad, resultado: p.resultado,
      duracion: p.duracion, fecha: new Date(p.inicio).toISOString(), guild: meta.guild || null,
      reino: meta.reino || null, jefe_vida: p.jefeVida, intento: p.intento,
      muertes: p.muertes.length, jugadores: p.jugadores.length,
      dps_banda: Math.round(p.jugadores.reduce((x, f) => x + f.dps, 0)),
    });
    for (const f of p.jugadores) {
      const met = (ENCUENTRO[p.clave] || {}).sinMarca ? null : metricaDe(f.rol);
      const perc = met && p.resultado === 'muerte' && f.clase ? await percentilDe(p, f) : null;
      const nota = calcularNota(f, p, perc, evitables);
      f.nota = nota.total;
      f.notaPartes = nota.partes;
      f.percentil = perc;
      parses.push({
        informe_id: meta.id, pelea_id: p.id, clave: p.clave, encuentro: p.nombre, banda: p.banda,
        exp: informe.exp, tam: p.tam, dificultad: p.dificultad, resultado: p.resultado,
        duracion: p.duracion, fecha: new Date(p.inicio).toISOString(),
        personaje: f.nombre, guid: f.guid, reino: meta.reino || null, guild: meta.guild || null,
        clase: f.clase, spec: f.spec, rol: f.rol, raza: f.raza || null, metrica: met,
        dps: Math.round(f.dps), hps: Math.round(f.hps), dano: f.dano, sanacion: f.sanacion,
        activo: Math.round((f.activoPct || 0) * 1000) / 10, muertes: f.muertes,
        interrupciones: f.interrupciones, disipaciones: f.disipaciones, resurrecciones: f.resurrecciones,
        evitable: danoEvitable(f, evitables), nota: nota.total, percentil: perc == null ? null : Math.round(perc),
      });
    }
  }
  return { peleas, parses };
}
