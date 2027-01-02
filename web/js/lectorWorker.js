// WargamesLogs - procesa el WoWCombatLog.txt en segundo plano, sin subir el archivo a ningún sitio.
import { crearLector, nocheEnVivo } from './nucleo/lector.js';
import { comprimirBytes } from './nucleo/eventos.js';

const vivo = { fin: false, despertar: null };
const espera = (ms) => new Promise((ok) => { const t = setTimeout(ok, ms); vivo.despertar = () => { clearTimeout(t); ok(); }; });

// Registro en vivo: lee lo que el juego va añadiendo al archivo y avisa cada vez que termina una pelea.
async function enVivo({ acceso, opciones, cada = 5000 }) {
  vivo.fin = false;
  const pendientes = [], decod = new TextDecoder('utf-8');
  const lector = crearLector({ anio: opciones.anio || new Date().getFullYear(), exp: opciones.exp ? +opciones.exp : 0, alCerrar: (ev) => pendientes.push(ev) });
  const comprimir = async () => { while (pendientes.length) { const ev = pendientes.pop(); ev.gz = await comprimirBytes(ev.bytes); ev.bytes = null; } };
  // las horas del registro son las del reloj del PC, sin zona: se comparan como si fueran UTC
  const desde = opciones.desde ?? Date.now() - new Date().getTimezoneOffset() * 60000 - 8 * 3600000;
  let pos = opciones.entero ? 0 : (await acceso.getFile()).size, resto = '', cortada = pos > 0, avisadas = 0, primera = null;
  const enviar = (tipo) => {
    const noche = nocheEnVivo(lector.hastaAhora(), primera, desde);
    if (noche) primera = noche.peleas[0].inicio;
    if (noche && opciones.dificultad) for (const p of noche.peleas) if (!p.dificultadDelLog) p.dificultad = opciones.dificultad;
    self.postMessage({ tipo, informe: noche });
  };
  // si el juego escribe justo entre abrir el archivo y leerlo, el navegador lo rechaza: se vuelve a abrir
  const trozo = async () => {
    for (let intento = 0; ; intento++) {
      try {
        const f = await acceso.getFile();
        if (f.size < pos) { pos = 0; resto = ''; cortada = false; } // el juego empezó un archivo nuevo
        return { total: f.size, datos: new Uint8Array(await f.slice(pos, pos + 8388608).arrayBuffer()) };
      } catch (e) { if (intento >= 20) throw e; await new Promise(ok => setTimeout(ok, 100)); }
    }
  };
  for (;;) {
    const ultima = vivo.fin; // después de pedir el final se lee una vez más
    for (;;) {
      const { total, datos } = await trozo();
      if (!datos.length) break;
      pos += datos.length;
      const partes = (resto + decod.decode(datos, { stream: true })).split('\n');
      resto = partes.pop();
      if (cortada && partes.length) { partes.shift(); cortada = false; } // se empezó a leer a mitad de una línea
      for (const l of partes) lector.linea(l);
      await comprimir();
      if (total - pos > 8388608) self.postMessage({ tipo: 'progreso', valor: pos / total, lineas: lector.estado.lineas });
    }
    if (ultima) break;
    self.postMessage({ tipo: 'latido', lineas: lector.estado.lineas });
    if (lector.terminadas() > avisadas) { avisadas = lector.terminadas(); enviar('vivo'); }
    if (!vivo.fin) await espera(cada);
  }
  if (resto && !cortada) lector.linea(resto);
  lector.fin(); // cierra la pelea que quedara a medias
  await comprimir();
  enviar('final');
}

self.onmessage = async (e) => {
  if (e.data.parar) { vivo.fin = true; if (vivo.despertar) vivo.despertar(); return; }
  if (e.data.acceso) { try { await enVivo(e.data); } catch (err) { self.postMessage({ tipo: 'error', mensaje: String(err && err.message || err) }); } return; }
  const { archivo, opciones, addon } = e.data;
  try {
    // El log no dice el año: la última línea es del año del archivo. Si empieza en un mes posterior (dic -> ene), empezó el año anterior.
    let anio = opciones.anio || new Date(archivo.lastModified || Date.now()).getFullYear();
    if (!opciones.anio) {
      const mes = (s) => { const m = [...s.matchAll(/(?:^|\n)(\d{1,2})\/\d{1,2} \d/g)]; return m.length ? +m[m.length - 1][1] : 0; };
      const a = mes(await archivo.slice(0, 12).text()), z = mes(await archivo.slice(Math.max(0, archivo.size - 8192)).text());
      if (a && z && a > z) anio--;
    }
    // los eventos de cada pelea se comprimen en cuanto termina, para no llenar la memoria
    const puede = typeof CompressionStream !== 'undefined', pendientes = [];
    const comprimir = async (ev) => { ev.gz = await comprimirBytes(ev.bytes); ev.bytes = null; };
    const lector = crearLector({ anio, exp: opciones.exp ? +opciones.exp : 0, alCerrar: (ev) => { if (puede) pendientes.push(ev); } });
    const total = archivo.size;
    let leido = 0, resto = '', ultimoAviso = 0;
    const decod = new TextDecoder('utf-8');
    const reader = archivo.stream().getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      leido += value.byteLength;
      const texto = resto + decod.decode(value, { stream: true });
      const partes = texto.split('\n');
      resto = partes.pop();
      for (const l of partes) lector.linea(l);
      while (pendientes.length) await comprimir(pendientes.pop());
      const ahora = Date.now();
      if (ahora - ultimoAviso > 150) { ultimoAviso = ahora; self.postMessage({ tipo: 'progreso', valor: leido / total, lineas: lector.estado.lineas }); }
    }
    resto += decod.decode();
    if (resto) lector.linea(resto);
    if (addon) lector.aplicarAddon(addon);
    const informe = lector.fin();
    for (const p of informe.peleas) { if (!puede) p.ev = null; else if (p.ev && !p.ev.gz) await comprimir(p.ev); }
    if (opciones.dificultad) for (const p of informe.peleas) if (!p.dificultadDelLog) p.dificultad = opciones.dificultad;
    self.postMessage({ tipo: 'listo', informe });
  } catch (err) {
    self.postMessage({ tipo: 'error', mensaje: String(err && err.message || err) });
  }
};
