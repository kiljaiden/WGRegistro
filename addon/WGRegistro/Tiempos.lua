-- WargamesLogs - tiempos de pelea: cronómetro del jefe, récords e historial.
-- Usa las mismas reglas que la web para empezar y terminar cada pelea, con la hora del registro de combate: el tiempo es el mismo.
-- Creado por Don Arequipa - Líder de la Comunidad Wargames.
local _, ns = ...
local Letra = ns and ns.Letra
local R = WGRegistro
local TOC = R.TOC
local EXP = math.floor(TOC / 10000)
local POR_NPC = {}
for _, j in ipairs(R.JEFES) do
  if j[2] == EXP then for _, n in ipairs(j[4]) do POR_NPC[n] = j end end
end
local db
local pelea
local espera = {} -- tras terminar, los restos de la pelea no abren otra
local BLANCO, FUENTE = "Interface\\Buttons\\WHITE8X8", "Fonts\\FRIZQT__.TTF"
local ORO, TEXTO, TENUE, VERDE, ROJO = { .88, .72, .29 }, { .93, .93, .93 }, { .62, .65, .7 }, { .36, .77, .42 }, { .88, .36, .28 }

local function mmss(s)
  s = math.floor(s + 0.0005)
  if s >= 3600 then return string.format("%d:%02d:%02d", math.floor(s / 3600), math.floor(s % 3600 / 60), s % 60) end
  return string.format("%d:%02d", math.floor(s / 60), s % 60)
end
local function diferencia(d) return (d < 0 and "-" or "+") .. mmss(math.abs(d)) end
local function modo(r) return (r.tam and r.tam > 0 and (r.tam .. " ") or "") .. (r.dif or "") end

-- ------------------------------------------------------------------ récords
local function claveRecord(clave, tam, dif) return (GetRealmName and GetRealmName() or "") .. "|" .. clave .. "|" .. tam .. "|" .. dif end
local function recordDe(clave, tam, dif) return db.tiempos[claveRecord(clave, tam, dif)] end

local pintar, mostrarCrono -- más abajo
local function anunciar(t)
  local canal = UnitInRaid("player") and "RAID" or nil
  if canal then SendChatMessage("WargamesLogs: " .. t, canal) else R.msg(t) end
end
R.anunciar = anunciar

local function terminar(fin, resultado)
  local p = pelea
  pelea = nil
  local s = math.max(fin - p.inicio, 1)
  s = math.floor(s * 1000 + 0.5) / 1000
  local gente = 0
  for _ in pairs(p.gente) do gente = gente + 1 end
  espera.clave = p.clave
  espera.hasta = fin + (resultado == "muerte" and (p.jefe and p.jefe.victoria and 600 or 120) or 10)
  -- un golpe suelto o unos pocos tanteando al jefe no es un intento
  local tanteo = EXP > 2 and resultado ~= "muerte" and not p.hayMuertos and gente < 8
  if not p.encuentro and (s < 8 or gente < 2 or tanteo) then mostrarCrono(nil); return end
  local r = recordDe(p.clave, p.tam, p.dif)
  if not r then
    r = { clave = p.clave, tam = p.tam, dif = p.dif, n = 0, wipes = 0, reino = GetRealmName and GetRealmName() or "" }
    db.tiempos[claveRecord(p.clave, p.tam, p.dif)] = r
  end
  r.nombre, r.banda = p.nombre, p.banda
  local antes, nuevo = r.mejor, false
  if resultado == "muerte" then
    r.n = r.n + 1; r.ultimo = s
    if not antes or s < antes then r.mejor = s; r.fecha = time(); nuevo = true end
  else
    r.wipes = r.wipes + 1
  end
  table.insert(db.historial, { clave = p.clave, nombre = p.nombre, tam = p.tam, dif = p.dif, resultado = resultado, s = s, fecha = time(), guild = GetGuildInfo and GetGuildInfo("player") or nil, personaje = UnitName("player") })
  while #db.historial > 300 do table.remove(db.historial, 1) end
  local t = p.nombre .. " (" .. modo(r) .. ") "
  if resultado == "muerte" then
    t = t .. (p.jefe and p.jefe.nave and "ganada en " or p.jefe and p.jefe.todos and "derrotados en " or "muerto en ") .. mmss(s) .. "."
    if nuevo and antes then t = t .. " ¡Nuevo récord! Antes: " .. mmss(antes) .. "."
    elseif nuevo then t = t .. " Primer tiempo guardado."
    else t = t .. " Récord: " .. mmss(antes) .. " (" .. diferencia(s - antes) .. ")." end
  else
    t = t .. "intento de " .. mmss(s) .. "."
  end
  if resultado == "muerte" and db.anunciar then anunciar(t) else R.msg(t) end
  mostrarCrono({ nombre = p.nombre, s = s, resultado = resultado, mejor = antes, nuevo = nuevo })
  if pintar then pintar() end
