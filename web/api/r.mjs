// Tarjeta de un registro, personaje o guild para Discord y demás: la web va toda en la parte # de la dirección, que los programas no ven.
// /r/<id>  /p/<reino>/<nombre>  /g/<reino>/<guild>  -> una página con el título y el dibujo, que lleva a la de verdad. Solo lee lo público.
import { CONFIG } from '../js/config.js';
const esc = (s) => String(s ?? '').replace(/[&<>"'`]/g, c => `&#${c.charCodeAt(0)};`);
const ZONAS = ['icc', 'rs', 'toc', 'ony', 'uld', 'eoe', 'os', 'naxx', 'voa', 'swp', 'bt', 'hyjal', 'tk', 'ssc', 'za', 'mag', 'gruul', 'kara'];
const CLASE = { WARRIOR: 'Guerrero', PALADIN: 'Paladín', HUNTER: 'Cazador', ROGUE: 'Pícaro', PRIEST: 'Sacerdote', DEATHKNIGHT: 'Caballero de la Muerte', SHAMAN: 'Chamán', MAGE: 'Mago', WARLOCK: 'Brujo', DRUID: 'Druida', MONK: 'Monje', DEMONHUNTER: 'Cazador de demonios' };
const literal = (s) => s.replace(/[\\%_*]/g, '\\$&');
async function pedir(ruta, cuerpo) {
  const r = await fetch(CONFIG.supabaseUrl + '/rest/v1/' + ruta, { method: cuerpo ? 'POST' : 'GET', body: cuerpo && JSON.stringify(cuerpo), headers: { apikey: CONFIG.supabaseAnonKey, 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(5000) });
  if (!r.ok) throw new Error('base ' + r.status);
  return r.json();
}
const dia = (f) => new Date(f).toLocaleDateString('es-PE', { timeZone: 'America/Lima', day: 'numeric', month: 'long', year: 'numeric' });
export async function tarjeta(tipo, a, b) {
  const t = { titulo: CONFIG.nombreSitio, texto: 'Registros de banda de la Comunidad Wargames: cada pelea por dentro, rankings y carrera de guilds.', zona: 'icc', ir: '#/' };
  if (tipo === 'r' && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(a)) {
    t.ir = '#/informe/' + a;
    const [[m], jefes] = await Promise.all([pedir(`informes?id=eq.${a}&visibilidad=eq.publico&select=titulo,guild,reino,fecha_log,peleas_n`), pedir('rpc/wg_resumen', { p_ids: [a] }).then(x => x[a] || [])]);
    if (!m) return t; // los que son solo con enlace o privados no dicen nada aquí
    const ok = jefes.filter(x => x.muerto), mal = jefes.filter(x => !x.muerto), modos = [...new Set(jefes.map(x => `${x.tam} ${x.dificultad.toLowerCase()}`))].slice(0, 2).join(' y ');
    t.titulo = [m.guild, m.titulo || 'Banda'].filter(Boolean).join(': ');
    t.texto = `${ok.length} ${ok.length === 1 ? 'jefe muerto' : 'jefes muertos'} en ${m.peleas_n} ${m.peleas_n === 1 ? 'intento' : 'intentos'}${modos ? `, ${modos}` : ''}. ${m.fecha_log ? dia(m.fecha_log) + '.' : ''}${ok.length ? `\nCayeron: ${[...new Set(ok.map(x => x.encuentro))].join(', ')}.` : ''}${mal.length ? `\nResiste: ${[...new Set(mal.map(x => x.encuentro))].join(', ')}.` : ''}`;
    t.zona = (jefes[0] || { clave: 'icc' }).clave.split('-')[0];
  } else if (tipo === 'p' && a && b) {
    t.ir = `#/personaje/${encodeURIComponent(a)}/${encodeURIComponent(b)}`; t.titulo = b;
    const l = await pedir(`parses?publico=eq.true&personaje=ilike.${encodeURIComponent(literal(b))}&reino=ilike.${encodeURIComponent(literal(a))}&order=fecha.desc&limit=1000&select=personaje,guild,clase,resultado,nota,clave`);
    if (l.length) { const n = l.filter(x => x.nota != null); t.titulo = l[0].personaje + (l[0].guild ? `, de ${l[0].guild}` : ''); t.zona = l[0].clave.split('-')[0]; t.texto = `${CLASE[l[0].clase] || ''} de ${a}. ${l.filter(x => x.resultado === 'muerte').length} jefes muertos${n.length ? `, Nota WG media de ${Math.round(n.reduce((x, y) => x + y.nota, 0) / n.length)}` : ''}.`; }
  } else if (tipo === 'g' && a && b) {
    t.ir = `#/guild/${encodeURIComponent(a)}/${encodeURIComponent(b)}`; t.titulo = b;
    const l = await pedir(`peleas?publico=eq.true&resultado=eq.muerte&guild=ilike.${encodeURIComponent(literal(b))}&reino=ilike.${encodeURIComponent(literal(a))}&order=fecha.desc&limit=1000&select=guild,clave,fecha`);
    if (l.length) { t.titulo = l[0].guild; t.zona = l[0].clave.split('-')[0]; t.texto = `Guild de ${a}. ${l.length} jefes muertos registrados; el último, el ${dia(l[0].fecha)}.`; }
  }
  return t;
}
export default async function handler(req, res) {
  const q = req.query || {}, uno = (x) => String(Array.isArray(x) ? x[0] : x || '').slice(0, 80), t = uno(q.t), a = uno(q.a), b = uno(q.b);
  let d; try { d = await tarjeta(t, a, b); } catch { d = { titulo: CONFIG.nombreSitio, texto: 'Registros de banda de la Comunidad Wargames.', zona: 'icc', ir: t === 'r' && /^[\w-]+$/.test(a) ? '#/informe/' + a : '#/' }; }
  const web = 'https://' + (process.env.VERCEL_PROJECT_PRODUCTION_URL || 'wg-registro.vercel.app'), ir = '/' + d.ir, img = `${web}/img/bandas/${ZONAS.includes(d.zona) ? d.zona : 'icc'}.webp`;
  res.setHeader('Content-Type', 'text/html; charset=utf-8'); res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=3600');
  res.status(200).send(`<!doctype html><html lang="es"><head><meta charset="utf-8"><title>${esc(d.titulo)}</title>
<meta property="og:site_name" content="${esc(CONFIG.nombreSitio)}"><meta property="og:type" content="website"><meta property="og:title" content="${esc(d.titulo)}"><meta property="og:description" content="${esc(d.texto)}"><meta property="og:image" content="${esc(img)}"><meta name="twitter:card" content="summary_large_image"><meta name="theme-color" content="#c9362e">
<meta http-equiv="refresh" content="0;url=${esc(ir)}"></head><body><p><a href="${esc(ir)}">Abrir en ${esc(CONFIG.nombreSitio)}</a></p></body></html>`);
}
