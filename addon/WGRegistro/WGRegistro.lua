-- WargamesLogs - addon acompañante del registro de bandas WargamesLogs.
-- 1) Activa /combatlog solo al entrar en una banda y lo apaga al salir.
-- 2) Guarda la especialización real de cada miembro (inspeccionando talentos), su mascota y su nivel de objeto.
-- 3) Guarda la dificultad y el tamaño de cada pull (los logs de 3.3.5 no los traen).
-- 4) Apunta el equipo de cada miembro: objetos, encantamientos y gemas.
-- 5) Cronometra cada jefe y guarda los récords (Tiempos.lua).
-- Creado por Don Arequipa - Líder de la Comunidad Wargames.
-- La web lee el archivo WTF\Account\<CUENTA>\SavedVariables\WGRegistro.lua al subir el log.
-- Funciona en 2.4.3, 3.3.5, 4.3.4, 5.4.8 y 7.3.5.

local ADDON = "WGRegistro"
local VERSION = "1.5.0"
WGRegistro = WGRegistro or {}
local R = WGRegistro
local _, _, _, TOC = GetBuildInfo()
TOC = tonumber(TOC) or 30300

local f = CreateFrame("Frame", "WGRegistroFrame")
local db
local cola, enCola = {}, {}
local inspeccionando, inspeccionInicio = nil, 0

local PREFIJO = "|cffe0b84aWargamesLogs|r: "
local function msg(t) DEFAULT_CHAT_FRAME:AddMessage(PREFIJO .. t) end

-- orden de las ramas de talentos por clase (2.4.3 a 4.3.4)
local RAMAS = {
  WARRIOR = { "arms", "fury", "prot" }, PALADIN = { "holy", "prot", "ret" }, HUNTER = { "bm", "mm", "sv" },
  ROGUE = { "assa", "combat", "sub" }, PRIEST = { "disc", "holy", "shadow" }, DEATHKNIGHT = { "blood", "frost", "unholy" },
  SHAMAN = { "ele", "enh", "resto" }, MAGE = { "arcane", "fire", "frost" }, WARLOCK = { "affli", "demo", "destro" },
  DRUID = { "balance", "feral", "resto" },
}
-- specID (5.x y 7.x) -> clase:spec
local SPECID = {
  [62] = "arcane", [63] = "fire", [64] = "frost", [65] = "holy", [66] = "prot", [70] = "ret", [71] = "arms", [72] = "fury",
  [73] = "prot", [102] = "balance", [103] = "feral", [104] = "guardian", [105] = "resto", [250] = "blood", [251] = "frost",
  [252] = "unholy", [253] = "bm", [254] = "mm", [255] = "sv", [256] = "disc", [257] = "holy", [258] = "shadow",
  [259] = "assa", [260] = "combat", [261] = "sub", [262] = "ele", [263] = "enh", [264] = "resto", [265] = "affli",
  [266] = "demo", [267] = "destro", [268] = "brew", [269] = "ww", [270] = "mw", [577] = "havoc", [581] = "veng",
}

-- ------------------------------------------------------------------ utilidades por versión
local function enBanda()
  if IsInRaid then return IsInRaid() end
  return (GetNumRaidMembers and GetNumRaidMembers() or 0) > 0
