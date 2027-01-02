# WargamesLogs · registro de bandas de WoW (versión 1.9.2)

Sitio propio para subir tu **WoWCombatLog.txt**, ver cómo te fue en cada jefe con gráficas, y guardar todo en tu
**Supabase** para tener rankings por reino, guild, personaje y especialización. Funciona con logs de
**2.4.3, 3.3.5 (Warmane), 4.3.4, 5.4.8 y 7.3.5**. Código 100% propio; raider.io y Uwulogs solo sirvieron de idea.

## Qué tiene de nuevo

| Idea | Qué hace |
|---|---|
| Tu log no sale de tu PC | El log se lee en tu navegador (en segundo plano). Solo se guarda lo que pasó en cada jefe: un log de 500 MB queda en pocos MB y se sube en segundos, sin programa aparte. |
| Nota WG (0-100) | Mezcla tu percentil (50%), el tiempo activo (20%), la supervivencia con el daño evitable (20%) y la utilidad (10%). Letras S, A, B, C, D. |
| Muertes explicadas | Los últimos 12 s de golpes y curas de cada muerte, el golpe final y si era evitable. En cada wipe: quién cayó primero, por qué, las muertes en cadena y cuánta vida le quedaba al jefe. |
| Comparador fantasma | Tu daño acumulado encima del n.º 1 de tu especialización, segundo a segundo; marca el momento en que te quedas atrás y compara hechizo por hechizo. |
| Curva de aprendizaje | La vida que le quedaba al jefe en cada intento hasta la primera muerte, por guild y por noche. |
| Vida del jefe en los wipes | En 3.3.5 el log no la trae: se estima con el intento en que murió. En 7.3.5 sale exacta del registro avanzado. |
| Evitables por votación | En "Daño recibido" se marca qué hechizos se pueden esquivar; los votos cambian el daño evitable y la Nota WG. |
| Rankings | Por jefe (DPS, HPS, Nota WG, interrupciones, disipaciones, tiempo activo), puntos de banda, reparto por especialización y progreso de guilds. |
| Portada | Frentes y eventos de Campañas de Guerra en directo y la banda que elijas (de entrada, la del momento: en 3.3.5, ICC + Sagrario Rubí): mejor DPS, HPS y récord de cada jefe, carrera de guilds, últimos registros, RaiderPoints, Campañas y anuncios. |
| La carrera y Velocidad | Para cualquier banda de cada versión: guilds juntas por avance. Barra de avance de cada banda, mapa por alas con las cinco primeras guilds de cada jefe y clasificación. Qué guild mató primero a cada jefe y cuáles los matan más rápido. |
| RaiderPoints | Clasificación de bandas (RP) y mazmorras (DP) con los datos del addon. El servidor comprueba el sello de cada ficha: verificado, sin verificar o alterado (estos no clasifican). La clave del sello está en el código del addon: frena, no impide del todo. |
| Ficha de guild | Insignias de cada banda, horario, contacto y qué busca, progreso jefe a jefe con su puesto general y en el reino, miembros con asistencia, intentos, RaiderPoints y Campañas. |
| Campañas de Guerra | Qué frentes, minieventos y operaciones hay ahora y cuándo vienen los siguientes (calculado con el mismo reloj que el addon). La campaña de cada mes, bandos, podio, guilds y Salón de la Fama. Estos datos no llevan sello. |
| Cara a cara y Reclutamiento | Hasta cuatro personajes juntos; un anuncio por miembro, visible 30 días. |
| Registro en vivo | La web lee el archivo mientras juegas y guarda cada pelea al terminar; el informe abierto se pone al día solo. |
| Quién lo ve | Cada informe es público, solo con enlace o privado. Los dos últimos no cuentan en los rankings. |
| Medallas | Intocable, Siempre activo, Cortahechizos, Salvavidas y Último en pie. |
| Addon WargamesLogs | Activa `/combatlog` solo en banda y guarda la especialización real, las mascotas, el nivel de objeto y la dificultad de cada pull (datos que el log de 3.3.5 no trae). Cronometra cada jefe, con récords e historial. |

## Probarlo en tu PC

Doble clic en `Probar WargamesLogs.cmd` (o `node herramientas/probar.mjs`): abre <http://localhost:8080> guardando solo en el navegador,
sin cuenta y sin tocar la base de datos publicada. Sube un registro o pulsa **Probar con un log de ejemplo**.

## Base de datos (Supabase) y entrada con Discord

