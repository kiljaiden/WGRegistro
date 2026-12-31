// Inicio: subir el WoWCombatLog.txt
import { $, esc, num, tiempo, fecha, avisar, leerLua } from '../util.js';
import { EXPANSIONES } from '../nucleo/jefes.js';
import { separarNoches } from '../nucleo/lector.js';
import { yaSubido } from '../almacen.js';
import { NOVEDADES } from './acerca.js';

export async function render(app, _p, ctx) {
  const ultimos = await ctx.db.listarInformes({ limite: 6 }).catch(() => []);
  const { usuario, miembro } = await ctx.db.sesion();
  app.innerHTML = `
  <section class="heroe">
    <img src="img/logo.png" alt="Logo Wargames">
    <div>
      <h1>Sube tu WoWCombatLog y mira cómo te fue</h1>
      <p>WG Registro lee tu log en tu propio navegador, encuentra cada jefe y cada intento, y te muestra daño, sanación,
      muertes explicadas, gráficas y tu <b>Nota WG</b>. Después lo guarda en la base de datos para los rankings de tu reino y tu guild.</p>
    </div>
  </section>
  ${miembro ? '' : `<div class="panel" style="text-align:center"><h2>Subir registros es exclusivo de ${esc(ctx.config.comunidad)}</h2>
    <p>Los informes y los rankings los puede ver cualquiera. Para subir los tuyos tienes que estar en nuestro Discord.</p>
    <p>${usuario ? '' : '<button class="btn prim" id="entrar-inicio">Entrar con Discord</button> '}<a class="btn" href="${esc(ctx.config.invitacion)}" target="_blank" rel="noopener">Unirme al Discord</a></p>
    <p class="vacio">De tu cuenta solo miramos tu nombre, tu correo y si estás en nuestro servidor.</p></div>`}
  <div class="panel" ${miembro ? '' : 'hidden'}>
    <div class="zona" id="zona" tabindex="0" role="button" aria-label="Elegir WoWCombatLog.txt">
      <div class="grande">Arrastra aquí tu <b>WoWCombatLog.txt</b> o haz clic para elegirlo</div>
      <div class="peque">Está en la carpeta <code>Logs</code> de tu WoW. Escribe <code>/combatlog</code> en el juego antes de la banda para que se grabe.</div>
      <input type="file" id="archivo" accept=".txt,text/plain" hidden>
    </div>
    <p style="text-align:center;margin:10px 0 0" ${ctx.db.tipo === 'local' ? '' : 'hidden'}><button class="btn peq" id="ejemplo">Probar con un log de ejemplo</button></p>
    <div class="campos">
      <div class="campo"><label for="titulo">Título del informe</label><input id="titulo" placeholder="ICC 25 heroico - martes"></div>
      <div class="campo"><label for="guild">Guild</label><input id="guild" placeholder="Eternal Reapers" value="${esc(localStorage.getItem('wg-guild') || '')}"></div>
      <div class="campo"><label for="reino">Reino</label><input id="reino" value="${esc(localStorage.getItem('wg-reino') || ctx.config.reinoPorDefecto)}"></div>
      <div class="campo"><label for="exp">Versión del juego</label><select id="exp">
        <option value="">Detectar sola</option>
        ${Object.entries(EXPANSIONES).map(([k, v]) => `<option value="${k}">${v.cliente} · ${v.nombre}</option>`).join('')}
      </select></div>
      <div class="campo"><label for="dif">Dificultad (si el log no la trae)</label><select id="dif">
        <option value="">Normal</option><option>Heroico</option>
      </select></div>
      <div class="campo"><label for="addon">Archivo del addon WG Registro (opcional)</label><input type="file" id="addon" accept=".lua"></div>
    </div>
    <div id="estado" hidden>
      <div class="progreso"><div id="barra"></div></div>
      <p id="estado-t" class="vacio"></p>
    </div>
    <div id="vista-previa"></div>
  </div>
  <h2 id="como">Cómo sacar tu WoWCombatLog</h2>
  <div class="panel">
    <h3>Con el addon (recomendado)</h3>
    <ol>
      <li><a class="btn prim peq" href="descargas/WGRegistro-3.3.5.zip" download>Descargar para 3.3.5</a>
        <span class="vacio">Otras versiones: ${['2.4.3', '4.3.4', '5.4.8', '7.3.5'].map(v => `<a href="descargas/WGRegistro-${v}.zip" download>${v}</a>`).join(' · ')}</span></li>
      <li>Descomprime el zip en <code>Interface\\AddOns</code>, dentro de la carpeta de tu WoW, y entra al juego.</li>
      <li>Ve a tu banda: el addon empieza a grabar solo al entrar. Con <code>/wgr</code> ves si está grabando.</li>
      <li>Al terminar, <b>cierra el juego</b> y sube aquí <code>Logs\\WoWCombatLog.txt</code>.</li>
      <li>Opcional: en «Archivo del addon» elige <code>WTF\\Account\\TU_CUENTA\\SavedVariables\\WGRegistro.lua</code>. Así salen la especialización y la dificultad reales.</li>
    </ol>
    <h3>Sin el addon</h3>
    <p>Escribe <code>/combatlog</code> en el chat antes de la banda y otra vez al terminar. El archivo queda en el mismo sitio: <code>Logs\\WoWCombatLog.txt</code>.</p>
  </div>
  <h2>Lo nuevo de WG Registro</h2>
  <div class="rejilla r3" style="margin-bottom:22px">
    ${NOVEDADES.slice(0, 6).map(n => `<div class="tarjeta novedad"><div class="ico">${n.ico}</div><div><b>${esc(n.t)}</b><p>${esc(n.d)}</p></div></div>`).join('')}
  </div>
  <p><a href="#/acerca">Ver todas las novedades →</a></p>
  <h2>Últimos informes</h2>
  <div class="panel">${ultimos.length ? ultimos.map(filaInforme).join('') : '<p class="vacio">Todavía no hay informes. ¡Sube el primero!</p>'}</div>`;

  if ($('#entrar-inicio')) $('#entrar-inicio').onclick = () => ctx.pedirEntrada();
  const zona = $('#zona'), input = $('#archivo');
  zona.onclick = () => input.click();
  zona.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') input.click(); };
  zona.ondragover = (e) => { e.preventDefault(); zona.classList.add('sobre'); };
  zona.ondragleave = () => zona.classList.remove('sobre');
  zona.ondrop = (e) => { e.preventDefault(); zona.classList.remove('sobre'); if (e.dataTransfer.files[0]) procesar(e.dataTransfer.files[0], ctx); };
  input.onchange = () => { if (input.files[0]) procesar(input.files[0], ctx); };
  $('#ejemplo').onclick = async () => {
    try {
      const r = await fetch(new URL('../../ejemplo/WoWCombatLog-ejemplo.txt', import.meta.url));
      if (!r.ok) throw new Error('no se encontró el ejemplo');
      const blob = await r.blob();
      if (!$('#titulo').value) $('#titulo').value = 'Ejemplo ICC 10';
      procesar(new File([blob], 'WoWCombatLog-ejemplo.txt', { lastModified: Date.UTC(2026, 11, 29) }), ctx);
    } catch (e) { avisar('No se pudo cargar el ejemplo: ' + e.message, 'error'); }
  };
}

