// Subir: el WoWCombatLog.txt, el registro en vivo y los datos de RaiderPoints y Campañas de Guerra
import { $, esc, num, tiempo, fecha, avisar, leerLua, param, iconoJefe, fondoBanda } from '../util.js';
import { EXPANSIONES } from '../nucleo/jefes.js';
import { separarNoches } from '../nucleo/lector.js';
import { yaSubido, estaEnVivo } from '../almacen.js';
import * as vivo from '../vivo.js';
import { escudo } from './mapa.js';
import { VISIBILIDAD } from './informe.js';
import { leerAddons, ARCHIVOS } from '../nucleo/addons.js';
import { leerEquipos } from '../nucleo/equipo.js';

export async function render(app, _p, ctx) {
  const { usuario, miembro } = await ctx.db.sesion(), con = param('con') === 'addons';
  app.innerHTML = `
  <div class="titulo-pag"><h1>Subir registro</h1></div>
  <nav class="pestanas"><a href="#/subir" class="${con ? '' : 'activo'}">Registro de combate</a><a href="#/subir?con=addons" class="${con ? 'activo' : ''}">RaiderPoints y Campañas de Guerra</a></nav>
  ${miembro ? '' : `<div class="panel" style="text-align:center"><h2>Subir registros es exclusivo de ${esc(ctx.config.comunidad)}</h2>
    <p>Los informes y los rankings los puede ver cualquiera. Para subir los tuyos tienes que estar en nuestro Discord.</p>
    <p>${usuario ? '' : '<button class="btn prim" id="entrar-inicio">Entrar con Discord</button> '}<a class="btn" href="${esc(ctx.config.invitacion)}" target="_blank" rel="noopener">Unirme al Discord</a></p>
    <p class="vacio">De tu cuenta solo miramos tu nombre, tu correo y si estás en nuestro servidor.</p></div>`}
  <div class="panel" id="caja-addons" ${miembro && con ? '' : 'hidden'}>
    <h2>Tus puntos y tu campaña</h2>
    <p>Elige la carpeta <code>WTF</code> de tu WoW y la web busca sola los archivos <code>RaiderPoints.lua</code>, <code>CampanasDeGuerra.lua</code> y <code>WGRegistro.lua</code> (el equipo de tu banda) de todas tus cuentas. Cierra antes el juego: los escribe al salir. ¿Aún no los tienes? <a href="#/descargas">Descárgalos aquí</a>.</p>
    <p class="juntas"><button class="btn prim" id="ad-carpeta">Elegir la carpeta WTF</button><button class="btn" id="ad-archivos">Elegir archivos sueltos</button></p>
    <p class="vacio">El navegador preguntará si quieres «subir» toda la carpeta. Solo se abren esos tres archivos, en tu PC, y se envían los datos de juego de los personajes: nunca el nombre de tus cuentas ni tus ajustes.</p>
    <input type="file" id="ad-c" webkitdirectory hidden><input type="file" id="ad-a" accept=".lua" multiple hidden>
    <div id="ad-vista"></div>
  </div>
  <div class="panel" ${miembro && !con ? '' : 'hidden'}>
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
      <div class="campo"><label for="visi">Quién puede verlo</label><select id="visi">${Object.entries(VISIBILIDAD).map(([k, [t, d]]) => `<option value="${k}" title="${d}" ${k === localStorage.getItem('wg-visi') ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
      <div class="campo"><label for="addon">Archivo del addon WargamesLogs (opcional)</label><input type="file" id="addon" accept=".lua"></div>
    </div>
    <div id="estado" hidden>
      <div class="progreso"><div id="barra"></div></div>
      <p id="estado-t" class="vacio"></p>
    </div>
    <div id="vista-previa"></div>
  </div>
  <div class="panel" id="caja-vivo" ${miembro && !con ? '' : 'hidden'}>
    <h3>Registro en vivo</h3>
    <p>Deja esta página abierta mientras juegas: cada pelea se guarda en cuanto termina y tu banda la ve en el informe sin esperar al final de la noche.
      Se usan el título, la guild, el reino y los demás datos de arriba.</p>
    ${vivo.sePuede() ? `<p class="juntas"><button class="btn prim" id="empezar-vivo" ${vivo.activo() ? 'disabled' : ''}>Elegir el registro y empezar</button>
      <label><input type="checkbox" id="vivo-entero" checked> Incluir lo que ya esté grabado de esta noche</label></p>` : '<p class="vacio">Tu navegador no puede leer un archivo mientras crece. Ábrelo en un PC con Chrome, Edge u Opera.</p>'}
  </div>
  <h2 id="como" ${con ? 'hidden' : ''}>Cómo sacar tu WoWCombatLog</h2>
  <div class="panel" ${con ? 'hidden' : ''}>
    <h3>Con el addon (recomendado)</h3>
    <ol>
      <li><a class="btn prim peq" href="descargas/WGRegistro-3.3.5.zip" download>Descargar para 3.3.5</a>
        <span class="vacio">Otras versiones: ${['2.4.3', '4.3.4', '5.4.8', '7.3.5'].map(v => `<a href="descargas/WGRegistro-${v}.zip" download>${v}</a>`).join(' · ')}</span></li>
      <li>Descomprime el zip en <code>Interface\\AddOns</code>, dentro de la carpeta de tu WoW, y entra al juego.</li>
      <li>Ve a tu banda: el addon empieza a grabar solo al entrar. Con <code>/wgr</code> ves si está grabando.</li>
      <li>Al terminar, <b>cierra el juego</b> y sube aquí <code>Logs\\WoWCombatLog.txt</code>.</li>
      <li>Opcional: en «Archivo del addon» elige <code>WTF\\Account\\TU_CUENTA\\SavedVariables\\WGRegistro.lua</code>. Así salen la especialización, la raza y la dificultad reales.</li>
    </ol>
    <h3>Sin el addon</h3>
    <p>Escribe <code>/combatlog</code> en el chat antes de la banda y otra vez al terminar. El archivo queda en el mismo sitio: <code>Logs\\WoWCombatLog.txt</code>.</p>
  </div>`;
  for (const [b, i] of [['#ad-carpeta', '#ad-c'], ['#ad-archivos', '#ad-a']]) { $(b).onclick = () => $(i).click(); $(i).onchange = () => verAddons([...$(i).files], ctx); }

  if ($('#entrar-inicio')) $('#entrar-inicio').onclick = () => ctx.pedirEntrada();
  if ($('#empezar-vivo')) $('#empezar-vivo').onclick = async () => {
    recordar();
    try {
      await vivo.empezar(ctx, { titulo: $('#titulo').value.trim(), guild: $('#guild').value.trim(), reino: $('#reino').value.trim(), visibilidad: $('#visi').value },
        { entero: $('#vivo-entero').checked, exp: $('#exp').value, dificultad: $('#dif').value || null });
      if (vivo.activo()) $('#empezar-vivo').disabled = true;
    } catch (e) { if (e.name !== 'AbortError') avisar('No se pudo abrir el archivo: ' + (e.message || e), 'error'); }
  };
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

async function verAddons(archivos, ctx) {
  const caja = $('#ad-vista'), l = archivos.filter(f => ARCHIVOS.test(f.name) && f.size < 30e6);
  if (!l.length) { caja.innerHTML = '<div class="causa"><b>Ahí no hay archivos de RaiderPoints, Campañas de Guerra ni WargamesLogs.</b><br>Están en <code>WTF\\Account\\TU_CUENTA\\SavedVariables</code>.</div>'; return; }
  caja.innerHTML = `<p class="cargando">Leyendo ${l.length} archivos…</p>`;
  const d = leerAddons(await Promise.all(l.map(async f => ({ nombre: f.name, texto: await f.text(), modificado: f.lastModified }))), localStorage.getItem('wg-reino') || ctx.config.reinoPorDefecto || '');
  const { rp, cdg, hojas } = d.vista, n = rp.length + cdg.length + hojas.length + d.equipos.length, de = (e) => rp.filter(x => x.estado === e).length;
  caja.innerHTML = `${d.fallos.length ? `<p class="vacio">No se pudieron leer ${d.fallos.length} archivos.</p>` : ''}
    ${n ? `<div class="rejilla r3" style="margin:14px 0"><div class="tarjeta"><div class="t">RaiderPoints</div><div class="v">${num(rp.length)}</div><div class="s">${de('ok')} verificados, ${de('sin_verificar')} sin verificar${de('alterado') ? `, ${de('alterado')} alterados` : ''}</div></div>
      <div class="tarjeta"><div class="t">Campañas de Guerra</div><div class="v">${num(cdg.length)}</div><div class="s">fichas de jugador por mes</div></div><div class="tarjeta"><div class="t">Hojas de servicio</div><div class="v">${num(hojas.length)}</div><div class="s">de tus personajes</div></div><div class="tarjeta"><div class="t">Equipo</div><div class="v">${num(d.equipos.length)}</div><div class="s">personajes vistos por WargamesLogs</div></div></div>
      <p><button class="btn prim" id="ad-guardar">${ctx.db.tipo === 'local' ? 'Guardar en este navegador' : 'Subir a la página'}</button></p>` : '<p class="vacio">Los archivos no tienen puntos todavía.</p>'}`;
  if (n) $('#ad-guardar').onclick = async (e) => {
    const b = e.target; b.disabled = true; b.textContent = 'Guardando…';
    try { const r = await ctx.db.subirAddons(d), eq = d.equipos.length ? await ctx.db.subirEquipos(d.equipos) : 0; avisar(r.rp + r.cdg + r.hojas + eq ? `Guardado: ${r.rp} de RaiderPoints, ${r.cdg + r.hojas} de Campañas y ${eq} equipos` : 'Ya estaba todo al día', 'ok'); location.hash = rp.length ? '#/raiderpoints' : cdg.length + hojas.length ? '#/campanas' : '#/guilds'; }
    catch (x) { avisar('No se pudo guardar: ' + (x.message || x), 'error'); b.disabled = false; b.textContent = 'Reintentar'; }
  };
}

function recordar() {
  localStorage.setItem('wg-guild', $('#guild').value.trim());
  localStorage.setItem('wg-reino', $('#reino').value.trim());
  localStorage.setItem('wg-visi', $('#visi').value);
}

export function filaInforme(r) {
  const js = r.jefes || [], bandas = [...new Set(js.map(x => x.banda))], modos = [...new Set(js.map(x => `${x.tam} ${x.dificultad}`))], clave = js.length ? js[0].clave.split('-')[0] : '';
  const caras = [...new Map([...js].sort((a, b) => a.muerto - b.muerto).map(x => [x.clave, x])).values()].sort((a, b) => js.findIndex(x => x.clave === a.clave) - js.findIndex(x => x.clave === b.clave));
  return `<a class="reg" href="#/informe/${encodeURIComponent(r.id)}"><span class="reg-f">${fondoBanda([clave])}</span>${escudo(r.guild || '?', '')}
    <span class="reg-t"><b>${esc(r.titulo || 'Banda')}</b>${estaEnVivo(r) ? ' <span class="chip vivo"><span class="punto"></span> En vivo</span>' : ''}${r.visibilidad && r.visibilidad !== 'publico' ? ` <span class="chip oro">${(VISIBILIDAD[r.visibilidad] || [''])[0]}</span>` : ''}
      <small>${esc(r.guild || 'Sin guild')} · ${esc(r.reino || '')}${r.exp !== 3 ? ' · ' + esc((EXPANSIONES[r.exp] || {}).cliente || '') : ''}</small></span>
    <span class="reg-j">${caras.slice(0, 15).map(x => `<span class="${x.muerto ? '' : 'sin'}" title="${esc(x.encuentro)}: ${x.muerto ? 'muerto' : 'sigue vivo'}">${iconoJefe(x.clave, x.encuentro, 28)}</span>`).join('')}${caras.length > 15 ? `<small>y ${caras.length - 15} más</small>` : ''}</span>
    <span class="reg-n"><b>${num(caras.length ? caras.filter(x => x.muerto).length : r.muertes_n)} ${(caras.length ? caras.filter(x => x.muerto).length : r.muertes_n) === 1 ? 'jefe' : 'jefes'}</b><small>${num(r.peleas_n)} ${r.peleas_n === 1 ? 'intento' : 'intentos'}</small></span>
    <span class="reg-d"><b>${esc(modos.slice(0, 2).join(', ') || bandas[0] || '')}</b><small>${fecha(Date.parse(r.fecha_log))}</small></span></a>`;
}

async function leerAddon() {
  const f = $('#addon').files[0];
  if (!f) return null;
  try {
    const lua = leerLua(await f.text());
    const db = lua.WGRegistroDB || lua.WGRegistro || null;
    if (!db) { avisar('El archivo del addon no tiene datos de WargamesLogs.', 'error'); return null; }
    const jugadores = Object.values(db.jugadores || {});
    const pulls = Object.values(db.pulls || {});
    return { jugadores, pulls, equipos: leerEquipos(db, $('#reino').value.trim()) };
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
  recordar();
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
      vistaPrevia(m.informe, ctx, addon ? addon.equipos : []);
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

function vistaPrevia(inf, ctx, equipos = []) {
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
  const auto = param('auto') === '1'; // abierta por Wargames Launcher: guarda sola todas las noches nuevas, si ya se sabe la guild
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
        if (previo && auto) { repetidos++; id = id || previo.id; continue; }
        if (previo && !confirm(`Tu guild ya tiene un informe del ${fecha(n.inicio)} («${previo.titulo || 'Banda'}»). Si lo guardas otra vez, esa noche contará doble. ¿Guardarlo de todos modos?`)) { repetidos++; continue; }
        const meta = { titulo: (titulo && l.length > 1 ? `${titulo} · ${fecha(n.inicio, false)}` : titulo) || nombreAuto(n), guild, reino, visibilidad: $('#visi').value };
        id = await ctx.db.guardarInforme(n, meta);
        n.guardado = true; hechos++;
        ctx.cache.set(id, { meta: { ...meta, id, autor: (await ctx.db.sesion()).usuario.id }, informe: n });
      }
      if (!id) { avisar('No se guardó nada nuevo.'); btn.disabled = false; btn.textContent = rotulo(); return; }
      if (equipos.length) await ctx.db.subirEquipos(equipos).catch(e => console.warn('equipo', e));
      avisar(hechos > 1 ? `${hechos} informes guardados` : 'Informe guardado', 'ok');
      location.hash = l.length > 1 ? '#/informes' : '#/informe/' + id;
    } catch (e) {
      console.error(e);
      avisar('No se pudo guardar: ' + (e.message || e), 'error');
      btn.disabled = false; btn.textContent = 'Reintentar';
    }
  };
  if (!auto) return;
  if (!$('#guild').value.trim()) { avisar('Escribe tu guild y pulsa Guardar. La próxima vez se subirá solo.'); $('#guild').focus(); return; }
  prev.querySelectorAll('[data-n]').forEach(x => { x.checked = true; }); pintar(); btn.click();
}

function nombreAuto(inf) {
  const bandas = [...new Set(inf.peleas.map(p => p.banda))];
  const p0 = inf.peleas[0];
  const heroico = inf.peleas.filter(p => p.dificultad === 'Heroico').length * 2 > inf.peleas.length;
  return `${bandas.join(' + ')} ${p0 ? p0.tam : ''}${heroico ? ' heroico' : ''}`.trim();
}
