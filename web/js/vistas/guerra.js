// La guerra en vivo: frentes, eventos de capital, operaciones y minieventos con su cuenta atrás. La usan la portada y Campañas de Guerra.
import { $, $$, esc, num } from '../util.js';
import { CDG } from '../nucleo/datosCdg.js';
import { ahoraS, FRENTES, frentesEnGuerra, vuelve, eventoCapital, operacionMundo, CON_HORA, LIBRES, miniConHora, correoUrgente, casoSemanal, finCampana, agenda } from '../nucleo/relojesCdg.js';

const dos = (n) => String(n).padStart(2, '0');
export function cuenta(s) { s = Math.max(0, Math.ceil(s)); const d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60); return d ? `${d} d ${h} h` : h ? `${h}:${dos(m)}:${dos(s % 60)}` : `${m}:${dos(s % 60)}`; }
export const reloj = (hasta) => `<b class="reloj" data-hasta="${hasta}">${cuenta(hasta - ahoraS())}</b>`;
const barra = (a, b) => `<i class="tramo-t" data-desde="${a}" data-fin="${b}" style="--p:${Math.min(100, Math.max(0, 100 * (ahoraS() - a) / (b - a))).toFixed(2)}%"></i>`;
export function horaLocal(t) {
  const d = new Date(t * 1000), h = d.toLocaleTimeString('es-PE', { hour: 'numeric', minute: '2-digit' }).replace(/\s/g, '\u00a0'), dia = (x) => new Date(x).setHours(0, 0, 0, 0), dif = Math.round((dia(d) - dia(Date.now())) / 864e5);
  return dif === 0 ? h : dif === 1 ? 'mañana, ' + h : d.toLocaleDateString('es-PE', { weekday: 'short', day: 'numeric', month: 'short' }) + ', ' + h;
}
export function iconoCdg(nombre, lado = 40) { const c = CDG.iconos[nombre] ?? CDG.iconos.inv_letter_02, n = CDG.columnas; return `<i class="ij cdg" style="width:${lado}px;height:${lado}px;background-size:${n * lado}px auto;background-position:-${c % n * lado}px -${Math.floor(c / n) * lado}px"></i>`; }
export const fondoZona = (mapa) => `img/zonas/${mapa.toLowerCase()}.webp`;

const TIPO_PUNTO = { c: 'Capital', p: 'Punto', k: 'Fortaleza', o: 'Avanzada', m: 'Mina', l: 'Aserradero' };
// mapa de la zona con sus puntos; con nombres si es grande
export function mapaFrente(f, grande = false) {
  const l = grande ? f.puntos : f.puntos.filter(p => 'cpko'.includes(p[3]));
  return `<div class="mapa-f ${grande ? 'grande' : ''}"><img src="${fondoZona(f.mapa)}" alt="Mapa de ${esc(f.nombre)}" width="600" height="400" loading="lazy">${l.map(([n, x, y, k, d]) => `<i class="pt ${k} ${d}" style="left:${(x * 100).toFixed(1)}%;top:${(y * 100).toFixed(1)}%" title="${esc(n)} (${TIPO_PUNTO[k] || 'Punto'}${d ? (d === 'A' ? ', de la Alianza' : ', de la Horda') : ''})"></i>`).join('')}</div>`;
}
const urlFrente = (c) => '#/campanas?v=frentes&f=' + encodeURIComponent(c);

