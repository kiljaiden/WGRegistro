// Prueba del addon WargamesLogs con un cliente de WoW simulado (Lua dentro de Node con fengari).
// Simula una banda de 3.3.5 y de 7.3.5, dispara los eventos, escribe el SavedVariables como lo haría el juego
// y comprueba que la web lo lee y corrige especializaciones, mascotas y dificultad.
// Uso: node pruebas/prueba-addon.mjs   (requiere: npm install en pruebas/)
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import assert from 'node:assert/strict';
import fengari from 'fengari';
import { leerLua } from '../web/js/util.js';
import { crearLector } from '../web/js/nucleo/lector.js';

const { lua, lauxlib, lualib, to_luastring, to_jsstring } = fengari;
const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const addon = ['Jefes', 'WGRegistro', 'Tiempos'].map(n => 'do\n' + readFileSync(join(raiz, `addon/WGRegistro/${n}.lua`), 'utf8') + '\nend').join('\n');

function correr(cliente) {
  const L = lauxlib.luaL_newstate();
  lualib.luaL_openlibs(L);
  const mock = `
    local TOC = ${cliente.toc}
    local eventos = {}
    local marcos = {}
    function GetBuildInfo() return "${cliente.ver}", "1", "", TOC end
    DEFAULT_CHAT_FRAME = { AddMessage = function(_, t) SALIDA = (SALIDA or "") .. t .. "\\n" end }
    -- cualquier otra función de un marco existe y no hace nada; las que devuelven algo van escritas
    local function pieza()
      local o = { visto = false }
      function o:Show() self.visto = true; if self.OnShow then self.OnShow(self) end end
      function o:Hide() self.visto = false end
      function o:IsShown() return self.visto end
      function o:SetText(t) self.txt = t end
      function o:GetPoint() return "CENTER", nil, "CENTER", 0, 0 end
      function o:CreateTexture() return pieza() end
      function o:CreateFontString() return pieza() end
      return setmetatable(o, { __index = function(_, k) if type(k) == "string" and k:match("^[SCREA]%l") and not k:match("^On") then return function() end end end })
    end
    bit = { band = function(a, b) return a & b end }
    UIParent, GameTooltip, UISpecialFrames = pieza(), pieza(), {}
    function UnitIsDeadOrGhost() return false end
    function GetRealmName() return "Bennu" end
    function GetGuildInfo() return "Eternal Reapers" end
    function SendChatMessage(t, c) DICHO = (DICHO or "") .. c .. ": " .. t .. "\\n" end
    function CreateFrame(_, n) local fr = pieza(); fr.ev = {}; if n then _G[n] = fr end
      function fr:UnregisterEvent(e) self.ev[e] = nil end
      function fr:SetScript(k, fn) self[k] = fn end
      function fr:RegisterEvent(e) self.ev[e] = true end
      marcos[#marcos + 1] = fr; return fr end
    function DISPARAR(e, ...) for _, fr in ipairs(marcos) do if fr.ev[e] and fr.OnEvent then fr.OnEvent(fr, e, ...) end end end
    function TICK() for _, fr in ipairs(marcos) do if fr.OnUpdate then fr.OnUpdate(fr, 2.5) end end end
    local log = false
    function LoggingCombat(v) if v ~= nil then log = v end return log end
    function IsInInstance() return true, "raid" end
    ${cliente.toc >= 50000 ? 'function IsInRaid() return true end function GetNumGroupMembers() return 3 end' : 'function GetNumRaidMembers() return 3 end'}
    local U = {
      player = { "Kiljaiden", "MAGE", "0x0700000000100006", nil },
      raid1 = { "Kiljaiden", "MAGE", "0x0700000000100006", nil },
      raid2 = { "Flechazo", "HUNTER", "0x0700000000100008", "0xF14002A001000001" },
      raid3 = { "Raizverde", "DRUID", "0x0700000000100004", nil },
    }
    function UnitName(u) return U[u] and U[u][1] end
    function UnitClass(u) return U[u] and U[u][2], U[u] and U[u][2] end
    function UnitGUID(u)
      if U[u] then return U[u][3] end
      local base = u:gsub("pet$", ""); if base == "" then base = "player" end
      if u:find("pet$") and U[base] then return U[base][4] end
    end
    function UnitRace(u) local r = ({ Kiljaiden = 'Gnome', Flechazo = 'Troll', Raizverde = 'NightElf' })[UnitName(u)] return r, r end
    function UnitSex(u) return UnitName(u) == 'Flechazo' and 2 or 3 end
    function UnitInRaid(u) return U[u] and 1 end
    function UnitInParty() return nil end
    function UnitIsPlayer(u) return U[u] and 1 end
    function hooksecurefunc(n, fn) local o = _G[n]; _G[n] = function(...) o(...) fn(...) end end
    function UnitExists(u) return u == "boss1" end
    function UnitIsConnected() return true end
    function CanInspect() return true end
    function CheckInteractDistance() return true end
    function InCombatLockdown() return false end
    function UnitAffectingCombat() return false end
    RELOJ = 1000 function GetTime() return RELOJ end
    local inspeccionado = nil
    function NotifyInspect(u) inspeccionado = u end
    function ClearInspectPlayer() inspeccionado = nil end
    function GetInventoryItemLink(u, r) if r ~= 18 then return "|cffa335ee|Hitem:" .. (50000 + r) .. ":" .. (r == 1 and 3820 or 0) .. ":3525:0:0:0:0:0:80|h[Pieza]|h|r" end end
    function GetItemInfo(l) return "Pieza " .. l:match("item:(%d+)"), l, 4, 264 end
    function GetItemStats(l) return { EMPTY_SOCKET_RED = 1, EMPTY_SOCKET_BLUE = 1, ITEM_MOD_STAMINA_SHORT = 90 } end
    function GetRealZoneText() return "Ciudadela" end
    local SPEC = { Kiljaiden = 2, Flechazo = 3, Raizverde = 3 }
    local SPECID = { Kiljaiden = 63, Flechazo = 254, Raizverde = 105 }
    ${cliente.toc >= 50000 ? `
      function GetInstanceInfo() return "Antorus", "raid", 15, "Heroico", 20 end
      function GetSpecialization() return 2 end
      function GetSpecializationInfo() return 63 end
      function GetInspectSpecialization(u) return SPECID[UnitName(u)] end
    ` : `
      function GetInstanceInfo() return "Ciudadela de la Corona de Hielo", "raid", 4, "25 heroico", 25, 0, false end
      function GetTalentTabInfo(tab, inspect)
        local u = inspect and inspeccionado or "player"
        local quien = UnitName(u)
        return "Rama", "icono", (SPEC[quien] == tab) and 51 or 5
      end
    `}
    function date(f) return "2026-12-29 21:03:30" end
    SlashCmdList = {}
    time = os.time
  `;
  const serializar = `
    local function ser(v, sangria)
      if type(v) == "table" then
        local s = "{\\n"
        for k, x in pairs(v) do
          local clave = type(k) == "number" and ("[" .. k .. "]") or ('["' .. k .. '"]')
          s = s .. sangria .. "\\t" .. clave .. " = " .. ser(x, sangria .. "\\t") .. ", -- comentario\\n"
        end
        return s .. sangria .. "}"
      elseif type(v) == "string" then return string.format("%q", v)
      else return tostring(v) end
    end
    return "WGRegistroDB = " .. ser(WGRegistroDB, "")
  `;
  const prog = mock + '\n' + addon.replace(/^/, '') + `
    DISPARAR("ADDON_LOADED", "WGRegistro")
    DISPARAR("PLAYER_ENTERING_WORLD")
    for i = 1, 6 do TICK(); ${cliente.toc >= 50000 ? 'DISPARAR("INSPECT_READY", UnitGUID(inspeccionado or "player"))' : 'DISPARAR("INSPECT_TALENT_READY")'} end
    DISPARAR("UNIT_PET", "raid2") DISPARAR("UNIT_PET", "raid3") -- el cazador cambia de mascota: no debe tocar su especialización
    DISPARAR("PLAYER_REGEN_DISABLED")
    SlashCmdList.WGREGISTRO("")
  ` + (cliente.mas || '') + serializar;
  if (lauxlib.luaL_loadstring(L, to_luastring(prog)) !== lua.LUA_OK) throw new Error(to_jsstring(lua.lua_tostring(L, -1)));
  if (lua.lua_pcall(L, 0, 1, 0) !== lua.LUA_OK) throw new Error(to_jsstring(lua.lua_tostring(L, -1)));
  return to_jsstring(lua.lua_tostring(L, -1));
}