Ver informes y rankings es libre; **subir y votar es exclusivo de los miembros del Discord de Comunidad Wargames**. Lo impone la base de
datos, no la página: la función `comprobar-miembro` pregunta a Discord si la cuenta está en el servidor y lo apunta en `miembros`
(vale 30 días; después se vuelve a entrar). Los de `moderadores` pueden borrar informes de otros.

1. **SQL Editor**: ejecutar `supabase/esquema.sql` (se puede repetir). Moderadores: `insert into moderadores values ('<número de Discord>');`
2. **Edge Functions**: desplegar `supabase/functions/comprobar-miembro`.
3. **Authentication > Providers**: activar Discord con el *Client ID* y *Client Secret* de una aplicación de Discord cuya redirección sea
   `https://<proyecto>.supabase.co/auth/v1/callback`; apagar la entrada con correo.
4. **Authentication > URL Configuration**: la dirección del sitio en *Site URL* y *Redirect URLs*.
5. `web/js/config.js`: la *Project URL* y la clave pública. Nunca la `service_role` ni el secreto de Discord.

## Publicación (Vercel)

El proyecto de Vercel lee este repositorio: *Root Directory* `web`, *Framework Preset* "Other", sin compilar. Cada cambio en `main` se publica solo.

## Addon WargamesLogs (opcional, recomendado en 3.3.5)

1. Descomprime `WGRegistro-addon-1.4.0-<tu versión>.zip` en `Interface\AddOns\`.
2. En el juego: `/wgr` abre los tiempos (récords, historial y opciones), `/wgr mover` coloca el cronómetro y `/wgr estado` muestra el estado. `/wgr log` activa o quita el `/combatlog` automático en banda,
   `/wgr salir` decide si se apaga al salir, `/wgr inspeccionar` relee especializaciones, `/wgr limpiar` borra los datos.
3. Al subir el log, en "Archivo del addon" elige `WTF\Account\TU_CUENTA\SavedVariables\WGRegistro.lua`
   (se escribe al salir del juego o con `/reload`).

## Cómo grabar el log

- Escribe `/combatlog` antes de la banda (o usa el addon). El archivo queda en `Logs\WoWCombatLog.txt`.
- En 7.3.5 activa también *Registro de combate avanzado* en Sistema > Red: da la vida exacta del jefe.
- Borra o renombra el archivo cada cierto tiempo: el juego siempre escribe al final del mismo archivo.

## Pruebas (fuera del juego)

```
cd pruebas
npm install
npm test
```

Prueban: el lector con el log de ejemplo y con líneas de 2.4.3, 4.3.4 y 7.3.5 (29 pruebas); los eventos y sus cálculos (11); todas las páginas
de la web y la lectura en segundo plano en un navegador simulado, con el registro en vivo (167); el almacén de la web contra el esquema de verdad en un Postgres local (8); el SQL, sus reglas
de seguridad y que sus rankings den lo mismo que los del navegador (21); pasar de la base de datos 1.1.0 a la actual sin perder nada (2); y el addon en un
cliente de WoW simulado de las cinco versiones, con los mismos tiempos que la web (7). `node herramientas/generar-log.mjs salida.txt` crea otro log de ejemplo.
Velocidad medida: unas 270.000 líneas por segundo. `node herramientas/leer-real.mjs <WoWCombatLog.txt>` resume un registro real sin tocarlo.

## Archivos

```
web/                  el sitio (lo que se publica en Vercel)
  index.html, css/, img/ (logo Wargames)
  js/config.js        datos de Supabase
  js/app.js           rutas, sesión y búsqueda
  js/almacen.js       guardado en Supabase o en el navegador
  js/lectorWorker.js  lee el log en segundo plano
  js/vivo.js          registro en vivo
  js/graficas.js      gráficas SVG propias
  js/nucleo/          lector del log, jefes, clases, Nota WG, evitables
  js/vistas/          páginas: portada, inicio (subir), carrera, mapa, raiderpoints, campanas, reclutamiento, versus, informes, informe/pelea/jugador, fantasma, rankings, personaje, guild
