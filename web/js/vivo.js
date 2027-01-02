// WargamesLogs - registro en vivo: mientras juegas, guarda cada pelea al terminar. Solo hay uno a la vez y sigue aunque cambies de página.
import { esc, num, avisar } from './util.js';
import { yaSubido } from './almacen.js';

let S = null;
export const activo = () => S;
export const sePuede = () => typeof window.showOpenFilePicker === 'function' && typeof CompressionStream !== 'undefined';
const avisarSalida = (e) => { e.preventDefault(); e.returnValue = ''; };

// opciones: { entero, exp, dificultad }; meta: { titulo, guild, reino, visibilidad }
export async function empezar(ctx, meta, opciones) {
  if (S) return;
  const [acceso] = await window.showOpenFilePicker({ types: [{ description: 'WoWCombatLog', accept: { 'text/plain': ['.txt'] } }] });
  if (S) return;
  arrancar(ctx, meta, opciones, acceso, new Worker(new URL('./lectorWorker.js', import.meta.url), { type: 'module' }));
}

export function arrancar(ctx, meta, opciones, acceso, worker) {
  S = { ctx, meta: { ...meta, en_vivo: true }, worker, lineas: 0, peleas: 0, guardado: false, subidas: new Set(), siguiente: null, ocupado: false, error: null, terminando: false };
  const s = S;
  worker.onmessage = ({ data: m }) => {
    if (m.tipo === 'progreso' || m.tipo === 'latido') { s.lineas = m.lineas; s.leyendo = m.tipo === 'progreso' ? m.valor : null; pintar(); }
    else if (m.tipo === 'vivo' || m.tipo === 'final') { s.siguiente = { informe: m.informe, final: m.tipo === 'final' }; guardar(s); }
    else if (m.tipo === 'error') falla(s, m.mensaje);
  };
  worker.onerror = (e) => falla(s, e.message);
  worker.postMessage({ acceso, opciones });
  window.addEventListener('beforeunload', avisarSalida);
  pintar();
}
// dejó de poder leerse el archivo: lo ya guardado se queda
async function falla(s, mensaje) {
  s.error = 'No se pudo seguir leyendo el archivo: ' + mensaje;
  avisar(s.error, 'error');
  s.siguiente ||= { informe: s.ultimo || null, final: true };
  s.siguiente.final = true;
  guardar(s);
}

async function guardar(s) {
  if (s.ocupado || !s.siguiente) return;
  const { informe, final } = s.siguiente;
  s.siguiente = null; s.ocupado = true; pintar();
  try {
    if (informe) {
      const { meta } = s, db = s.ctx.db;
      meta.en_vivo = !final;
      meta.titulo ||= informe.peleas[0].banda + ' ' + informe.peleas[0].tam;
      if (!s.guardado) {
        const previo = await yaSubido(db, informe, meta.guild);
        if (previo) avisar(`Tu guild ya tiene un informe de esta noche («${previo.titulo}»): con este contará doble.`, 'error');
        await db.guardarInforme(informe, meta); s.guardado = true;
      } else {
        // al terminar se suben todas otra vez: lo aprendido después (de quién es cada mascota) las completa
        await db.actualizarInforme(informe, meta, final ? informe.peleas : informe.peleas.filter(p => !s.subidas.has(p.id)));
      }
      for (const p of informe.peleas) s.subidas.add(p.id);
      s.peleas = informe.peleas.length; s.ultimo = informe;
      s.ctx.cache.delete(meta.id); if (s.ctx.evInforme === meta.id) s.ctx.evInforme = null;
      if (s.alGuardar) s.alGuardar(meta.id);
    }
    s.error = null;
    if (final) return cerrar(s);
  } catch (e) {
    console.error(e);
    s.error = 'No se pudo guardar (' + (e.message || e) + '). Lo intento otra vez en 30 segundos.';
    s.siguiente ||= { informe, final };
    setTimeout(() => guardar(s), s.reintento ?? 30000);
  } finally { s.ocupado = false; if (S === s) pintar(); }
  if (s.siguiente && !s.error) guardar(s);
}

export function terminar() {
  if (!S || S.terminando) return;
  S.terminando = true; S.worker.postMessage({ parar: true }); pintar();
}
function cerrar(s) {
  s.worker.terminate();
  window.removeEventListener('beforeunload', avisarSalida);
  S = null; pintar();
  avisar(s.guardado ? `Registro en vivo terminado: ${s.peleas} peleas guardadas.` : 'Registro en vivo terminado. No hubo ninguna pelea contra un jefe.', 'ok');
}

function pintar() {
  const c = document.querySelector('#vivo');
  if (!c) return;
  c.hidden = !S;
  if (!S) { c.innerHTML = ''; return; }
  const estado = S.error ? `<b class="malo">${esc(S.error)}</b>` : S.ocupado ? 'Guardando…' : S.terminando ? 'Terminando…' : S.leyendo != null ? `Leyendo lo ya grabado: ${Math.round(S.leyendo * 100)}%` : S.peleas ? 'Esperando la siguiente pelea' : 'Esperando la primera pelea';
  c.innerHTML = `<span class="punto"></span><b>En vivo</b> <span>${S.peleas} ${S.peleas === 1 ? 'pelea guardada' : 'peleas guardadas'} · ${num(S.lineas)} líneas</span> <span>${estado}</span>
    <span class="der">${S.guardado ? `<a class="btn peq" href="#/informe/${encodeURIComponent(S.meta.id)}">Ver el informe</a> ` : ''}<button class="btn peq" id="vivo-fin" ${S.terminando ? 'disabled' : ''}>Terminar</button></span>`;
  c.querySelector('#vivo-fin').onclick = terminar;
}
