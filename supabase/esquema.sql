-- WargamesLogs - esquema de Supabase
-- Pégalo completo en Supabase > SQL Editor > New query y pulsa Run. Se puede ejecutar más de una vez.
-- Crea: tablas (informes, peleas, parses, evitables), vistas, la función de percentiles,
-- el bucket de Storage "informes" y todas las reglas de seguridad (RLS).

-- ------------------------------------------------------------------ tablas
create table if not exists public.informes (
  id          uuid primary key,
  autor       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  titulo      text check (char_length(titulo) <= 120),
  guild       text check (char_length(guild) <= 60),
  reino       text check (char_length(reino) <= 60),
  exp         smallint check (exp between 1 and 12),
  fecha_log   timestamptz,
  peleas_n    int check (peleas_n between 0 and 2000),
  muertes_n   int,
  jugadores_n int check (jugadores_n between 0 and 200),
  ruta        text not null,
  tamano      int,
  creado      timestamptz not null default now()
);

create table if not exists public.peleas (
  id          bigint generated always as identity primary key,
  informe_id  uuid not null references public.informes(id) on delete cascade,
  pelea_id    int not null,
  clave       text not null,
  encuentro   text,
  banda       text,
  exp         smallint,
  tam         smallint,
  dificultad  text,
  resultado   text check (resultado in ('muerte', 'wipe')),
  duracion    int check (duracion between 0 and 7200000),
  fecha       timestamptz,
  guild       text,
  reino       text,
  jefe_vida   real,
  intento     int,
  muertes     int,
  jugadores   int,
  dps_banda   int,
  unique (informe_id, pelea_id)
);

create table if not exists public.parses (
  id             bigint generated always as identity primary key,
  informe_id     uuid not null references public.informes(id) on delete cascade,
  pelea_id       int not null,
  clave          text not null,
  encuentro      text,
  banda          text,
  exp            smallint,
  tam            smallint,
  dificultad     text,
  resultado      text check (resultado in ('muerte', 'wipe')),
  duracion       int,
  fecha          timestamptz,
  personaje      text not null check (char_length(personaje) <= 60),
  guid           text,
  reino          text,
  guild          text,
  clase          text,
  spec           text,
  rol            text check (rol in ('tanque', 'sanador', 'dps')),
  metrica        text check (metrica in ('dps', 'hps')),
  dps            int check (dps between 0 and 5000000),
  hps            int check (hps between 0 and 5000000),
  dano           bigint,
  sanacion       bigint,
  activo         real,
  muertes        int,
  interrupciones int,
  disipaciones   int,
  resurrecciones int,
  evitable       bigint,
  nota           smallint check (nota between 0 and 100),
  percentil      smallint
);

create table if not exists public.evitables (
  hechizo_id int not null,
  autor      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  evitable   boolean not null,
  creado     timestamptz not null default now(),
  primary key (hechizo_id, autor)
);

-- Quién es miembro del Discord de la comunidad. Solo escribe aquí la función comprobar-miembro (con la clave de servicio).
create table if not exists public.miembros (
  usuario    uuid primary key references auth.users(id) on delete cascade,
  discord_id text not null unique,
  nombre     text,
  comprobado timestamptz not null default now()
);
-- Quién puede borrar informes de otros. Se rellena a mano con el número de Discord.
create table if not exists public.moderadores (discord_id text primary key);

-- 1.3: quién ve cada informe y registro en vivo
alter table public.informes add column if not exists visibilidad text not null default 'publico' check (visibilidad in ('publico', 'enlace', 'privado'));
alter table public.informes add column if not exists en_vivo     boolean not null default false;
alter table public.informes add column if not exists actualizado timestamptz not null default now();
-- copia de la visibilidad en cada fila, para no mirar el informe al leer los rankings. La ponen los disparadores, nunca la web.
alter table public.peleas add column if not exists publico boolean not null default true;
alter table public.parses add column if not exists publico boolean not null default true;
alter table public.parses add column if not exists raza text check (raza ~ '^[a-z]{3,10}(-[mf])?$'); -- «orc», «orc-m» u «orc-f»

create or replace function public.wg_poner_publico() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.publico := coalesce((select i.visibilidad = 'publico' from public.informes i where i.id = new.informe_id), false);
  return new;
end $$;
drop trigger if exists peleas_publico on public.peleas;
drop trigger if exists parses_publico on public.parses;
create trigger peleas_publico before insert on public.peleas for each row execute function public.wg_poner_publico();
create trigger parses_publico before insert on public.parses for each row execute function public.wg_poner_publico();

create or replace function public.wg_cambio_visibilidad() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.peleas set publico = (new.visibilidad = 'publico') where informe_id = new.id;
  update public.parses set publico = (new.visibilidad = 'publico') where informe_id = new.id;
  return null;
end $$;
drop trigger if exists informes_visibilidad on public.informes;
create trigger informes_visibilidad after update of visibilidad on public.informes for each row
  when (old.visibilidad is distinct from new.visibilidad) execute function public.wg_cambio_visibilidad();

-- 1.4: datos de los addons RaiderPoints y Campañas de Guerra, y anuncios de reclutamiento.
-- En las tablas de los addons nadie escribe directamente: se entra por wg_subir_addons, que revisa cada dato.
create table if not exists public.rp_fichas (
  personaje   text not null check (char_length(personaje) between 2 and 24),
  reino       text not null check (char_length(reino) between 1 and 60),
  clase       text,
  guild       text check (char_length(guild) <= 60),
  rp          int not null check (rp between 0 and 10000000),
  dp          int not null check (dp between 0 and 10000000),
  jefes       int not null check (jefes between 0 and 100000),
  progreso    text not null default '' check (char_length(progreso) <= 200),
  estado      text not null check (estado in ('ok', 'alterado', 'sin_verificar')),
  hora        timestamptz not null,
  autor       uuid references auth.users(id) on delete set null
);
create unique index if not exists rp_fichas_quien on public.rp_fichas (lower(personaje), lower(reino));
create table if not exists public.cdg_jugadores (
  temporada   int not null check (temporada between 24300 and 30000), -- año * 12 + mes - 1, como en el addon
  personaje   text not null check (char_length(personaje) between 2 and 24),
  reino       text not null check (char_length(reino) between 1 and 60),
  clase       text,
  faccion     text not null check (faccion in ('A', 'H')),
  guild       text check (char_length(guild) <= 60),
  bajas       int not null check (bajas between 0 and 200000),
  capturas    int not null check (capturas between 0 and 50000),
  fortalezas  int not null check (fortalezas between 0 and 50000),
  avanzadas   int not null check (avanzadas between 0 and 50000),
  rango       smallint not null check (rango between 1 and 15),
  hora        timestamptz not null,
  autor       uuid references auth.users(id) on delete set null
);
create unique index if not exists cdg_jugadores_quien on public.cdg_jugadores (temporada, lower(personaje), lower(reino));
create table if not exists public.cdg_hojas (
  personaje   text not null check (char_length(personaje) between 2 and 24),
  reino       text not null check (char_length(reino) between 1 and 60),
  faccion     text not null check (faccion in ('A', 'H')),
  gloria      int not null check (gloria between 0 and 10000000),
  rango       smallint not null check (rango between 1 and 15),
  bajas       int not null check (bajas between 0 and 1000000),
  capturas    int not null check (capturas between 0 and 1000000),
  defensas    int not null check (defensas between 0 and 1000000),
  muertes     int not null check (muertes between 0 and 1000000),
  racha       int not null check (racha between 0 and 100000),
  hora        timestamptz not null,
  autor       uuid references auth.users(id) on delete set null
);
create unique index if not exists cdg_hojas_quien on public.cdg_hojas (lower(personaje), lower(reino));
create or replace view public.cdg_temporadas with (security_invoker = true) as
  select temporada, count(*)::int jugadores from public.cdg_jugadores group by temporada;