supabase/esquema.sql  tablas, vistas, función de percentil, Storage y reglas
addon/WGRegistro/     addon acompañante
herramientas/         generador de logs de ejemplo y empaquetador de zips
pruebas/              pruebas automáticas
ejemplos/             WoWCombatLog de ejemplo
```

## Cambios de la 1.3.0

**Necesita ejecutar otra vez `supabase/esquema.sql` antes de publicar la web** (añade columnas, funciones, reglas y el almacén `privados`; no borra datos,
y la web anterior sigue funcionando con él).

- **Percentil nuevo**: qué parte de los *otros* personajes de tu especialización, en ese jefe, tamaño y dificultad, tiene una mejor marca por debajo.
  Se calcula en la base de datos con todos los datos (antes, con 1000 filas y mezclando especializaciones) y al momento: en el informe, la ficha y
  los rankings sale el de hoy. La Nota WG conserva el del día en que se subió.
- **Rankings**: páginas de 100, puntos de banda (100 por jefe = la mejor marca de tu especialización), especializaciones y progreso de guilds.
- **Ficha de personaje** por banda: mejor percentil, mediana, puesto, puntos y jefes que faltan.
- **Guild**: asistencia de las últimas 30 noches y puesto frente a las demás. La noche cambia a las 6 de la mañana.
- **Informes públicos, solo con enlace o privados**. Los privados van a otro almacén sin dirección pública; se puede cambiar después.
- **Registro en vivo** en Chrome, Edge u Opera de PC: lee el archivo cada 5 segundos. Un intento perdido se guarda cuando el juego vuelve a escribir.
- Los cálculos están dos veces, en `supabase/esquema.sql` y en `web/js/nucleo/estadisticas.js` (modo local): si cambias uno, cambia el otro.

## Cambios de la 1.9.2
- Portada alineada: los últimos registros y la carrera van a todo el ancho, con dos cajas iguales debajo; cuatro jefes por fila; cabecera, franja de RaiderPoints y pie con los mismos bordes.

## Cambios de la 1.9.1
- Iconos propios de los addons y versiones nuevas: RaiderPoints 6.5.3, Lite 1.2.3 y Campañas de Guerra 8.3.3, con los escudos y estandartes de la web.

## Cambios de la 1.9.0
- **Descargas** (`#/descargas`): RaiderPoints, su Lite, Campañas de Guerra y el addon de la página. Al cambiar un addon, `python herramientas/empaquetar.py` rehace los zips y las versiones.
- Iconos propios de los addons (`web/img/addons`, `herramientas/iconos-addons.py`).

## Cambios de la 1.8.1
- `#/subir?auto=1`: la abre Wargames Launcher al cerrar el juego; guarda sola las noches nuevas, sin repetir las que ya están.

## Cambios de la 1.8.0
- **Lo mejor de la semana** en la portada y **Salón de la fama** por mes y por semana (`wg_periodos`).
- **Calendario de bandas**: cada miembro anuncia las de su guild y los demás se apuntan con su personaje.
- **Logros** y **equipo** en la ficha de personaje. El equipo lo apunta el addon 1.5.0 y se sube con el archivo `WGRegistro.lua`.
- **Enlaces con tarjeta** para Discord: `/r/<registro>`, `/p/<reino>/<personaje>` y `/g/<reino>/<guild>` (`web/api/r.mjs`, solo lee lo público).
- Estandartes y emblemas reales de la Alianza y la Horda (`herramientas/arte-bandos.py`) y un escudo para cada rango de RaiderPoints y de mazmorras (`herramientas/generar-rangos.py`).

## Cambios de la 1.7.0
- **Fallos** (pestaña de cada pelea y de la noche): lo que se podía evitar en ICC, El Sagrario Rubí y TOC, quién, cuántas veces y si le costó la vida. Reglas en `web/js/nucleo/fallos.js`, comprobadas con registros reales; los demás jefes usan la lista general de daño evitable.
- **Preparación**: frasco o elixires, comida y pociones. El lector ya no pierde los frascos tras un wipe (no se van al morir y tienen su duración real).
- **Qué puedes cambiar** (en «Comparar con el mejor»): consejos sacados de los eventos de las dos peleas, `web/js/nucleo/consejos.js`.
- Las noches ya subidas enseñan los fallos si se subieron con la 1.2 o posterior; para la preparación corregida hay que volver a subirlas.

## Cambios de la 1.6.0

- **Iconos de clase, especialización, raza y función** en toda la web (`img/unidades.webp`), sacados del cliente 5.4.8 con `herramientas/generar-unidades.cjs` y `generar-unidades.py`.
- **Raza**: el registro no la trae. Se deduce por las habilidades raciales (`nucleo/razas.js`) y el addon 1.4.0 la apunta con el sexo. Columna nueva `parses.raza`.
- **Página de un registro** nueva: jefes con su cara y una barra por intento, composición de la banda y jugadores por función. La lista de registros enseña qué jefes cayeron (`wg_resumen`).

## Cambios de la 1.5.0

