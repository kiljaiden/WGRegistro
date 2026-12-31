// Prueba del addon WG Registro con un cliente de WoW simulado (Lua dentro de Node con fengari).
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
const addon = readFileSync(join(raiz, 'addon/WGRegistro/WGRegistro.lua'), 'utf8');

function correr(cliente) {
  const L = lauxlib.luaL_newstate();
  lualib.luaL_openlibs(L);
  const mock = `
    local TOC = ${cliente.toc}
    local eventos = {}
    local marcos = {}
    function GetBuildInfo() return "${cliente.ver}", "1", "", TOC end
    DEFAULT_CHAT_FRAME = { AddMessage = function(_, t) SALIDA = (SALIDA or "") .. t .. "\\n" end }
    function CreateFrame() local fr = { ev = {} }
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
    function GetTime() return os.time() end
    local inspeccionado = nil
    function NotifyInspect(u) inspeccionado = u end
    function ClearInspectPlayer() inspeccionado = nil end
    function GetInventoryItemLink() return "item:1" end
    function GetItemInfo() return "x", "l", 4, 264 end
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
  ` + serializar;
  if (lauxlib.luaL_loadstring(L, to_luastring(prog)) !== lua.LUA_OK) throw new Error(to_jsstring(lua.lua_tostring(L, -1)));
  if (lua.lua_pcall(L, 0, 1, 0) !== lua.LUA_OK) throw new Error(to_jsstring(lua.lua_tostring(L, -1)));
  return to_jsstring(lua.lua_tostring(L, -1));
}

let ok = 0;
const bien = (t) => { ok++; console.log('  ✓', t); };
console.log('Addon WG Registro');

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
bien('3.3.5: lee talentos por inspección, mascota y nivel de objeto');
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
assert.equal(kil.fuenteSpec, 'log');
bien('la web usa la especialización del addon en vez de la deducida');
console.log(`\n${ok} pruebas correctas.`);