create table if not exists public.anuncios ( -- uno por miembro
  autor       uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  guild       text not null check (char_length(guild) between 2 and 60),
  reino       text not null check (char_length(reino) between 1 and 60),
  objetivo    text not null check (char_length(objetivo) <= 80),
  dias        text not null check (char_length(dias) <= 80),
  busca       text[] not null default '{}' check (cardinality(busca) <= 40 and char_length(array_to_string(busca, ',')) <= 800),
  texto       text not null check (char_length(texto) <= 600),
  contacto    text not null check (char_length(contacto) <= 120),
  actualizado timestamptz not null default now()
);

-- ------------------------------------------------------------------ índices
create index if not exists informes_ruta   on public.informes (ruta);
create index if not exists informes_autor  on public.informes (autor);
create index if not exists parses_cubeta   on public.parses (clave, tam, dificultad, clase, spec, metrica) where resultado = 'muerte';
create index if not exists parses_dps      on public.parses (clave, dps desc) where resultado = 'muerte';
create index if not exists parses_hps      on public.parses (clave, hps desc) where resultado = 'muerte';
create index if not exists parses_pj       on public.parses (lower(personaje), lower(reino));
create index if not exists parses_guild    on public.parses (lower(guild));
create index if not exists parses_informe  on public.parses (informe_id);
create index if not exists peleas_guild    on public.peleas (lower(guild), fecha);
create index if not exists peleas_rapidas  on public.peleas (clave, duracion) where resultado = 'muerte';
create index if not exists informes_fecha  on public.informes (fecha_log desc);

-- ------------------------------------------------------------------ vistas
create or replace view public.evitables_votos with (security_invoker = true) as
  select hechizo_id,
         count(*) filter (where evitable)     as si,
         count(*) filter (where not evitable) as no
  from public.evitables group by hechizo_id;

create or replace view public.encuentros_vistos with (security_invoker = true) as
  select distinct on (clave) clave, encuentro, banda, exp
  from public.peleas where publico order by clave, fecha desc;

-- ------------------------------------------------------------------ rankings y percentiles
-- Percentil: de los OTROS personajes con la misma especialización, jefe, tamaño y dificultad, qué parte tiene una mejor marca
-- por debajo (los empates cuentan la mitad). Sin nadie con quien comparar es null. Solo cuentan los informes públicos.
-- Los mismos cálculos están en web/js/nucleo/estadisticas.js para el modo local; pruebas/prueba-sql.mjs comprueba que dan lo mismo.

-- Recibe [{clave, tam, dificultad, clase, spec, metrica, valor, personaje?, reino?}] y devuelve, en el mismo orden,
-- [{percentil, pos, n, puntos}]: puesto entre n personajes y puntos (100 = la mejor marca de su especialización).
create or replace function public.wg_posiciones(p jsonb) returns jsonb
language sql stable security invoker set search_path = public as $$
  with q as (
    select n, x->>'clave' clave, (x->>'tam')::int tam, x->>'dificultad' dificultad, x->>'clase' clase, coalesce(x->>'spec', '') spec, x->>'metrica' metrica,
           lower(x->>'personaje') pj, lower(coalesce(x->>'reino', '')) re, (x->>'valor')::numeric valor
    from jsonb_array_elements(p) with ordinality as t(x, n) where n <= 2000
  ), cub as (select distinct clave, tam, dificultad, clase, spec, metrica from q),
  b as (
    select c.*, lower(y.personaje) pj, lower(coalesce(y.reino, '')) re, max(case when c.metrica = 'hps' then y.hps else y.dps end)::numeric v
    from cub c join public.parses y on y.resultado = 'muerte' and y.publico and y.clave = c.clave and y.tam = c.tam and y.dificultad = c.dificultad
      and y.clase = c.clase and y.metrica = c.metrica and coalesce(y.spec, '') = c.spec
    group by c.clave, c.tam, c.dificultad, c.clase, c.spec, c.metrica, lower(y.personaje), lower(coalesce(y.reino, ''))
  ), r as (
    select q.n, q.valor, count(b.v) otros, count(*) filter (where b.v < q.valor) menos, count(*) filter (where b.v = q.valor) iguales,
           count(*) filter (where b.v > q.valor) mas, max(b.v) tope
    from q left join b on b.clave = q.clave and b.tam = q.tam and b.dificultad = q.dificultad and b.clase = q.clase and b.spec = q.spec
      and b.metrica = q.metrica and (b.pj, b.re) is distinct from (q.pj, q.re)
    group by q.n, q.valor
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'percentil', case when otros = 0 then null else round((menos + 0.5 * iguales) * 100 / otros, 2) end, 'pos', mas + 1, 'n', otros + 1,
    'puntos', round(100 * valor / nullif(greatest(tope, valor), 0), 2)) order by n), '[]'::jsonb) from r;
$$;
create or replace function public.wg_percentiles(p jsonb) returns jsonb
language sql stable security invoker set search_path = public as $$
  select coalesce(jsonb_agg(x->'percentil' order by n), '[]'::jsonb) from jsonb_array_elements(public.wg_posiciones(p)) with ordinality as t(x, n);
$$;
create or replace function public.wg_percentil(
  p_clave text, p_tam int, p_dificultad text, p_clase text, p_spec text, p_metrica text, p_valor numeric
) returns numeric
language sql stable security invoker set search_path = public as $$
  select (public.wg_posiciones(jsonb_build_array(jsonb_build_object('clave', p_clave, 'tam', p_tam, 'dificultad', p_dificultad, 'clase', p_clase,
    'spec', p_spec, 'metrica', p_metrica, 'valor', p_valor)))->0->>'percentil')::numeric;
$$;

-- Filtros comunes {exp, clave, banda, bandas: [varias], tam, dificultad, clase, spec}: los que faltan no filtran.
create or replace function public.wg_muertes(p jsonb) returns setof public.parses
language sql stable security invoker set search_path = public as $$
  select * from public.parses x where x.resultado = 'muerte' and x.publico
    and (p->>'exp' is null or x.exp = (p->>'exp')::int) and (p->>'clave' is null or x.clave = p->>'clave')
    and (p->>'banda' is null or x.banda = p->>'banda') and (p->'bandas' is null or p->'bandas' ? x.banda) and (p->>'tam' is null or x.tam = (p->>'tam')::int)
    and (p->>'dificultad' is null or x.dificultad = p->>'dificultad') and (p->>'clase' is null or x.clase = p->>'clase')
    and (p->>'spec' is null or x.spec = p->>'spec');
$$;

