// WG Registro - procesa el WoWCombatLog.txt en segundo plano, sin subir el archivo a ningún sitio.
import { crearLector } from './nucleo/lector.js';

self.onmessage = async (e) => {
  const { archivo, opciones, addon } = e.data;
  try {
    // El log no dice el año: la última línea es del año del archivo. Si empieza en un mes posterior (dic -> ene), empezó el año anterior.
    let anio = opciones.anio || new Date(archivo.lastModified || Date.now()).getFullYear();
    if (!opciones.anio) {
      const mes = (s) => { const m = [...s.matchAll(/(?:^|\n)(\d{1,2})\/\d{1,2} \d/g)]; return m.length ? +m[m.length - 1][1] : 0; };
      const a = mes(await archivo.slice(0, 12).text()), z = mes(await archivo.slice(Math.max(0, archivo.size - 8192)).text());
      if (a && z && a > z) anio--;
    }
    const lector = crearLector({ anio, exp: opciones.exp ? +opciones.exp : 0 });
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
      const ahora = Date.now();
      if (ahora - ultimoAviso > 150) { ultimoAviso = ahora; self.postMessage({ tipo: 'progreso', valor: leido / total, lineas: lector.estado.lineas }); }
    }
    resto += decod.decode();
    if (resto) lector.linea(resto);
    if (addon) lector.aplicarAddon(addon);
    const informe = lector.fin();
    if (opciones.dificultad) for (const p of informe.peleas) if (!p.dificultadDelLog) p.dificultad = opciones.dificultad;
    self.postMessage({ tipo: 'listo', informe });
  } catch (err) {
    self.postMessage({ tipo: 'error', mensaje: String(err && err.message || err) });
  }
};