end

local function empezar(clave, nombre, inicio, jefe)
  local dif, tam, banda = R.dificultad()
  pelea = { clave = clave, nombre = nombre, jefe = jefe, inicio = inicio, ultima = inicio, reloj = GetTime(), visto = GetTime(), combate = GetTime(),
    dif = dif, tam = tam or 0, banda = banda, gente = {}, vivos = {}, muertos = {}, npcs = {}, salidos = {}, fingida = {} }
  local r = recordDe(clave, pelea.tam, dif)
  pelea.mejor = r and r.mejor
  mostrarCrono(pelea)
end

-- ------------------------------------------------------------------ registro de combate
local npcs, nCache = {}, 0
local function npcDe(guid)
  if not guid then return 0 end
  local v = npcs[guid]
  if v then return v end
  v = 0
  local tipo = string.sub(guid, 3, 5)
  if tipo == "F13" or tipo == "F15" then
    local a = EXP == 4 and 7 or EXP == 5 and 6 or 9
    v = tonumber(string.sub(guid, a, EXP >= 4 and 10 or 12), 16) or 0
  end
  if nCache > 5000 then npcs = {}; nCache = 0 end
  npcs[guid] = v; nCache = nCache + 1
  return v
end
local band = bit.band
-- 0x7: yo, mi grupo o mi banda; 0x400 jugador; 0x3000 mascota o guardián
local function jugador(f) return f and band(f, 0x400) ~= 0 and band(f, 0x7) ~= 0 end
local function nuestro(f) return f and band(f, 0x7) ~= 0 and band(f, 0x3400) ~= 0 end
local ARRANCA = { SWING_DAMAGE = 1, SWING_MISSED = 1, RANGE_DAMAGE = 1, RANGE_MISSED = 1, SPELL_DAMAGE = 1, SPELL_MISSED = 1, SPELL_PERIODIC_DAMAGE = 1, SPELL_PERIODIC_MISSED = 1, SPELL_BUILDING_DAMAGE = 1, DAMAGE_SHIELD = 1, DAMAGE_SHIELD_MISSED = 1, DAMAGE_SPLIT = 1 }

