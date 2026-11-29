// (v92, v94) Missions de poste : la partie sans écran (js/mpostes.js) — l'adresse de la page, pour l'enfant (v94) la mission du moment, son état et la file des étapes ;
// la lecture des messages de la page (postMessage), mes avis, et les avis rangés par poste puis par situation.
// Lancer : node tests/test_mpostes.js
const fs = require('fs'), vm = require('vm'), assert = require('assert');
const ctx = { window: {}, console, Date, Math, JSON }; ctx.window = ctx; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(__dirname + '/../js/mpostes.js', 'utf8'), ctx, { filename: 'mpostes' });
const MP = ctx.MC.mpostes, J = x => JSON.parse(JSON.stringify(x));

// les 8 postes, dans l'ordre du terrain, les mêmes que la page
assert.deepStrictEqual(J(MP.IDS), ['pil', 'tal', 'l3', 'm9', 'o10', 'ctr', 'ail', 'arr']);
const page = fs.readFileSync(__dirname + '/../missions-postes/index.html', 'utf8');
assert.ok(page.indexOf("var ORDER=['pil','tal','l3','m9','o10','ctr','ail','arr'];") >= 0, 'même ordre que la page');
MP.POSTES.forEach(p => assert.ok(page.indexOf("POSTS." + p.id + "={ name:'" + p.nom.replace("'", '’') + "'") >= 0 && page.indexOf("col:'" + p.col + "'") >= 0, 'nom et couleur de ' + p.id));
// aucun prénom d'enfant dans la page (dépôt public) : celui de l'appli, sinon « Champion »
assert.ok(/var PRENOM = nomOk\(QS\.prenom\)\|\|'Champion';/.test(page), 'le prénom vient de l\'appli, sinon « Champion »');
assert.ok(/var PRENOM = nomOk\(QS\.prenom\)\|\|'Champion';/.test(page));

// l'adresse : le mode éduc, la version, une situation précise si on veut (vérifiée)
assert.strictEqual(MP.adresse('92'), 'missions-postes/index.html?educ=1&v=92');
assert.strictEqual(MP.adresse('92', { p: 'ail', s: '2' }), 'missions-postes/index.html?educ=1&v=92&p=ail&s=2');
assert.strictEqual(MP.adresse('92', { p: 'l3', s: '4', alt: '1' }), 'missions-postes/index.html?educ=1&v=92&p=l3&s=4&alt=1');
assert.strictEqual(MP.adresse('92', { p: 'l3', s: '3', alt: '1' }), 'missions-postes/index.html?educ=1&v=92&p=l3&s=3', 'variante : situation 4 seulement');
assert.strictEqual(MP.adresse('92', { p: 'arr', s: '0' }), 'missions-postes/index.html?educ=1&v=92&p=arr&s=0', 'la fin');
assert.strictEqual(MP.adresse('92', { p: 'xx', s: '2' }), 'missions-postes/index.html?educ=1&v=92', 'poste inconnu : le choix du poste');
assert.strictEqual(MP.adresse('92', { p: 'pil', s: '9' }), 'missions-postes/index.html?educ=1&v=92&p=pil', 'situation inconnue : l\'accroche');
assert.strictEqual(MP.adresse('92', { p: 'pil', s: '1&educ=0' }), 'missions-postes/index.html?educ=1&v=92&p=pil');

// les messages de la page : seulement ceux qu'on connaît, vérifiés
assert.deepStrictEqual(J(MP.lireMessage({ mp: 'pret' })), { mp: 'pret' });
assert.deepStrictEqual(J(MP.lireMessage({ mp: 'fermer', x: 1 })), { mp: 'fermer' });
[null, 'avis', 3, {}, { mp: 'inconnu' }, { mp: 'avis', poste: 'pilier', situation: 1 }, { mp: 'avis', poste: 'pil', situation: 5 }, { mp: 'avis', poste: 'pil', situation: '2' }, { mp: 'avis', poste: 'pil', situation: 1.5 }, { mp: 'avis', poste: 'pil', situation: -1 }]
  .forEach(d => assert.strictEqual(MP.lireMessage(d), null, JSON.stringify(d)));
