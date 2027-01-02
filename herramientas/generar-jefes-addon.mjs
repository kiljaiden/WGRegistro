// Crea addon/WGRegistro/Jefes.lua con la misma lista de jefes que usa la web. Uso: node herramientas/generar-jefes-addon.mjs
import { writeFileSync } from 'node:fs';
import { ENCUENTROS, nombreJefe } from '../web/js/nucleo/jefes.js';
const t = (l) => '{' + l.join(',') + '}', s = (x) => JSON.stringify(x);
const filas = ENCUENTROS.map(e => `  {${s(e.clave)},${e.exp},${s(nombreJefe(e.clave))},${t(e.npcs)},${t(e.muerte)}` + [nombreJefe(e.clave) !== e.nombre && 'es=true', e.sinMuerte && 'sinMuerte=true', e.curacion && 'curacion=true', e.victoria && 'victoria=' + e.victoria, e.cualquiera && 'cualquiera=true', e.todos && 'todos=' + e.todos, e.nave && 'nave=true', e.intervieneEn.length && `intervieneEn={${e.intervieneEn.map(k => `[${s(k)}]=true`).join(',')}}`].filter(Boolean).map(x => ',' + x).join('') + '},');
writeFileSync(new URL('../addon/WGRegistro/Jefes.lua', import.meta.url), `-- Generado por herramientas/generar-jefes-addon.mjs: no editar a mano.\n-- clave, expansión, nombre, npcs que empiezan la pelea, npcs que tienen que morir\nWGRegistro = WGRegistro or {}\nWGRegistro.JEFES = {\n${filas.join('\n')}\n}\n`);
console.log(filas.length, 'jefes');