export function tarjetasFrentes(t = ahoraS()) {
  const urgente = correoUrgente(t).frente.clave;
  return `<div class="frentes">${frentesEnGuerra(t).map(f => `<article class="frente"><a class="fm" href="${urlFrente(f.clave)}">${mapaFrente(f)}<span class="cont">${esc(f.continente)}</span></a>
    <div class="fd"><h3><a href="${urlFrente(f.clave)}">${esc(f.nombre)}</a></h3><div class="quedan"><small>Termina en</small>${reloj(f.fin)}</div>${barra(f.inicio, f.fin)}
      <p class="bono" title="${esc(f.bono.texto)}">${iconoCdg(f.bono.icono, 24)} ${esc(f.bono.nombre)}${f.clave === urgente ? ` <span class="urg" title="Entregar la carta aquí paga el doble esta hora">Correo urgente</span>` : ''}</p>
      <p class="sigue">Después, <a href="${urlFrente(f.sig.clave)}">${esc(f.sig.nombre)}</a> a las ${horaLocal(f.fin)}</p></div></article>`).join('')}</div>`;
}
// un evento que corre o que va a empezar
function evento(rotulo, x, lugar, texto, sig) {
  return `<article class="suceso ${x.activo ? 'ya' : ''}">${iconoCdg(x.icono, 48)}<div><small class="rot">${rotulo}</small><h3>${esc(x.nombre)}</h3><p class="lugar">${lugar}</p></div>
    <div class="quedan"><small>${x.activo ? 'Termina en' : 'Empieza en'}</small>${reloj(x.activo ? x.fin : x.inicio)}</div>${x.activo ? barra(x.inicio, x.fin) : '<i class="tramo-t vacia"></i>'}<p class="que">${esc(texto)}</p>${sig ? `<p class="sigue">Después, ${sig}</p>` : ''}</article>`;
}
export function sucesos(t = ahoraS(), corto = false) {
  const toca = (f) => { const a = f(t); return a.activo ? a : { ...f(t, 1) }; }; // en la pausa se enseña el que viene
  const c = toca(eventoCapital), o = toca(operacionMundo), cs = eventoCapital(c.inicio, 1), os = operacionMundo(o.inicio, 1), minis = CON_HORA.map(m => miniConHora(m, t)).sort((a, b) => b.activo - a.activo || a.inicio - b.inicio);
  const sig = (x) => `«${esc(x.nombre)}» a las ${horaLocal(x.inicio)}`;
  const l = [evento('Capital · ' + esc(c.tipo), c, esc(c.lugar), c.texto, sig(cs)), evento('Operación de mundo', o, esc(o.lugar), o.texto, sig(os)), ...minis.slice(0, corto ? 1 : 3).map(m => evento('MiniEvento', m, `<a href="${urlFrente(m.frente.clave)}">${esc(m.frente.nombre)}</a>`, m.corto, ''))];
  return `<div class="sucesos ${corto ? 'corto' : ''}">${l.join('')}</div>`;
}

const TIPOS = { frente: 'Frentes', capital: 'Capitales', operacion: 'Operaciones', mini: 'MiniEventos' }, UNO = { frente: 'Frente', capital: 'Capital', operacion: 'Operación', mini: 'MiniEvento' };
function listaAgenda(t, tipo) {
  const l = agenda(t, 12).filter(x => !tipo || x.tipo === tipo); let antes = '';
  return l.map(x => { const d = new Date(x.inicio * 1000), h = d.toLocaleTimeString('es-PE', { hour: 'numeric' }), nuevo = h !== antes; antes = h;
    return `${nuevo ? `<li class="hora">${h}</li>` : ''}<li class="a-${x.tipo}"><time>${d.toLocaleTimeString('es-PE', { hour: 'numeric', minute: '2-digit' })}</time>${x.tipo === 'frente' ? `<img src="${fondoZona(x.mapa)}" alt="" width="42" height="28" loading="lazy">` : iconoCdg(x.icono, 28)}<span>${x.clave ? `<a href="${urlFrente(x.clave)}">${esc(x.titulo)}</a>` : esc(x.titulo)}<small>${esc(x.lugar)}</small></span><em>${UNO[x.tipo]}</em></li>`; }).join('');
}

// cada segundo mueve las cuentas; cuando una llega a cero, vuelve a pintar. Se para solo al salir de la página.
export function latir(raiz, pintar) {
  const id = setInterval(() => {
    if (!raiz.isConnected) return clearInterval(id);
    const t = ahoraS(); let fin = false;
    for (const r of $$('.reloj', raiz)) { const q = +r.dataset.hasta - t; if (q <= 0) fin = true; r.textContent = cuenta(q); }
    for (const b of $$('.tramo-t[data-fin]', raiz)) b.style.setProperty('--p', Math.min(100, 100 * (t - b.dataset.desde) / (b.dataset.fin - b.dataset.desde)).toFixed(2) + '%');
    if (fin) pintar();
  }, 1000);
  id.unref?.();
}