let m = MP.lireMessage({ mp: 'avis', poste: 'l3', situation: 4, variante: true, titre: '3e ligne · situation 4 (variante)', sous: 'Attaque · un copain est plaqué', autre: '<b>' });
assert.deepStrictEqual(J(m), { mp: 'avis', poste: 'l3', situation: 4, variante: true, titre: '3e ligne · situation 4 (variante)', sous: 'Attaque · un copain est plaqué' });
m = MP.lireMessage({ mp: 'avis', poste: 'l3', situation: 2, variante: true });
assert.strictEqual(m.variante, false, 'variante : situation 4 seulement');
assert.strictEqual(m.titre, '3e ligne · Caméra joueur', 'un titre par défaut');
m = MP.lireMessage({ mp: 'avis', poste: 'arr', situation: 0, titre: 'x'.repeat(300) });
assert.strictEqual(m.titre.length, 80, 'titre coupé');
assert.strictEqual(MP.lireMessage({ mp: 'avis', poste: 'arr', situation: 0 }).titre, 'Arrière · La fin et l’objectif');
assert.strictEqual(MP.lireMessage({ mp: 'avis', poste: 'pil', situation: 4, variante: 'oui' }).variante, false);

// mes avis, mon avis sur un écran
const R = [
  { id: 'a', poste: 'ail', situation: 2, variante: false, avis: 'revoir', texte: 'L\'ailier reste de son côté ?', parNom: 'Cyril', moi: false, maj: '2026-11-20T20:00:00Z' },
  { id: 'b', poste: 'pil', situation: 1, variante: false, avis: 'juste', texte: '', parNom: 'Nico', moi: true, maj: '2026-11-20T19:00:00Z' },
  { id: 'c', poste: 'pil', situation: 0, variante: false, avis: 'juste', texte: 'Top', parNom: 'Nico', moi: true, maj: '2026-11-20T21:00:00Z' },
  { id: 'd', poste: 'pil', situation: 4, variante: true, avis: 'revoir', texte: 'Variante trop rapide', parNom: 'Cyril', moi: false, maj: '2026-11-20T18:00:00Z' },
  { id: 'e', poste: 'pil', situation: 4, variante: false, avis: 'juste', texte: '', parNom: 'Nico', moi: true, maj: '2026-11-20T18:30:00Z' },
  { id: 'f', poste: 'pil', situation: 1, variante: false, avis: 'revoir', texte: 'Le talonneur est mal placé', parNom: 'Cyril', moi: false, maj: '2026-11-20T21:30:00Z' },
  { id: 'g', poste: 'xx', situation: 1, avis: 'juste', moi: false },
  { id: 'h', poste: 'pil', situation: 7, avis: 'juste', moi: false }
];
assert.deepStrictEqual(J(MP.mesAvis(R)), [
  { poste: 'pil', situation: 1, variante: false, avis: 'juste' }, { poste: 'pil', situation: 0, variante: false, avis: 'juste' }, { poste: 'pil', situation: 4, variante: false, avis: 'juste' }]);
assert.strictEqual(MP.monAvis(R, { poste: 'pil', situation: 4, variante: false }).id, 'e');
assert.strictEqual(MP.monAvis(R, { poste: 'pil', situation: 4, variante: true }), null, 'la variante de Cyril n\'est pas mon avis');
assert.strictEqual(MP.monAvis(R, { poste: 'ail', situation: 2 }), null);