let ok = 0;
const bien = (t) => { ok++; console.log('  ✓', t); };
console.log('Addon WargamesLogs');

const sv3 = correr({ toc: 30300, ver: '3.3.5' });
const d3 = leerLua(sv3).WGRegistroDB;
assert.ok(d3, 'SavedVariables legible');
const j3 = Object.values(d3.jugadores);
const por = (n) => j3.find(x => x.nombre === n);
assert.equal(por('Kiljaiden').spec, 'fire');
assert.equal(por('Flechazo').spec, 'sv');
assert.equal(por('Flechazo').mascota, '0xF14002A001000001');
assert.equal(por('Raizverde').spec, 'resto');
assert.equal(por('Kiljaiden').nivelObjeto, 264);
assert.deepEqual([por('Kiljaiden'), por('Flechazo'), por('Raizverde')].map(x => x.raza + '-' + x.sexo), ['gnome-f', 'troll-m', 'nightelf-f']);
bien('3.3.5: apunta la raza y el sexo de todos');
bien('3.3.5: lee talentos por inspección, mascota y nivel de objeto');
{
  const { leerEquipos, carencias } = await import('../web/js/nucleo/equipo.js'), eq = leerEquipos(d3, 'X').find(x => x.personaje === 'Flechazo');
  assert.equal(eq.reino, 'Bennu'); assert.equal(eq.piezas.length, 16); assert.ok(!eq.piezas.some(z => z.r === 4)); assert.deepEqual(eq.piezas.find(z => z.r === 1), { r: 1, i: 50001, n: 'Pieza 50001', v: 264, c: 4, e: true, h: 2, g: 1 });
  const c = carencias(eq.piezas); assert.equal(c.gemas, 16); assert.ok(!c.encantos.includes(1) && c.encantos.includes(5) && !c.encantos.includes(2));
  bien('3.3.5: apunta el equipo con encantamientos, huecos y gemas, y la web lo lee');
}
const pull = Object.values(d3.pulls)[0];
assert.deepEqual([pull.dificultad, pull.tam], ['Heroico', 25]);
bien('3.3.5: anota la dificultad y el tamaño del pull');