-- El mejor intento de cada personaje: {total, filas}. Además de los filtros: metrica, reino, desde y limite.
create or replace function public.wg_ranking(p jsonb) returns jsonb
language sql stable security invoker set search_path = public as $$
  with f as (
    select x.*, lower(x.personaje) pj, lower(coalesce(x.reino, '')) re,
      (case p->>'metrica' when 'hps' then hps when 'nota' then nota when 'interrupciones' then interrupciones when 'disipaciones' then disipaciones when 'activo' then activo else dps end)::numeric v
    from public.wg_muertes(p) x where (coalesce(p->>'metrica', 'dps') not in ('dps', 'hps') or metrica = coalesce(p->>'metrica', 'dps'))
  ), m as (
    select distinct on (pj, re, clave, tam, dificultad, clase, coalesce(spec, '')) * from f where v is not null
    order by pj, re, clave, tam, dificultad, clase, coalesce(spec, ''), v desc, fecha, informe_id, pelea_id
  ), r as (
    select *, rank() over (partition by clave, tam, dificultad, clase, coalesce(spec, '') order by v) - 1 menos,
      count(*) over (partition by clave, tam, dificultad, clase, coalesce(spec, ''), v) - 1 iguales,
      count(*) over (partition by clave, tam, dificultad, clase, coalesce(spec, '')) - 1 otros from m
  ), u as (
    select distinct on (pj, re) * from r where coalesce(p->>'reino', '') = '' or re = lower(p->>'reino') order by pj, re, v desc, fecha, informe_id, pelea_id
  ), o as (select *, row_number() over (order by v desc, fecha, pj, re) rango, count(*) over () total from u)
  select jsonb_build_object('total', coalesce(max(total), 0), 'filas', coalesce(jsonb_agg(jsonb_build_object(
      'rango', rango, 'valor', v, 'percentilVivo', case when otros = 0 or coalesce(p->>'metrica', 'dps') not in ('dps', 'hps') then null else round((menos + 0.5 * iguales) * 100 / otros, 2) end,
      'personaje', personaje, 'guid', guid, 'reino', reino, 'guild', guild, 'clase', clase, 'spec', spec, 'rol', rol, 'clave', clave, 'encuentro', encuentro, 'tam', tam,
      'dificultad', dificultad, 'duracion', duracion, 'fecha', fecha, 'informe_id', informe_id, 'pelea_id', pelea_id) order by rango)
      filter (where rango > coalesce((p->>'desde')::int, 0) and rango <= coalesce((p->>'desde')::int, 0) + least(coalesce((p->>'limite')::int, 100), 500)), '[]'::jsonb))
  from o;
$$;

-- Puntos de banda: en cada jefe, 100 × tu mejor marca / la mejor de tu especialización; se suman los de toda la banda.
create or replace function public.wg_puntos(p jsonb) returns jsonb
language sql stable security invoker set search_path = public as $$
  with f as (
    select x.*, lower(x.personaje) pj, lower(coalesce(x.reino, '')) re, coalesce(x.spec, '') sp, (case when x.metrica = 'hps' then hps else dps end)::numeric v
    from public.wg_muertes(p) x where metrica = coalesce(p->>'metrica', 'dps')
  ), m as (select pj, re, clave, clase, sp, max(v) v from f group by pj, re, clave, clase, sp),
  t as (
    select *, 100 * v / nullif(max(v) over w, 0) pts,
      rank() over (partition by clave, clase, sp order by v) - 1 menos, count(*) over (partition by clave, clase, sp, v) - 1 iguales, count(*) over w - 1 otros
    from m window w as (partition by clave, clase, sp)
  ), g as (
    select pj, re, clase, sp, round(sum(pts), 2) puntos, count(*) jefes, round(avg(case when otros > 0 then (menos + 0.5 * iguales) * 100 / otros end), 2) media
    from t group by pj, re, clase, sp
  ), d as (select distinct on (pj, re, clase, sp) pj, re, clase, sp, personaje, reino, guild, spec, rol from f order by pj, re, clase, sp, fecha desc),
  o as (
    select g.*, d.personaje, d.reino, d.guild, d.spec, d.rol, row_number() over (order by puntos desc nulls last, pj, re, clase, sp) rango, count(*) over () total
    from g join d using (pj, re, clase, sp) where coalesce(p->>'reino', '') = '' or re = lower(p->>'reino')
  )
  select jsonb_build_object('total', coalesce(max(total), 0), 'filas', coalesce(jsonb_agg(jsonb_build_object('rango', rango, 'personaje', personaje, 'reino', reino,
      'guild', guild, 'clase', clase, 'spec', spec, 'rol', rol, 'puntos', puntos, 'jefes', jefes, 'media', media) order by rango)
      filter (where rango > coalesce((p->>'desde')::int, 0) and rango <= coalesce((p->>'desde')::int, 0) + least(coalesce((p->>'limite')::int, 100), 500)), '[]'::jsonb))
  from o;
$$;

-- Cómo rinde cada especialización, con la mejor marca de cada personaje. Con un jefe, en DPS o HPS;
-- con la banda entera, en tanto por ciento de la mejor marca de cada jefe.
create or replace function public.wg_specs(p jsonb) returns jsonb
language sql stable security invoker set search_path = public as $$
  with m as (
    select clave, clase, coalesce(spec, '') sp, max(case when metrica = 'hps' then hps else dps end)::numeric v
    from public.wg_muertes(p) where metrica = coalesce(p->>'metrica', 'dps') and clase is not null
    group by clave, clase, coalesce(spec, ''), lower(personaje), lower(coalesce(reino, ''))
  ), t as (select clase, sp, case when p->>'clave' is not null then v else 100 * v / nullif(max(v) over (partition by clave), 0) end v from m),
  g as (
    select clase, sp, count(*) n, max(v) tope, percentile_cont(array[0.25, 0.5, 0.75, 0.95]) within group (order by v) q from t group by clase, sp
  )
  select coalesce(jsonb_agg(jsonb_build_object('clase', clase, 'spec', nullif(sp, ''), 'n', n, 'p25', round(q[1]::numeric, 2), 'p50', round(q[2]::numeric, 2),
    'p75', round(q[3]::numeric, 2), 'p95', round(q[4]::numeric, 2), 'max', round(tope, 2)) order by q[2] desc, clase, sp), '[]'::jsonb) from g;
$$;

-- Progreso de las guilds en una banda: jefes distintos muertos por dificultad y cuándo cayó el último nuevo.
create or replace function public.wg_progreso(p jsonb) returns jsonb
language sql stable security invoker set search_path = public as $$
  with k as (
    select lower(guild) g, lower(coalesce(reino, '')) re, dificultad, clave, min(fecha) primera, max(guild) guild, max(reino) reino
    from public.peleas where publico and resultado = 'muerte' and coalesce(guild, '') <> '' and (p->>'exp' is null or exp = (p->>'exp')::int)
      and (p->>'banda' is null or banda = p->>'banda') and (p->'bandas' is null or p->'bandas' ? banda) and (p->>'tam' is null or tam = (p->>'tam')::int) and (coalesce(p->>'reino', '') = '' or lower(reino) = lower(p->>'reino'))
    group by lower(guild), lower(coalesce(reino, '')), dificultad, clave
  ), d as (select g, re, dificultad, count(*) jefes, max(primera) ultima, max(guild) guild, max(reino) reino from k group by g, re, dificultad)
  select coalesce(jsonb_agg(jsonb_build_object('guild', guild, 'reino', reino, 'dificultad', dificultad, 'jefes', jefes, 'ultima', ultima) order by g, re, dificultad), '[]'::jsonb) from d;
$$;

