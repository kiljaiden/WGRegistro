// Qué tiene de nuevo WG Registro
import { esc } from '../util.js';

export const NOVEDADES = [
  { ico: '⚡', t: 'Tu log no sale de tu PC', d: 'El WoWCombatLog se procesa en tu navegador. Solo se guarda el resumen, así que un log de 500 MB se convierte en unos pocos MB y se sube en segundos, sin programa aparte.' },
  { ico: '🎯', t: 'Nota WG', d: 'Una sola nota del 0 al 100 que no mide solo el daño: suma tu percentil, el tiempo que estuviste activo, si sobreviviste, el daño evitable que comiste y la ayuda a la banda.' },
  { ico: '💀', t: 'Muertes explicadas', d: 'Cada muerte con los últimos 12 segundos de golpes y curas, el golpe final y si era evitable. Y en cada wipe, quién cayó primero y por qué se perdió el intento.' },
  { ico: '👻', t: 'Comparador fantasma', d: 'Pon tu curva de daño encima de la del mejor de tu especialización, segundo a segundo, y mira en qué momento te quedas atrás y con qué hechizos.' },
  { ico: '📈', t: 'Curva de aprendizaje de la guild', d: 'Cada intento de cada jefe con la vida que le quedaba. Ves cómo la banda mejora intento a intento hasta la primera muerte.' },
  { ico: '🔥', t: 'Mecánicas evitables por votación', d: 'La comunidad marca qué hechizos de jefe se pueden esquivar. Con eso cambian el daño evitable y la Nota WG de todos.' },
  { ico: '🤝', t: 'Ranking de utilidad', d: 'No todo es daño: rankings de interrupciones, disipaciones y resurrecciones en combate para premiar a quien sostiene la banda.' },
  { ico: '🏅', t: 'Medallas por intento', d: 'Intocable, Siempre activo, Cortahechizos, Salvavidas y Último en pie aparecen solas junto a tu nombre.' },
  { ico: '🧭', t: 'Cinco versiones en un sitio', d: 'Logs de 2.4.3, 3.3.5, 4.3.4, 5.4.8 y 7.3.5, con rankings separados por versión, jefe, tamaño y dificultad.' },
  { ico: '🗓', t: 'Un informe por noche', d: 'Si tu archivo guarda meses de bandas, la web separa cada noche y tú eliges cuáles guardar. Y avisa si tu guild ya subió esa noche.' },
  { ico: '👑', t: 'Dificultad sin addon', d: 'En 3.3.5 el log no dice si fue normal o heroico: se deduce por los hechizos que lanzó cada jefe, igual que el tamaño de 10 o 25.' },
  { ico: '🧩', t: 'Addon WG Registro', d: 'Graba tu combat log solo al entrar en banda y guarda la especialización real y las mascotas, datos que los logs de 3.3.5 no traen.' },
  { ico: '❤', t: 'Vida del jefe en cada wipe', d: 'Aunque el log de 3.3.5 no trae la vida del jefe, se estima comparando con el intento en que murió, para saber cuánto faltó.' },
  { ico: '🇪🇸', t: 'Hecho en español', d: 'Pensado para la comunidad hispana de servidores privados, con los nombres de jefes y hechizos tal como salen en tu cliente.' },
];

export async function render(app) {
  app.innerHTML = `
  <div class="heroe"><img src="img/logo.png" alt=""><div><h1>Qué tiene de nuevo WG Registro</h1>
  <p>Ideas que los registros de bandas de siempre no tienen, pensadas para jugar mejor y no solo para competir por el daño.</p></div></div>
  <div class="rejilla r2">${NOVEDADES.map(n => `<div class="tarjeta novedad"><div class="ico">${n.ico}</div><div><b>${esc(n.t)}</b><p>${esc(n.d)}</p></div></div>`).join('')}</div>
  <div class="panel" style="margin-top:18px">
    <h2>Cómo se calcula la Nota WG</h2>
    <p>La nota va del 0 al 100 y se forma así:</p>
    <ul>
      <li><b>Rendimiento (50%)</b>: tu percentil de DPS (o HPS si sanas) frente a la misma especialización, jefe, tamaño y dificultad. Si todavía no hay datos, se compara con tu propia banda.</li>
      <li><b>Actividad (20%)</b>: el tiempo que pasaste lanzando o atacando. 90% o más es nota completa.</li>
      <li><b>Supervivencia (20%)</b>: morir al principio resta más que morir al final, y el daño evitable resta hasta 40 puntos.</li>
      <li><b>Utilidad (10%)</b>: interrupciones, disipaciones y resurrecciones en combate.</li>
    </ul>
    <p>Letras: S (95+), A (85+), B (70+), C (50+) y D.</p>
  </div>`;
}
