"""Genera web/img/jefes.webp, web/img/bandas/*.webp y web/js/nucleo/arteJefes.js con el arte del cliente 3.3.5.
Uso: python herramientas/generar-jefes.py <carpeta del cliente 3.3.5> <carpeta con mpq.py>     Solo lee el cliente."""
import io, json, os, sys
cliente, herr = sys.argv[1], sys.argv[2]
sys.path.insert(0, herr)
from PIL import Image
from mpq import MPQ
RAIZ = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'web')
D = os.path.join(cliente, 'Data')
loc = next(x for x in os.listdir(D) if x.lower() in ('eses', 'esmx', 'enus', 'engb'))
NOMBRES = ['patch-3', 'patch-2', 'patch', 'lichking', 'expansion', 'common-2', 'common'] + [f'{loc}/{x}' for x in (f'patch-{loc}-3', f'patch-{loc}-2', f'patch-{loc}', f'lichking-locale-{loc}', f'expansion-locale-{loc}', f'locale-{loc}', f'base-{loc}')]
ARCS = [MPQ(os.path.join(D, x + '.MPQ')) for x in NOMBRES if os.path.exists(os.path.join(D, x + '.MPQ'))]
print(len(ARCS), 'archivos del juego')
def leer(n):
    for a in ARCS:
        d = a.read(n)
        if d: return d
def imagen(n):
    d = leer(n)
    return Image.open(io.BytesIO(d)).convert('RGB') if d else None
AB, AD = 'achievement_boss_', 'achievement_dungeon_'
# jefe -> iconos posibles, el primero que exista
JEFES = {
 'icc-marrowgar': [AB+'lordmarrowgar'], 'icc-deathwhisper': [AB+'ladydeathwhisper'], 'icc-gunship': [AD+'hordeairship', AD+'allianceairship', 'inv_misc_enggizmos_rocketchicken'], 'icc-saurfang': [AB+'saurfang'], 'icc-festergut': [AB+'festergutrotface'],
 'icc-rotface': ['spell_shadow_plaguecloud'], 'icc-putricide': [AB+'profputricide'], 'icc-council': [AB+'princetaldaram'], 'icc-lanathel': [AB+'lanathel'],
 'icc-valithria': [AB+'shadeoferanikus'], 'icc-sindragosa': [AB+'sindragosa'], 'icc-lichking': [AB+'lichking'],
 'rs-baltharus': ['inv_misc_rubysanctum1'], 'rs-saviana': ['inv_misc_rubysanctum2'], 'rs-zarithrian': ['inv_misc_rubysanctum3'], 'rs-halion': ['inv_misc_rubysanctum4'],
 'toc-beasts': [AB+'northrendbeasts', 'ability_mount_blackdirewolf', 'inv_misc_monsterhorn_08'], 'toc-jaraxxus': [AB+'jaraxxus', 'spell_shadow_summonfelguard'], 'toc-champions': [AB+'factionchampions', 'achievement_arena_5v5_7', 'achievement_arena_3v3_7'], 'toc-twins': [AB+'twinvalkyr', AB+'svalasorrowgrave'], 'toc-anubarak': [AB+'anubarak'],
 'ony-onyxia': [AB+'onyxia'], 'os-sartharion': [AD+'coablackdragonflight_25man'], 'eoe-malygos': [AD+'nexusraid_25man'],
 'voa-archavon': ['spell_nature_earthshock'], 'voa-emalon': ['spell_nature_chainlightning'], 'voa-koralon': ['spell_fire_immolation'], 'voa-toravon': ['spell_frost_frostnova'],
 'uld-leviathan': [AB+'theflameleviathan_01'], 'uld-ignis': [AB+'ignis_01'], 'uld-razorscale': [AB+'razorscale'], 'uld-xt002': [AB+'xt002deconstructor_01'], 'uld-assembly': [AB+'theironcouncil_01'],
 'uld-kologarn': [AB+'kologarn_01'], 'uld-auriaya': [AB+'auriaya_01'], 'uld-hodir': [AB+'hodir_01'], 'uld-thorim': [AB+'thorim'], 'uld-freya': [AB+'freya_01'], 'uld-mimiron': [AB+'mimiron_01'],
 'uld-vezax': [AB+'generalvezax_01'], 'uld-yogg': [AB+'yoggsaron_01'], 'uld-algalon': [AB+'algalon_01'],
 'naxx-kelthuzad': [AB+'kelthuzad_01'], 'naxx-maexxna': [AB+'maexxna'], 'naxx-sapphiron': ['inv_misc_head_dragon_blue'], 'naxx-horsemen': ['spell_deathknight_classicon'], 'naxx-patchwerk': ['ability_warrior_cleave'],
 'naxx-loatheb': ['spell_nature_abolishmagic'], 'naxx-thaddius': ['spell_chargepositive'], 'naxx-grobbulus': ['inv_misc_slime_01'],
 'kara-prince': [AB+'princemalchezaar_02'], 'gruul-gruul': [AB+'gruulthedragonkiller'], 'mag-mag': [AB+'magtheridon'], 'ssc-vashj': [AB+'ladyvashj'], 'tk-kaelthas': [AB+"kael'thassunstrider_01"],
 'hyjal-archimonde': [AB+'archimonde '.strip(), AB+'archimonde-'], 'bt-illidan': [AB+'illidan'], 'za-zuljin': [AB+'zuljin'], 'swp-kiljaeden': [AB+'kiljaedan'],
}
BANDAS = {'icc': 'icecrowncitadel', 'rs': 'rubysanctum', 'toc': 'argentraid', 'uld': 'ulduarraid', 'naxx': 'naxxramas', 'os': 'chamberblack', 'eoe': 'malygos', 'voa': 'wintergrasp', 'ony': 'raid',
 'kara': 'karazhan', 'gruul': 'gruulslair', 'mag': 'hellfirecitadelraid', 'ssc': 'coilfang', 'tk': 'tempestkeep', 'hyjal': 'cavernstime', 'bt': 'blacktemple', 'za': 'zulaman', 'swp': 'sunwell'}
