// WargamesLogs - configuración.
// Para guardar todo en tu Supabase, pega aquí la URL del proyecto y la clave pública "anon"
// (Supabase > Project Settings > API). La clave anon es pública por diseño: la seguridad la ponen
// las reglas RLS de supabase/esquema.sql. NUNCA pongas aquí la clave "service_role".
// Si las dejas vacías, el sitio guarda los informes en el navegador (modo de prueba).
export const CONFIG = {
  supabaseUrl: 'https://xndgbnqaouodbubhbewd.supabase.co',
  supabaseAnonKey: 'sb_publishable_ZCV1XgUPiIzqRHz4MtrvFA_sl55M6Dt',
  nombreSitio: 'WargamesLogs',
  reinoPorDefecto: 'Bennu',
  // Solo suben los miembros de este Discord (lo comprueba supabase/functions/comprobar-miembro)
  invitacion: 'https://discord.gg/wH4BbNV75D',
  comunidad: 'Comunidad Wargames',
};