local function combate(t, ev, sG, sN, sF, dG, dN, dF, hechizo)
  local nS, nD = npcDe(sG), npcDe(dG)
  local jS, jD = POR_NPC[nS], POR_NPC[nD]
  local j = jS or jD
  if j and pelea and pelea.jefe ~= j then
    if j.intervieneEn and j.intervieneEn[pelea.clave] then j = nil
    elseif not (pelea.jefe.intervieneEn and pelea.jefe.intervieneEn[j[1]]) and t - pelea.ultima < 20 then j = nil end
  end
  -- Batalla naval: del primer al último cañonazo de la banda a la nave enemiga
  if j and j.nave then
    if jD and string.find(ev, "_DAMAGE$") then
      if nuestro(sF) and not (espera.clave == j[1] and t < espera.hasta) then
        if pelea and pelea.jefe ~= j then terminar(pelea.ultima, "wipe") end
        if not pelea then empezar(j[1], j[3], t, j) end
        pelea.ultima = t
      end
      if pelea and pelea.jefe == j then pelea.visto = GetTime() end
    end
    j, jS, jD = nil, nil, nil
  end
  if pelea and jS and jS == pelea.jefe and jS.victoria and hechizo == jS.victoria then return terminar(t, "muerte") end
  local golpe = ARRANCA[ev]
  if j and (golpe or ev == "SPELL_AURA_APPLIED" or ev == "SPELL_CAST_SUCCESS") and ((jS and nuestro(dF)) or (jD and nuestro(sF))) then
    if pelea and pelea.jefe ~= j then terminar(pelea.ultima, "wipe") end
    if not pelea and (golpe or (jS and ev == "SPELL_CAST_SUCCESS") or j.curacion) and (jugador(sF) or jugador(dF)) and not (espera.clave == j[1] and t < espera.hasta) then
      empezar(j[1], j.es and j[3] or (jS and sN) or dN or j[3], t, j)
    end
    if pelea then
      pelea.ultima = t; pelea.visto = GetTime(); pelea.salidos[jS and nS or nD] = true
      -- el nombre que da el juego, el del jefe principal
      if not j.es and (jS and nS or nD) == j[4][1] then pelea.nombre = (jS and sN or dN) or pelea.nombre end
    end
  end
  if not pelea then return end
  if jugador(sF) then
    if golpe or ev == "SPELL_HEAL" or ev == "SPELL_PERIODIC_HEAL" then pelea.vivos[sG] = true; pelea.gente[sG] = true end
    if ev == "SPELL_CAST_SUCCESS" then
      if hechizo == 5384 then pelea.fingida[sG] = t
      elseif pelea.muertos[sG] and t - pelea.muertos[sG] > 1 then pelea.muertos[sG] = nil end -- si lanza algo, ha resucitado
    end
  end
  if jugador(dF) then
    if golpe then pelea.vivos[dG] = true; pelea.gente[dG] = true end
    if ev == "SPELL_RESURRECT" then pelea.muertos[dG] = nil end
  end
  if ev == "UNIT_DIED" then
    if jugador(dF) then
      if pelea.fingida[dG] and t - pelea.fingida[dG] < 2 then return end
      pelea.muertos[dG] = t; pelea.hayMuertos = true
      local n = 0
      for g in pairs(pelea.vivos) do n = n + 1; if not pelea.muertos[g] then return end end
      if n >= 2 then terminar(t, "wipe") end
    else
      local deJefe = false
      for _, n in ipairs(pelea.jefe[5]) do if n == nD then deJefe = true end end
      if not deJefe then return end
      pelea.npcs[nD] = true; pelea.ultima = t
      local faltan = 0
      if pelea.jefe.todos then -- los Campeones de facción: todos los que han salido
        local caidos = 0
        for _ in pairs(pelea.npcs) do caidos = caidos + 1 end
        for n in pairs(pelea.salidos) do if not pelea.npcs[n] then faltan = faltan + 1 end end
        if faltan == 0 and caidos >= pelea.jefe.todos then terminar(t, "muerte") end
        return
      end
      for _, n in ipairs(pelea.jefe[5]) do if not pelea.npcs[n] then faltan = faltan + 1 end end
      if faltan == 0 or pelea.jefe.cualquiera then terminar(t, "muerte") end
    end
  end
end

-- sin nadie en combate y sin rastro del jefe: se acabó
local function revisar()
  if not pelea or pelea.encuentro then return end
  local ahora, n, vivos = GetTime(), 0, 0
  for _, u in ipairs(R.miembros()) do
    if UnitAffectingCombat(u) then pelea.combate = ahora end
    n = n + 1
    if not UnitIsDeadOrGhost(u) then vivos = vivos + 1 end
  end
  if pelea.jefe.nave then -- si la banda pierde su nave caen todos
    if ahora - pelea.visto > 12 then terminar(pelea.ultima, n > 0 and vivos / n >= 0.5 and "muerte" or "wipe") end
  elseif ahora - pelea.combate > 5 and ahora - pelea.visto > 5 then
    terminar(pelea.ultima, pelea.jefe.sinMuerte and not pelea.jefe.victoria and n > 0 and vivos / n >= 0.5 and "muerte" or "wipe")
  end
end

-- ------------------------------------------------------------------ piezas de la interfaz
local function texto(p, tam, c, just)
  local t = p:CreateFontString(nil, "OVERLAY")
  t:SetFont(FUENTE, tam, ""); t:SetTextColor(c[1], c[2], c[3]); t:SetJustifyH(just or "LEFT")
  t:SetShadowColor(0, 0, 0, 1); t:SetShadowOffset(1, -1)
  return t