// pestaña «En guerra»
export function enGuerra(caja) {
  let tipo = '';
  const pintar = () => {
    const t = ahoraS(), caso = casoSemanal(t), u = correoUrgente(t);
    caja.innerHTML = `<section><div class="tit"><h2>Frentes en guerra</h2><p>Uno por continente, dos horas cada uno.</p><a href="#/campanas?v=frentes">Los ${FRENTES.length} frentes</a></div>${tarjetasFrentes(t)}</section>
    <section><div class="tit"><h2>Eventos</h2><p>Las horas son las de tu país.</p></div>${sucesos(t)}</section>
    <div class="por-cols dos"><section class="panel"><div class="cab"><h2>Próximas 12 horas</h2><span class="grupo">${[['', 'Todo'], ...Object.entries(TIPOS)].map(([k, n]) => `<button type="button" class="alterna ${k === tipo ? 'act' : ''}" data-tipo="${k}">${n}</button>`).join('')}</span></div><ol class="agenda">${listaAgenda(t, tipo)}</ol></section>
    <div><section class="panel carta">${iconoCdg('inv_letter_02', 44)}<div><small class="rot">Correo urgente</small><h3><a href="${urlFrente(u.frente.clave)}">${esc(u.frente.nombre)}</a></h3><p>Entregar la carta aquí paga el doble. Cambia en ${reloj(u.fin)}</p></div></section>
      <section class="panel caso"><small class="rot">Caso de la semana</small><h3>${iconoCdg(caso.icono, 32)} ${esc(caso.nombre)}</h3><p>${esc(caso.texto)}</p><p class="sigue">Se cierra en ${reloj(caso.fin)}</p></section>
      <section class="panel"><small class="rot">Campaña del mes</small><h3>Acaba en ${reloj(finCampana(t))}</h3><p class="sigue">El día 1 a las 04:00 empieza la siguiente.</p></section>
      <section class="panel"><h2>Cuando quieras</h2><p class="vacio">MiniEventos sin horario: se abren en el juego con <code>/minieventos</code>.</p><ul class="libres">${LIBRES.map(m => `<li>${iconoCdg(m.icono, 32)}<span><b>${esc(m.nombre)}</b><small>${esc(m.corto)}</small></span></li>`).join('')}</ul></section></div></div>
    <p class="vacio">Los horarios son los del addon Campañas de Guerra. Si en el juego se conquista un frente antes de sus dos horas, el siguiente se adelanta y el addon manda.</p>`;
    for (const b of $$('[data-tipo]', caja)) b.onclick = () => { tipo = b.dataset.tipo; $('.agenda', caja).innerHTML = listaAgenda(ahoraS(), tipo); for (const o of $$('[data-tipo]', caja)) o.classList.toggle('act', o === b); };
  };
  pintar(); latir(caja, pintar);
}

// pestaña «Frentes»: los 58, con cuándo se abre cada uno
export function todosLosFrentes(caja, elegido) {
  let busca = '', cont = '';
  const pintar = () => {
    const t = ahoraS(), guerra = new Map(frentesEnGuerra(t).map(f => [f.clave, f])), f = FRENTES.find(x => x.clave === elegido) || FRENTES.find(x => guerra.has(x.clave)), ya = guerra.get(f.clave);
    const veces = []; for (let x = t; veces.length < 4;) { x = vuelve(f.clave, x); veces.push(x); }
    const l = FRENTES.map(x => ({ ...x, ya: guerra.get(x.clave), abre: guerra.has(x.clave) ? 0 : vuelve(x.clave, t) })).sort((a, b) => a.abre - b.abre);
    caja.innerHTML = `<section class="panel ficha-f">${mapaFrente(f, true)}<div><small class="rot">${esc(f.continente)}</small><h2>${esc(f.nombre)}</h2><div class="quedan"><small>${ya ? 'En guerra, termina en' : 'Se abre en'}</small>${reloj(ya ? ya.fin : veces[0])}</div>${ya ? barra(ya.inicio, ya.fin) : ''}
      <h3>Próximas veces</h3><ul class="veces">${veces.map(x => `<li>${horaLocal(x)}</li>`).join('')}</ul>
      <h3>Lo que hay</h3><ul class="leyenda-f">${Object.entries(TIPO_PUNTO).map(([k, n]) => [k, n, f.puntos.filter(p => p[3] === k).length]).filter(x => x[2]).map(([k, n, c]) => `<li><i class="pt ${k}"></i> ${num(c)} ${n.toLowerCase()}${c > 1 ? (n.endsWith('l') ? 'es' : 's') : ''}</li>`).join('')}</ul></div></section>
    <div class="filtros lista-f"><div class="campo"><label for="f-busca">Buscar frente</label><input id="f-busca" type="search" value="${esc(busca)}" placeholder="Durotar, Nagrand…"></div><div class="campo"><label for="f-cont">Continente</label><select id="f-cont" class="sel"><option value="">Todos</option>${CDG.grupos.map(g => `<option ${g.nombre === cont ? 'selected' : ''}>${esc(g.nombre)}</option>`).join('')}</select></div></div>
    <ul class="rejilla-f">${l.map(x => `<li data-n="${esc(x.nombre.toLowerCase())}" data-c="${esc(x.continente)}"><a href="${urlFrente(x.clave)}" class="${x.clave === f.clave ? 'act' : ''}"><img src="${fondoZona(x.mapa)}" alt="" width="120" height="80" loading="lazy"><span><b>${esc(x.nombre)}</b><small>${x.ya ? '<em>En guerra</em>' : horaLocal(x.abre)}</small></span></a></li>`).join('')}</ul>`;
    const sinTilde = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const filtra = () => { for (const li of $$('.rejilla-f li', caja)) li.hidden = !(sinTilde(li.dataset.n).includes(sinTilde(busca)) && (!cont || li.dataset.c === cont)); };
    $('#f-busca', caja).oninput = (e) => { busca = e.target.value; filtra(); }; $('#f-cont', caja).onchange = (e) => { cont = e.target.value; filtra(); }; filtra();
  };
  pintar(); latir(caja, pintar);
}