const sv7 = correr({ toc: 70300, ver: '7.3.5' });
const d7 = leerLua(sv7).WGRegistroDB;
const j7 = Object.values(d7.jugadores);
assert.equal(j7.find(x => x.nombre === 'Flechazo').spec, 'mm');
assert.equal(j7.find(x => x.nombre === 'Raizverde').spec, 'resto');
assert.equal(Object.values(d7.pulls)[0].dificultad, 'Heroico');
bien('7.3.5: especialización por specID y dificultad heroica');

// la web aplica los datos del addon al informe
const l = crearLector({ anio: 2026 });
for (const x of readFileSync(join(raiz, 'ejemplos/WoWCombatLog-ejemplo.txt'), 'utf8').split('\n')) l.linea(x);
const datos = { jugadores: j3.map(x => ({ ...x, spec: x.nombre === 'Kiljaiden' ? 'arcane' : x.spec })), pulls: Object.values(d3.pulls) };
l.aplicarAddon(datos);
const inf = l.fin();
const kil = inf.peleas[0].jugadores.find(f => f.nombre === 'Kiljaiden');
assert.equal(kil.spec, 'arcane');
assert.equal(kil.fuenteSpec, 'log'); assert.equal(kil.raza, 'gnome-f'); assert.equal(inf.peleas[0].jugadores.find(f => f.nombre === 'Brontar').raza, null);
bien('la web usa la especialización del addon en vez de la deducida');

