// WargamesLogs - daño evitable.
// Lista inicial de hechizos de jefe que se pueden esquivar (fuego en el suelo, explosiones, etc.).
// Es solo un punto de partida: en la web cada banda puede marcar o desmarcar hechizos como evitables
// desde la pestaña "Daño recibido", y esa lista propia se guarda (en el navegador o en Supabase).

export const EVITABLES_BASE = new Set([
  // ICC
  69146, 70823, 70824, 70825,       // Lord Marrowgar: Llama fría
  71001, 72108, 72109, 72110,       // Lady Deathwhisper: Muerte y descomposición
  69833, 71209, 73029, 73030,       // Rotface: explosión de moco inestable
  70853, 72458, 72873, 72874, 72297, 72548, 72549, 72550, // Putricide: Moco maleable (también en Festergut y Rotface)
  70346, 72456, 72868, 72869,       // Putricide: Charco de baba
  70123, 71047, 71048, 71049,       // Sindragosa: Frío penetrante
  72754, 73708, 73709, 73710,       // Lich King: Profanar
  73529,                            // Lich King: Trampa de sombras
  // Halion: golpe de meteorito y cortes crepusculares
  74648, 75877, 75878, 75879, 74769, 77844, 77845, 77846,
  // Naxxramas / Ulduar / ToC
  29371,                            // Heigan: Erupción
  62680, 63472,                     // Ignis: Chorro de llamas
  63346, 63976,                     // Kologarn: Haz ocular enfocado
  62466,                            // Thorim: Carga relámpago
  66689, 67650, 67651, 67652,       // ToC: Aliento ártico de Aullahielo
  66877, 67070, 67071, 67072,       // Jaraxxus: Llama de la Legión
  // TBC
  29973,                            // Shade of Aran: Deflagración Arcana
  // Cata
  99510, 98474, 100212, 100213,     // Ragnaros: suelo de lava
  // MoP
  143436, 143574,                   // SoO: ejemplos
]);

export function esEvitable(spellId, propios) {
  if (propios && propios.has(spellId)) return propios.get(spellId);
  return EVITABLES_BASE.has(spellId);
}