T, COLS, hojas, orden = 64, 10, [], []
for clave, nombres in JEFES.items():
    im = next((i for i in (imagen('Interface\\Icons\\' + n + '.blp') for n in nombres) if i), None)
    if not im: print('sin icono:', clave); continue
    q = round(im.width * .07)
    hojas.append(im.crop((q, q, im.width - q, im.height - q)).resize((T, T), Image.LANCZOS)); orden.append(clave)
hoja = Image.new('RGB', (T * COLS, T * -(-len(hojas) // COLS)))
for i, im in enumerate(hojas): hoja.paste(im, (i % COLS * T, i // COLS * T))
hoja.save(os.path.join(RAIZ, 'img', 'jefes.webp'), quality=82, method=6)
os.makedirs(os.path.join(RAIZ, 'img', 'bandas'), exist_ok=True)
hechas = []
for b, n in BANDAS.items():
    im = imagen(f'Interface\\Glues\\LoadingScreens\\LoadScreen{n}.blp')
    if not im: print('sin pantalla:', b); continue
    im = im.resize((1280, 960), Image.LANCZOS) # el juego la estira a 4:3
    im.crop((50, 305, 1230, 850)).save(os.path.join(RAIZ, 'img', 'bandas', b + '.webp'), quality=74, method=6); hechas.append(b)
open(os.path.join(RAIZ, 'js', 'nucleo', 'arteJefes.js'), 'w', encoding='utf-8', newline='\n').write(
f"""// WargamesLogs - dibujo de cada jefe en img/jefes.webp y de cada banda en img/bandas. Generado con herramientas/generar-jefes.py; no editar a mano.
export const COLUMNAS_JEFES = {COLS};
export const CASILLA_JEFE = {json.dumps({c: i for i, c in enumerate(orden)})};
export const CON_FONDO = new Set({json.dumps(hechas)});
""")
print(len(orden), 'jefes,', len(hechas), 'bandas')
