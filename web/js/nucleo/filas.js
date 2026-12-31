// WG Registro - convierte un informe en filas para la base de datos (peleas y parses).
import { calcularNota, danoEvitable } from './nota.js';

export function metricaDe(rol) { return rol === 'sanador' ? 'hps' : 'dps'; }

export function cubeta(p, f) {
  return [p.clave, p.tam, p.dificultad, f.clase, f.spec].join('|');
}

// percentilDe(cubeta, metrica, valor) -> 0..100 o null (puede ser async)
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
      const met = metricaDe(f.rol);
      const valor = met === 'hps' ? f.hps : f.dps;
      const perc = p.resultado === 'muerte' && f.clase ? await percentilDe(cubeta(p, f), met, valor) : null;
      const nota = calcularNota(f, p, perc, evitables);
      f.nota = nota.total;
      f.notaPartes = nota.partes;
      f.percentil = perc;
      parses.push({
        informe_id: meta.id, pelea_id: p.id, clave: p.clave, encuentro: p.nombre, banda: p.banda,
        exp: informe.exp, tam: p.tam, dificultad: p.dificultad, resultado: p.resultado,
        duracion: p.duracion, fecha: new Date(p.inicio).toISOString(),
        personaje: f.nombre, guid: f.guid, reino: meta.reino || null, guild: meta.guild || null,
        clase: f.clase, spec: f.spec, rol: f.rol, metrica: met,
        dps: Math.round(f.dps), hps: Math.round(f.hps), dano: f.dano, sanacion: f.sanacion,
        activo: Math.round((f.activoPct || 0) * 1000) / 10, muertes: f.muertes,
        interrupciones: f.interrupciones, disipaciones: f.disipaciones, resurrecciones: f.resurrecciones,
        evitable: danoEvitable(f, evitables), nota: nota.total, percentil: perc == null ? null : Math.round(perc),
      });
    }
  }
  return { peleas, parses };
}

// percentil local: porcentaje de valores por debajo (los empates cuentan la mitad)
export function percentilLocal(valores, v) {
  if (!valores.length) return null;
  let menores = 0, iguales = 0;
  for (const x of valores) { if (x < v) menores++; else if (x === v) iguales++; }
  return (menores + iguales * 0.5) / valores.length * 100;
}