-- La carrera: de cada guild, jefe, tamaño y dificultad, la primera muerte y la más rápida. Filtros: exp, bandas, clave, tam, dificultad, reino.
create or replace function public.wg_carrera(p jsonb) returns jsonb
language sql stable security invoker set search_path = public as $$
  with k as (
    select *, lower(coalesce(guild, '')) g, lower(coalesce(reino, '')) re,
      jsonb_build_object('fecha', fecha, 'duracion', duracion, 'informe_id', informe_id, 'pelea_id', pelea_id) x
    from public.peleas where publico and resultado = 'muerte' and (p->>'exp' is null or exp = (p->>'exp')::int) and (p->'bandas' is null or p->'bandas' ? banda)
      and (p->>'clave' is null or clave = p->>'clave') and (p->>'tam' is null or tam = (p->>'tam')::int) and (p->>'dificultad' is null or dificultad = p->>'dificultad')
      and (coalesce(p->>'reino', '') = '' or lower(reino) = lower(p->>'reino'))
  ), a as (
    select g, re, clave, tam, dificultad, count(*) n, (array_agg(guild order by fecha, informe_id, pelea_id))[1] guild, (array_agg(reino order by fecha, informe_id, pelea_id))[1] reino,
      (array_agg(encuentro order by fecha, informe_id, pelea_id))[1] encuentro, (array_agg(banda order by fecha, informe_id, pelea_id))[1] banda,
      (array_agg(x order by fecha, informe_id, pelea_id))[1] primera, (array_agg(x order by duracion, fecha, informe_id, pelea_id))[1] mejor, min(fecha) f
    from k group by g, re, clave, tam, dificultad
  )
  select coalesce(jsonb_agg(jsonb_build_object('guild', guild, 'reino', reino, 'clave', clave, 'encuentro', encuentro, 'banda', banda, 'tam', tam, 'dificultad', dificultad,
    'n', n, 'primera', primera, 'mejor', mejor) order by f, g, re, clave, tam, dificultad), '[]'::jsonb) from a;
$$;

-- El número 1 de cada jefe en DPS y en HPS (los filtros de wg_muertes).
create or replace function public.wg_mejores(p jsonb) returns jsonb
language sql stable security invoker set search_path = public as $$
  with m as (
    select distinct on (clave, metrica) *, (case when metrica = 'hps' then hps else dps end) v from public.wg_muertes(p) where metrica is not null
    order by clave, metrica, (case when metrica = 'hps' then hps else dps end) desc, fecha, informe_id, pelea_id, personaje
  )
  select coalesce(jsonb_agg(jsonb_build_object('clave', clave, 'metrica', metrica, 'valor', v, 'personaje', personaje, 'reino', reino, 'guild', guild, 'clase', clase, 'spec', spec,
    'informe_id', informe_id, 'pelea_id', pelea_id) order by clave, metrica), '[]'::jsonb) from m;
$$;

-- Últimas 30 noches de una guild y quién estuvo. La noche empieza a las 6 de la mañana (hora del registro).
create or replace function public.wg_noches(p_guild text, p_reino text) returns jsonb
language sql stable security invoker set search_path = public as $$
  with x as (
    select *, ((fecha at time zone 'UTC') - interval '6 hours')::date noche from public.parses
    where publico and lower(guild) = lower(p_guild) and (coalesce(p_reino, '') = '' or lower(reino) = lower(p_reino))
  ), n as (
    select noche, string_agg(distinct banda, ' + ' order by banda) bandas, min(informe_id::text) informe_id, count(distinct (informe_id, pelea_id)) peleas
    from x group by noche order by noche desc limit 30
  ), j as (
    select noche, personaje, max(reino) reino, count(*) n, sum(nota) notas, sum(muertes) muertes, (array_agg(clase order by fecha desc))[1] clase,
      (array_agg(spec order by fecha desc))[1] spec, (array_agg(rol order by fecha desc))[1] rol, (array_agg(raza order by fecha desc) filter (where raza is not null))[1] raza
    from x join n using (noche) group by noche, personaje
  )
  select jsonb_build_object('noches', coalesce((select jsonb_agg(to_jsonb(n) order by noche desc) from n), '[]'::jsonb),
    'jugadores', coalesce((select jsonb_agg(to_jsonb(j) order by noche desc, personaje) from j), '[]'::jsonb));
$$;

-- Para la lista de registros: de cada informe, los jefes probados y si cayeron, en el orden en que se probaron.
create or replace function public.wg_resumen(p_ids uuid[]) returns jsonb
language sql stable security invoker set search_path = public as $$
  with j as (
    select informe_id, clave, tam, dificultad, (array_agg(encuentro order by pelea_id))[1] encuentro, (array_agg(banda order by pelea_id))[1] banda,
      bool_or(resultado = 'muerte') muerto, min(pelea_id) o
    from public.peleas where informe_id = any(p_ids[1:200]) group by informe_id, clave, tam, dificultad
  ), i as (
    select informe_id, jsonb_agg(jsonb_build_object('clave', clave, 'encuentro', encuentro, 'banda', banda, 'tam', tam, 'dificultad', dificultad, 'muerto', muerto) order by o) l
    from j group by informe_id
  )
  select coalesce(jsonb_object_agg(informe_id, l), '{}'::jsonb) from i;
$$;

-- Qué bandas, tamaños y dificultades tienen jefes muertos, de más a menos.
create or replace function public.wg_vistos() returns jsonb
language sql stable security invoker set search_path = public as $$
  select coalesce(jsonb_agg(to_jsonb(t) order by n desc, banda, tam, dificultad), '[]'::jsonb) from (
    select exp, banda, tam, dificultad, count(*) n from public.peleas where publico and resultado = 'muerte' group by exp, banda, tam, dificultad) t;
$$;

create or replace function public.wg_buscar(p_texto text) returns jsonb
language sql stable security invoker set search_path = public as $$
  select jsonb_build_object(
    'personajes', coalesce((select jsonb_agg(to_jsonb(a)) from (
      select distinct on (lower(personaje), lower(reino)) personaje, reino, clase, spec, rol, guild, raza from (
        select personaje, reino, clase, spec, rol, guild, raza, fecha, 0 o from public.parses where publico and length(p_texto) > 1 and position(lower(p_texto) in lower(personaje)) > 0
        union all select personaje, reino, clase, null, null, guild, null, hora, 1 from public.rp_fichas where length(p_texto) > 1 and position(lower(p_texto) in lower(personaje)) > 0
        union all select personaje, reino, clase, null, null, guild, null, hora, 2 from public.cdg_jugadores where length(p_texto) > 1 and position(lower(p_texto) in lower(personaje)) > 0) z
      order by lower(personaje), lower(reino), o, fecha desc limit 30) a), '[]'::jsonb),
    'guilds', coalesce((select jsonb_agg(to_jsonb(b)) from (
      select distinct on (lower(guild), lower(reino)) guild, reino from public.peleas
      where publico and length(p_texto) > 1 and position(lower(p_texto) in lower(guild)) > 0 order by lower(guild), lower(reino), fecha desc limit 30) b), '[]'::jsonb));
$$;

-- ¿Quien llama está en el Discord de la comunidad? Hay que volver a entrar cada 30 días para confirmarlo.
create or replace function public.es_miembro() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.miembros m where m.usuario = (select auth.uid()) and m.comprobado > now() - interval '30 days');
$$;
create or replace function public.es_moderador() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.miembros m join public.moderadores d on d.discord_id = m.discord_id
                 where m.usuario = (select auth.uid()) and m.comprobado > now() - interval '30 days');
$$;
revoke execute on function public.es_miembro(), public.es_moderador() from public;
grant execute on function public.es_miembro(), public.es_moderador() to anon, authenticated;

-- Abrir un informe por su identificador: los públicos, los de «solo con enlace», y los privados su dueño o un moderador.
create or replace function public.wg_informe(p_id uuid) returns setof public.informes
language sql stable security definer set search_path = '' as $$
  select * from public.informes i where i.id = p_id
    and (i.visibilidad in ('publico', 'enlace') or i.autor = (select auth.uid()) or public.es_moderador());
