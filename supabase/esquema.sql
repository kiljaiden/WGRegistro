-- WG Registro - esquema de Supabase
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

-- ------------------------------------------------------------------ índices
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
  from public.peleas order by clave, fecha desc;

-- ------------------------------------------------------------------ percentil
-- Porcentaje de parses (jefe muerto, misma especialización, jefe, tamaño y dificultad) por debajo del valor.
create or replace function public.wg_percentil(
  p_clave text, p_tam int, p_dificultad text, p_clase text, p_spec text, p_metrica text, p_valor numeric
) returns numeric
language sql stable security invoker set search_path = public as $$
  select case when count(*) = 0 then null
              else (count(*) filter (where v < p_valor) + 0.5 * count(*) filter (where v = p_valor)) * 100.0 / count(*) end
  from (
    select case when p_metrica = 'hps' then hps else dps end as v
    from public.parses
    where resultado = 'muerte' and clave = p_clave and tam = p_tam and dificultad = p_dificultad
      and clase = p_clase and spec is not distinct from nullif(p_spec, '') and metrica = p_metrica
  ) s;
$$;

-- Los percentiles de todo un informe en una sola llamada: recibe una lista y devuelve otra en el mismo orden.
create or replace function public.wg_percentiles(p jsonb) returns jsonb
language sql stable security invoker set search_path = public as $$
  select coalesce(jsonb_agg(public.wg_percentil(x->>'clave', (x->>'tam')::int, x->>'dificultad', x->>'clase', x->>'spec', x->>'metrica', (x->>'valor')::numeric) order by n), '[]'::jsonb)
  from jsonb_array_elements(p) with ordinality as t(x, n) where n <= 2000;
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

-- ------------------------------------------------------------------ seguridad (RLS)
alter table public.miembros    enable row level security;
alter table public.moderadores enable row level security;
revoke all on public.miembros, public.moderadores from anon, authenticated;
grant select, insert, update, delete on public.miembros to service_role;
alter table public.informes  enable row level security;
alter table public.peleas    enable row level security;
alter table public.parses    enable row level security;
alter table public.evitables enable row level security;

drop policy if exists "informes: leer todos"    on public.informes;
drop policy if exists "informes: crear propios" on public.informes;
drop policy if exists "informes: borrar propios" on public.informes;
create policy "informes: leer todos"     on public.informes for select to anon, authenticated using (true);
create policy "informes: crear propios"  on public.informes for insert to authenticated with check (autor = (select auth.uid()) and (select public.es_miembro()));
create policy "informes: borrar propios" on public.informes for delete to authenticated using (autor = (select auth.uid()) or (select public.es_moderador()));

drop policy if exists "peleas: leer todos"   on public.peleas;
drop policy if exists "peleas: crear propias" on public.peleas;
create policy "peleas: leer todos"    on public.peleas for select to anon, authenticated using (true);
create policy "peleas: crear propias" on public.peleas for insert to authenticated
  with check ((select public.es_miembro()) and exists (select 1 from public.informes i where i.id = informe_id and i.autor = (select auth.uid())));

drop policy if exists "parses: leer todos"   on public.parses;
drop policy if exists "parses: crear propios" on public.parses;
create policy "parses: leer todos"    on public.parses for select to anon, authenticated using (true);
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
grant insert on public.peleas, public.parses to authenticated;
grant insert, update on public.evitables to authenticated;
grant execute on function public.wg_percentiles(jsonb) to anon, authenticated;
grant execute on function public.wg_percentil(text, int, text, text, text, text, numeric) to anon, authenticated;

-- ------------------------------------------------------------------ Storage: resúmenes comprimidos de cada informe
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('informes', 'informes', true, 10485760, array['application/gzip', 'application/json'])
on conflict (id) do nothing;

drop policy if exists "informes storage: leer"   on storage.objects;
drop policy if exists "informes storage: subir"  on storage.objects;
drop policy if exists "informes storage: cambiar" on storage.objects;
drop policy if exists "informes storage: borrar" on storage.objects;
create policy "informes storage: leer"  on storage.objects for select to anon, authenticated using (bucket_id = 'informes');
create policy "informes storage: subir" on storage.objects for insert to authenticated
  with check (bucket_id = 'informes' and (storage.foldername(name))[1] = auth.uid()::text and (select public.es_miembro()));
create policy "informes storage: cambiar" on storage.objects for update to authenticated
  using (bucket_id = 'informes' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'informes' and (storage.foldername(name))[1] = auth.uid()::text and (select public.es_miembro()));
create policy "informes storage: borrar" on storage.objects for delete to authenticated
  using (bucket_id = 'informes' and ((storage.foldername(name))[1] = auth.uid()::text or (select public.es_moderador())));