export function filaInforme(r) {
  return `<a class="pelea-fila" href="#/informe/${encodeURIComponent(r.id)}">
    <span><span class="nom">${esc(r.titulo || 'Banda')}</span> <span class="chip">${esc(r.guild || 'Sin guild')}</span> <span class="chip">${esc(r.reino || '')}</span></span>
    <span class="chip">${esc((EXPANSIONES[r.exp] || {}).cliente || '')}</span>
    <span>${num(r.muertes_n)} jefes</span>
    <span>${num(r.peleas_n)} intentos</span>
    <span class="vacio">${fecha(Date.parse(r.fecha_log))}</span>
  </a>`;
}

async function leerAddon() {
  const f = $('#addon').files[0];
  if (!f) return null;
  try {
    const lua = leerLua(await f.text());
    const db = lua.WGRegistroDB || lua.WGRegistro || null;
    if (!db) { avisar('El archivo del addon no tiene datos de WG Registro.', 'error'); return null; }
    const jugadores = Object.values(db.jugadores || {});
    const pulls = Object.values(db.pulls || {});
    return { jugadores, pulls };
  } catch (e) {
    avisar('No se pudo leer el archivo del addon: ' + e.message, 'error');
    return null;
  }
}

async function procesar(archivo, ctx) {
  const estado = $('#estado'), barra = $('#barra'), texto = $('#estado-t'), prev = $('#vista-previa');
  estado.hidden = false; prev.innerHTML = '';
  barra.style.width = '0%';
  texto.textContent = `Leyendo ${archivo.name} (${(archivo.size / 1048576).toFixed(1)} MB)…`;
  const addon = await leerAddon();
  const opciones = { exp: $('#exp').value, dificultad: $('#dif').value || null };
  localStorage.setItem('wg-guild', $('#guild').value.trim());
  localStorage.setItem('wg-reino', $('#reino').value.trim());
  const t0 = performance.now();
  const w = new Worker(new URL('../lectorWorker.js', import.meta.url), { type: 'module' });
  w.onmessage = (e) => {
    const m = e.data;
    if (m.tipo === 'progreso') {
      barra.style.width = (m.valor * 100).toFixed(1) + '%';
      texto.textContent = `Procesando… ${num(m.lineas)} líneas`;
    } else if (m.tipo === 'error') {
      texto.textContent = 'Error: ' + m.mensaje; w.terminate();
    } else if (m.tipo === 'listo') {
      w.terminate();
      barra.style.width = '100%';
      const seg = ((performance.now() - t0) / 1000).toFixed(1);
      texto.textContent = `Listo en ${seg} s: ${num(m.informe.lineas)} líneas leídas, sin subir el archivo.`;
      if (addon && addon.pulls) aplicarPulls(m.informe, addon.pulls);
      vistaPrevia(m.informe, ctx);
    }
  };
  w.onerror = (e) => { texto.textContent = 'Error: ' + (e.message || 'no se pudo procesar'); };
  w.postMessage({ archivo, opciones, addon });
}