end
local function miembros()
  local lista = {}
  if enBanda() then
    local n = GetNumGroupMembers and GetNumGroupMembers() or GetNumRaidMembers()
    for i = 1, n do lista[#lista + 1] = "raid" .. i end
  else
    lista[1] = "player"
    local n = GetNumSubgroupMembers and GetNumSubgroupMembers() or (GetNumPartyMembers and GetNumPartyMembers() or 0)
    for i = 1, n do lista[#lista + 1] = "party" .. i end
  end
  return lista
end
local function instanciaBanda()
  local dentro, tipo = IsInInstance()
  return dentro and tipo == "raid"
end

local function dificultad()
  local nombre, tipo, difIndex, _, maxJug, dinDif, esDin
  if GetInstanceInfo then nombre, tipo, difIndex, _, maxJug, dinDif, esDin = GetInstanceInfo() end
  local dif, tam = "Normal", maxJug or 0
  if TOC >= 70000 then
    if difIndex == 15 then dif = "Heroico" elseif difIndex == 16 then dif = "Mítico" elseif difIndex == 17 or difIndex == 7 then dif = "Buscador" end
    tam = (GetNumGroupMembers and GetNumGroupMembers()) or tam
  elseif TOC >= 50000 then
    if difIndex == 5 or difIndex == 6 then dif = "Heroico" elseif difIndex == 7 then dif = "Buscador" end
    if difIndex == 3 or difIndex == 5 then tam = 10 elseif difIndex == 4 or difIndex == 6 or difIndex == 7 then tam = 25 end
  elseif GetInstanceInfo then
    if difIndex == 3 or difIndex == 4 then dif = "Heroico" end
    if esDin and dinDif == 1 then dif = "Heroico" end
    if difIndex == 1 or difIndex == 3 then tam = 10 elseif difIndex == 2 or difIndex == 4 then tam = 25 end
  else
    -- 2.4.3
    if GetInstanceDifficulty and GetInstanceDifficulty() == 2 then dif = "Heroico" end
    tam = GetNumRaidMembers and GetNumRaidMembers() or 0
  end
  return dif, tam, nombre or GetRealZoneText()
end

R.msg, R.miembros, R.instanciaBanda, R.dificultad, R.TOC, R.VERSION = msg, miembros, instanciaBanda, dificultad, TOC, VERSION

local function nivelObjeto(unidad)
  if unidad == "player" and GetAverageItemLevel then
    local _, eq = GetAverageItemLevel()
    if eq and eq > 0 then return math.floor(eq + 0.5) end
  end
  local total, n = 0, 0
  for ranura = 1, 17 do
    if ranura ~= 4 then
      local enlace = GetInventoryItemLink(unidad, ranura)
      if enlace then
        local _, _, _, nivel = GetItemInfo(enlace)
        if nivel and nivel > 1 then total = total + nivel; n = n + 1 end
      end
    end
  end
  if n == 0 then return nil end
  return math.floor(total / n + 0.5)
end

-- Lo que lleva puesto: ranura, objeto, nombre, nivel, calidad, si está encantado, huecos y gemas.
-- Si al juego le falta el nombre de alguna pieza (aún no la ha visto), no se guarda nada a medias: se queda lo de la vez anterior.
local function equipo(unidad)
  local lista = {}
  for ranura = 1, 18 do
    local enlace = ranura ~= 4 and GetInventoryItemLink(unidad, ranura)
    if enlace then
      local nombre, _, calidad, nivel = GetItemInfo(enlace)
      local id, encanto, resto = string.match(enlace, "item:(%d+):(%-?%d*):([%-%d:]*)")
      if not nombre or not id then return nil end
      local gemas, huecos, k = 0, 0, 0
      for g in string.gmatch(resto .. ":", "(%-?%d*):") do
        k = k + 1
        if k <= 4 and g ~= "" and g ~= "0" then gemas = gemas + 1 end
      end
      if GetItemStats then
        for clave, n in pairs(GetItemStats("item:" .. id) or {}) do
          if string.find(clave, "^EMPTY_SOCKET") then huecos = huecos + n end
        end
      end
      lista[#lista + 1] = { r = ranura, i = tonumber(id), n = nombre, v = nivel or 0, c = calidad or 0, e = (encanto ~= "" and encanto ~= "0") and true or nil, h = huecos, g = gemas }
    end
  end
  return #lista >= 5 and lista or nil
end

-- especialización de una unidad (inspeccionada o el propio jugador)
local function leerSpec(unidad, inspect)
  local _, clase = UnitClass(unidad)
  if not clase then return nil end
  -- 5.x y 7.x
  if inspect and GetInspectSpecialization then
    local id = GetInspectSpecialization(unidad)
    if id and SPECID[id] then return clase, SPECID[id] end
  elseif not inspect and GetSpecialization and GetSpecializationInfo then
    local i = GetSpecialization()
    if i then
      local id = GetSpecializationInfo(i)
      if id and SPECID[id] then return clase, SPECID[id] end
    end
  end
  -- 4.3.4
  if GetPrimaryTalentTree then
    local t = GetPrimaryTalentTree(inspect and true or nil)
    if t and RAMAS[clase] and RAMAS[clase][t] then return clase, RAMAS[clase][t] end
  end
  -- 2.4.3 / 3.3.5: la rama con más puntos
  if GetTalentTabInfo and RAMAS[clase] then
    local mejor, puntos = nil, -1
    local grupo = GetActiveTalentGroup and GetActiveTalentGroup(inspect and true or nil) or nil -- doble especialización: la activa
    for tab = 1, 3 do
      local _, _, p = GetTalentTabInfo(tab, inspect and true or nil, nil, grupo) -- nombre, icono, puntos
      p = tonumber(p) or 0
      if p > puntos then puntos = p; mejor = tab end
    end
    if mejor and puntos > 0 then return clase, RAMAS[clase][mejor] end
  end
  return clase, nil
end

-- La raza y el sexo no salen en el registro de combate: se apuntan sin inspeccionar a nadie.
local function raza(r, unidad)
  local _, token = UnitRace(unidad)
  if token and token ~= "" then
    r.raza = string.lower(token)
    local s = UnitSex(unidad)
    r.sexo = s == 3 and "f" or s == 2 and "m" or nil
  end
end
local function guardarRazas()
  for _, u in ipairs(miembros()) do
    local guid, nombre = UnitGUID(u), UnitName(u)
    if guid and nombre then
      local r = db.jugadores[guid] or { guid = guid }
      local _, clase = UnitClass(u)
      r.nombre = nombre; r.clase = clase or r.clase; r.visto = r.visto or time()
      raza(r, u)
      if r.raza then db.jugadores[guid] = r end
    end
  end
end

local function guardarUnidad(unidad, inspect)
  local guid = UnitGUID(unidad)
  if not guid then return end
  local nombre, reino = UnitName(unidad)
  local clase, spec = leerSpec(unidad, inspect)
  local r = db.jugadores[guid] or {}
  r.guid = guid
  r.nombre = nombre
  if reino and reino ~= "" then r.reino = reino end
  r.clase = clase or r.clase
  raza(r, unidad)
  if spec then r.spec = spec end
  local pet = UnitGUID(unidad == "player" and "pet" or (unidad .. "pet"))
  if pet then r.mascota = pet end
  local il = nivelObjeto(unidad)
  if il then r.nivelObjeto = il end
  local eq = equipo(unidad)
  if eq then r.equipo = eq; r.equipoHora = time() end
  r.visto = time()
  db.jugadores[guid] = r
end

-- Al cambiar de mascota solo se apunta la mascota: sin inspeccionar, los talentos que da el juego son los del propio jugador.
local function guardarMascota(unidad)
  if unidad ~= "player" and not UnitInRaid(unidad) and not UnitInParty(unidad) then return end
  local guid, pet = UnitGUID(unidad), UnitGUID(unidad == "player" and "pet" or (unidad .. "pet"))
  if not guid or not pet or not UnitIsPlayer(unidad) then return end
  local r = db.jugadores[guid] or { guid = guid }
  local _, clase = UnitClass(unidad)
  r.nombre = UnitName(unidad); r.clase = clase or r.clase; r.mascota = pet; r.visto = r.visto or time()
  db.jugadores[guid] = r
end

-- ------------------------------------------------------------------ cola de inspección
local function encolar()
  for _, u in ipairs(miembros()) do
    local guid = UnitGUID(u)
    if guid and u ~= "player" and not enCola[guid] then
      local r = db.jugadores[guid]
      if not r or not r.spec or (time() - (r.visto or 0)) > 1800 then
        cola[#cola + 1] = u; enCola[guid] = true
      end
    end
  end
end

-- Si otro addon (o el jugador) inspecciona a alguien mientras esperamos, la respuesta ya no sería la nuestra.
local propia = false
if hooksecurefunc and NotifyInspect then
  hooksecurefunc("NotifyInspect", function() if not propia then inspeccionando = nil end end)
end

local espera = 0
f:SetScript("OnUpdate", function(self, dt)
  espera = espera + dt
  if espera < 2 then return end
  espera = 0
  if not db then return end
  if inspeccionando and GetTime() - inspeccionInicio > 5 then inspeccionando = nil end
  if inspeccionando or InCombatLockdown() or UnitAffectingCombat("player") then return end
  if InspectFrame and InspectFrame:IsShown() then return end
  while #cola > 0 do
    local u = table.remove(cola, 1)
    local guid = UnitGUID(u)
    if guid then enCola[guid] = nil end
    if guid and UnitIsConnected(u) and CanInspect(u) and CheckInteractDistance(u, 1) then
      inspeccionando = guid; inspeccionInicio = GetTime()
      propia = true; NotifyInspect(u); propia = false
      return
    end
  end
end)

local function alInspeccionar(guidEvento)
  if not inspeccionando then return end
  if guidEvento and guidEvento ~= inspeccionando then return end
  for _, u in ipairs(miembros()) do
    if UnitGUID(u) == inspeccionando then guardarUnidad(u, true) break end
  end
  inspeccionando = nil
  if ClearInspectPlayer and not (InspectFrame and InspectFrame:IsShown()) then ClearInspectPlayer() end
end

-- ------------------------------------------------------------------ registro de combate
local function revisarLog()
  if not db.autoLog then return end
  if instanciaBanda() then
    if not LoggingCombat() then LoggingCombat(true); msg("registro de combate |cff5cc46cactivado|r (Logs\\WoWCombatLog.txt).") end
  elseif LoggingCombat() and db.apagarAlSalir then
    LoggingCombat(false); msg("registro de combate |cffe0533ddesactivado|r.")
  end
end

local function anotarPull()
  if not instanciaBanda() then return end
  local dif, tam, zona = dificultad()
  local objetivo = UnitExists("boss1") and UnitName("boss1") or (UnitExists("target") and UnitName("target")) or nil
  table.insert(db.pulls, { fecha = date("%Y-%m-%d %H:%M:%S"), dificultad = dif, tam = tam, zona = zona, objetivo = objetivo })
  while #db.pulls > 300 do table.remove(db.pulls, 1) end
end

-- ------------------------------------------------------------------ eventos
f:SetScript("OnEvent", function(self, ev, a1)
  if ev == "ADDON_LOADED" and a1 == ADDON then
    WGRegistroDB = WGRegistroDB or {}
    db = WGRegistroDB
    db.version = VERSION
    db.reino = GetRealmName()
    db.jugadores = db.jugadores or {}
    db.pulls = db.pulls or {}
    if db.autoLog == nil then db.autoLog = true end
    if db.apagarAlSalir == nil then db.apagarAlSalir = true end
    -- olvidar jugadores no vistos en 60 días
    local limite = time() - 60 * 86400
    for g, r in pairs(db.jugadores) do if (r.visto or 0) < limite then db.jugadores[g] = nil end end
    if R.cargar then R.cargar(db) end
  elseif not db then
    return
  elseif ev == "PLAYER_ENTERING_WORLD" or ev == "ZONE_CHANGED_NEW_AREA" then
    revisarLog(); guardarUnidad("player", false); guardarRazas(); encolar()
    if R.zona then R.zona() end
  elseif ev == "RAID_ROSTER_UPDATE" or ev == "PARTY_MEMBERS_CHANGED" or ev == "GROUP_ROSTER_UPDATE" then
    guardarRazas(); encolar()
  elseif ev == "PLAYER_TALENT_UPDATE" or ev == "ACTIVE_TALENT_GROUP_CHANGED" or ev == "PLAYER_SPECIALIZATION_CHANGED" or ev == "CHARACTER_POINTS_CHANGED" then
    guardarUnidad("player", false)
  elseif ev == "INSPECT_TALENT_READY" then
    alInspeccionar(nil)
  elseif ev == "INSPECT_READY" then
    alInspeccionar(a1)
  elseif ev == "PLAYER_REGEN_DISABLED" then
    anotarPull(); guardarRazas()
  elseif ev == "UNIT_PET" then
    if a1 then guardarMascota(a1) end
  end
end)

local eventos = {
  "ADDON_LOADED", "PLAYER_ENTERING_WORLD", "ZONE_CHANGED_NEW_AREA", "PLAYER_REGEN_DISABLED", "UNIT_PET",
  "RAID_ROSTER_UPDATE", "PARTY_MEMBERS_CHANGED", "GROUP_ROSTER_UPDATE", "INSPECT_TALENT_READY", "INSPECT_READY",
  "PLAYER_TALENT_UPDATE", "ACTIVE_TALENT_GROUP_CHANGED", "PLAYER_SPECIALIZATION_CHANGED", "CHARACTER_POINTS_CHANGED",
}
for _, e in ipairs(eventos) do pcall(f.RegisterEvent, f, e) end

-- ------------------------------------------------------------------ comandos
SLASH_WGREGISTRO1 = "/wgr"
SLASH_WGREGISTRO2 = "/wgregistro"
SlashCmdList.WGREGISTRO = function(txt)
  txt = string.lower(txt or "")
  if txt == "log" then
    db.autoLog = not db.autoLog
    msg("activar el registro al entrar en banda: " .. (db.autoLog and "sí" or "no")); revisarLog()
  elseif txt == "salir" then
    db.apagarAlSalir = not db.apagarAlSalir
    msg("apagar el registro al salir de la banda: " .. (db.apagarAlSalir and "sí" or "no"))
  elseif txt == "limpiar" then
    db.jugadores = {}; db.pulls = {}; msg("datos borrados.")
  elseif txt == "inspeccionar" then
    encolar(); msg(#cola .. " jugadores en cola para leer su especialización.")
  elseif R.orden and R.orden(txt) then
    return
  else
    local n, conSpec = 0, 0
    for _, r in pairs(db.jugadores) do n = n + 1; if r.spec then conSpec = conSpec + 1 end end
    msg("v" .. VERSION .. " · registro de combate: " .. (LoggingCombat() and "|cff5cc46cencendido|r" or "|cffe0533dapagado|r"))
    msg(n .. " jugadores guardados (" .. conSpec .. " con especialización), " .. #db.pulls .. " pulls.")
    msg("/wgr tiempos · /wgr mover · /wgr log · /wgr salir · /wgr inspeccionar · /wgr limpiar")
    msg("Al subir tu log en la web, añade el archivo WTF\\Account\\TU_CUENTA\\SavedVariables\\WGRegistro.lua")
  end
end