- Nuevo nombre, WargamesLogs, y diseño nuevo de toda la web. La carpeta del addon, `WGRegistroDB` y `/wgr` siguen igual para no perder datos.
- **Batalla naval** de ICC (del primer al último cañonazo de la banda; se da por ganada si al menos la mitad sigue viva) y **Campeones de facción**. La Batalla naval cuenta como jefe muerto, sin ranking de daño. ICC pasa a tener 12 jefes y la Prueba del Cruzado, 5. Las noches subidas antes hay que volver a subirlas para que los cuenten.
- **Todas las bandas** en la portada y en la carrera, no solo la del momento.
- **Campañas de Guerra en directo**: `nucleo/datosCdg.js` e imágenes salen de `herramientas/generar-relojes-cdg.py`; `pruebas/prueba-relojes.mjs` compara 120 horas con el propio addon.
- **Ficha de guild** con pestañas, insignias y puesto por banda.

## Cambios de la 1.2.0

- **Eventos de cada pelea** en un archivo aparte (`<usuario>/<informe>/<pelea>.wge`, en el mismo Storage; no cambia el esquema). Una noche real
  de ICC 25 pesa entre 1 y 4 MB. El navegador los abre solo al mirar la pelea y calcula ahí todas las tablas.
- **Informe nuevo**: lista de peleas siempre a la vista; daño hecho y recibido, sanación, beneficios, perjuicios, muertes, interrupciones,
  disipaciones, lanzamientos y eventos; filtros de jugador, objetivo, fase y tramo (arrastrando en la gráfica); varias peleas juntas.
- **Fases** de los jefes de ICC, Halion y Anub'arak (`nucleo/fases.js`). Las de Anub'arak no se han visto en un registro real.
- **Escudos** de sacerdote y paladín contados como sanación en 2.4.3 y 3.3.5. El registro no dice qué escudo absorbió: es un cálculo.
- Lo que se cura con el combate ya terminado no cuenta.
- **Lanzamientos**: en 3.3.5 los hechizos con tiempo de lanzamiento solo apuntan el inicio; antes no se contaban.
- **Iconos** de los hechizos, sacados del cliente con `herramientas/generar-iconos.py`.
- Los informes anteriores se siguen viendo como antes; para tener lo nuevo hay que volver a subir su registro.
- `node herramientas/medir-eventos.mjs <WoWCombatLog.txt>` comprueba con un registro real que los eventos suman lo mismo que los totales.

## Cambios de la 1.1.0

Probada con un `WoWCombatLog.txt` real de 2,3 GB (14,6 millones de líneas, 23 noches de ICC, Sagrario Rubí y Prueba del Cruzado):

- **Noches separadas**: cada noche del archivo es un informe aparte y eliges cuáles guardar. Avisa si tu guild ya subió esa noche.
- **Dificultad y tamaño en 3.3.5** deducidos por los hechizos de los jefes (tabla del propio juego), sin addon.
- **Panzachancro y Carapútrea** ya no se parten en intentos falsos cuando interviene Putricidio.
- **Rey Exánime**: la victoria es Furia de la Agonía de Escarcha (10 %); esas muertes de guion no cuentan.
- La **Marca del cazador** puesta antes del combate ya no arranca el reloj (hundía el DPS de todos en ese jefe).
- **Halion** y **Valithria** se dan por ganados con su señal real, sin estimar.
- **Memoria**: de 4 GB a unos 250 MB con ese archivo.
- Números de jefes de 2.4.3 y 3.3.5 comprobados con AzerothCore, y los de hechizos con los datos del cliente (corregidos los que estaban mal).
- Los logs que cruzan el fin de año llevan bien el año. Lo que llega del servidor se limpia antes de mostrarse.
- **Addon**: la mascota de otro jugador ya no le cambia la especialización; usa la especialización activa y no se confunde con las inspecciones de otros addons.

## Límites

- **Dificultad**: si un jefe no lanza nada que la distinga (Baltharus, por ejemplo), se toma del mismo jefe esa noche, del addon o de lo que elijas al subir.
- **Clases y especializaciones** en 2.4.3 a 5.4.8 se deducen por los hechizos; con el addon son exactas. En 7.3.5 vienen en el log.
- **Jefes sin muerte** (Hodir, Thorim, Freya, Mimiron, Algalon y otros) se dan por ganados si la banda termina viva; se marcan como
  "estimado". La nave de guerra de ICC y los Paragones de Asedio todavía no se detectan.
- **Posiciones, maná y vida exacta** no vienen en los registros de 3.3.5: no hay repetición en mapa.
- Los números de jefes y hechizos de 4.3.4 y 5.4.8 siguen sin comprobar con un log real.
- El aviso de noche repetida compara la hora de los registros: no funciona si los dos jugadores tienen distinta zona horaria.

Creado por Don Arequipa - Líder de la Comunidad Wargames.