// rangés par poste (ordre du terrain), puis par situation (1… 4, 4 variante, la fin), le plus récent d'abord
const G = MP.grouper(R);
assert.deepStrictEqual(J(G.map(g => g.poste.id)), ['pil', 'ail'], 'ordre du terrain, postes inconnus écartés');
assert.deepStrictEqual(J(G[0].sits.map(s => [s.situation, s.variante])), [[1, false], [4, false], [4, true], [0, false]]);
assert.deepStrictEqual(J(G[0].sits[0].retours.map(x => x.id)), ['f', 'b'], 'le plus récent d\'abord');
assert.strictEqual(G[0].n, 5); assert.strictEqual(G[0].juste, 3); assert.strictEqual(G[0].revoir, 2);
assert.strictEqual(MP.sitNom(4, true), 'Le geste · variante'); assert.strictEqual(MP.sitNom(0), 'La fin et l’objectif'); assert.strictEqual(MP.sitNom(2, false), 'Caméra joueur'); assert.strictEqual(MP.sitNom(1), 'Place-toi');
assert.deepStrictEqual(J(MP.compte(R.slice(0, 6))), { n: 6, revoir: 3 });
assert.deepStrictEqual(J(MP.grouper(null)), []);

// ---------- (v94) la mission de la semaine, côté enfant ----------
const E = (o) => Object.assign({ mp: 'etape', mission: 'm1', poste: 'ctr' }, o);
assert.deepStrictEqual(J(MP.lireEtape(E({ etape: 'place', valeur: 'near', ok: false }))), { mp: 'etape', mission: 'm1', poste: 'ctr', etape: 'place', valeur: 'near', ok: false });
assert.deepStrictEqual(J(MP.lireEtape(E({ etape: 'cj', valeur: { depart: 'pile', regard: 'hanches', x: '<b>' }, ok: true })).valeur), { depart: 'pile', regard: 'hanches' }, 'recopiée champ par champ');
assert.deepStrictEqual(J(MP.lireEtape(E({ poste: 'arr', etape: 'cj', valeur: { choix: ['balle', 'inter'] }, ok: true })).valeur), { choix: ['balle', 'inter'] });
assert.strictEqual(MP.lireEtape(E({ poste: 'arr', etape: 'cj', valeur: { depart: 'pile', regard: '' } })), null, 'l\'arrière a ses deux choix');
assert.strictEqual(MP.lireEtape(E({ etape: 'cj', valeur: { choix: ['balle', 'inter'] } })), null);
assert.strictEqual(MP.lireEtape(E({ etape: 'geste', valeur: 'oui' })), null);
assert.strictEqual(MP.lireEtape(E({ etape: 'saut', valeur: true })), null);
assert.strictEqual(MP.lireEtape(E({ mission: 'm2', etape: 'geste', valeur: true })), null);
assert.strictEqual(MP.lireEtape(E({ poste: 'gardien', etape: 'geste', valeur: true })), null);
assert.strictEqual(MP.lireEtape(E({ etape: 'choix', valeur: { rep: 'z', res: 'ok' } })), null);
assert.strictEqual(MP.lireEtape(E({ etape: 'objectif', valeur: true, ok: 'oui' })).ok, false, 'ok : seulement true');
assert.strictEqual(MP.lireMessage(E({ etape: 'geste', valeur: true, ok: true })).etape, 'geste', 'lireMessage passe les étapes');

// l'heure de Paris (hiver : UTC+1, été : UTC+2)
assert.strictEqual(MP.heureParis(Date.UTC(2026, 11, 5, 11, 0)), '2026-12-05T12:00');
assert.strictEqual(MP.heureParis(Date.UTC(2026, 11, 4, 23, 30)), '2026-12-05T00:30', 'minuit passé à Paris');
assert.strictEqual(MP.heureParis(Date.UTC(2026, 6, 1, 10, 0)), '2026-07-01T12:00');
// la mission du moment : rien avant l'ouverture, la dernière ouverte ensuite
const LISTE = [{ id: 'm1', ouverture: '2026-12-05T12:00' }, { id: 'm2', ouverture: '2026-12-12T12:00' }];
assert.strictEqual(MP.missionDuMoment(LISTE, '2026-12-05T11:59'), null);
assert.strictEqual(MP.missionDuMoment(LISTE, '2026-12-05T12:00').id, 'm1');
assert.strictEqual(MP.missionDuMoment(LISTE, '2026-12-20T08:00').id, 'm1', 'une mission inconnue de cette version est ignorée');
assert.strictEqual(MP.missionDuMoment(null, '2027-01-01T00:00'), null);

