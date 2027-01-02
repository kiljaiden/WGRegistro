// WargamesLogs - comprueba en Discord que quien entró es miembro del servidor de Comunidad Wargames.
// La web manda el permiso temporal que da Discord al entrar; aquí se pregunta a Discord y se apunta el resultado.
// Las reglas de la base de datos solo dejan subir a quien esté apuntado (public.miembros), así que no se puede saltar desde la web.
import { createClient } from 'npm:@supabase/supabase-js@2.121.0';

const SERVIDOR = '1321506217344106536'; // Comunidad Wargames
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const responder = (cuerpo: unknown, estado = 200) =>
  new Response(JSON.stringify(cuerpo), { status: estado, headers: { ...CORS, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return responder({ error: 'método' }, 405);
  try {
    const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
    const sesion = (req.headers.get('Authorization') || '').replace(/^Bearer /, '');
    const { data, error } = await db.auth.getUser(sesion);
    if (error || !data.user) return responder({ error: 'Sesión no válida' }, 401);
    const discord = data.user.identities?.find((i) => i.provider === 'discord')?.id;
    if (!discord) return responder({ error: 'Entra con Discord' }, 403);

    const { permiso } = await req.json();
    if (typeof permiso !== 'string' || !/^[\w.-]{10,200}$/.test(permiso)) return responder({ error: 'Falta el permiso de Discord' }, 400);
    const r = await fetch(`https://discord.com/api/v10/users/@me/guilds/${SERVIDOR}/member`, { headers: { Authorization: `Bearer ${permiso}` } });
    if (r.status === 404) {
      await db.from('miembros').delete().eq('usuario', data.user.id);
      return responder({ miembro: false });
    }
    if (!r.ok) return responder({ error: 'Discord no respondió (' + r.status + ')' }, 502);
    const m = await r.json();
    // el permiso tiene que ser de la misma cuenta que entró: nadie usa el de un amigo
    if (m.user?.id !== discord) return responder({ error: 'El permiso es de otra cuenta de Discord' }, 403);
    const g = await db.from('miembros').upsert({
      usuario: data.user.id, discord_id: discord,
      nombre: String(m.nick || m.user.global_name || m.user.username).slice(0, 60), comprobado: new Date().toISOString(),
    });
    if (g.error) return responder({ error: 'No se pudo apuntar' }, 500);
    return responder({ miembro: true });
  } catch (_e) {
    return responder({ error: 'Petición no válida' }, 400);
  }
});
