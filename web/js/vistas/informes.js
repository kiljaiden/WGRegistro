// Lista de informes
import { $, esc } from '../util.js';
import { filaInforme } from './inicio.js';

export async function render(app, _p, ctx) {
  app.innerHTML = `<div class="titulo-pag"><h1>Registros</h1></div>
    <div class="panel"><div class="filtros"><div class="campo"><label for="fg">Guild</label><input id="fg" placeholder="Todas"></div>
    <button class="btn" id="fb">Filtrar</button></div></div><div id="lista"><p class="cargando">Cargando…</p></div>`;
  const pintar = async () => {
    clearTimeout(ctx.relojVivo);
    const l = await ctx.db.listarInformes({ guild: $('#fg').value.trim() || null, limite: 100 });
    $('#lista').innerHTML = l.length ? l.map(filaInforme).join('') : `<p class="vacio">No hay informes${$('#fg').value ? ' de ' + esc($('#fg').value) : ''}.</p>`;
  };
  $('#fb').onclick = pintar;
  await pintar();
}