// ---------------- tiempos de pelea: el mismo registro leído por la web y visto en vivo por el addon da los mismos tiempos
{
  const { dividirCampos } = await import('../web/js/nucleo/lector.js'), q = (x) => JSON.stringify(x), lineas = readFileSync(join(raiz, 'ejemplos/WoWCombatLog-ejemplo.txt'), 'utf8').split('\n');
  const jugadas = (forma) => {
    let t0 = 0; const l = [];
    for (const x of lineas) {
      const m = /^(\d+)\/(\d+) (\d+):(\d+):(\d+)\.(\d+)\s+(.*)$/.exec(x.trim()); if (!m) continue;
      const t = Date.UTC(2026, m[1] - 1, +m[2], +m[3], +m[4], +m[5], +m[6]) / 1000, c = dividirCampos(m[7]); t0 ||= t;
      if (c.length < 7) continue;
      const n = (v) => v === 'nil' || v == null ? 'nil' : /^0x[0-9a-f]+$|^-?\d+$/i.test(v) ? v : q(v), a = [q(c[0]), q(c[1]), n(c[2]), c[3], q(c[4]), n(c[5]), c[6], n(c[7])];
      l.push(`J(${(t - t0).toFixed(3)}, ${forma === 4 ? [a[0], 'false', ...a.slice(1, 4), 0, ...a.slice(4, 7), 0, a[7]].join(',') : a.join(',')})`);
    }
    // en trozos: una función de Lua no admite tantas constantes
    const trozos = []; for (let i = 0; i < l.length; i += 300) trozos.push('(function()\n' + l.slice(i, i + 300).join('\n') + '\nend)();');
    return `local ultimo = 0
      function J(t, ...) local d = t - ultimo; if d > 1 then EN_COMBATE = d < 6; for i = 1, math.min(8, math.floor(d)) do RELOJ = RELOJ + 1; TICK() end end
        RELOJ = 1000 + t; ultimo = t; EN_COMBATE = true; DISPARAR("COMBAT_LOG_EVENT_UNFILTERED", 1700000000 + t, ...) end
      function UnitAffectingCombat() return EN_COMBATE end\n` + trozos.join('\n') + '\nEN_COMBATE = false for i = 1, 10 do RELOJ = RELOJ + 1 TICK() end\n';
  };
  const web = inf.peleas.map(p => [p.clave, p.resultado, (p.duracion / 1000).toFixed(3)]);
  const sv = leerLua(correr({ toc: 30300, ver: '3.3.5', mas: jugadas(3) + `
    assert(WGRegistroTiempos:IsShown(), "la orden de antes la abrió")
    SlashCmdList.WGREGISTRO("") assert(not WGRegistroTiempos:IsShown(), "la cierra")
    SlashCmdList.WGREGISTRO("") assert(WGRegistroTiempos:IsShown(), "la vuelve a abrir")
    SlashCmdList.WGREGISTRO("mover") assert(WGRegistroCrono:IsShown(), "enseña el cronómetro") WGRegistroDB.dicho = SALIDA` })).WGRegistroDB;
  const his = Object.values(sv.historial);
  assert.deepEqual(his.map(h => [h.clave, h.resultado, h.s.toFixed(3)]), web);
  const rec = Object.values(sv.tiempos); assert.equal(rec.length, new Set(web.map(x => x[0])).size);
  for (const r of rec) { const k = web.filter(x => x[0] === r.clave && x[1] === 'muerte').map(x => +x[2]); assert.equal(r.n, k.length); assert.equal(r.mejor, Math.min(...k)); assert.equal(r.wipes, web.filter(x => x[0] === r.clave && x[1] === 'wipe').length); }
  assert.ok(/Lord Tuétano \(25 Heroico\) muerto en \d+:\d\d/.test(sv.dicho), sv.dicho); assert.ok(his[0].guild === 'Eternal Reapers');
  bien(`3.3.5: los tiempos del addon son los de la web (${web.map(x => x[1] + ' ' + x[2] + ' s').join(', ')})`);

  // dos veces la misma pelea, más rápida la segunda; cada versión con sus argumentos y su forma de numerar a los npcs
  const P = ['0x0000000000000011', '0x0000000000000012'];
  const pelea = (exp, npc, hasta, inicio) => { const h = npc.toString(16).toUpperCase(), g = exp === 4 ? '0xF130' + h.padStart(4, '0') + '00000001' : exp === 5 ? '0xF13' + h.padStart(5, '0') + '00000001' : '0xF13000' + h.padStart(4, '0') + '000001', x = exp >= 4;
    const e = (t, ev, a, na, fa, b, nb, fb) => `RELOJ = ${1000 + t} DISPARAR("COMBAT_LOG_EVENT_UNFILTERED", ${5000 + t}, "${ev}", ${x ? 'false,' : ''} "${a}", "${na}", ${fa}, ${x ? '0,' : ''} "${b}", "${nb}", ${fb}, ${x ? '0,' : ''} 1)`;
    return [e(inicio, 'SPELL_DAMAGE', P[0], 'A', 0x511, g, 'Jefe', 0xa48), e(inicio + 2, 'SPELL_DAMAGE', P[1], 'B', 0x514, g, 'Jefe', 0xa48), e(inicio + hasta, 'UNIT_DIED', '0x0000000000000000', 'nil', 0, g, 'Jefe', 0xa48)].join('\n'); };
  for (const [toc, npc] of [[20400, 24882], [30300, 36612], [40300, 55265], [50400, 71454]]) {
    const exp = Math.floor(toc / 10000), d = leerLua(correr({ toc, ver: 'x', mas: `WGRegistroDB.anunciar = true\n${pelea(exp, npc, 100, 0)}\n${pelea(exp, npc, 80.5, 300)}\n${pelea(exp, npc, 90, 900)}\nWGRegistroDB.dicho = SALIDA WGRegistroDB.banda = DICHO` })).WGRegistroDB, r = Object.values(d.tiempos);
    assert.equal(r.length, 1, 'versión ' + exp); assert.deepEqual([r[0].n, r[0].mejor, r[0].ultimo, r[0].wipes], [3, 80.5, 90, 0], 'versión ' + exp);
    assert.ok(/^RAID: WargamesLogs: .*¡Nuevo récord! Antes: 1:40/m.test(d.banda) && /Récord: 1:20 \(\+0:0?9\)/.test(d.banda), d.banda);
  }
  const s = leerLua(correr({ toc: 70300, ver: '7.3.5', mas: `DISPARAR("ENCOUNTER_START", 2076, "Garothi", 15, 20) RELOJ = RELOJ + 200 DISPARAR("ENCOUNTER_END", 2076, "Garothi", 15, 20, 0) DISPARAR("ENCOUNTER_START", 2076, "Garothi", 15, 20) RELOJ = RELOJ + 250 DISPARAR("ENCOUNTER_END", 2076, "Garothi", 15, 20, 1)` })).WGRegistroDB, r7 = Object.values(s.tiempos)[0];
  assert.deepEqual([r7.clave, r7.n, r7.wipes, r7.mejor, r7.dif], ['e2076', 1, 1, 250, 'Heroico']);
  bien('las cinco versiones cronometran, guardan el récord y lo cuentan en la banda');
  // el Rey Exánime acaba con su hechizo, Halion con cualquiera de sus formas, y un toque suelto no cuenta
  const ev = (t, n, a, fa, b, fb, sp) => `RELOJ = ${1000 + t} DISPARAR("COMBAT_LOG_EVENT_UNFILTERED", ${5000 + t}, "${n}", "${a}", "N", ${fa}, "${b}", "N", ${fb}, ${sp || 1})`, LK = '0xF130008EF5000001', HC = '0xF130009CD2000001', HA = '0xF130009BB7000001';
  const z = leerLua(correr({ toc: 30300, ver: '3.3.5', mas: [ev(0, 'SPELL_DAMAGE', P[0], 0x511, LK, 0xa48), ev(1, 'SPELL_DAMAGE', P[1], 0x514, LK, 0xa48), ev(600, 'SPELL_CAST_SUCCESS', LK, 0xa48, P[0], 0x511, 72350), ev(605, 'UNIT_DIED', P[0], 0, P[0], 0x511),
    ev(2000, 'SPELL_DAMAGE', P[0], 0x511, HA, 0xa48), ev(2001, 'SPELL_DAMAGE', P[1], 0x514, HA, 0xa48), ev(2300, 'UNIT_DIED', P[0], 0, HC, 0xa48),
    ev(4000, 'SPELL_DAMAGE', P[0], 0x511, '0xF1300090F5000001', 0xa48), 'for i = 1, 10 do RELOJ = RELOJ + 1 TICK() end'].join('\n') })).WGRegistroDB;
  assert.deepEqual(Object.values(z.historial).map(h => [h.clave, h.resultado, h.s]), [['icc-lichking', 'muerte', 600], ['rs-halion', 'muerte', 300]]);
  bien('Rey Exánime, Halion y toques sueltos');
  // Batalla naval (del primer al último cañonazo) y Campeones de facción (todos los que salieron)
  const NE = '0xF1300092A4000001', NM = '0xF13000915F000001', CA = '0xF150008FE7000001', SO = '0xF130009072000001', cam = [34461, 34465, 34467, 34468, 34469, 34470, 34472].map(n => '0xF13000' + n.toString(16).toUpperCase() + '000001'), l = [];
  for (let t = 0; t <= 120; t += 8) l.push(ev(t, 'SPELL_DAMAGE', CA, 0x1114, NE, 0xa18), ev(t + 1, 'SPELL_DAMAGE', P[0], 0x511, SO, 0xa48), ev(t + 2, 'SPELL_DAMAGE', P[1], 0x514, SO, 0xa48), ev(t + 3, 'SPELL_DAMAGE', SO, 0xa48, NM, 0xa18), 'TICK()');
  l.push('for i = 1, 16 do RELOJ = RELOJ + 1 TICK() end');
  cam.forEach((c, i) => l.push(ev(1000 + i, 'SPELL_DAMAGE', P[i % 2], i % 2 ? 0x514 : 0x511, c, 0xa48))); cam.forEach((c, i) => l.push(ev(1100 + i * 10, 'UNIT_DIED', P[0], 0, c, 0xa48)));
  const y = leerLua(correr({ toc: 30300, ver: '3.3.5', mas: l.join('\n') + '\nWGRegistroDB.dicho = SALIDA' })).WGRegistroDB;
  assert.deepEqual(Object.values(y.historial).map(h => [h.clave, h.nombre, h.resultado, h.s]), [['icc-gunship', 'Batalla naval', 'muerte', 120], ['toc-champions', 'Campeones de facción', 'muerte', 160]]);
  assert.ok(/Batalla naval .* ganada en 2:00/.test(y.dicho), y.dicho);
  bien('Batalla naval y Campeones de facción');
}
console.log(`\n${ok} pruebas correctas.`);
