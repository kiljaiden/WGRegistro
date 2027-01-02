// Saca del cliente 5.4.8 los iconos de clase, especialización, raza y función, y los deja en una carpeta para generar-unidades.py.
// Uso: node herramientas/generar-unidades.cjs <carpeta Data del cliente 5.4.8> <carpeta con mpq.js> <carpeta de salida>     Solo lee el cliente.
const fs = require('fs'), path = require('path');
const [D, H, S] = process.argv.slice(2), { MPQ } = require(path.join(path.resolve(H), 'mpq.js'));
const CLASES = ['warrior', 'paladin', 'hunter', 'rogue', 'priest', 'deathknight', 'shaman', 'mage', 'warlock', 'druid', 'monk'].map(c => 'ClassIcon_' + c);
const SPECS = ['Ability_Warrior_SavageBlow', 'Ability_Warrior_InnerRage', 'Ability_Warrior_DefensiveStance', 'Spell_Holy_HolyBolt', 'Ability_Paladin_ShieldoftheTemplar', 'Spell_Holy_AuraOfLight',
  'Ability_Hunter_BestialDiscipline', 'Ability_Hunter_FocusedAim', 'Ability_Hunter_Camouflage', 'Ability_Rogue_Eviscerate', 'Ability_BackStab', 'Ability_Stealth',
  'Spell_Holy_PowerWordShield', 'Spell_Holy_GuardianSpirit', 'Spell_Shadow_ShadowWordPain', 'Spell_Deathknight_BloodPresence', 'Spell_Deathknight_FrostPresence', 'Spell_Deathknight_UnholyPresence',
  'Spell_Nature_Lightning', 'Spell_Shaman_ImprovedStormstrike', 'Spell_Nature_MagicImmunity', 'Spell_Holy_MagicalSentry', 'Spell_Fire_FireBolt02', 'Spell_Frost_FrostBolt02',
  'Spell_Shadow_DeathCoil', 'Spell_Shadow_Metamorphosis', 'Spell_Shadow_RainOfFire', 'Spell_Nature_StarFall', 'Ability_Druid_CatForm', 'Ability_Racial_BearForm', 'Spell_Nature_HealingTouch',
  'Spell_Monk_Brewmaster_Spec', 'Spell_Monk_MistWeaver_Spec', 'Spell_Monk_WindWalker_Spec', 'Achievement_Boss_Illidan', 'Spell_Shadow_DemonForm', 'Spell_Shadow_DemonicFortitude'];
const faltan = new Set([...CLASES, ...SPECS].map(x => 'Interface\\Icons\\' + x + '.blp').concat('Interface\\Glues\\CharacterCreate\\UI-CharacterCreate-Races.blp', 'Interface\\LFGFrame\\UI-LFG-ICON-ROLES.blp'));
for (const a of ['interface.MPQ', 'misc.MPQ', 'expansion4.MPQ']) {
  let m; try { m = new MPQ(path.join(D, a)); } catch (e) { console.log(a, e.message); continue; }
  for (const n of [...faltan]) { if (m.findBlock(n) < 0) continue; const b = m.extract(n); if (b) { fs.writeFileSync(path.join(S, path.win32.basename(n).toLowerCase()), b); faltan.delete(n); } }
}
console.log('faltan:', [...faltan]);
