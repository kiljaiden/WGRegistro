// Comparador fantasma: tu curva contra la del mejor de tu especialización, segundo a segundo.
import { $, esc, num, corto, pct, tiempo, nombreJugador, etiquetaSpec, iconoHechizo, param } from '../util.js';
import { grafLineas } from '../graficas.js';
import { colorClase } from '../nucleo/clases.js';
import { calcularNota } from '../nucleo/nota.js';
import { cargarInforme, evitables } from './informe.js';
import { consejos } from '../nucleo/consejos.js';

const PASO = 5;

async function cargarParse(ctx, ref) {
  const [id, pelea, guid] = ref.split(':');
  const { meta, informe } = await cargarInforme(ctx, id);
  const p = informe.peleas.find(x => String(x.id) === pelea);
  if (!p) throw new Error('No encontré la pelea para comparar.');
  const f = p.jugadores.find(x => x.guid === guid || x.nombre === guid);
  if (!f) throw new Error('No encontré al jugador para comparar.');
  return { meta, informe, p, f, ref };
}

export async function render(app, _params, ctx) {
  const a = param('a');
  if (!a) { app.innerHTML = '<div class="panel"><h2>Comparador fantasma</h2><p>Abre un jugador dentro de una pelea y pulsa "Comparar con el mejor".</p></div>'; return; }
  const A = await cargarParse(ctx, a);
  const ev = await evitables(ctx);
  let B = null, origen = '';
  const b = param('b');
  if (b) { B = await cargarParse(ctx, b); origen = 'elegido'; }
  else {
    // el mejor de la misma especialización, jefe, tamaño y dificultad
    const metrica = A.f.rol === 'sanador' ? 'hps' : 'dps';
    const { filas: lista } = await ctx.db.ranking({ clave: A.p.clave, tam: A.p.tam, dificultad: A.p.dificultad, clase: A.f.clase, spec: A.f.spec, metrica, limite: 20 }).catch(() => ({ filas: [] }));
    const top = lista.find(x => !(x.personaje === A.f.nombre && x.informe_id === A.meta.id && String(x.pelea_id) === String(A.p.id)));
    if (top) {
      try { B = await cargarParse(ctx, `${top.informe_id}:${top.pelea_id}:${top.guid || top.personaje}`); origen = `n.º 1 de ${A.f.spec ? 'su especialización' : 'su clase'} en el ranking`; }
      catch { B = null; }
    }
    if (!B) {
      // si no hay ranking: el mejor de su mismo rol en ese intento
      const val = (f) => A.f.rol === 'sanador' ? f.hps : f.dps;
      const otro = [...A.p.jugadores].filter(f => f.guid !== A.f.guid && f.rol === A.f.rol).sort((x, y) => val(y) - val(x))[0];
      const igual = A.p.jugadores.filter(f => f.guid !== A.f.guid && f.clase === A.f.clase && f.spec === A.f.spec && val(f) > val(A.f)).sort((x, y) => val(y) - val(x))[0];
      if (igual) { B = { ...A, f: igual }; origen = 'el mejor de tu especialización en este intento'; }
      else if (otro) { B = { ...A, f: otro }; origen = 'el mejor de su mismo rol en este intento (aún no hay ranking para su especialización)'; }
    }
  }
  if (!B) { app.innerHTML = '<div class="panel"><p class="vacio">No hay con quién comparar todavía.</p></div>'; return; }

  const sanador = A.f.rol === 'sanador';
  const campo = sanador ? 'tH' : 'tD';
  const acumular = (arr) => { let s = 0; return arr.map((v, i) => { s += v; return [(i + 1) * PASO, s]; }); };
  const ca = acumular(A.f[campo]), cb = acumular(B.f[campo]);
  const nA = calcularNota(A.f, A.p, A.f.percentil ?? null, ev), nB = calcularNota(B.f, B.p, B.f.percentil ?? null, ev);
  const colA = colorClase(A.f.clase), colB = '#9aa4b2';

  // primer momento en que A se queda más de 10% atrás
  let quiebre = null;
  for (let i = 3; i < Math.min(ca.length, cb.length); i++) {
    if (cb[i][1] > 0 && ca[i][1] < cb[i][1] * 0.9) { quiebre = ca[i][0]; break; }
  }
  const hA = new Map(A.f.hechizos.map(h => [h.tipo + h.id, h]));
  const hB = new Map(B.f.hechizos.map(h => [h.tipo + h.id, h]));
  const claves = [...new Set([...hA.keys(), ...hB.keys()])].filter(k => k[0] === (sanador ? 'h' : 'd'));
  const totA = A.f[sanador ? 'sanacion' : 'dano'] || 1, totB = B.f[sanador ? 'sanacion' : 'dano'] || 1;
  const durA = A.p.duracion / 1000, durB = B.p.duracion / 1000;
  const filasH = claves.map(k => ({ k, a: hA.get(k), b: hB.get(k) }))
    .sort((x, y) => ((y.a?.total || 0) + (y.b?.total || 0)) - ((x.a?.total || 0) + (x.b?.total || 0))).slice(0, 25);

  const fila = (t, va, vb, fmt = num, mayorEsMejor = true) => {
    const mejor = mayorEsMejor ? va >= vb : va <= vb;
    return `<tr><td>${t}</td><td class="n" style="color:${mejor ? '#8be39a' : '#ff9a8a'}">${fmt(va)}</td><td class="n">${fmt(vb)}</td></tr>`;
  };
  app.innerHTML = `
  <div class="migas"><a href="#/informe/${encodeURIComponent(A.meta.id)}/${A.p.id}/${encodeURIComponent(A.f.guid)}">← Volver al jugador</a></div>
  <div class="titulo-pag"><h1>👻 Comparador fantasma</h1><span class="vacio">${esc(A.p.nombre)} · ${A.p.tam} ${esc(A.p.dificultad)}</span></div>
  <div class="dos-col">
    <div class="tarjeta"><div class="t">Tú</div><div class="v">${nombreJugador(A.f, false)}</div><div class="s">${etiquetaSpec(A.f)} · ${esc(A.meta.guild || '')} · ${tiempo(A.p.duracion)}</div></div>
    <div class="tarjeta"><div class="t">Fantasma · ${esc(origen)}</div><div class="v">${nombreJugador(B.f, false)}</div><div class="s">${etiquetaSpec(B.f)} · ${esc(B.meta.guild || '')} · ${tiempo(B.p.duracion)}</div></div>
  </div>
  <div class="panel" id="cambiar" style="margin-top:18px"><h3>Qué puedes cambiar</h3><p class="vacio">Comparando las dos peleas…</p></div>
  <div class="panel"><h3>${sanador ? 'Sanación' : 'Daño'} acumulado</h3>
    ${quiebre != null ? `<p>Te quedas más de un 10% atrás a partir de los <b>${tiempo(quiebre * 1000)}</b>.</p>` : '<p>Vas a la par o por delante durante todo el intento. 💪</p>'}
    <div id="g1"></div></div>
  <div class="panel"><h3>${sanador ? 'HPS' : 'DPS'} segundo a segundo</h3><div id="g2"></div></div>
  <div class="dos-col">
    <div class="panel"><h3>Cifras</h3><table class="tabla"><thead><tr><th></th><th class="n">Tú</th><th class="n">Fantasma</th></tr></thead><tbody>
      ${fila(sanador ? 'HPS' : 'DPS', sanador ? A.f.hps : A.f.dps, sanador ? B.f.hps : B.f.dps)}
      ${fila('Tiempo activo', A.f.activoPct, B.f.activoPct, (x) => pct(x))}
      ${fila('Muertes', A.f.muertes, B.f.muertes, num, false)}
      ${fila('Daño evitable recibido', nA.evitable, nB.evitable, corto, false)}
      ${fila('Nota WG', nA.total, nB.total)}
      ${fila('· Rendimiento', nA.partes.rendimiento, nB.partes.rendimiento)}
      ${fila('· Actividad', nA.partes.actividad, nB.partes.actividad)}
      ${fila('· Supervivencia', nA.partes.supervivencia, nB.partes.supervivencia)}
      ${fila('· Utilidad', nA.partes.utilidad, nB.partes.utilidad)}
    </tbody></table></div>
    <div class="panel"><h3>Hechizos (por segundo)</h3><div class="desplaza"><table class="tabla"><thead><tr><th>Hechizo</th><th class="n">Tú</th><th class="n">Fantasma</th><th class="n">Diferencia</th></tr></thead><tbody>
      ${filasH.map(({ a, b }) => {
        const va = (a?.total || 0) / durA, vb = (b?.total || 0) / durB;
        const d = va - vb;
        return `<tr><td>${iconoHechizo((a || b).id)} ${esc((a || b).nombre)}</td><td class="n">${corto(va)} <span class="vacio">${pct((a?.total || 0) / totA)}</span></td><td class="n">${corto(vb)} <span class="vacio">${pct((b?.total || 0) / totB)}</span></td><td class="n" style="color:${d >= 0 ? '#8be39a' : '#ff9a8a'}">${d >= 0 ? '+' : ''}${corto(d)}</td></tr>`;
      }).join('')}
    </tbody></table></div></div>
  </div>`;
  grafLineas($('#g1'), [
    { nombre: A.f.nombre + ' (tú)', color: colA, puntos: [[0, 0], ...ca], grueso: 3 },
    { nombre: B.f.nombre + ' (fantasma)', color: colB, puntos: [[0, 0], ...cb], discontinua: true },
  ], { alto: 300, marcas: quiebre != null ? [{ x: quiebre, texto: 'te quedas atrás', color: '#e0533d' }] : [] });
  const porSeg = (arr) => arr.map((v, i) => [i * PASO + PASO / 2, v / PASO]);
  grafLineas($('#g2'), [
    { nombre: A.f.nombre, color: colA, puntos: porSeg(A.f[campo]) },
    { nombre: B.f.nombre, color: colB, puntos: porSeg(B.f[campo]), discontinua: true },
  ]);
  // lo que hay que cambiar sale de los eventos: se abren después, para no hacer esperar a la página
  const caja = $('#cambiar'), poner = (h) => { if (caja.isConnected) caja.innerHTML = '<h3>Qué puedes cambiar</h3>' + h; };
  if (A.f.clase !== B.f.clase || A.f.spec !== B.f.spec) return poner('<p class="vacio">Hace falta alguien de tu misma especialización para darte consejos. Saldrán en cuanto haya uno en el ranking.</p>');
  const abrir = async (x) => x.p.ev && x.p.ev.t ? x.p.ev : (x.p.eventos || x.p.ev) ? ctx.db.obtenerEventos(x.meta, x.p.id) : null;
  try {
    const [ea, eb] = await Promise.all([abrir(A), abrir(B)]);
    if (!ea || !eb) return poner('<p class="vacio">Una de las dos noches se subió antes de que la página guardara los detalles. Vuelve a subirla para ver los consejos.</p>');
    const l = consejos({ p: A.p, ev: ea, f: A.f }, { p: B.p, ev: eb, f: B.f });
    poner(l.length ? `<ul class="consejos">${l.map(x => `<li>${iconoHechizo(x.id, 32)}<div><b>${esc(x.titulo)}</b><span>${esc(x.texto)}</span></div></li>`).join('')}</ul><p class="pista">Comparado con ${esc(B.f.nombre)}. Si su pelea duró otra cosa o llevaba mejor equipo, parte de la diferencia viene de ahí.</p>` : '<p>Lo haces igual o mejor en todo lo que se puede medir. La diferencia es el equipo o la suerte.</p>');
  } catch (e) { poner(`<p class="vacio">No se pudieron abrir los detalles: ${esc(e.message || String(e))}</p>`); }
}
