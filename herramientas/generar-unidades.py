"""Genera web/img/unidades.webp y web/js/nucleo/arteUnidades.js: iconos de clase, especialización, raza y función.
Uso: python herramientas/generar-unidades.py <carpeta que dejó generar-unidades.cjs>"""
import json, os, sys
from PIL import Image
E = sys.argv[1]
RAIZ = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'web')
T, COLS = 64, 12
abrir = lambda n: Image.open(os.path.join(E, n.lower() + '.blp')).convert('RGBA')
casillas, fichas = {}, []
def poner(clave, im, recorte):
    w = im.width; q = round(w * recorte)
    casillas[clave] = len(fichas); fichas.append(im.crop((q, q, w - q, w - q)).resize((T, T), Image.LANCZOS))
CLASES = 'WARRIOR PALADIN HUNTER ROGUE PRIEST DEATHKNIGHT SHAMAN MAGE WARLOCK DRUID MONK'.split()
for c in CLASES: poner(c, abrir('ClassIcon_' + c), .07)
poner('DEMONHUNTER', abrir('Achievement_Boss_Illidan'), .07)  # 5.4.8 no tiene cazador de demonios
SPECS = {'WARRIOR': 'arms Ability_Warrior_SavageBlow fury Ability_Warrior_InnerRage prot Ability_Warrior_DefensiveStance', 'PALADIN': 'holy Spell_Holy_HolyBolt prot Ability_Paladin_ShieldoftheTemplar ret Spell_Holy_AuraOfLight',
  'HUNTER': 'bm Ability_Hunter_BestialDiscipline mm Ability_Hunter_FocusedAim sv Ability_Hunter_Camouflage', 'ROGUE': 'assa Ability_Rogue_Eviscerate combat Ability_BackStab sub Ability_Stealth',
  'PRIEST': 'disc Spell_Holy_PowerWordShield holy Spell_Holy_GuardianSpirit shadow Spell_Shadow_ShadowWordPain', 'DEATHKNIGHT': 'blood Spell_Deathknight_BloodPresence frost Spell_Deathknight_FrostPresence unholy Spell_Deathknight_UnholyPresence',
  'SHAMAN': 'ele Spell_Nature_Lightning enh Spell_Shaman_ImprovedStormstrike resto Spell_Nature_MagicImmunity', 'MAGE': 'arcane Spell_Holy_MagicalSentry fire Spell_Fire_FireBolt02 frost Spell_Frost_FrostBolt02',
  'WARLOCK': 'affli Spell_Shadow_DeathCoil demo Spell_Shadow_Metamorphosis destro Spell_Shadow_RainOfFire', 'DRUID': 'balance Spell_Nature_StarFall feral Ability_Druid_CatForm guardian Ability_Racial_BearForm resto Spell_Nature_HealingTouch',
  'MONK': 'brew Spell_Monk_Brewmaster_Spec mw Spell_Monk_MistWeaver_Spec ww Spell_Monk_WindWalker_Spec', 'DEMONHUNTER': 'havoc Spell_Shadow_DemonForm veng Spell_Shadow_DemonicFortitude'}
for c, l in SPECS.items():
    l = l.split()
    for s, n in zip(l[::2], l[1::2]): poner(c + ':' + s, abrir(n), .07)
razas = abrir('UI-CharacterCreate-Races')
ORDEN = [('m', ['human', 'dwarf', 'gnome', 'nightelf', 'draenei', 'worgen', 'pandaren'], 0), ('m', ['tauren', 'scourge', 'troll', 'orc', 'bloodelf', 'goblin'], 1),
  ('f', ['human', 'dwarf', 'gnome', 'nightelf', 'draenei', 'worgen', 'pandaren'], 2), ('f', ['tauren', 'scourge', 'troll', 'orc', 'bloodelf', 'goblin'], 3)]
for sexo, l, fila in ORDEN:
    for i, r in enumerate(l): poner(r + '-' + sexo, razas.crop((i * 64, fila * 64, i * 64 + 64, fila * 64 + 64)), .09)
roles = abrir('UI-LFG-ICON-ROLES')
for r, (x, y) in {'tanque': (0, 67), 'sanador': (67, 0), 'dps': (67, 67)}.items(): poner(r, roles.crop((x, y, x + 67, y + 67)), .03)
hoja = Image.new('RGBA', (T * COLS, T * -(-len(fichas) // COLS)))
for i, im in enumerate(fichas): hoja.paste(im, (i % COLS * T, i // COLS * T))
hoja.save(os.path.join(RAIZ, 'img', 'unidades.webp'), quality=84, method=6)
open(os.path.join(RAIZ, 'js', 'nucleo', 'arteUnidades.js'), 'w', encoding='utf-8', newline='\n').write(
    '// WargamesLogs - casilla de cada clase, especialización, raza y función en img/unidades.webp. Generado con herramientas/generar-unidades.py; no editar a mano.\n'
    f'export const COLUMNAS_U = {COLS};\nexport const CASILLA_U = {json.dumps(casillas)};\n')
print(len(fichas), hoja.size, os.path.getsize(os.path.join(RAIZ, 'img', 'unidades.webp')) // 1024, 'KB')
