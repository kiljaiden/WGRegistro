-- Ejecuta el propio código de Campañas de Guerra (sin el juego) y saca lo que necesitan los relojes de la web,
-- más una lista de horas ya resueltas por el addon para comparar. Lo llama generar-relojes-cdg.py.
-- Uso: lua relojes-cdg.lua <carpeta CampanasDeGuerra/src>
local SRC = arg[1]
local nada = {}; setmetatable(nada, { __index = function() return nada end, __call = function() return nada end, __concat = function() return "" end, __newindex = function() end })
setmetatable(_G, { __index = function(_, k) if type(k) == "string" and (k:match("^[A-Z]") or k == "hooksecurefunc") then return nada end end })
format, strjoin, floor, date, time, wipe, tinsert, tremove, strsplit, unpack = string.format, function(s, ...) return table.concat({ ... }, s) end, math.floor, os.date, os.time, function(t) for k in pairs(t) do t[k] = nil end end, table.insert, table.remove, nil, unpack
function strsplit(s, t) local o = {}; for x in (t .. s):gmatch('(.-)' .. s:gsub('%p', '%%%0')) do o[#o + 1] = x end return unpack(o) end
bit = nada
math.randomseed(1); GetTime = function() return 0 end; GetLocale = function() return "esES" end
CdG = {} -- si no, la función de arriba la daría por una pieza del juego
for n in io.open(SRC .. "/CampanasDeGuerra.toc"):read("*a"):gmatch("[^\r\n]+") do
    if n:match("^[%w]+%.lua$") or n:match("^Minieventos") then
        local f = assert(loadfile(SRC .. "/" .. n:gsub("\\", "/")))
        local ok, e = pcall(f, "CampanasDeGuerra", {})
        if not ok then io.stderr:write("aviso ", n, ": ", tostring(e), "\n") end
    end
end
CdG.db = { st = {}, rotation = true }; CdG.FrontWinner = function() end; CdG.RotationDirty = nil
local function j(v)
    local t = type(v)
    if t == "string" then return '"' .. v:gsub('[\\"]', "\\%0"):gsub("\n", "\\n") .. '"' elseif t ~= "table" then return tostring(v) end
    local o = {}
    if #v > 0 or next(v) == nil then for i, x in ipairs(v) do o[i] = j(x) end return "[" .. table.concat(o, ",") .. "]" end
    local ks = {}; for k in pairs(v) do ks[#ks + 1] = k end; table.sort(ks)
    for i, k in ipairs(ks) do o[i] = j(k) .. ":" .. j(v[k]) end
    return "{" .. table.concat(o, ",") .. "}"
end
local function ic(s) return s and s:match("([^\\]+)$"):lower() or "" end
local D = { ventana = CdG.ROT.WINDOW, capital = { CdG.CAPITAL_CYCLE, CdG.CAPITAL_ACTIVE }, operacion = { CdG.OP_CYCLE, CdG.OP_ACTIVE }, grupos = {}, bonos = {}, capitales = {}, operaciones = {}, minis = {}, casos = {}, epoca = CdG.Myst.EPOCH }
for i, g in ipairs(CdG.ROT_GROUPS) do local l = {}; for k, f in ipairs(g.list) do local ps = {}; for q, n in ipairs(f.nodes) do ps[q] = { n[2], n[3], n[4], (n[5] or "point"):sub(1, 1), n[6] or "" } end l[k] = { f.key, f.name, f.map, ps } end D.grupos[i] = { nombre = g.name, paso = g.stride, fase = g.phase, lista = l } end
for i, b in ipairs(CdG.FEATURED_BONUS) do D.bonos[i] = { b.label, b.tip, ic(b.icon) } end
for i, e in ipairs(CdG.CAPITAL_EVENTS) do
    local cs = {}; for k, m in ipairs(e.cities or { e.city }) do cs[k] = m == "all" and "Todas las capitales" or CdG.CAPITAL_BY_MAP[m].name end
    D.capitales[i] = { e.key, e.title, table.concat(cs, " y "), CdG.EVENT_KIND and CdG.EVENT_KIND[e.kind].label or e.kind, e.desc or "", ic(e.icon or (CdG.CAPITAL_BY_MAP[e.city] or { icon = "\\Ability_Hunter_MarkedForDeath" }).icon) }
end
for i, o in ipairs(CdG.WORLD_OPS) do D.operaciones[i] = { o.key, o.title, o.zone or "Todos los frentes", o.desc or "", ic(o.icon) } end
for _, e in ipairs(CdG.Mini.list) do if not e.hidden then D.minis[#D.minis + 1] = { clave = e.key, nombre = e.name, icono = ic(e.icon), corto = e.short or "", minuto = e.sched or -1, dura = e.lasts or 0, sal = e.salt or 0 } end end
for i, c in ipairs(CdG.Myst.CASES) do D.casos[i] = { c.name, c.intro, ic(c.icon) } end
-- horas resueltas por el addon
local P, real = {}, os.time
for i = 0, 119 do
    local t = 1798761600 + i * 47777 + i % 7 * 613
    time = function(x) if x then return real(x) end return t end
    local p = { t = t, turnos = {}, sig = {}, minis = {} }
    for k, e in ipairs(CdG.FeaturedList(t)) do p.turnos[k] = { e.front.key, e.bonus.label, e.start, e.finish } end
    for k, g in ipairs(CdG.ROT_GROUPS) do local f = g.list[i % #g.list + 1]; p.sig[k] = { f.key, CdG.FrontNextStart(f, t) } end
    local ev, _, s, f, a = CdG.CapitalEventAt(t); p.capital = { ev.key, s, f, a }
    local op, _, s2, f2, a2 = CdG.WorldOpAt(t); p.operacion = { op.key, s2, f2, a2 }
    for _, e in ipairs(CdG.Mini.list) do if e.sched then local ok, c = pcall(CdG.Mini.Clock, { key = e.key .. i, sched = e.sched, lasts = e.lasts, salt = e.salt }, t); assert(ok, c); p.minis[#p.minis + 1] = { e.key, c.start, c.finish, c.active, c.front.key } end end
    p.urgente = (function() local u, fin = CdG.Courier.Urgent(t); return { u and u.key or "", fin } end)()
    p.caso = { CdG.Myst.Case(CdG.Myst.Week(t)).name, CdG.Myst.Ends(CdG.Myst.Week(t)) }
    P[#P + 1] = p
end
D.capas = {}; for _, g in ipairs(CdG.ROT_GROUPS) do for _, f in ipairs(g.list) do D.capas[f.map] = CdG.OVERLAYS[f.map] or {} end end
print(j(D)); print(j(P))
