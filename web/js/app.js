// WG Registro - aplicación principal (rutas, sesión y búsqueda).
import { almacen } from './almacen.js';
import { CONFIG } from './config.js';
import { $, $$, esc, avisar } from './util.js';
import * as inicio from './vistas/inicio.js';
import * as informes from './vistas/informes.js';
import * as informe from './vistas/informe.js';
import * as comparar from './vistas/comparar.js';
import * as rankings from './vistas/rankings.js';
import * as personaje from './vistas/personaje.js';
import * as guild from './vistas/guild.js';
import * as acerca from './vistas/acerca.js';

const app = $('#app');
const ctx = { db: null, cache: new Map(), config: CONFIG };

const RUTAS = {
  '': inicio, informes, informe, comparar, rankings, personaje, guild, guilds: guild, acerca,
};

async function navegar() {
  const hash = location.hash.replace(/^#\/?/, '');
  const [ruta, ...resto] = hash.split('?')[0].split('/').map(decodeURIComponent);
  const vista = RUTAS[ruta] || inicio;
  $$('#menu a').forEach(a => a.classList.toggle('activo', a.dataset.r === (ruta === 'guild' ? 'guilds' : ruta === 'informe' ? 'informes' : ruta)));
  app.innerHTML = '<p class="cargando">Cargando…</p>';
  try {
    await vista.render(app, resto, ctx, ruta);
  } catch (e) {
    console.error(e);
    app.innerHTML = `<div class="panel"><h2>Algo salió mal</h2><p>${esc(e.message || e)}</p><p><a href="#/">Volver al inicio</a></p></div>`;
  }
  window.scrollTo(0, 0);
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
  try { await ctx.db.entrarDiscord(); } catch (e) { avisar('No se pudo entrar: ' + (e.message || e), 'error'); }
}
ctx.pedirEntrada = pedirEntrada;

$('#buscador').addEventListener('submit', async (e) => {
  e.preventDefault();
  const t = $('#busqueda').value.trim();
  if (!t) return;
  location.hash = '#/guilds?buscar=' + encodeURIComponent(t);
});

(async () => {
  ctx.db = await almacen();
  await pintarSesion();
  window.addEventListener('hashchange', navegar);
  navegar();
})();