// l'état de l'enfant : son poste principal, ses étapes (serveur, puis la file de l'appareil)
const M1 = { id: 'm1' };
let st = MP.etatEnfant({ postesMission: { principal: null, autres: [] } }, M1, []);
assert.strictEqual(st.poste, null); assert.strictEqual(st.commencee, false);
st = MP.etatEnfant({ postesMission: { principal: 'ctr', autres: [] }, missionsPoste: [] }, M1, []);
assert.deepStrictEqual(J(st), { mission: { id: 'm1' }, poste: 'ctr', etapes: {}, faite: false, commencee: false, xp: 0 });
const me = { postesMission: { principal: 'ctr', autres: ['ail'] }, missionsPoste: [
  { mission: 'm1', poste: 'ctr', etapes: { place: { valeur: 'near', ok: false }, cj: { ok: true } }, xp: 15, faite: false }] };
st = MP.etatEnfant(me, M1, [{ mission: 'm1', poste: 'ctr', etape: 'choix', ok: true }, { mission: 'm1', poste: 'ctr', etape: 'place', ok: true }, { mission: 'm1', poste: 'ail', etape: 'geste', ok: true }]);
assert.deepStrictEqual(J(st.etapes), { place: false, cj: true, choix: true }, 'le serveur d\'abord, puis la file ; un autre poste ne compte pas');
assert.strictEqual(st.commencee, true); assert.strictEqual(st.faite, false); assert.strictEqual(st.xp, 15);
// une mission commencée reste à son poste, même si le poste principal a changé depuis (comme le serveur)
st = MP.etatEnfant({ postesMission: { principal: 'ail' }, missionsPoste: [{ mission: 'm1', poste: 'pil', etapes: { place: { ok: true } }, xp: 15 }] }, M1, []);
assert.strictEqual(st.poste, 'pil'); assert.strictEqual(st.commencee, true);
st = MP.etatEnfant({ postesMission: { principal: null } , missionsPoste: [] }, M1, [{ mission: 'm1', poste: 'tal', etape: 'place', ok: true }]);
assert.strictEqual(st.poste, 'tal', 'commencée hors ligne : le poste de la file');
st = MP.etatEnfant(me, M1, [{ mission: 'm1', poste: 'ctr', etape: 'objectif', ok: true }]);
assert.strictEqual(st.faite, true, 'faite dès que l\'objectif est dans la file');
st = MP.etatEnfant(me, null, []); assert.strictEqual(st.mission, null, 'pas de mission ouverte'); assert.strictEqual(st.commencee, false);
assert.strictEqual(MP.etatEnfant({ postesMission: { principal: 'gardien' } }, M1, []).poste, null);
// la file : la première valeur d'une étape reste
let f = MP.ajouterFile([], { mission: 'm1', poste: 'ctr', etape: 'place', valeur: 'near', ok: false });
f = MP.ajouterFile(f, { mission: 'm1', poste: 'ctr', etape: 'place', valeur: 'ok', ok: true });
f = MP.ajouterFile(f, { mission: 'm1', poste: 'ctr', etape: 'cj', valeur: { depart: 'pile', regard: '' }, ok: true });
assert.strictEqual(f.length, 2); assert.strictEqual(f[0].valeur, 'near');
assert.strictEqual(MP.adresseEnfant(94), 'missions-postes/index.html?enfant=1&v=94');

