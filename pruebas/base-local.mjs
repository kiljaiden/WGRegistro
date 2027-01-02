// Un Supabase de mentira para las pruebas: Postgres local (PGlite) con el esquema de verdad y sus reglas, e imitaciones de auth, storage y del cliente web.
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

export const ESQUEMA = readFileSync(new URL('../supabase/esquema.sql', import.meta.url), 'utf8');
export async function crearBase(veces = 1, sql = ESQUEMA) {
  const db = new PGlite();
  await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;
  grant select on auth.users to anon, authenticated;
  create schema storage;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id serial primary key, bucket_id text, name text);
  create function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
  alter table storage.objects enable row level security;
  grant usage on schema storage to anon, authenticated;
  grant select, insert, update, delete on storage.objects to anon, authenticated;
  grant usage, select on all sequences in schema storage to authenticated;
  grant usage on schema public to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated; -- así viene Supabase: lo que frena son las reglas
  alter default privileges in schema public grant all on sequences to anon, authenticated;
`);
  for (let i = 0; i < veces; i++) await db.exec(sql);
  return db;
}
let cola = Promise.resolve(); // el papel (anon o authenticated) es de toda la conexión: de una en una
export const como = (db, rol, uid, q, params) => {
  const r = cola.then(async () => {
    await db.exec(`set role ${rol}; select set_config('request.jwt.claim.sub', '${uid || ''}', false);`);
    try { return await db.query(q, params); } finally { await db.exec('reset role;'); }
  });
  cola = r.catch(() => {});
  return r;
};

// imita @supabase/supabase-js. quien() devuelve el usuario que ha entrado (o null); falla(tabla) puede provocar un error
export function crearCliente(db, quien, falla = () => false) {
  const archivos = new Map(), pedir = async (q, p) => { try { return { data: (await como(db, quien() ? 'authenticated' : 'anon', quien(), q, p)).rows, error: null }; } catch (e) { return { data: null, error: e }; } };
  const jsonb = (v) => v && typeof v === 'object' ? JSON.stringify(v) : v;
  class Consulta {
    constructor(t) { Object.assign(this, { t, d: [], v: [], o: [], lim: 1000, des: 0 }); }
    si(txt, v) { this.v.push(v); this.d.push(txt + ' $' + this.v.length); return this; }
    select(c) { this.cols = c || '*'; return this; } eq(k, v) { return this.si(`${k} =`, v); } ilike(k, v) { return this.si(`${k} ilike`, v); } gte(k, v) { return this.si(`${k} >=`, v); }
    in(k, v) { this.v.push(v.map(String)); this.d.push(`${k}::text = any($${this.v.length}::text[])`); return this; }
    order(k, { ascending = true } = {}) { this.o.push(k + (ascending ? '' : ' desc')); return this; }
    limit(n) { this.lim = Math.min(n, 1000); return this; } range(a, b) { this.des = a; this.lim = Math.min(b - a + 1, 1000); return this; }
    maybeSingle() { this.una = true; return this; } insert(x) { this.ins = [].concat(x); return this; } update(x) { this.upd = x; return this; } delete() { this.del = true; return this; }
    async hacer() {
      const donde = this.d.length ? ' where ' + this.d.join(' and ') : '', vuelve = this.cols ? ' returning ' + this.cols : '';
      if (falla(this.t) && (this.ins || this.upd)) return { error: new Error('falla ' + this.t) };
      if (this.ins) { const c = [...new Set(this.ins.flatMap(Object.keys))].join(', '); return pedir(`insert into public.${this.t} (${c}) select ${c} from jsonb_populate_recordset(null::public.${this.t}, $1::jsonb)${vuelve}`, [JSON.stringify(this.ins)]); }
      if (this.del) return pedir(`delete from public.${this.t}${donde}${vuelve}`, this.v);
      if (this.upd) { const k = Object.keys(this.upd), n = this.v.length; return pedir(`update public.${this.t} set ${k.map((x, i) => `${x} = $${n + i + 1}`).join(', ')}${donde}${vuelve}`, [...this.v, ...k.map(x => this.upd[x])]); }
      const r = await pedir(`select to_jsonb(z) z from (select ${this.cols} from public.${this.t}${donde}${this.o.length ? ' order by ' + this.o.join(', ') : ''} limit ${this.lim} offset ${this.des}) z`, this.v);
      if (r.error) return r;
      const l = r.data.map(x => x.z);
      return { data: this.una ? l[0] || null : l, error: null };
    }
    then(a, b) { return this.hacer().then(a, b); }
  }
  const LISTAS = new Set(['wg_informe']);
  const cliente = {
    from: (t) => new Consulta(t),
    rpc: async (fn, args = {}) => {
      if (falla(fn)) return { data: null, error: new Error('falla ' + fn) };
      const k = Object.keys(args), pon = k.map((x, i) => `${x} => $${i + 1}`).join(', '), v = k.map(x => jsonb(args[x]));
      const r = await pedir(LISTAS.has(fn) ? `select to_jsonb(z) r from public.${fn}(${pon}) z` : `select public.${fn}(${pon}) r`, v);
      return r.error ? r : { data: LISTAS.has(fn) ? r.data.map(x => x.r) : r.data[0].r, error: null };
    },
    auth: { getSession: async () => ({ data: { session: quien() ? { user: { id: quien() } } : null } }) },
    storage: { from: (b) => ({
      upload: async (ruta, blob) => {
        if (falla('storage')) return { error: new Error('falla storage') };
        if (!['application/gzip', 'application/json'].includes(blob.type) || blob.size > 10485760) return { error: new Error('tipo o tamaño') };
        const ya = archivos.has(b + ':' + ruta), r = await pedir(ya ? 'update storage.objects set name = name where bucket_id = $1 and name = $2 returning 1 x' : 'insert into storage.objects (bucket_id, name) values ($1, $2) returning 1 x', [b, ruta]);
        if (r.error || !r.data.length) return { error: r.error || new Error('no se pudo cambiar') };
        archivos.set(b + ':' + ruta, blob); return { error: null };
      },
      download: async (ruta) => { const r = await pedir('select 1 x from storage.objects where bucket_id = $1 and name = $2', [b, ruta]); return r.data && r.data.length ? { data: archivos.get(b + ':' + ruta), error: null } : { data: null, error: new Error('no existe') }; },
      remove: async (l) => { const r = await pedir('delete from storage.objects where bucket_id = $1 and name = any($2) returning name', [b, l]); if (r.error) return r; r.data.forEach(x => archivos.delete(b + ':' + x.name)); return r; },
      getPublicUrl: (ruta) => ({ data: { publicUrl: `https://falso/${b}/${ruta}` } }),
    }) },
  };
  // las direcciones públicas solo sirven lo del almacén público, sin mirar quién pide
  const bajar = async (u) => { const [, b, ruta] = /^https:\/\/falso\/([^/]+)\/([^?]+)/.exec(u) || [], x = b === 'informes' && archivos.get(b + ':' + ruta); return x ? new Response(x) : new Response('', { status: 404 }); };
  return { cliente, archivos, bajar };
}
