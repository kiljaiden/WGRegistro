# WG Registro · registro de bandas de WoW (versión 1.1.0)

Sitio propio para subir tu **WoWCombatLog.txt**, ver cómo te fue en cada jefe con gráficas, y guardar todo en tu
**Supabase** para tener rankings por reino, guild, personaje y especialización. Funciona con logs de
**2.4.3, 3.3.5 (Warmane), 4.3.4, 5.4.8 y 7.3.5**. Código 100% propio; raider.io y Uwulogs solo sirvieron de idea.

## Qué tiene de nuevo

| Idea | Qué hace |
|---|---|
| Tu log no sale de tu PC | El log se lee en tu navegador (en segundo plano). Solo se guarda el resumen: un log de 500 MB queda en pocos MB y se sube en segundos, sin programa aparte. |
| Nota WG (0-100) | Mezcla tu percentil (50%), el tiempo activo (20%), la supervivencia con el daño evitable (20%) y la utilidad (10%). Letras S, A, B, C, D. |
| Muertes explicadas | Los últimos 12 s de golpes y curas de cada muerte, el golpe final y si era evitable. En cada wipe: quién cayó primero, por qué, las muertes en cadena y cuánta vida le quedaba al jefe. |
| Comparador fantasma | Tu daño acumulado encima del n.º 1 de tu especialización, segundo a segundo; marca el momento en que te quedas atrás y compara hechizo por hechizo. |
| Curva de aprendizaje | La vida que le quedaba al jefe en cada intento hasta la primera muerte, por guild y por noche. |
| Vida del jefe en los wipes | En 3.3.5 el log no la trae: se estima con el intento en que murió. En 7.3.5 sale exacta del registro avanzado. |
| Evitables por votación | En "Daño recibido" se marca qué hechizos se pueden esquivar; los votos cambian el daño evitable y la Nota WG. |
| Ranking de utilidad | Rankings de interrupciones, disipaciones y tiempo activo, además de DPS, HPS, Nota WG y muertes más rápidas. |
| Medallas | Intocable, Siempre activo, Cortahechizos, Salvavidas y Último en pie. |
| Addon WG Registro | Activa `/combatlog` solo en banda y guarda la especialización real, las mascotas, el nivel de objeto y la dificultad de cada pull (datos que el log de 3.3.5 no trae). |

## Probarlo en tu PC

Con `supabaseUrl` y `supabaseAnonKey` vacíos en `web/js/config.js`, la web guarda en el navegador y no necesita cuenta:

```
cd web
python -m http.server 8080
```

Abre <http://localhost:8080> y pulsa **Probar con un log de ejemplo**.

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

## Addon WG Registro (opcional, recomendado en 3.3.5)

1. Descomprime `WGRegistro-addon-1.1.0-<tu versión>.zip` en `Interface\AddOns\`.
2. En el juego: `/wgr` muestra el estado. `/wgr log` activa o quita el `/combatlog` automático en banda,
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

Prueban: el lector con el log de ejemplo y con líneas de 2.4.3, 4.3.4 y 7.3.5 (29 pruebas); todas las páginas de la web
y la lectura en segundo plano en un navegador simulado (24); el SQL de Supabase con sus reglas de seguridad en un Postgres local (12); y el addon en un
cliente de WoW simulado de 3.3.5 y 7.3.5 (4). `node herramientas/generar-log.mjs salida.txt` crea otro log de ejemplo.
Velocidad medida: unas 270.000 líneas por segundo. `node herramientas/leer-real.mjs <WoWCombatLog.txt>` resume un registro real sin tocarlo.

## Archivos

```
web/                  el sitio (lo que se publica en Vercel)
  index.html, css/, img/ (logo Wargames)
  js/config.js        datos de Supabase
  js/app.js           rutas, sesión y búsqueda
  js/almacen.js       guardado en Supabase o en el navegador
  js/lectorWorker.js  lee el log en segundo plano
  js/graficas.js      gráficas SVG propias
  js/nucleo/          lector del log, jefes, clases, Nota WG, evitables
  js/vistas/          páginas: inicio, informes, informe/pelea/jugador, fantasma, rankings, personaje, guild
supabase/esquema.sql  tablas, vistas, función de percentil, Storage y reglas
addon/WGRegistro/     addon acompañante
herramientas/         generador de logs de ejemplo y empaquetador de zips
pruebas/              pruebas automáticas
ejemplos/             WoWCombatLog de ejemplo
```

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
- **Escudos de sacerdote** (absorciones) de 3.3.5 aún no cuentan como sanación.
- Los números de jefes y hechizos de 4.3.4 y 5.4.8 siguen sin comprobar con un log real.
- El aviso de noche repetida compara la hora de los registros: no funciona si los dos jugadores tienen distinta zona horaria.

Creado por Don Arequipa - Líder de la Comunidad Wargames.
