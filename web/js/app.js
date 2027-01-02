// WargamesLogs - aplicación principal (rutas, sesión y búsqueda).
import { almacen } from './almacen.js';
import { CONFIG } from './config.js';
import { $, $$, esc, avisar, nombreJugador, etiquetaSpec, enlaceGuild } from './util.js';
import * as portada from './vistas/portada.js';
import * as subir from './vistas/inicio.js';
import * as carrera from './vistas/carrera.js';
import * as raiderpoints from './vistas/raiderpoints.js';
import * as campanas from './vistas/campanas.js';
import * as reclutamiento from './vistas/reclutamiento.js';
import * as versus from './vistas/versus.js';
import * as informes from './vistas/informes.js';
import * as informe from './vistas/informe.js';
import * as comparar from './vistas/comparar.js';
import * as rankings from './vistas/rankings.js';
import * as personaje from './vistas/personaje.js';
import * as guild from './vistas/guild.js';
import * as fama from './vistas/fama.js';
import * as calendario from './vistas/calendario.js';
import * as descargas from './vistas/descargas.js';
import * as acerca from './vistas/acerca.js';

const app = $('#app');
const ctx = { db: null, cache: new Map(), config: CONFIG };

const RUTAS = {
  '': portada, subir, carrera, raiderpoints, campanas, reclutamiento, versus, informes, informe, comparar, rankings, personaje, guild, guilds: guild, fama, calendario, descargas, acerca,
};

let paginaAnterior = null;
async function navegar() {
  const hash = location.hash.replace(/^#\/?/, '');
  const [ruta, ...resto] = hash.split('?')[0].split('/').map(decodeURIComponent);
  const vista = Object.hasOwn(RUTAS, ruta) ? RUTAS[ruta] : portada;
  $$('#menu a, .subir-m').forEach(a => a.classList.toggle('activo', a.dataset.r === ({ guild: 'guilds', informe: 'informes', personaje: 'guilds', versus: 'guilds', calendario: 'reclutamiento', fama: 'carrera' }[ruta] || ruta)));
  document.body.dataset.s = Object.hasOwn(RUTAS, ruta) ? ruta || 'portada' : 'portada'; // cada sección, con su ambiente
  $('#menu').classList.remove('abierto'); $('#abre-menu').setAttribute('aria-expanded', 'false');
  const pagina = hash.split('?')[0], misma = pagina === paginaAnterior; // solo cambió un filtro: sin parpadeo ni saltos
  paginaAnterior = pagina;
  if (!misma) app.innerHTML = '<p class="cargando">Cargando…</p>';
  try {
    await vista.render(app, resto, ctx, ruta);
  } catch (e) {
    console.error(e);
    app.innerHTML = `<div class="panel"><h2>Algo salió mal</h2><p>${esc(e.message || e)}</p><p><a href="#/">Volver al inicio</a></p></div>`;
  }
  if (!misma) window.scrollTo(0, 0);
}

async function pintarSesion() {
  const caja = $('#sesion');
  const franja = $('#franja');
  if (ctx.db.tipo === 'local') {
    caja.innerHTML = '<span class="chip" title="Los informes se guardan en este navegador">Modo local</span>';
    franja.hidden = false;
    franja.innerHTML = ctx.db.fallo
      ? `No se pudo conectar a Supabase (${esc(ctx.db.fallo)}). Los informes se guardan solo en este navegador.`
      : 'Modo de prueba: los informes se guardan solo en este navegador. Para usar tu base de datos, pon los datos de Supabase en <code>js/config.js</code>.';
    return;
  }
  const { usuario: u, miembro } = await ctx.db.sesion();
  franja.hidden = !(u && !miembro);
  if (u) {
    const m = u.user_metadata || {};
    caja.innerHTML = `<span>${esc((m.custom_claims && m.custom_claims.global_name) || m.full_name || m.name || 'Conectado')}</span><button class="btn peq" id="salir">Salir</button>`;
    $('#salir').onclick = async () => { await ctx.db.salir(); await pintarSesion(); navegar(); avisar('Sesión cerrada'); };
    if (!miembro) {
      franja.innerHTML = ctx.db.aviso ? esc(ctx.db.aviso)
        : `Solo los miembros del Discord de ${esc(CONFIG.comunidad)} pueden subir registros. <a href="${esc(CONFIG.invitacion)}" target="_blank" rel="noopener">Únete aquí</a>, sal y vuelve a entrar.`;
    }
  } else {
    caja.innerHTML = '<button class="btn peq" id="discord">Entrar con Discord</button>';
    $('#discord').onclick = () => pedirEntrada();
  }
}

export async function pedirEntrada() {
  try { sessionStorage.setItem('wg-volver', location.hash); await ctx.db.entrarDiscord(); } catch (e) { avisar('No se pudo entrar: ' + (e.message || e), 'error'); }
}
ctx.pedirEntrada = pedirEntrada;
ctx.repintar = navegar;

$('#buscador').addEventListener('submit', async (e) => {
  e.preventDefault();
  const t = $('#busqueda').value.trim();
  if (!t) return;
  cerrarSugerencias();
  location.hash = '#/guilds?buscar=' + encodeURIComponent(t);
});
$('#abre-menu').onclick = (e) => e.currentTarget.setAttribute('aria-expanded', $('#menu').classList.toggle('abierto'));
// sugerencias mientras se escribe
const sugerencias = $('#sugerencias');
let reloj = 0;
function cerrarSugerencias() { clearTimeout(reloj); reloj = 0; sugerencias.hidden = true; }
$('#busqueda').addEventListener('input', () => {
  clearTimeout(reloj);
  const t = $('#busqueda').value.trim();
  if (t.length < 2) { cerrarSugerencias(); return; }
  const mio = reloj = setTimeout(async () => {
    const r = await ctx.db.buscar(t).catch(() => null);
    if (!r || reloj !== mio) return; // ya escribió otra cosa
    const l = [...r.personajes.slice(0, 6).map(p => `<div>${nombreJugador(p)} ${p.spec ? etiquetaSpec(p) : ''} <small>${esc(p.reino || '')}</small></div>`), ...r.guilds.slice(0, 4).map(g => `<div>${enlaceGuild(g.guild, g.reino)} <small>guild · ${esc(g.reino || '')}</small></div>`)];
    sugerencias.innerHTML = l.join('') || '<div class="vacio">Nadie con ese nombre.</div>'; sugerencias.hidden = false;
  }, 250);
});
document.addEventListener('click', (e) => { if (!e.target.closest('#buscador') || e.target.closest('#sugerencias a')) cerrarSugerencias(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') cerrarSugerencias(); });

(async () => {
  ctx.db = await almacen();
  await pintarSesion();
  const volver = sessionStorage.getItem('wg-volver'); sessionStorage.removeItem('wg-volver'); // tras entrar con Discord, a donde estaba
  if (volver && !location.hash.replace(/^#\/?/, '')) history.replaceState(null, '', location.pathname + location.search + volver);
  window.addEventListener('hashchange', navegar);
  navegar();
})();
