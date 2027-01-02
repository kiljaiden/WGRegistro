// Descargas de los addons que alimentan la página. Versiones y tamaños los escribe herramientas/empaquetar.py en descargasGen.js
import { esc } from '../util.js';
import { PAQUETES } from '../nucleo/descargasGen.js';
const mb = (b) => b > 1e6 ? (b / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.round(b / 1024) + ' KB';
const baja = (k, t, c = 'btn prim') => `<a class="${c}" href="descargas/${PAQUETES[k].archivo}" download>${t}</a>`, dato = (k) => `<span class="vacio">Versión ${esc(PAQUETES[k].version)} · ${mb(PAQUETES[k].peso)}</span>`;
export async function render(app) {
  app.innerHTML = `<div class="titulo-pag"><h1>Descargas</h1></div>
  <div class="bajar">
    <article class="panel baja rp"><img src="img/addons/raiderpoints.webp" alt="" width="320" height="320"><div><h2>RaiderPoints</h2><p>Puntos por cada jefe de banda y de mazmorra, con 13 rangos, medallas y clasificación. Se comparte solo con los demás jugadores que lo usan.</p>
      <p class="juntas">${baja('RaiderPoints', 'Descargar RaiderPoints')}${dato('RaiderPoints')}</p>
      <p class="juntas"><img src="img/addons/raiderpoints-lite-p.webp" alt="" width="40" height="40">${baja('RaidPoints', 'Descargar la versión Lite', 'btn')}${dato('RaidPoints')}</p><p class="vacio">La Lite lleva lo esencial en una sola ventana y comparte los puntos con la completa. Con una basta. <a href="#/raiderpoints">Ver la clasificación</a></p></div></article>
    <article class="panel baja cdg"><img src="img/addons/campanas.webp" alt="" width="320" height="320"><div><h2>Campañas de Guerra</h2><p>Jugador contra jugador en mundo abierto: 58 frentes, operaciones, 15 minieventos, el caso de la semana y el rastreo de los campos de batalla.</p>
      <p class="juntas">${baja('CampanasDeGuerra', 'Descargar Campañas de Guerra')}${dato('CampanasDeGuerra')}</p><p class="vacio"><a href="#/campanas">Ver qué frentes están en guerra</a></p></div></article>
    <article class="panel baja wgl"><img src="img/addons/wargameslogs.webp" alt="" width="320" height="320"><div><h2>WargamesLogs</h2><p>Graba tus bandas solo al entrar y apunta la especialización, el equipo y la dificultad de cada pelea.</p>
      <p class="juntas">${baja('WGRegistro-3.3.5', 'Descargar WargamesLogs')}${dato('WGRegistro-3.3.5')}</p><p class="vacio">Otras versiones del juego: ${['2.4.3', '4.3.4', '5.4.8', '7.3.5'].map(v => baja('WGRegistro-' + v, v, '')).join(' · ')}</p></div></article>
  </div>
  <div class="panel"><h2>Cómo se instalan</h2><ol><li>Cierra el juego y descomprime el zip.</li><li>Copia la carpeta que sale en <code>Interface\\AddOns</code>, dentro de la carpeta de tu WoW. Si ya la tenías, acepta reemplazar: tus puntos no se pierden.</li><li>Entra al juego y, en la pantalla de personajes, pulsa «Accesorios» y comprueba que está marcado.</li><li>Después de jugar, <a href="#/subir?con=addons">sube tus datos</a> para salir en las clasificaciones.</li></ol>
  <p class="vacio">RaiderPoints y Campañas de Guerra son para WoW 3.3.5a. Creados por Don Arequipa, líder de la Comunidad Wargames.</p></div>`;
}
