// (v94) Missions de poste des enfants, mission 1 « Défendre » : l'enfant la joue à son poste principal (1er poste préféré,
// sinon 1er poste) ; chaque étape est envoyée au premier passage. Le serveur garde la première valeur de chaque étape et
// recalcule si elle est réussie ; 15 XP par étape réussie (Place-toi, Caméra joueur, Le choix), 15 pour le geste, 15 pour
// l'objectif : 75 au plus, une seule fois ; « faite » à l'objectif. Poste non attribué refusé ; enfant sans poste ; l'arrière
// (2 choix) ; un parent, un éduc ou un autre enfant ne peut pas écrire ; les XP entrent dans le total (MC.logic) ;
// les éducs lisent tout par la fiche du groupe (group).
// Lancer : sh outils/fabriquer-serveur.sh && node tests/test_missions_poste.js
const fs = require('fs'), vm = require('vm'), assert = require('assert');
const ctx = { window: {}, console, Date, Math, JSON }; ctx.window = ctx; vm.createContext(ctx);
for (const f of ['config', 'content', 'core', 'logic']) vm.runInContext(fs.readFileSync(__dirname + '/../js/' + f + '.js', 'utf8'), ctx, { filename: f });
const L = ctx.MC.logic;
const { makeEnv } = require('./gas_mock.js');
const g = makeEnv(); g.installer();
const ac = g._logs.join('\n').match(/administrateur.*?: (\d{4})/)[1];
const adminId = g.call({ action: 'educsListe' }).educs[0].id;
let r = g.call({ action: 'adultLogin', role: 'e', educId: adminId, code: ac });
r = g.call({ action: 'setAdultPin', token: r.token, pin: '2468' }); const nico = r.token;
function enfant(prenom, fam) {
  let x = g.call({ action: 'addPlayer', token: nico, prenom, familleNom: fam });
  const id = x.joueur.id, fcode = x.familleCode;
  x = g.call({ action: 'login', joueurId: id, pin: x.code }); x = g.call({ action: 'setPin', token: x.token, pin: '2580' });
  return { id, tok: x.token, fcode };
}
const tom = enfant('Tom', 'Famille T'), lou = enfant('Lou', 'Famille L'), zoe = enfant('Zoé', 'Famille Z');
r = g.call({ action: 'adultLogin', role: 'f', joueurId: tom.id, code: tom.fcode }); r = g.call({ action: 'setAdultPin', token: r.token, pin: '9753' }); const famTom = r.token;
// Tom : centre ★ (préféré) et ailier ; Lou : arrière (pas de préféré) ; Zoé : pas de poste
r = g.call({ action: 'setTerrain', token: nico, lignes: [{ joueurId: tom.id, postesOk: ['ailier', 'centre'], postesPref: ['centre'] }, { joueurId: lou.id, postesOk: ['arriere', 'ailier'] }] });
assert.ok(r.ok !== false && !r.error, JSON.stringify(r));

const etape = (k, poste, etape, valeur, extra) => g.call(Object.assign({ action: 'etapeMissionPoste', token: k.tok, mission: 'm1', poste, etape, valeur }, extra || {}));
const dossier = (k) => g.call({ action: 'me', token: k.tok });

// le dossier donne le poste principal (court) et ses autres postes, rien d'autre de la fiche terrain
r = dossier(tom);
assert.deepStrictEqual(r.postesMission, { principal: 'ctr', autres: ['ail'] }, JSON.stringify(r.postesMission));
assert.deepStrictEqual(r.missionsPoste, []);
assert.deepStrictEqual(dossier(lou).postesMission, { principal: 'arr', autres: ['ail'] }, 'sans préféré : le 1er poste');
assert.deepStrictEqual(dossier(zoe).postesMission, { principal: null, autres: [] }, 'sans poste');

// enfant sans poste : refusé, avec un message pour lui
r = etape(zoe, 'ctr', 'place', 'ok');
assert.strictEqual(r.error, 'etape'); assert.ok(/Demande ton poste/.test(r.message), r.message);
// un poste qui n'est pas son principal : refusé (même un de ses autres postes)
r = etape(tom, 'ail', 'place', 'ok');
assert.strictEqual(r.error, 'etape'); assert.ok(/pas ton poste/.test(r.message), r.message);
// entrées vérifiées
const bad = (k, po, et, v, m) => { const x = etape(k, po, et, v); assert.strictEqual(x.error, 'etape', m + ' ' + JSON.stringify(x)); };
bad(tom, 'ctr', 'place', 'super', 'résultat inconnu');
bad(tom, 'ctr', 'saut', 'ok', 'étape inconnue');
bad(tom, 'ctr', 'geste', 'oui', 'geste : seulement true');
bad(tom, 'ctr', 'cj', { depart: 'pile', regard: 'genoux' }, 'regard inconnu');
bad(tom, 'ctr', 'cj', { choix: ['balle', 'inter'] }, 'les choix de l\'arrière ne valent pas pour un centre');
bad(tom, 'ctr', 'choix', { rep: 'e', res: 'ok' }, 'réponse hors a-d');
r = g.call({ action: 'etapeMissionPoste', token: tom.tok, mission: 'm9', poste: 'ctr', etape: 'place', valeur: 'ok' });
assert.strictEqual(r.error, 'etape', 'mission inconnue');
assert.deepStrictEqual(dossier(tom).missionsPoste, [], 'rien d\'écrit par les refus');