end
local function fondo(p, r, g, b, a, capa)
  local t = p:CreateTexture(nil, capa or "BACKGROUND")
  t:SetTexture(BLANCO); t:SetVertexColor(r, g, b, a); return t
end
local function medida(f, w, h) f:SetWidth(w); f:SetHeight(h) end
local function movible(f, clave)
  f:SetMovable(true); f:EnableMouse(true); f:SetClampedToScreen(true); f:RegisterForDrag("LeftButton")
  f:SetScript("OnDragStart", function() f:StartMoving() end)
  f:SetScript("OnDragStop", function()
    f:StopMovingOrSizing()
    local a, _, b, x, y = f:GetPoint(1); db[clave] = { a, b, x, y }
  end)
  local p = db[clave]
  f:ClearAllPoints()
  if p then f:SetPoint(p[1], UIParent, p[2], p[3], p[4]) else return true end
end
local function boton(p, w, txt, fn)
  local b = CreateFrame("Button", nil, p); medida(b, w, 24)
  local f = fondo(b, .16, .18, .24, 1); f:SetAllPoints(b)
  b.t = texto(b, 12, TEXTO, "CENTER"); b.t:SetPoint("CENTER", b, "CENTER", 0, 0); b.t:SetText(txt)
  b:SetScript("OnEnter", function() f:SetVertexColor(.24, .27, .35, 1) end)
  b:SetScript("OnLeave", function() f:SetVertexColor(.16, .18, .24, 1) end)
  b:SetScript("OnClick", fn)
  return b
end

-- ------------------------------------------------------------------ cronómetro
local crono, mostrado, ocultarEn
local function crearCrono()
  crono = CreateFrame("Frame", "WGRegistroCrono", UIParent); medida(crono, 190, 62); crono:SetFrameStrata("MEDIUM")
  if movible(crono, "posCrono") then crono:SetPoint("TOP", UIParent, "TOP", 0, -150) end
  fondo(crono, .04, .05, .07, .82):SetAllPoints(crono)
  local l = fondo(crono, ORO[1], ORO[2], ORO[3], 1, "ARTWORK"); l:SetPoint("TOPLEFT", crono, "TOPLEFT", 0, 0); l:SetPoint("TOPRIGHT", crono, "TOPRIGHT", 0, 0); l:SetHeight(2)
  crono.nombre = texto(crono, 11, TENUE); crono.nombre:SetPoint("TOPLEFT", crono, "TOPLEFT", 9, -8); crono.nombre:SetWidth(172); crono.nombre:SetHeight(12)
  crono.tiempo = texto(crono, 22, TEXTO); crono.tiempo:SetPoint("BOTTOMLEFT", crono, "BOTTOMLEFT", 9, 9)
  crono.dif = texto(crono, 12, TENUE, "RIGHT"); crono.dif:SetPoint("BOTTOMRIGHT", crono, "BOTTOMRIGHT", -9, 23)
  crono.mejor = texto(crono, 10, TENUE, "RIGHT"); crono.mejor:SetPoint("BOTTOMRIGHT", crono, "BOTTOMRIGHT", -9, 9)
  crono:Hide()
end
local function color(t, c) t:SetTextColor(c[1], c[2], c[3]) end
local function pintarCrono(s, mejor)
  crono.tiempo:SetText(mmss(s))
  if mejor then
    crono.dif:SetText(diferencia(s - mejor)); color(crono.dif, s <= mejor and VERDE or ROJO)
  else crono.dif:SetText("") end
end
-- p: la pelea en marcha, o el resultado al terminar, o nada para esconderlo
mostrarCrono = function(p)
  mostrado = p; ocultarEn = nil
  if not crono then return end
  if not p or not db.verCrono then crono:Hide(); return end
  crono.nombre:SetText(p.nombre)
  crono.mejor:SetText(p.mejor and ("Récord " .. mmss(p.mejor)) or "Sin récord")
  color(crono.tiempo, TEXTO)
  if p.s then
    pintarCrono(p.s, p.resultado == "muerte" and p.mejor or nil)
    color(crono.tiempo, p.resultado == "muerte" and VERDE or ROJO)
    if p.nuevo then crono.mejor:SetText("¡Nuevo récord!") end
    ocultarEn = GetTime() + 20
  else pintarCrono(0, p.mejor) end
  crono:Show()