// ---------- (v94) le suivi des éducs ----------
assert.strictEqual(MP.principalDe({ postesOk: ['ailier', 'centre'], postesPref: ['centre'] }), 'ctr', 'le 1er préféré');
assert.strictEqual(MP.principalDe({ postesOk: ['arriere', 'ailier'], postesPref: null }), 'arr', 'sinon le 1er poste');
assert.strictEqual(MP.principalDe({ postesOk: ['gardien', 'pilier'], postesPref: [] }), 'pil', 'un poste inconnu de la mission est sauté, comme au serveur');
assert.strictEqual(MP.principalDe({ postesOk: ['pilier'], postesPref: ['gardien', 'talonneur'] }), 'tal');
assert.strictEqual(MP.principalDe(null), null); assert.strictEqual(MP.principalDe({ postesOk: [] }), null);
const et = (o) => { const r = {}; Object.keys(o).forEach(k => { r[k] = { valeur: o[k][0], ok: o[k][1] }; }); return r; };
const JJ = [
  { id: 'a', prenom: 'Zoé', terrain: { postesOk: ['centre'] }, missionsPoste: [{ mission: 'm1', poste: 'ctr', faite: true, etapes: et({ place: ['ok', true], cj: [{}, false], objectif: [true, true] }) }] },
  { id: 'b', prenom: 'Adam', terrain: { postesOk: ['centre'] }, missionsPoste: [{ mission: 'm1', poste: 'ctr', faite: false, etapes: et({ place: ['no', false], cj: [{}, false] }) }] },
  { id: 'c', prenom: 'Léo', terrain: { postesOk: ['centre'] }, missionsPoste: [{ mission: 'm1', poste: 'ail', faite: true, etapes: et({ objectif: [true, true] }) }] },
  { id: 'd', prenom: 'Inès', terrain: { postesOk: ['arriere'] }, missionsPoste: [{ mission: 'm1', poste: 'arr', faite: false, etapes: et({ cj: [{ choix: ['balle', 'exter'] }, false] }) }] },
  { id: 'e', prenom: 'Noé', terrain: { postesOk: ['arriere'] }, missionsPoste: [{ mission: 'm1', poste: 'arr', faite: false, etapes: et({ cj: [{ choix: ['balle', 'inter'] }, true] }) }] },
  { id: 'f', prenom: 'Lou', terrain: { postesOk: [] }, missionsPoste: [] },
  { id: 'g', prenom: 'Anna', terrain: null }
];
const S = J(MP.suivi(JJ, 'm1'));
assert.deepStrictEqual(S.postes.map(p => p.poste.id), ['ctr', 'ail', 'arr'], 'ordre du terrain');
const ctr = S.postes[0];
assert.deepStrictEqual(ctr.faites.map(x => x.prenom), ['Zoé']);
assert.deepStrictEqual(ctr.commencees.map(x => [x.prenom, x.n]), [['Adam', 2]]);
assert.deepStrictEqual(ctr.pas.map(x => x.prenom), []);
assert.deepStrictEqual(S.postes[1].faites.map(x => x.prenom), ['Léo'], 'faite à un autre poste : comptée au poste où elle a été faite');
assert.deepStrictEqual(ctr.rate, { etape: 'cj', nom: 'Caméra joueur', n: 2 });
assert.strictEqual(ctr.choixArr, null);
assert.deepStrictEqual(S.postes[2].choixArr, [[{ choix: 'balle', nom: 'Sous le ballon', n: 2 }], [{ choix: 'exter', nom: 'Côté extérieur', n: 1 }, { choix: 'inter', nom: 'Côté intérieur', n: 1 }]]);
assert.deepStrictEqual(S.sansPoste.map(x => x.prenom), ['Anna', 'Lou'], 'sans poste, par prénom');
assert.deepStrictEqual(S.total, { n: 5, faites: 2, commencees: 3 });
assert.deepStrictEqual(J(MP.suivi([], 'm1')), { postes: [], sansPoste: [], total: { n: 0, faites: 0, commencees: 0 } });
console.log('OK test_mpostes');