// un parent, un éduc : pas d'écriture (seul l'enfant joue sa mission)
r = g.call({ action: 'etapeMissionPoste', token: famTom, mission: 'm1', poste: 'ctr', etape: 'place', valeur: 'ok' });
assert.ok(r.error, 'parent refusé ' + JSON.stringify(r));
r = g.call({ action: 'etapeMissionPoste', token: nico, mission: 'm1', poste: 'ctr', etape: 'place', valeur: 'ok' });
assert.ok(r.error, 'éduc refusé ' + JSON.stringify(r));
// un autre enfant ne peut pas écrire pour Tom : le jeton dit qui joue, un joueurId envoyé ne sert à rien
r = g.call({ action: 'etapeMissionPoste', token: lou.tok, joueurId: tom.id, mission: 'm1', poste: 'ctr', etape: 'place', valeur: 'ok' });
assert.strictEqual(r.error, 'etape', 'le poste de Lou n\'est pas centre');
assert.deepStrictEqual(dossier(tom).missionsPoste, []);

// Tom joue : Place-toi « presque » (pas d'XP), la caméra joueur réussie (le ok de la page n'est pas lu)
r = etape(tom, 'ctr', 'place', 'near', { ok: true });
assert.ok(r.joueur && r.missionsPoste, 'renvoie le dossier');
let m = r.missionsPoste[0];
assert.strictEqual(m.mission, 'm1'); assert.strictEqual(m.poste, 'ctr'); assert.strictEqual(m.xp, 0); assert.strictEqual(m.faite, false);
assert.strictEqual(m.etapes.place.valeur, 'near'); assert.strictEqual(m.etapes.place.ok, false, 'ok recalculé par le serveur');
// la première valeur reste : la rejouer « ok » ne change rien
r = etape(tom, 'ctr', 'place', 'ok');
m = r.missionsPoste[0]; assert.strictEqual(m.etapes.place.valeur, 'near'); assert.strictEqual(m.xp, 0);
r = etape(tom, 'ctr', 'cj', { depart: 'pile', regard: 'hanches' });
m = r.missionsPoste[0]; assert.strictEqual(m.etapes.cj.ok, true); assert.strictEqual(m.xp, 15);
r = etape(tom, 'ctr', 'cj', { depart: 'tard', regard: 'ballon' });
assert.strictEqual(r.missionsPoste[0].etapes.cj.ok, true, 'rejouée : la 1re valeur reste'); assert.strictEqual(r.missionsPoste[0].xp, 15);
r = etape(tom, 'ctr', 'choix', { rep: 'b', res: 'ok' });
assert.strictEqual(r.missionsPoste[0].xp, 30);
r = etape(tom, 'ctr', 'geste', true);
assert.strictEqual(r.missionsPoste[0].xp, 45); assert.strictEqual(r.missionsPoste[0].faite, false);
r = etape(tom, 'ctr', 'objectif', true);
m = r.missionsPoste[0]; assert.strictEqual(m.xp, 60, '4 étapes réussies sur 5'); assert.strictEqual(m.faite, true, 'faite à l\'objectif');
r = etape(tom, 'ctr', 'objectif', true); r = etape(tom, 'ctr', 'geste', true);
assert.strictEqual(r.missionsPoste.length, 1, 'une seule ligne'); assert.strictEqual(r.missionsPoste[0].xp, 60, 'XP une seule fois');
assert.strictEqual(g._sheets.missionsPoste.getLastRow() - 1, 1, 'une ligne dans l\'onglet missionsPoste (en-tête + 1)');

// les XP entrent dans le total
const avec = dossier(tom), sans = Object.assign({}, avec, { missionsPoste: [] });
assert.strictEqual(L.compute(avec).xp - L.compute(sans).xp, 60, 'les 60 XP de la mission dans le total');
assert.strictEqual(L.compute(Object.assign({}, avec, { missionsPoste: [{ xp: 500 }] })).xp - L.compute(sans).xp, 75, 'plafond de 75 aussi côté site');

