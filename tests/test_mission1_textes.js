// (v94) Mission 1 « Défendre » : les textes de la page après la revue du 29/11 (constats acceptés et décisions du propriétaire).
// Ce qui ne doit plus jamais revenir, ce qui doit y être, et les règles de la page (pas de filtre sur le bonhomme, aucun prénom).
// Le jeu de bout en bout des 8 postes et la hauteur des écrans sont vérifiés dans le navigateur (tests/e2e_mission1.py).
// Lancer : node tests/test_mission1_textes.js
const fs = require('fs'), assert = require('assert');
const page = fs.readFileSync(__dirname + '/../missions-postes/index.html', 'utf8');
const objectifs = fs.readFileSync(__dirname + '/../missions-postes/objectifs.js', 'utf8');
// on compare des textes : espaces insécables, &nbsp; et apostrophes droites ou courbes, sans les majuscules
const norm = t => t.replace(/&nbsp;/g, ' ').replace(/[  ]/g, ' ').replace(/[’']/g, "'").replace(/\s+/g, ' ').toLowerCase();
const tout = norm(page + '\n' + objectifs);

// ne plus jamais dire
['Un seul comportement', 'épaule contre épaule', 'sous la taille', 'oreille collée', '2e rideau', 'Il ne lâche pas', 'Baisse-la à hauteur de sa taille', 'a fait semblant']
  .forEach(t => assert.ok(tout.indexOf(norm(t)) < 0, 'à retirer : « ' + t + ' »'));
assert.ok(!/Perce/.test(page + objectifs), '« Perce » (le mot du centre) : remplacé par « Droit »');
assert.ok(!/['"]Perce['"]/.test(fs.readFileSync(__dirname + '/../js/postes-data.js', 'utf8')), '« Droit » à la place de « Perce », nom du pouvoir compris');
assert.ok(!/cjFake|CJ\.fake|P\.fake/.test(page), 'la feinte du 9 est retirée partout');

// doit y être
['Ton épaule vise sa taille et arrive dessus, jamais plus haut.', 'Le ballon était encore dans le ruck.', '3e rideau : tout derrière, le dernier défenseur',
 "le petit côté, c'est le côté fermé ; le grand côté, c'est le côté ouvert", "Dès que j'ai plaqué, je me relève tout de suite.",
 'À la même hauteur que ton 10, sur la même ligne', 'Touche JEU ! quand le ballon sort du ruck',
 // constats 1, 4, 19, 24, 29
 'les yeux sur ses hanches', 'Tes yeux restent sur ses hanches.', 'au-dessus des genoux', 'Au sol, tu le lâches et tu te relèves tout de suite.',
 // constat 15 (relecture du 29/11)
 'Une seule chose à faire, le plus souvent possible.',
 'dis les mots tout haut', 'Fais de la place autour de toi.', 'pour que mes copains sachent que je le prends', 'Il lâche et se relève tout de suite',
 // constats 7, 9, 10 (arrière)
 'Avec le ballon, côté intérieur', 'Vers la touche, côté extérieur', 'du côté du ruck, pas de la touche', "S'il part vers l'extérieur, la touche l'arrête.",
 'il tape au pied, ou il passe au large', "tu ne restes pas sur place, tu cours tout de suite là où il va tomber", "Au ruck, tu es dans l'axe."]
  .forEach(t => assert.ok(tout.indexOf(norm(t)) >= 0, 'manque : « ' + t + ' »'));
assert.ok(/<b>5’<\/b>/.test(page), 'durée affichée : 5’');

// les 8 objectifs, un par poste, et ceux de la revue
const obj = {}; { const w = {}; new Function('window', objectifs)(w); Object.assign(obj, w.MC_OBJECTIFS.m1); }
assert.deepStrictEqual(Object.keys(obj).sort(), ['ail', 'arr', 'ctr', 'l3', 'm9', 'o10', 'pil', 'tal']);
assert.strictEqual(norm(obj.l3), norm("Dès que j'ai plaqué, je me relève tout de suite."));
assert.strictEqual(norm(obj.ctr), norm('Je monte en même temps que mon 10, à la même hauteur : personne ne passe entre nous.'));
assert.strictEqual(norm(obj.o10), norm('Au « Jeu ! », je monte avec ma ligne, à la même hauteur que mes copains.'));

// « Jeu ! » et « Ligne ! » ne sont plus écrits pour un joueur : calculés depuis la scène (le défenseur le plus près du ballon)
assert.ok(/function closest\(sc,t\)/.test(page) && /function ligneVoix\(sc,t\)/.test(page) && /SC=POSTS\[S\.post\]\.sc\.map\(prep\)/.test(page));

// aucun filtre sur le bonhomme ni sur ses ancêtres (bug de traînée de Safari) : aucun filtre dans la page
assert.ok(!/feGaussianBlur|backdrop-filter|[\s{;]filter\s*:|filter=["']/.test(page), 'aucun filtre');
// aucun prénom écrit en dur : celui de l'appli, sinon « Champion » (le parcours navigateur vérifie l'accroche)
assert.ok(/var PRENOM = nomOk\(QS\.prenom\)\|\|'Champion';/.test(page));
// la page ne parle à l'appli que par le même site, et n'écoute que la fenêtre qui la contient
assert.ok(/postMessage\(m,location\.origin\)/.test(page) && /e\.origin!==location\.origin\|\|e\.source!==window\.parent/.test(page));
// plus d'écran de maquette (Accueil B, mission 2 C, mission 3 D, côté éducs E) ni de réglages
assert.ok(!/function vHome|function vM2|function vM3|function vEduc|data-act="cfg"|applyCfg/.test(page));
console.log('OK test_mission1_textes');