$$;
revoke execute on function public.wg_informe(uuid) from public;
grant execute on function public.wg_informe(uuid) to anon, authenticated;

-- Registro en vivo: cambia de una vez todas las filas de un informe propio. Las reglas de las tablas siguen mandando.
create or replace function public.wg_reemplazar(p_informe uuid, p_peleas jsonb, p_parses jsonb) returns void
language plpgsql security invoker set search_path = public as $$
begin
  if not exists (select 1 from public.informes where id = p_informe and autor = (select auth.uid())) then raise exception 'ese informe no es tuyo'; end if;
  delete from public.peleas where informe_id = p_informe;
  delete from public.parses where informe_id = p_informe;
  insert into public.peleas (informe_id, pelea_id, clave, encuentro, banda, exp, tam, dificultad, resultado, duracion, fecha, guild, reino, jefe_vida, intento, muertes, jugadores, dps_banda)
    select p_informe, pelea_id, clave, encuentro, banda, exp, tam, dificultad, resultado, duracion, fecha, guild, reino, jefe_vida, intento, muertes, jugadores, dps_banda
    from jsonb_populate_recordset(null::public.peleas, p_peleas);
  insert into public.parses (informe_id, pelea_id, clave, encuentro, banda, exp, tam, dificultad, resultado, duracion, fecha, personaje, guid, reino, guild, clase, spec, rol, raza, metrica,
      dps, hps, dano, sanacion, activo, muertes, interrupciones, disipaciones, resurrecciones, evitable, nota, percentil)
    select p_informe, pelea_id, clave, encuentro, banda, exp, tam, dificultad, resultado, duracion, fecha, personaje, guid, reino, guild, clase, spec, rol, raza, metrica,
      dps, hps, dano, sanacion, activo, muertes, interrupciones, disipaciones, resurrecciones, evitable, nota, percentil
    from jsonb_populate_recordset(null::public.parses, p_parses);
end $$;
revoke execute on function public.wg_reemplazar(uuid, jsonb, jsonb) from public, anon;
grant execute on function public.wg_reemplazar(uuid, jsonb, jsonb) to authenticated;