// l'arrière : deux choix ; réussi = « le ballon, côté intérieur »
r = etape(lou, 'arr', 'cj', { depart: 'pile', regard: 'hanches' }); assert.strictEqual(r.error, 'etape', 'l\'arrière n\'a pas de départ ni de regard');
bad(lou, 'arr', 'cj', { choix: ['balle'] }, 'deux choix');
bad(lou, 'arr', 'cj', { choix: ['balle', 'milieu'] }, 'choix inconnu');
r = etape(lou, 'arr', 'cj', { choix: ['balle', 'exter'] });
assert.strictEqual(r.missionsPoste[0].etapes.cj.ok, false); assert.deepStrictEqual(r.missionsPoste[0].etapes.cj.valeur, { choix: ['balle', 'exter'] });
r = etape(lou, 'arr', 'cj', { choix: ['balle', 'inter'] });
assert.strictEqual(r.missionsPoste[0].etapes.cj.ok, false, 'la 1re réponse reste');
r = etape(lou, 'arr', 'place', 'ok'); r = etape(lou, 'arr', 'choix', { rep: 'a', res: 'ok' }); r = etape(lou, 'arr', 'geste', true); r = etape(lou, 'arr', 'objectif', true);
assert.strictEqual(r.missionsPoste[0].xp, 60); assert.strictEqual(r.missionsPoste[0].faite, true);
// arrière : « pas de choix à temps » accepté, mais pas réussi
assert.strictEqual(JSON.stringify(ctx.Core._etapeMP('cj', { choix: ['', ''] }, 'arr')), JSON.stringify({ valeur: { choix: ['', ''] }, ok: false }));
assert.deepStrictEqual(ctx.Core._etapeMP('cj', { choix: ['balle', 'inter'] }, 'arr').ok, true);
// les 5 étapes réussies : 75, jamais plus
assert.strictEqual(ctx.Core._xpMP({ place: { ok: true }, cj: { ok: true }, choix: { ok: true }, geste: { ok: true }, objectif: { ok: true }, autre: { ok: true } }), 75);

// l'enfant ne voit que sa ligne
assert.strictEqual(dossier(lou).missionsPoste.length, 1); assert.strictEqual(dossier(lou).missionsPoste[0].poste, 'arr');
assert.strictEqual(dossier(zoe).missionsPoste.length, 0);

// les éducs suivent par la fiche du groupe ; pas d'action à part
assert.ok(g.call({ action: 'missionsPoste', token: nico }).error, 'pas d\'action missionsPoste');
// la fiche du groupe porte aussi les missions de poste (mêmes XP que chez l'enfant)
r = g.call({ action: 'group', token: nico });
const ft = r.joueurs.find(j => j.joueur.id === tom.id);
assert.strictEqual(ft.missionsPoste.length, 1); assert.strictEqual(ft.missionsPoste[0].xp, 60);
assert.ok(r.joueurs.find(j => j.joueur.id === zoe.id).missionsPoste.length === 0);
// le poste principal calculé sur le site (MC.mpostes.principalDe) est celui du serveur, pour chaque fiche
vm.runInContext(fs.readFileSync(__dirname + '/../js/mpostes.js', 'utf8'), ctx, { filename: 'mpostes' });
r.joueurs.forEach(j => assert.strictEqual(ctx.MC.mpostes.principalDe(j.terrain), dossier({ tok: { [tom.id]: tom.tok, [lou.id]: lou.tok, [zoe.id]: zoe.tok }[j.joueur.id] }).postesMission.principal, j.joueur.prenom));

// un poste changé par les éducs après le début de la mission : elle reste au poste où elle a commencé (une ligne par enfant et
// par mission : 75 XP au plus, une seule fois) ; le nouveau poste principal sert à la mission suivante
g.call({ action: 'setTerrain', token: nico, lignes: [{ joueurId: tom.id, postesOk: ['ailier', 'centre'], postesPref: ['ailier'] }] });
r = dossier(tom); assert.strictEqual(r.postesMission.principal, 'ail'); assert.strictEqual(r.missionsPoste.length, 1);
r = etape(tom, 'ail', 'place', 'ok'); assert.strictEqual(r.error, 'etape', 'pas une 2e mission 1 au nouveau poste');
assert.strictEqual(dossier(tom).missionsPoste.length, 1);
// commencée sans être finie, puis le poste change : on la finit au poste du début
g.call({ action: 'setTerrain', token: nico, lignes: [{ joueurId: lou.id, postesOk: ['pilier'], postesPref: ['pilier'] }] });
r = etape(lou, 'arr', 'geste', true); assert.ok(!r.error, 'la mission de Lou reste à l\'arrière');
// un serveur qui ne connaît pas l'action (d'avant la v94) répond un autre code : l'appli garde l'étape
assert.notStrictEqual(g.call({ action: 'actionQuiNExistePas', token: tom.tok }).error, 'etape');
console.log('test_missions_poste : OK');
