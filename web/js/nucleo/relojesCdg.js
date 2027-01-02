// WargamesLogs - relojes de Campañas de Guerra: qué frente está en guerra, qué evento toca y cuándo.
// En el addon todo sale de la hora, sin servidor; aquí se repiten las mismas cuentas (Rotation.lua, Events.lua, Courier.lua,
// Minieventos/Nucleo.lua y Misterio.lua). pruebas/prueba-relojes.mjs las compara con horas resueltas por el propio addon.
// Las horas van en segundos, como time() en el juego.
import { CDG } from './datosCdg.js';

const H = 3600, suelo = Math.floor;
export const ahoraS = () => Date.now() / 1000;
const ficha = (f) => f && { clave: f[0], nombre: f[1], mapa: f[2], puntos: f[3] };
export const FRENTES = CDG.grupos.flatMap(g => g.lista.map(f => ({ ...ficha(f), continente: g.nombre }))).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
const evento = (e) => ({ clave: e[0], nombre: e[1], lugar: e[2], tipo: e[3], texto: e[4], icono: e[5] });
const operacion = (o) => ({ clave: o[0], nombre: o[1], lugar: o[2], texto: o[3], icono: o[4] });

// ---- frentes: uno en guerra por continente, 2 h cada uno, escalonados cada 30 min
const delTurno = (g, s) => g.lista[s * g.paso % g.lista.length];
const turno = (g, t) => suelo((t - g.fase) / CDG.ventana);
const inicio = (g, s) => g.fase + s * CDG.ventana;
export function frentesEnGuerra(t = ahoraS()) {
  return CDG.grupos.map((g, i) => {
    const s = turno(g, t), b = CDG.bonos[(s + i + 1) % CDG.bonos.length];
    return { ...ficha(delTurno(g, s)), continente: g.nombre, inicio: inicio(g, s), fin: inicio(g, s + 1), bono: { nombre: b[0], texto: b[1], icono: b[2] }, sig: ficha(delTurno(g, s + 1)) };
  });
}
// próximas aperturas: { frente, continente, inicio }
export function turnosQueVienen(t = ahoraS(), horas = 12) {
  const sale = [];
  for (const g of CDG.grupos) for (let s = turno(g, t) + 1; inicio(g, s) < t + horas * H; s++) sale.push({ ...ficha(delTurno(g, s)), continente: g.nombre, inicio: inicio(g, s), fin: inicio(g, s + 1) });
  return sale.sort((a, b) => a.inicio - b.inicio);
}
// cuándo vuelve a abrirse un frente (sin contar el turno de ahora)
export function vuelve(clave, t = ahoraS()) {
  const g = CDG.grupos.find(x => x.lista.some(f => f[0] === clave)); if (!g) return null;
  for (let s = turno(g, t) + 1, n = 0; n <= g.lista.length; n++) if (delTurno(g, s + n)[0] === clave) return inicio(g, s + n);
  return null;
}

// ---- minievento de capital (1 h y media hora de pausa) y operación de mundo (45 min y 15 de pausa)
const ciclo = (lista, [dura, activo], hacer) => (t = ahoraS(), mas = 0) => {
  const c = suelo(t / dura) + mas, a = c * dura;
  return { ...hacer(lista[c % lista.length]), inicio: a, fin: a + activo, activo: t >= a && t < a + activo };
};
export const eventoCapital = ciclo(CDG.capitales, CDG.capital, evento);
export const operacionMundo = ciclo(CDG.operaciones, CDG.operacion, operacion);

// ---- minieventos con hora: cada uno a su minuto, en el mismo frente para todos
function frenteDeHora(t, sal) {
  const hora = suelo(t / H), g = CDG.grupos[(hora + sal) % CDG.grupos.length];
  let h = (hora + sal * 5003) % 1000003; for (let i = 0; i < 3; i++) h = (h * 48271 + 11) % 2147483647;
  return { ...ficha(g.lista[h % g.lista.length]), continente: g.nombre };
}
export const CON_HORA = CDG.minis.filter(m => m.minuto >= 0), LIBRES = CDG.minis.filter(m => m.minuto < 0);
export function miniConHora(m, t = ahoraS(), mas = 0) {
  let a = suelo(t / H) * H + m.minuto * 60; if (t >= a + m.dura + 6) a += H;
  a += mas * H;
  return { ...m, inicio: a, fin: a + m.dura, activo: t >= a && t < a + m.dura, frente: frenteDeHora(a, m.sal) };
}

// ---- correo urgente: cada hora, uno de los frentes en guerra paga el doble
export function correoUrgente(t = ahoraS()) { const g = frentesEnGuerra(t), h = suelo(t / H); return { frente: g[h * 7 % g.length], inicio: h * H, fin: (h + 1) * H }; }
// ---- caso de la Mano Gris: uno por semana
export function casoSemanal(t = ahoraS()) {
  const S = 604800, w = suelo((t - CDG.epoca) / S), c = CDG.casos[w % CDG.casos.length];
  return { nombre: c[0], texto: c[1], icono: c[2], inicio: w * S + CDG.epoca, fin: (w + 1) * S + CDG.epoca };
}
// fin de la campaña del mes: el día 1 a las 04:00, hora del ordenador (como en el juego)
export function finCampana(t = ahoraS()) { const d = new Date((t - 4 * H) * 1000); return new Date(d.getFullYear(), d.getMonth() + 1, 1, 4).getTime() / 1000; }

// todo lo que empieza en las próximas horas, en orden
export function agenda(t = ahoraS(), horas = 12) {
  const sale = turnosQueVienen(t, horas).map(x => ({ tipo: 'frente', titulo: x.nombre, lugar: x.continente, inicio: x.inicio, fin: x.fin, clave: x.clave, mapa: x.mapa }));
  const mete = (tipo, x, lugar) => { if (x.inicio > t && x.inicio < t + horas * H) sale.push({ tipo, titulo: x.nombre, lugar, inicio: x.inicio, fin: x.fin, icono: x.icono }); };
  for (let i = 0; i <= horas; i++) {
    const c = eventoCapital(t, i), o = operacionMundo(t, i); mete('capital', c, c.lugar); mete('operacion', o, o.lugar);
    for (const m of CON_HORA) { const x = miniConHora(m, t, i); mete('mini', x, x.frente.nombre); }
  }
  return sale.sort((a, b) => a.inicio - b.inicio || a.tipo.localeCompare(b.tipo));
}