-- El sello de las fichas de RaiderPoints (Boveda.lua del addon): FNV-1a en dos pasadas. Hace difícil inventarse puntos, no imposible:
-- la clave va dentro del addon y quien lo lea puede calcularlo.
create or replace function public.wg_sello(p_texto text) returns text
language plpgsql immutable set search_path = '' as $$
declare s int[] := array[82,80,53,46,66,111,118,101,100,97,87,71]; k1 text := ''; k2 text := ''; b bytea; h bigint; r text := '';
begin
  for i in 1..12 loop k1 := k1 || chr((s[i] * 7 + i * 13) % 94 + 33); k2 := k2 || chr((s[i] * 11 + i * 5) % 94 + 33); end loop;
  for v in 1..2 loop
    b := convert_to(case v when 1 then k1 || p_texto else p_texto || k2 end, 'UTF8'); h := case v when 1 then 2166136261 else 16777619 end;
    for i in 0..length(b) - 1 loop h := ((h # get_byte(b, i)::bigint) * 16777619) & 4294967295; end loop;
    r := r || lpad(to_hex(h), 8, '0');
  end loop;
  return r;
end $$;

-- Datos de los addons: {rp: [...], cdg: [...], hojas: [...]}. Gana lo más nuevo y una ficha con sello nunca la pisa una sin él.
-- Las reglas están también en web/js/nucleo/addons.js (modo local).
create or replace function public.wg_subir_addons(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a int; b int; c int; u uuid := (select auth.uid()); pronto timestamptz := now() + interval '2 hours'; este int := extract(year from now())::int * 12 + extract(month from now())::int;
  nom text := '^[^[:space:][:digit:][:cntrl:]<>"`,;|~]{2,24}$'; lugar text := '^[^<>"`[:cntrl:]]{1,60}$'; clases text[] := array['WARRIOR','PALADIN','HUNTER','ROGUE','PRIEST','DEATHKNIGHT','SHAMAN','MAGE','WARLOCK','DRUID','MONK','DEMONHUNTER'];
begin
  if not public.es_miembro() then raise exception 'solo los miembros pueden subir'; end if;
  if coalesce(jsonb_array_length(p->'rp'), 0) > 3000 or coalesce(jsonb_array_length(p->'cdg'), 0) > 5000 or coalesce(jsonb_array_length(p->'hojas'), 0) > 200 then raise exception 'demasiados datos de una vez'; end if;
  with x as (
    select r.*, r.firma is not null and r.firma = left(public.wg_sello('testigo|ficha|' || concat_ws(',', r.personaje, coalesce(r.clase, ''), r.rp, r.dp, r.jefes,
        replace(coalesce(r.progreso, ''), ',', '+'), case when r.alterado then 1 else 0 end, r.t)), 12) sellada
    from jsonb_to_recordset(coalesce(p->'rp', '[]')) r(personaje text, reino text, clase text, conocida text, guild text, rp bigint, dp bigint, jefes bigint, progreso text, alterado boolean, t bigint, firma text)
    where r.personaje ~ nom and r.reino ~ lugar and coalesce(r.progreso, '') ~ '^[A-Za-z0-9:,]{0,200}$' and r.rp between 0 and 10000000 and r.dp between 0 and 10000000
      and r.jefes between 0 and 100000 and r.rp + r.dp > 0 and r.t between 1 and 4102444800
  ), y as (
    select distinct on (lower(personaje), lower(reino)) * from x
    where to_timestamp(t) < pronto and (sellada or (firma is null and not coalesce(alterado, false) and (jefes > 0 or dp > 0) and rp <= 500 * (jefes + 1) and dp <= 1000000 and to_timestamp(t) > now() - interval '60 days'))
    order by lower(personaje), lower(reino), sellada desc, t desc
  ), z as (
    insert into public.rp_fichas as f (personaje, reino, clase, guild, rp, dp, jefes, progreso, estado, hora, autor)
    select personaje, reino, case when clase = any(clases) then clase when conocida = any(clases) then conocida end, case when guild ~ lugar then guild end, rp, dp, jefes, coalesce(progreso, ''),
      case when not sellada then 'sin_verificar' when alterado then 'alterado' else 'ok' end, to_timestamp(t), u from y
    on conflict (lower(personaje), lower(reino)) do update set personaje = excluded.personaje, reino = excluded.reino, clase = coalesce(excluded.clase, f.clase), guild = coalesce(excluded.guild, f.guild),
      rp = excluded.rp, dp = excluded.dp, jefes = excluded.jefes, progreso = excluded.progreso, estado = excluded.estado, hora = excluded.hora, autor = excluded.autor
    where case when (excluded.estado = 'sin_verificar') <> (f.estado = 'sin_verificar') then f.estado = 'sin_verificar' else excluded.hora > f.hora end
    returning 1
  ) select count(*) into a from z;
  with y as (
    select distinct on (r.temporada, lower(personaje), lower(reino)) r.* from jsonb_to_recordset(coalesce(p->'cdg', '[]'))
      r(temporada int, personaje text, reino text, clase text, faccion text, guild text, bajas bigint, capturas bigint, fortalezas bigint, avanzadas bigint, rango bigint, t bigint)
    where r.personaje ~ nom and r.reino ~ lugar and r.faccion in ('A', 'H') and r.temporada between 24300 and este and r.bajas between 0 and 200000 and r.capturas between 0 and 50000
      and r.fortalezas between 0 and 50000 and r.avanzadas between 0 and 50000 and r.rango between 1 and 15 and r.t between 1 and 4102444800 and to_timestamp(r.t) < pronto
    order by r.temporada, lower(personaje), lower(reino), r.t desc
  ), z as (
    insert into public.cdg_jugadores as f (temporada, personaje, reino, clase, faccion, guild, bajas, capturas, fortalezas, avanzadas, rango, hora, autor)
    select temporada, personaje, reino, case when clase = any(clases) then clase end, faccion, case when guild ~ lugar then guild end, bajas, capturas, fortalezas, avanzadas, rango, to_timestamp(t), u from y
    on conflict (temporada, lower(personaje), lower(reino)) do update set personaje = excluded.personaje, reino = excluded.reino, clase = coalesce(excluded.clase, f.clase), faccion = excluded.faccion, guild = excluded.guild,
      bajas = excluded.bajas, capturas = excluded.capturas, fortalezas = excluded.fortalezas, avanzadas = excluded.avanzadas, rango = excluded.rango, hora = excluded.hora, autor = excluded.autor
    where excluded.hora > f.hora returning 1
  ) select count(*) into b from z;
  with y as (
    select distinct on (lower(personaje), lower(reino)) r.* from jsonb_to_recordset(coalesce(p->'hojas', '[]'))
      r(personaje text, reino text, faccion text, gloria bigint, rango bigint, bajas bigint, capturas bigint, defensas bigint, muertes bigint, racha bigint, t bigint)
    where r.personaje ~ nom and r.reino ~ lugar and r.faccion in ('A', 'H') and r.gloria between 0 and 10000000 and r.rango between 1 and 15 and r.bajas between 0 and 1000000 and r.capturas between 0 and 1000000
      and r.defensas between 0 and 1000000 and r.muertes between 0 and 1000000 and r.racha between 0 and 100000 and r.t between 1 and 4102444800 and to_timestamp(r.t) < pronto
    order by lower(personaje), lower(reino), r.t desc
  ), z as (
    insert into public.cdg_hojas as f (personaje, reino, faccion, gloria, rango, bajas, capturas, defensas, muertes, racha, hora, autor)
    select personaje, reino, faccion, gloria, rango, bajas, capturas, defensas, muertes, racha, to_timestamp(t), u from y
    on conflict (lower(personaje), lower(reino)) do update set faccion = excluded.faccion, gloria = excluded.gloria, rango = excluded.rango, bajas = excluded.bajas, capturas = excluded.capturas,
      defensas = excluded.defensas, muertes = excluded.muertes, racha = excluded.racha, hora = excluded.hora, autor = excluded.autor
    where excluded.hora > f.hora returning 1
  ) select count(*) into c from z;
  return jsonb_build_object('rp', a, 'cdg', b, 'hojas', c);
end $$;
revoke execute on function public.wg_subir_addons(jsonb) from public, anon;
revoke execute on function public.wg_sello(text) from public, anon, authenticated; -- que el servidor no fabrique sellos para nadie
grant execute on function public.wg_subir_addons(jsonb) to authenticated;

-- ------------------------------------------------------------------ calendario de bandas y equipo de los personajes
create table if not exists public.salidas (
  id          uuid primary key default gen_random_uuid(),
  autor       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  guild       text not null check (char_length(guild) between 2 and 60),
  reino       text not null check (char_length(reino) between 1 and 60),
  banda       text not null check (char_length(banda) between 2 and 60),
  tam         int  not null default 25 check (tam between 5 and 40),
  dificultad  text not null default 'Normal' check (dificultad in ('Normal', 'Heroico', 'Mítico', 'Buscador')),
  fecha       timestamptz not null,
  nota        text not null default '' check (char_length(nota) <= 300),
  creado      timestamptz not null default now()
);
create table if not exists public.apuntes ( -- uno por miembro en cada banda
  salida      uuid not null references public.salidas(id) on delete cascade,
  autor       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  personaje   text not null check (personaje ~ '^[^[:space:][:digit:][:cntrl:]<>"`,;|~]{2,24}$'),
  clase       text not null check (clase ~ '^[A-Z]{4,12}$'),
  spec        text not null check (spec ~ '^[a-z]{2,12}$'),
  estado      text not null default 'voy' check (estado in ('voy', 'duda', 'no')),
  creado      timestamptz not null default now(),
  primary key (salida, autor)
);
create index if not exists salidas_fecha on public.salidas (fecha);
create table if not exists public.equipos (
  personaje   text not null,
  reino       text not null,
  clase       text,
  spec        text,
  nivel       int,
  piezas      jsonb not null,
  hora        timestamptz not null,
  autor       uuid references auth.users(id) on delete set null
);
create unique index if not exists equipos_quien on public.equipos (lower(personaje), lower(reino));

-- Como mucho 20 bandas por venir de cada miembro.
create or replace function public.wg_cabe_salida() returns boolean
language sql stable security definer set search_path = '' as $$
  select count(*) < 20 from public.salidas where autor = (select auth.uid()) and fecha > now();
$$;
revoke execute on function public.wg_cabe_salida() from public, anon;
grant execute on function public.wg_cabe_salida() to authenticated;

-- El equipo que apunta el addon: [{personaje, reino, clase, spec, nivel, t, piezas: [{r, i, n, v, c, e, h, g}]}]. Gana lo más nuevo.
-- r ranura, i objeto, n nombre, v nivel, c calidad, e encantado, h huecos, g gemas. Las reglas están también en web/js/nucleo/equipo.js.
create or replace function public.wg_subir_equipos(p jsonb) returns int
language plpgsql security definer set search_path = '' as $$
declare n int; u uuid := (select auth.uid());
begin
  if not public.es_miembro() then raise exception 'solo los miembros pueden subir'; end if;
  if jsonb_typeof(p) <> 'array' or jsonb_array_length(p) > 200 then raise exception 'demasiados datos de una vez'; end if;
  with x as (
    select distinct on (lower(r.personaje), lower(r.reino)) r.*, (
      select jsonb_agg(jsonb_build_object('r', q.r, 'i', q.i, 'n', q.n, 'v', q.v, 'c', q.c, 'e', coalesce(q.e, false), 'h', coalesce(q.h, 0), 'g', coalesce(q.g, 0)) order by q.r)
      from (select distinct on (z.r) z.* from jsonb_to_recordset(case when jsonb_typeof(r.piezas) = 'array' then r.piezas else '[]' end) z(r int, i int, n text, v int, c int, e boolean, h int, g int)
        where z.r between 1 and 18 and z.i between 1 and 400000 and z.n ~ '^[^<>"`[:cntrl:]]{1,80}$' and z.v between 0 and 1000 and z.c between 0 and 7
          and coalesce(z.h, 0) between 0 and 6 and coalesce(z.g, 0) between 0 and 6 order by z.r) q) limpias
    from jsonb_to_recordset(p) r(personaje text, reino text, clase text, spec text, nivel int, t bigint, piezas jsonb)
    where r.personaje ~ '^[^[:space:][:digit:][:cntrl:]<>"`,;|~]{2,24}$' and r.reino ~ '^[^<>"`[:cntrl:]]{1,60}$' and r.t between 1 and 4102444800 and to_timestamp(r.t) < now() + interval '2 hours'
      and coalesce(r.nivel, 0) between 0 and 1000 and coalesce(r.clase, 'MAGE') ~ '^[A-Z]{4,12}$' and coalesce(r.spec, 'fire') ~ '^[a-z]{2,12}$'
    order by lower(r.personaje), lower(r.reino), r.t desc
  ), z as (
    insert into public.equipos as f (personaje, reino, clase, spec, nivel, piezas, hora, autor)
    select personaje, reino, clase, spec, nivel, limpias, to_timestamp(t), u from x where jsonb_array_length(limpias) >= 5
    on conflict (lower(personaje), lower(reino)) do update set personaje = excluded.personaje, reino = excluded.reino, clase = coalesce(excluded.clase, f.clase), spec = coalesce(excluded.spec, f.spec),
      nivel = excluded.nivel, piezas = excluded.piezas, hora = excluded.hora, autor = excluded.autor
    where excluded.hora > f.hora returning 1
  ) select count(*) into n from z;
  return n;
end $$;
revoke execute on function public.wg_subir_equipos(jsonb) from public, anon;
grant execute on function public.wg_subir_equipos(jsonb) to authenticated;

-- Lo mejor de cada semana o mes: {tipo: 'week' | 'month', exp, limite}. La noche empieza a las 6 de la mañana, como en wg_noches.
-- El jugador de cada función es el de mejor nota media con al menos 4 jefes muertos; el récord, el que más mejoró la marca anterior.
create or replace function public.wg_periodos(p jsonb) returns jsonb
language sql stable security invoker set search_path = public as $$
  with k as (
    select *, date_trunc(case when p->>'tipo' = 'month' then 'month' else 'week' end, (fecha at time zone 'UTC') - interval '6 hours')::date per
    from public.peleas where publico and resultado = 'muerte' and exp = coalesce((p->>'exp')::int, 3)
  ), pe as (select per, count(*) jefes, count(distinct ((fecha at time zone 'UTC') - interval '6 hours')::date) noches from k group by per order by per desc limit least(coalesce((p->>'limite')::int, 1), 24)
  ), v as (
    select *, min(duracion) over (partition by clave, tam, dificultad order by fecha, informe_id, pelea_id rows between unbounded preceding and 1 preceding) antes from k
  ), re as (
    select distinct on (per) per, jsonb_build_object('clave', clave, 'encuentro', encuentro, 'tam', tam, 'dificultad', dificultad, 'duracion', duracion, 'antes', antes, 'guild', guild, 'reino', reino,
      'informe_id', informe_id, 'pelea_id', pelea_id) x
    from v join pe using (per) where duracion < antes order by per, (antes - duracion)::float8 / antes desc, fecha, informe_id, pelea_id
  ), gu as (
    select distinct on (per) per, jsonb_build_object('guild', guild, 'reino', reino, 'n', n) x from (
      select per, max(guild) guild, max(reino) reino, count(*) n from k join pe using (per) where coalesce(guild, '') <> '' group by per, lower(guild), lower(coalesce(reino, ''))) g
    order by per, n desc, lower(guild), lower(coalesce(reino, ''))
  ), q as (
    select a.*, date_trunc(case when p->>'tipo' = 'month' then 'month' else 'week' end, (a.fecha at time zone 'UTC') - interval '6 hours')::date per
    from public.parses a where publico and resultado = 'muerte' and metrica is not null and nota is not null and exp = coalesce((p->>'exp')::int, 3)
  ), j as (
    select per, rol, lower(personaje) a, lower(coalesce(reino, '')) b, sum(nota) s, count(*) n, (array_agg(jsonb_build_object('personaje', personaje, 'reino', reino, 'guild', guild, 'clase', clase, 'spec', spec)
      order by fecha desc, informe_id, pelea_id))[1] x, (array_agg(raza order by fecha desc, informe_id, pelea_id) filter (where raza is not null))[1] raza
    from q join pe using (per) where rol in ('tanque', 'sanador', 'dps') group by per, rol, lower(personaje), lower(coalesce(reino, '')) having count(*) >= 4
  ), m as (select distinct on (per, rol) * from j order by per, rol, s::float8 / n desc, n desc, a, b
  ), ju as (select per, jsonb_object_agg(rol, x || jsonb_build_object('rol', rol, 'raza', raza, 'n', n, 'nota', round(s::numeric / n, 1))) x from m group by per)
  select coalesce(jsonb_agg(jsonb_build_object('desde', per, 'jefes', jefes, 'noches', noches, 'record', re.x, 'guild', gu.x, 'jugadores', coalesce(ju.x, '{}'::jsonb)) order by per desc), '[]'::jsonb)
  from pe left join re using (per) left join gu using (per) left join ju using (per);
$$;
grant execute on function public.wg_periodos(jsonb) to anon, authenticated;

-- ------------------------------------------------------------------ seguridad (RLS)
alter table public.rp_fichas     enable row level security;
alter table public.cdg_jugadores enable row level security;
alter table public.cdg_hojas     enable row level security;
alter table public.anuncios      enable row level security;
alter table public.salidas       enable row level security;
alter table public.apuntes       enable row level security;
alter table public.equipos       enable row level security;
do $$ declare t text; begin
  foreach t in array array['rp_fichas', 'cdg_jugadores', 'cdg_hojas', 'anuncios', 'salidas', 'apuntes', 'equipos'] loop
    execute format('drop policy if exists "leer todos" on public.%I', t);
    execute format('drop policy if exists "borrar moderadores" on public.%I', t);
    execute format('create policy "leer todos" on public.%I for select to anon, authenticated using (true)', t);
    execute format('create policy "borrar moderadores" on public.%I for delete to authenticated using ((select public.es_moderador()))', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to anon, authenticated', t);
    execute format('grant delete on public.%I to authenticated', t);
  end loop;
end $$;
drop policy if exists "anuncios: crear propio"   on public.anuncios;
drop policy if exists "anuncios: cambiar propio" on public.anuncios;
drop policy if exists "anuncios: borrar propio"  on public.anuncios;
create policy "anuncios: crear propio"   on public.anuncios for insert to authenticated with check (autor = (select auth.uid()) and (select public.es_miembro()));
create policy "anuncios: cambiar propio" on public.anuncios for update to authenticated using (autor = (select auth.uid())) with check (autor = (select auth.uid()) and (select public.es_miembro()));
create policy "anuncios: borrar propio"  on public.anuncios for delete to authenticated using (autor = (select auth.uid()));
grant insert, update on public.anuncios to authenticated;
drop policy if exists "salidas: crear propia"    on public.salidas;
drop policy if exists "salidas: cambiar propia"  on public.salidas;
drop policy if exists "salidas: borrar propia"   on public.salidas;
create policy "salidas: crear propia"   on public.salidas for insert to authenticated with check (autor = (select auth.uid()) and (select public.es_miembro()) and (select public.wg_cabe_salida()) and fecha between now() - interval '1 hour' and now() + interval '90 days');
create policy "salidas: cambiar propia" on public.salidas for update to authenticated using (autor = (select auth.uid())) with check (autor = (select auth.uid()) and (select public.es_miembro()) and fecha < now() + interval '90 days');
create policy "salidas: borrar propia"  on public.salidas for delete to authenticated using (autor = (select auth.uid()));
grant insert (guild, reino, banda, tam, dificultad, fecha, nota), update (guild, reino, banda, tam, dificultad, fecha, nota) on public.salidas to authenticated;
drop policy if exists "apuntes: crear propio"    on public.apuntes;
drop policy if exists "apuntes: cambiar propio"  on public.apuntes;
drop policy if exists "apuntes: borrar propio"   on public.apuntes;
create policy "apuntes: crear propio"   on public.apuntes for insert to authenticated with check (autor = (select auth.uid()) and (select public.es_miembro()) and exists (select 1 from public.salidas s where s.id = salida and s.fecha > now() - interval '3 hours'));
create policy "apuntes: cambiar propio" on public.apuntes for update to authenticated using (autor = (select auth.uid())) with check (autor = (select auth.uid()) and (select public.es_miembro()));
create policy "apuntes: borrar propio"  on public.apuntes for delete to authenticated using (autor = (select auth.uid()) or exists (select 1 from public.salidas s where s.id = salida and s.autor = (select auth.uid())));
grant insert (salida, personaje, clase, spec, estado), update (personaje, clase, spec, estado) on public.apuntes to authenticated;
grant select on public.cdg_temporadas to anon, authenticated;
alter table public.miembros    enable row level security;
alter table public.moderadores enable row level security;
revoke all on public.miembros, public.moderadores from anon, authenticated;
grant select, insert, update, delete on public.miembros to service_role;
alter table public.informes  enable row level security;
alter table public.peleas    enable row level security;
alter table public.parses    enable row level security;
alter table public.evitables enable row level security;

drop policy if exists "informes: leer todos"    on public.informes;
drop policy if exists "informes: leer visibles" on public.informes;
drop policy if exists "informes: cambiar propios" on public.informes;
drop policy if exists "informes: crear propios" on public.informes;
drop policy if exists "informes: borrar propios" on public.informes;
-- los de «solo con enlace» no salen en ninguna lista: se abren con wg_informe(id), que exige conocer el identificador
create policy "informes: leer visibles"  on public.informes for select to anon, authenticated
  using (visibilidad = 'publico' or autor = (select auth.uid()) or (select public.es_moderador()));
create policy "informes: crear propios"  on public.informes for insert to authenticated
  with check (autor = (select auth.uid()) and split_part(ruta, '/', 1) = (select auth.uid())::text and (select public.es_miembro()));
create policy "informes: cambiar propios" on public.informes for update to authenticated
  using (autor = (select auth.uid())) with check (autor = (select auth.uid()) and (select public.es_miembro()));
create policy "informes: borrar propios" on public.informes for delete to authenticated using (autor = (select auth.uid()) or (select public.es_moderador()));

drop policy if exists "peleas: leer todos"   on public.peleas;
drop policy if exists "peleas: leer visibles" on public.peleas;
drop policy if exists "peleas: borrar propias" on public.peleas;
drop policy if exists "peleas: crear propias" on public.peleas;
create policy "peleas: leer visibles" on public.peleas for select to anon, authenticated
  using (publico or exists (select 1 from public.informes i where i.id = informe_id and i.autor = (select auth.uid())) or (select public.es_moderador()));
create policy "peleas: borrar propias" on public.peleas for delete to authenticated
  using (exists (select 1 from public.informes i where i.id = informe_id and i.autor = (select auth.uid())));
create policy "peleas: crear propias" on public.peleas for insert to authenticated
  with check ((select public.es_miembro()) and exists (select 1 from public.informes i where i.id = informe_id and i.autor = (select auth.uid())));

drop policy if exists "parses: leer todos"   on public.parses;
drop policy if exists "parses: leer visibles" on public.parses;
drop policy if exists "parses: borrar propios" on public.parses;
drop policy if exists "parses: crear propios" on public.parses;
create policy "parses: leer visibles" on public.parses for select to anon, authenticated
  using (publico or exists (select 1 from public.informes i where i.id = informe_id and i.autor = (select auth.uid())) or (select public.es_moderador()));
create policy "parses: borrar propios" on public.parses for delete to authenticated
  using (exists (select 1 from public.informes i where i.id = informe_id and i.autor = (select auth.uid())));
create policy "parses: crear propios" on public.parses for insert to authenticated
  with check ((select public.es_miembro()) and exists (select 1 from public.informes i where i.id = informe_id and i.autor = (select auth.uid())));

drop policy if exists "evitables: leer todos"    on public.evitables;
drop policy if exists "evitables: votar"         on public.evitables;
drop policy if exists "evitables: cambiar voto"  on public.evitables;
create policy "evitables: leer todos"   on public.evitables for select to anon, authenticated using (true);
create policy "evitables: votar"        on public.evitables for insert to authenticated with check (autor = (select auth.uid()) and (select public.es_miembro()));
create policy "evitables: cambiar voto" on public.evitables for update to authenticated using (autor = (select auth.uid())) with check (autor = (select auth.uid()) and (select public.es_miembro()));

grant select on public.informes, public.peleas, public.parses, public.evitables, public.evitables_votos, public.encuentros_vistos to anon, authenticated;
grant insert, delete on public.informes to authenticated;
revoke update on public.informes from anon, authenticated;
grant update (titulo, visibilidad, en_vivo, actualizado, peleas_n, muertes_n, jugadores_n, fecha_log, tamano) on public.informes to authenticated;
revoke update on public.peleas, public.parses from anon, authenticated;
grant insert, delete on public.peleas, public.parses to authenticated;
grant insert, update on public.evitables to authenticated;
grant execute on function public.wg_percentiles(jsonb), public.wg_posiciones(jsonb), public.wg_muertes(jsonb), public.wg_ranking(jsonb), public.wg_puntos(jsonb),
  public.wg_specs(jsonb), public.wg_progreso(jsonb), public.wg_noches(text, text), public.wg_vistos(), public.wg_buscar(text), public.wg_carrera(jsonb), public.wg_mejores(jsonb) to anon, authenticated;
grant execute on function public.wg_percentil(text, int, text, text, text, text, numeric) to anon, authenticated;

-- ------------------------------------------------------------------ Storage: resúmenes y eventos comprimidos de cada informe
-- «informes» se abre con la dirección exacta (lleva el identificador del informe); solo se pueden listar los públicos.
-- «privados» no tiene dirección pública: solo los abren su dueño y los moderadores.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('informes', 'informes', true, 10485760, array['application/gzip', 'application/json']),
       ('privados', 'privados', false, 10485760, array['application/gzip', 'application/json'])
on conflict (id) do nothing;

drop policy if exists "informes storage: leer"   on storage.objects;
drop policy if exists "informes storage: subir"  on storage.objects;
drop policy if exists "informes storage: cambiar" on storage.objects;
drop policy if exists "informes storage: borrar" on storage.objects;
create policy "informes storage: leer"  on storage.objects for select to anon, authenticated
  using (bucket_id in ('informes', 'privados') and ((storage.foldername(name))[1] = (select auth.uid())::text or (select public.es_moderador())
    or (bucket_id = 'informes' and exists (select 1 from public.informes i where i.ruta = name and i.visibilidad = 'publico'))));
create policy "informes storage: subir" on storage.objects for insert to authenticated
  with check (bucket_id in ('informes', 'privados') and (storage.foldername(name))[1] = (select auth.uid())::text and (select public.es_miembro()));
create policy "informes storage: cambiar" on storage.objects for update to authenticated
  using (bucket_id in ('informes', 'privados') and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id in ('informes', 'privados') and (storage.foldername(name))[1] = (select auth.uid())::text and (select public.es_miembro()));
create policy "informes storage: borrar" on storage.objects for delete to authenticated
  using (bucket_id in ('informes', 'privados') and ((storage.foldername(name))[1] = (select auth.uid())::text or (select public.es_moderador())));