end

-- ------------------------------------------------------------------ ventana de tiempos
local ventana
local pestana, desde, FILAS = "records", 0, 14
local COL = { 12, 236, 346, 416, 486 }
local function noche() -- lo jugado desde la última pausa de más de 6 horas
  local h = db.historial
  local i = #h
  if i == 0 then return nil end
  while i > 1 and h[i].fecha - h[i - 1].fecha < 6 * 3600 do i = i - 1 end
  local muertos, wipes, enPelea = 0, 0, 0
  for k = i, #h do
    if h[k].resultado == "muerte" then muertos = muertos + 1 else wipes = wipes + 1 end
    enPelea = enPelea + h[k].s
  end
  return h[#h].fecha - h[i].fecha + h[i].s, muertos, wipes, enPelea
end
local function textoNoche()
  local total, m, w, e = noche()
  if not total then return "Todavía no hay peleas guardadas." end
  return "Última noche: " .. m .. (m == 1 and " jefe" or " jefes") .. " y " .. w .. (w == 1 and " wipe" or " wipes") .. " en " .. mmss(total) .. " (" .. mmss(e) .. " peleando)."
end
local function filasDe()
  local l = {}
  if pestana == "records" then
    for _, r in pairs(db.tiempos) do l[#l + 1] = r end
    table.sort(l, function(a, b)
      if (a.banda or "") ~= (b.banda or "") then return (a.banda or "") < (b.banda or "") end
      if a.nombre ~= b.nombre then return a.nombre < b.nombre end
      if a.tam ~= b.tam then return a.tam < b.tam end
      if a.dif ~= b.dif then return a.dif < b.dif end
      return (a.reino or "") < (b.reino or "")
    end)
  else
    for i = #db.historial, 1, -1 do l[#l + 1] = db.historial[i] end
  end
  return l
end
local function textoRecord(r)
  return r.nombre .. " (" .. modo(r) .. "): " .. (r.mejor and ("récord " .. mmss(r.mejor) .. ", " .. r.n .. (r.n == 1 and " muerte" or " muertes")) or "sin matar") .. ", " .. r.wipes .. (r.wipes == 1 and " wipe" or " wipes") .. "."
end
pintar = function()
  if not ventana or not ventana:IsShown() then return end
  local l = filasDe()
  desde = math.max(0, math.min(desde, #l - FILAS))
  local rec, ops = pestana == "records", pestana == "opciones"
  for k, b in pairs(ventana.pest) do color(b.t, k == pestana and ORO or TEXTO) end
  local t = rec and { "Jefe", "Modo", "Récord", "Último", "Muertes / wipes" } or { "Jefe", "Modo", "Tiempo", "", "Fecha" }
  for i = 1, 5 do ventana.cab[i]:SetText(ops and "" or t[i]) end
  for i, f in ipairs(ventana.filas) do
    local r = not ops and l[desde + i]
    if r then
      f.r = r
      f.c[1]:SetText(r.nombre); f.c[2]:SetText(modo(r))
      if rec then
        f.c[3]:SetText(r.mejor and mmss(r.mejor) or "-"); color(f.c[3], ORO)
        f.c[4]:SetText(r.ultimo and mmss(r.ultimo) or "-"); f.c[5]:SetText(r.n .. " / " .. r.wipes)
      else
        f.c[3]:SetText(mmss(r.s)); color(f.c[3], r.resultado == "muerte" and VERDE or ROJO)
        f.c[4]:SetText(r.resultado == "muerte" and "" or "wipe"); f.c[5]:SetText(date("%d/%m %H:%M", r.fecha))
      end
      f:Show()
    else f:Hide() end
  end
  if ops then ventana.ops:Show() else ventana.ops:Hide() end
  ventana.pie:SetText(ops and "" or textoNoche())
  ventana.vacio:SetText(not ops and #l == 0 and "Entra en una banda y mata a un jefe: su tiempo saldrá aquí." or "")
end
local function crearVentana()
  local v = CreateFrame("Frame", "WGRegistroTiempos", UIParent); ventana = v
  medida(v, 580, 430); v:SetFrameStrata("HIGH"); v:SetToplevel(true)
  if movible(v, "posVentana") then v:SetPoint("CENTER", UIParent, "CENTER", 0, 0) end
  fondo(v, .05, .06, .08, .96):SetAllPoints(v)
  local l = fondo(v, ORO[1], ORO[2], ORO[3], 1, "ARTWORK"); l:SetPoint("TOPLEFT", v, "TOPLEFT", 0, 0); l:SetPoint("TOPRIGHT", v, "TOPRIGHT", 0, 0); l:SetHeight(2)
  local t = texto(v, 15, ORO); t:SetPoint("TOPLEFT", v, "TOPLEFT", 14, -13); t:SetText("WargamesLogs: tiempos de pelea")
  local x = boton(v, 24, "X", function() v:Hide() end); x:SetPoint("TOPRIGHT", v, "TOPRIGHT", -8, -8)
  v.pest = {}
  for i, p in ipairs({ { "records", "Récords" }, { "historial", "Historial" }, { "opciones", "Opciones" } }) do
    local b = boton(v, 100, p[2], function() pestana = p[1]; desde = 0; pintar() end)
    b:SetPoint("TOPLEFT", v, "TOPLEFT", 12 + (i - 1) * 106, -42); v.pest[p[1]] = b
  end
  v.cab, v.filas = {}, {}
  for i = 1, 5 do v.cab[i] = texto(v, 11, TENUE); v.cab[i]:SetPoint("TOPLEFT", v, "TOPLEFT", COL[i] + 8, -78) end
  for i = 1, FILAS do
    local f = CreateFrame("Button", nil, v); medida(f, 564, 20); f:SetPoint("TOPLEFT", v, "TOPLEFT", 8, -94 - (i - 1) * 20)
    local luz = fondo(f, 1, 1, 1, i % 2 == 0 and .03 or 0); luz:SetAllPoints(f)
    f.c = {}
    for k = 1, 5 do f.c[k] = texto(f, 12, k == 2 and TENUE or TEXTO); f.c[k]:SetPoint("LEFT", f, "LEFT", COL[k], 0); f.c[k]:SetWidth((COL[k + 1] or 564) - COL[k] - 4); f.c[k]:SetHeight(14) end
    f:SetScript("OnEnter", function()
      luz:SetVertexColor(1, 1, 1, .09)
      GameTooltip:SetOwner(f, "ANCHOR_RIGHT"); GameTooltip:SetText(f.r.nombre); GameTooltip:AddLine("Clic: contarlo en la banda.", 1, 1, 1)
      if f.r.guild or f.r.personaje then GameTooltip:AddLine((f.r.personaje or "") .. (f.r.guild and (" <" .. f.r.guild .. ">") or ""), .7, .7, .7) end
      GameTooltip:Show()
    end)
    f:SetScript("OnLeave", function() luz:SetVertexColor(1, 1, 1, i % 2 == 0 and .03 or 0); GameTooltip:Hide() end)
    f:SetScript("OnClick", function()
      local r = f.r
      if r.s then anunciar(r.nombre .. " (" .. modo(r) .. "): " .. (r.resultado == "muerte" and "muerto en " or "intento de ") .. mmss(r.s) .. ".") else anunciar(textoRecord(r)) end
    end)
    v.filas[i] = f
  end
  v:EnableMouseWheel(true); v:SetScript("OnMouseWheel", function(_, d) desde = desde - (d or arg1) * 3; pintar() end)
  v.pie = texto(v, 11, TENUE); v.pie:SetPoint("BOTTOMLEFT", v, "BOTTOMLEFT", 14, 17)
  v.vacio = texto(v, 13, TENUE, "CENTER"); v.vacio:SetPoint("CENTER", v, "CENTER", 0, 0)
  local c = boton(v, 120, "Contar la noche", function() anunciar(textoNoche()) end); c:SetPoint("BOTTOMRIGHT", v, "BOTTOMRIGHT", -10, 10)
  -- opciones
  local o = CreateFrame("Frame", nil, v); v.ops = o; medida(o, 564, 280); o:SetPoint("TOPLEFT", v, "TOPLEFT", 8, -84)
  for i, p in ipairs({ { "verCrono", "Mostrar el cronómetro durante la pelea" }, { "anunciar", "Contar en la banda el tiempo de cada jefe muerto" }, { "autoLog", "Grabar el registro de combate al entrar en banda" } }) do
    local b = boton(o, 420, "", nil); b:SetPoint("TOPLEFT", o, "TOPLEFT", 8, -6 - (i - 1) * 30)
    local function poner() b.t:SetText((db[p[1]] and "|cff5cc46cSí|r  " or "|cffe05c48No|r  ") .. p[2]) end
    b:SetScript("OnClick", function() db[p[1]] = not db[p[1]]; poner(); if p[1] == "verCrono" then mostrarCrono(pelea) end end)
    b:SetScript("OnShow", poner); poner()
  end
  local m = boton(o, 200, "Colocar el cronómetro", function() R.orden("mover") end); m:SetPoint("TOPLEFT", o, "TOPLEFT", 8, -100)
  if Letra then Letra:Controls(o, 8, -140, { texto = TEXTO, tenue = TENUE, acento = ORO, fondo = { .1, .12, .16 } }, true, 260) end
  if Letra then Letra:Add(v, { escala = true }) end
  if UISpecialFrames then table.insert(UISpecialFrames, "WGRegistroTiempos") end
  v:Hide()
end

-- ------------------------------------------------------------------ enganche con el resto del addon
local f = CreateFrame("Frame")
local acumulado = 0
f:SetScript("OnUpdate", function(_, dt)
  acumulado = acumulado + dt
  if acumulado < 0.2 then return end
  acumulado = 0
  if pelea then
    if crono:IsShown() then pintarCrono(GetTime() - pelea.reloj, pelea.mejor) end
    revisar()
  elseif ocultarEn and GetTime() > ocultarEn then mostrarCrono(nil) end
end)
f:SetScript("OnEvent", function(_, ev, ...)
  if not db then return end
  if ev == "COMBAT_LOG_EVENT_UNFILTERED" then
    if EXP >= 4 then
      local t, e, _, sG, sN, sF, _, dG, dN, dF, _, h = ...
      combate(t, e, sG, sN, sF, dG, dN, dF, h)
    else combate(...) end
  elseif ev == "ENCOUNTER_START" then
    if not R.instanciaBanda() then return end
    local id, nombre = ...
    empezar("e" .. id, nombre, GetTime()); pelea.encuentro = true
  elseif ev == "ENCOUNTER_END" then
    local _, _, _, _, ganada = ...
    if pelea then terminar(GetTime(), ganada == 1 and "muerte" or "wipe") end
  end
end)
if EXP >= 7 then f:RegisterEvent("ENCOUNTER_START"); f:RegisterEvent("ENCOUNTER_END") end

function R.zona()
  if EXP >= 7 then return end
  if R.instanciaBanda() then f:RegisterEvent("COMBAT_LOG_EVENT_UNFILTERED")
  else
    f:UnregisterEvent("COMBAT_LOG_EVENT_UNFILTERED")
    if pelea then terminar(pelea.ultima, "wipe") end
  end
end
function R.cargar(d)
  db = d
  db.tiempos = db.tiempos or {}; db.historial = db.historial or {}; db.letra = db.letra or {}
  if db.verCrono == nil then db.verCrono = true end
  if Letra then Letra:Init(function() return db.letra end) end
  crearCrono()
  if Letra then Letra:Add(crono, { escala = true }) end
end
function R.orden(txt)
  if txt == "" or txt == "tiempos" then
    if not ventana then crearVentana() end
    if ventana:IsShown() then ventana:Hide() else ventana:Show(); pintar() end
    return true
  elseif txt == "mover" then
    if pelea then return true end
    mostrarCrono({ nombre = "Arrástrame a tu sitio", s = 185, resultado = "muerte", mejor = 200 })
    if not db.verCrono then R.msg("el cronómetro está apagado: enciéndelo en /wgr, Opciones.") end
    return true
  end
end
