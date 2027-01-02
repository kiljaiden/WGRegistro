// Qué tiene de nuevo WargamesLogs
import { esc } from '../util.js';

export const NOVEDADES = [
  { ico: '⚓', t: 'La Batalla naval y los Campeones', d: 'La Batalla naval de ICC ya sale en el registro, del primer al último cañonazo, y también los Campeones de facción de la Prueba del Cruzado. Si subiste antes una noche con ellos, vuelve a subirla para que cuenten.' },
  { ico: '🗺', t: 'Todas las bandas', d: 'Elige en la portada y en la carrera: Ciudadela, Sagrario Rubí, Prueba del Cruzado, Onyxia, Ulduar, Ojo de la Eternidad, Sagrario Obsidiana, Naxxramas y Archavon. Cada guild tiene su avance y su puesto en cada una.' },
  { ico: '⏳', t: 'La guerra en directo', d: 'Qué frentes, minieventos, tormentas y misiones de Campañas de Guerra hay ahora y cuáles vienen después, con la cuenta atrás y a la hora de tu país.' },
  { ico: '🏰', t: 'La banda del momento en la portada', d: 'ICC y Sagrario Rubí con sus jefes, el mejor en daño y sanación de cada uno, el récord de velocidad y las guilds que van en cabeza. Cada versión del juego tiene la suya.' },
  { ico: '🏁', t: 'La carrera', d: 'El mapa de la banda por alas con las cinco primeras guilds de cada jefe, y una barra de avance en la portada. Qué guild mató primero a cada jefe, en cada tamaño y dificultad, y qué guilds los matan más rápido.' },
  { ico: '⭐', t: 'RaiderPoints', d: 'La clasificación del addon en la web: bandas y mazmorras, por clase y reino, cuántos puntos hacen falta para estar entre los mejores y qué fichas llevan el sello verificado.' },
  { ico: '🚩', t: 'Campañas de Guerra', d: 'La campaña de cada mes con sus bandos, cazadores, conquistadores y guilds, y el Salón de la Fama de los meses pasados.' },
  { ico: '⏱', t: 'Tiempos de pelea en el juego', d: 'El addon cronometra cada jefe, te dice si vas por delante de tu récord y guarda el historial. Escribe /wgr. Mide igual que esta página.' },
  { ico: '⚖', t: 'Cara a cara', d: 'Pon juntos hasta cuatro personajes: puntos, progreso, nota y su mejor marca en cada jefe.' },
  { ico: '📣', t: 'Reclutamiento', d: 'Cada guild publica qué banda hace, qué días y qué especializaciones busca. Filtra por tu clase y encuentra sitio.' },
  { ico: '🔎', t: 'Investiga cada pelea', d: 'Beneficios y perjuicios, daño por objetivo, lanzamientos, interrupciones con detalle y todos los eventos. Elige un jugador, un enemigo, una fase o un tramo de la gráfica y las tablas se recalculan al momento.' },
  { ico: '📡', t: 'Registro en vivo', d: 'Deja la web abierta mientras juegas y cada pelea se guarda al terminar. Tu banda mira el informe entre intento e intento.' },
  { ico: '🏆', t: 'Percentiles de hoy', d: 'Tu percentil y tu puesto se recalculan con cada registro nuevo. En tu ficha ves tu mejor marca, tu mediana y tus puntos en cada banda.' },
  { ico: '🌙', t: 'La noche entera junta', d: 'Mira todas las peleas a la vez, solo los jefes muertos, solo los wipes o todos los intentos de un jefe.' },
  { ico: '⚡', t: 'Tu log no sale de tu PC', d: 'El WoWCombatLog se procesa en tu navegador. Solo se guarda lo que pasó en cada jefe, así que un log de 500 MB se convierte en unos pocos MB y se sube en segundos, sin programa aparte.' },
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
  { ico: '📋', t: 'Asistencia y progreso', d: 'Quién vino cada noche, cuánto rinde y qué puesto tiene tu guild frente a las demás en cada banda.' },
  { ico: '🔒', t: 'Tú decides quién lo ve', d: 'Cada informe puede ser público, solo para quien tenga el enlace, o privado. Los dos últimos no cuentan en los rankings.' },
  { ico: '🧩', t: 'Addon WargamesLogs', d: 'Graba tu combat log solo al entrar en banda y guarda la especialización real y las mascotas, datos que los logs de 3.3.5 no traen.' },
  { ico: '❤', t: 'Vida del jefe en cada wipe', d: 'Aunque el log de 3.3.5 no trae la vida del jefe, se estima comparando con el intento en que murió, para saber cuánto faltó.' },
  { ico: '🇪🇸', t: 'Hecho en español', d: 'Pensado para la comunidad hispana de servidores privados, con los nombres de jefes y hechizos tal como salen en tu cliente.' },
];

export async function render(app) {
  app.innerHTML = `
  <div class="heroe"><img src="img/logo.png" alt=""><div><h1>Qué tiene de nuevo WargamesLogs</h1>
  <p>Ideas que los registros de bandas de siempre no tienen, pensadas para jugar mejor y no solo para competir por el daño.</p></div></div>
  <div class="rejilla r2">${NOVEDADES.map(n => `<div class="tarjeta novedad"><div class="ico">${n.ico}</div><div><b>${esc(n.t)}</b><p>${esc(n.d)}</p></div></div>`).join('')}</div>
  <div class="panel" style="margin-top:18px">
    <h2>Cómo se calcula la Nota WG</h2>
    <p>La nota va del 0 al 100 y se forma así:</p>
    <ul>
      <li><b>Rendimiento (50%)</b>: tu percentil de DPS (o HPS si sanas) frente a la misma especialización, jefe, tamaño y dificultad, el día en que se subió el registro. Si todavía no hay datos, se compara con tu propia banda.</li>
      <li><b>Actividad (20%)</b>: el tiempo que pasaste lanzando o atacando. 90% o más es nota completa.</li>
      <li><b>Supervivencia (20%)</b>: morir al principio resta más que morir al final, y el daño evitable resta hasta 40 puntos.</li>
      <li><b>Utilidad (10%)</b>: interrupciones, disipaciones y resurrecciones en combate.</li>
    </ul>
    <p>Letras: S (95+), A (85+), B (70+), C (50+) y D.</p>
  </div>`;
}