// el addon guarda la dificultad real de cada pull (los logs de 3.3.5 no la traen)
function aplicarPulls(informe, pulls) {
  for (const p of informe.peleas) {
    if (p.dificultadDelLog) continue;
    let mejor = null, dm = 90000;
    for (const x of pulls) {
      const t = Date.parse((x.fecha || '').replace(' ', 'T') + 'Z');
      if (!Number.isFinite(t)) continue;
      const d = Math.abs(t - p.inicio);
      if (d < dm) { dm = d; mejor = x; }
    }
    if (mejor) {
      if (mejor.dificultad) p.dificultad = mejor.dificultad;
      if (mejor.tam) p.tam = mejor.tam;
      p.dificultadDelAddon = true;
    }
  }
}

function vistaPrevia(inf, ctx) {
  const prev = $('#vista-previa');
  if (!inf.peleas.length) {
    prev.innerHTML = `<div class="causa"><b>No encontré peleas contra jefes en este log.</b><br>
      Revisa que el log tenga jefes de banda y, si es de 4.3.4 o 5.4.8, elige la versión a mano arriba y vuelve a subirlo.
      Líneas leídas: ${num(inf.lineas)}, eventos: ${num(inf.eventos)}.</div>`;
    return;
  }
  const noches = separarNoches(inf);
  const local = ctx.db.tipo === 'local';
  const muertos = (n) => n.peleas.filter(p => p.resultado === 'muerte').length;
  prev.innerHTML = `
    ${noches.length > 1 ? `<h3 style="margin-top:16px">Tu log tiene ${noches.length} noches de banda</h3>
      <p class="vacio">Marca las que quieras guardar. Cada noche será un informe aparte.
        <button class="btn peq" id="todas">Marcar todas</button></p>
      <div id="noches">${noches.map((n, i) => `<label class="pelea-fila noche"><span class="nom"><input type="checkbox" data-n="${i}" ${i === noches.length - 1 ? 'checked' : ''}>
        ${fecha(n.inicio)}</span><span>${esc(nombreAuto(n))}</span><span>${muertos(n)} jefes</span><span>${n.peleas.length} intentos</span>
        <span class="vacio">${n.jugadores.length} jugadores</span></label>`).join('')}</div>` : ''}
    <div id="detalle"></div>
    <p style="margin-top:14px"><button class="btn prim" id="guardar"></button></p>`;
  const btn = $('#guardar');
  const elegidas = () => noches.length < 2 ? noches : [...prev.querySelectorAll('[data-n]')].filter(x => x.checked).map(x => noches[+x.dataset.n]);
  const rotulo = () => { const n = elegidas().length; return n > 1 ? `Guardar ${n} informes` : local ? 'Guardar y ver el informe' : 'Guardar en la base de datos y ver el informe'; };
  const pintar = () => {
    const l = elegidas();
    btn.disabled = !l.length; btn.textContent = rotulo();
    $('#detalle').innerHTML = l.length !== 1 ? '' : `
      <h3 style="margin-top:16px">Encontré ${l[0].peleas.length} intentos (${muertos(l[0])} jefes muertos) y ${l[0].jugadores.length} jugadores</h3>
      ${l[0].peleas.map(p => `<div class="pelea-fila"><span class="nom">${esc(p.nombre)} <span class="vacio">#${p.intento}</span></span>
        <span class="chip ${p.resultado}">${p.resultado === 'muerte' ? 'Muerto' : 'Wipe'}</span>
        <span>${tiempo(p.duracion)}</span><span>${p.tam} · ${esc(p.dificultad)}</span><span class="vacio">${esc(p.banda)}</span></div>`).join('')}`;
  };
  prev.onchange = pintar;
  if ($('#todas')) $('#todas').onclick = () => { prev.querySelectorAll('[data-n]').forEach(x => { x.checked = true; }); pintar(); };
  pintar();
  btn.onclick = async () => {
    if (!(await ctx.db.sesion()).miembro) { avisar('Tu sesión caducó. Vuelve a entrar con Discord para guardar.', 'error'); return; }
    const l = elegidas(), guild = $('#guild').value.trim(), reino = $('#reino').value.trim(), titulo = $('#titulo').value.trim();
    btn.disabled = true;
    let id = null, hechos = 0, repetidos = 0;
    try {
      for (const n of l) {
        btn.textContent = l.length > 1 ? `Guardando ${hechos + repetidos + 1} de ${l.length}…` : 'Guardando…';
        const previo = n.guardado ? null : await yaSubido(ctx.db, n, guild);
        if (n.guardado) { hechos++; continue; }
        if (previo && !confirm(`Tu guild ya tiene un informe del ${fecha(n.inicio)} («${previo.titulo || 'Banda'}»). Si lo guardas otra vez, esa noche contará doble. ¿Guardarlo de todos modos?`)) { repetidos++; continue; }
        const meta = { titulo: (titulo && l.length > 1 ? `${titulo} · ${fecha(n.inicio, false)}` : titulo) || nombreAuto(n), guild, reino };
        id = await ctx.db.guardarInforme(n, meta);
        n.guardado = true; hechos++;
        ctx.cache.set(id, { meta: { ...meta, id, autor: (await ctx.db.sesion()).usuario.id }, informe: n });
      }
      if (!id) { avisar('No se guardó nada nuevo.'); btn.disabled = false; btn.textContent = rotulo(); return; }
      avisar(hechos > 1 ? `${hechos} informes guardados` : 'Informe guardado', 'ok');
      location.hash = l.length > 1 ? '#/informes' : '#/informe/' + id;
    } catch (e) {
      console.error(e);
      avisar('No se pudo guardar: ' + (e.message || e), 'error');
      btn.disabled = false; btn.textContent = 'Reintentar';
    }
  };
}

function nombreAuto(inf) {
  const bandas = [...new Set(inf.peleas.map(p => p.banda))];
  const p0 = inf.peleas[0];
  const heroico = inf.peleas.filter(p => p.dificultad === 'Heroico').length * 2 > inf.peleas.length;
  return `${bandas.join(' + ')} ${p0 ? p0.tam : ''}${heroico ? ' heroico' : ''}`.trim();
}
