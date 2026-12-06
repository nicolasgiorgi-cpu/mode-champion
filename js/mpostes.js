/* =========================================================
   Mode champion · M12 — MISSIONS DE POSTE (v92 : essai éducs ; v94 : mission 1 « Défendre » pour les enfants) : la partie sans écran
   La mission elle-même est une page à part (missions-postes/index.html, reprise de la maquette validée par le propriétaire).
   Ici : les 8 postes, l'adresse de la page, la lecture des messages de la page (postMessage, même site), le rangement des
   avis des éducs par poste puis par situation (1 à 4, puis la fin = 0), et pour les enfants (v94) : la mission ouverte
   maintenant (MC.CONFIG.MISSIONS_POSTE, heure de Paris), l'état de l'enfant (son poste principal, ses étapes faites, sur le
   serveur ou encore dans la file de l'appareil) et la file des étapes à envoyer (la première valeur de chaque étape reste).
   Fichier sans écran (testé seul : tests/test_mpostes.js) ; les écrans : js/v-mpostes.js.
   ========================================================= */
window.MC = window.MC || {};

MC.mpostes = (function () {
  // les postes de l'épisode, dans l'ordre du terrain (mêmes identifiants et couleurs que la page)
  var POSTES = [
    { id: 'pil', nom: 'Pilier', court: 'Pil', col: '#FF6A3D' }, { id: 'tal', nom: 'Talonneur', court: 'Tal', col: '#FE8A00' },
    { id: 'l3', nom: '3e ligne', court: '3L', col: '#F2AA06' }, { id: 'm9', nom: 'Demi de mêlée', court: '9', col: '#CAE268' },
    { id: 'o10', nom: 'Demi d\'ouverture', court: '10', col: '#A6E06A' }, { id: 'ctr', nom: 'Centre', court: 'Ctr', col: '#7FD67A' },
    { id: 'ail', nom: 'Ailier', court: 'Ail', col: '#57C98A' }, { id: 'arr', nom: 'Arrière', court: '15', col: '#33BFA8' }
  ];
  var IDS = POSTES.map(function (p) { return p.id; });
  var PAGE = 'missions-postes/index.html';
  function poste(id) { for (var i = 0; i < POSTES.length; i++) if (POSTES[i].id === id) return POSTES[i]; return null; }
  // un écran de l'épisode : la situation 1 à 4, ou 0 = la fin ; la variante n'existe qu'en situation 4
  function sitOk(s) { return typeof s === 'number' && s >= 0 && s <= 4 && Math.floor(s) === s; }
  function cle(x) { return x.poste + '|' + x.situation + '|' + (x.situation === 4 && x.variante ? 1 : 0); }
  // (v94) les « situations » des avis sur la mission 1 : ses étapes (les mêmes noms que la page), 0 = la fin et l'objectif
  var SIT_NOMS = ['La fin et l\u2019objectif', 'Place-toi', 'Caméra joueur', 'Le choix', 'Le geste'];
  function sitNom(s, v) { return (SIT_NOMS[s] || SIT_NOMS[0]) + (s === 4 && v ? ' · variante' : ''); }

  // l'adresse de la page, avec la version de l'appli (une nouvelle version = une nouvelle adresse, jamais l'ancienne copie)
  // et, si on veut, une situation précise : q = { p, s, alt }
  function adresse(v, q) {
    var u = PAGE + '?educ=1' + (v ? '&v=' + v : '');
    q = q || {};
    if (IDS.indexOf(q.p) >= 0) {
      u += '&p=' + q.p;
      if (/^[0-4]$/.test(String(q.s))) u += '&s=' + q.s;
      if (String(q.alt) === '1' && String(q.s) === '4') u += '&alt=1';
    }
    return u;
  }

  // un message de la page : seulement ceux qu'on connaît, vérifiés (la page est du même site, mais on ne se fie à rien)
  function lireMessage(d) {
    if (!d || typeof d !== 'object' || typeof d.mp !== 'string') return null;
    if (d.mp === 'pret' || d.mp === 'fermer') return { mp: d.mp };
    if (d.mp === 'etape') return lireEtape(d);
    if (d.mp !== 'avis') return null;
    if (IDS.indexOf(d.poste) < 0 || !sitOk(d.situation)) return null;
    function txt(t, n) { return typeof t === 'string' ? t.replace(/\s+/g, ' ').trim().slice(0, n) : ''; }
    return { mp: 'avis', poste: d.poste, situation: d.situation, variante: d.situation === 4 && d.variante === true,
      titre: txt(d.titre, 80) || (poste(d.poste).nom + ' · ' + sitNom(d.situation, d.situation === 4 && d.variante === true)), sous: txt(d.sous, 80) };
  }

  // mes avis (pour la page : « Avis : c'est juste » sur l'écran où je l'ai donné)
  function mesAvis(retours) { return (retours || []).filter(function (x) { return x.moi; }).map(function (x) { return { poste: x.poste, situation: x.situation, variante: !!x.variante, avis: x.avis }; }); }
  function monAvis(retours, o) { var k = cle(o), r = null; (retours || []).forEach(function (x) { if (x.moi && cle(x) === k) r = x; }); return r; }

  // les avis rangés : par poste (ordre du terrain), puis par situation (1, 2, 3, 4, 4 variante, puis la fin), le plus récent d'abord
  function grouper(retours) {
    var par = {};
    (retours || []).forEach(function (x) {
      if (IDS.indexOf(x.poste) < 0 || !sitOk(x.situation)) return;
      var p = par[x.poste] || (par[x.poste] = { poste: poste(x.poste), n: 0, juste: 0, revoir: 0, sits: {} });
      var k = cle(x), s = p.sits[k] || (p.sits[k] = { situation: x.situation, variante: x.situation === 4 && !!x.variante, retours: [] });
      s.retours.push(x); p.n++;
      if (x.avis === 'revoir') p.revoir++; else p.juste++;
    });
    function ordre(s) { return (s.situation === 0 ? 9 : s.situation) * 2 + (s.variante ? 1 : 0); }
    return IDS.filter(function (id) { return par[id]; }).map(function (id) {
      var p = par[id];
      p.sits = Object.keys(p.sits).map(function (k) { return p.sits[k]; }).sort(function (a, b) { return ordre(a) - ordre(b); });
      p.sits.forEach(function (s) { s.retours.sort(function (a, b) { return (a.maj || '') < (b.maj || '') ? 1 : (a.maj || '') > (b.maj || '') ? -1 : 0; }); });
      return p;
    });
  }
  function compte(retours) {
    var o = { n: 0, revoir: 0 };
    (retours || []).forEach(function (x) { o.n++; if (x.avis === 'revoir') o.revoir++; });
    return o;
  }

  // ---------- (v94) la mission de la semaine, côté enfant ----------
  // Les étapes et leurs valeurs (listes fermées, comme le serveur) : place 'ok'|'near'|'no' ; cj {depart, regard}, ou pour
  // l'arrière {choix:[situation 1, situation 2]} ; choix {rep, res} ; geste et objectif true.
  var MISSIONS = ['m1'], ETAPES = ['place', 'cj', 'choix', 'geste', 'objectif'], RES = ['ok', 'near', 'no'];
  var DEPART = ['pile', 'tard', 'late'], REGARD = ['', 'tete', 'ballon', 'hanches', 'pieds'], AR1 = ['', 'balle', 'rideau'], AR2 = ['', 'inter', 'exter', 'axe'];
  function valeurOk(etape, v, poste) {
    if (etape === 'place') return RES.indexOf(v) >= 0;
    if (etape === 'geste' || etape === 'objectif') return v === true;
    if (!v || typeof v !== 'object') return false;
    if (etape === 'choix') return /^[a-d]$/.test(String(v.rep)) && RES.indexOf(v.res) >= 0;
    if (poste === 'arr') return Array.isArray(v.choix) && v.choix.length === 2 && AR1.indexOf(v.choix[0]) >= 0 && AR2.indexOf(v.choix[1]) >= 0;
    return DEPART.indexOf(v.depart) >= 0 && REGARD.indexOf(v.regard) >= 0;
  }
  // une étape envoyée par la page : seulement ce qu'on connaît, recopié champ par champ
  function lireEtape(d) {
    if (!d || d.mp !== 'etape' || MISSIONS.indexOf(d.mission) < 0 || IDS.indexOf(d.poste) < 0 || ETAPES.indexOf(d.etape) < 0) return null;
    if (!valeurOk(d.etape, d.valeur, d.poste)) return null;
    var v = d.valeur;
    if (d.etape === 'choix') v = { rep: String(v.rep), res: v.res };
    else if (d.etape === 'cj') v = d.poste === 'arr' ? { choix: [v.choix[0], v.choix[1]] } : { depart: v.depart, regard: v.regard };
    return { mp: 'etape', mission: d.mission, poste: d.poste, etape: d.etape, valeur: v, ok: d.ok === true };
  }

  // l'heure de Paris, « AAAA-MM-JJTHH:MM » (les dates d'ouverture de MC.CONFIG.MISSIONS_POSTE sont en heure de Paris)
  function heureParis(ms) {
    var d = new Date(ms == null ? Date.now() : ms);
    try {
      var p = {}; new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
        .formatToParts(d).forEach(function (x) { p[x.type] = x.value; });
      return p.year + '-' + p.month + '-' + p.day + 'T' + p.hour + ':' + p.minute;
    } catch (e) { return d.toISOString().slice(0, 16); }
  }
  // la mission de poste ouverte maintenant (la dernière ouverte), ou null
  function missionDuMoment(liste, maintenant) {
    var m = null;
    (liste || []).forEach(function (x) { if (x && MISSIONS.indexOf(x.id) >= 0 && x.ouverture && x.ouverture <= maintenant) m = x; });
    return m;
  }
  // où en est l'enfant : son poste (celui où la mission a commencé, sinon son principal), ses étapes faites (serveur + celles
  // en attente d'envoi). me : le dossier de l'enfant (postesMission, missionsPoste) ; file : ses étapes pas encore parties
  function etatEnfant(me, mission, file) {
    var pm = me && me.postesMission, poste = pm && IDS.indexOf(pm.principal) >= 0 ? pm.principal : null, row = null;
    if (mission) ((me && me.missionsPoste) || []).forEach(function (r) { if (r && r.mission === mission.id && IDS.indexOf(r.poste) >= 0) row = r; });
    if (row) poste = row.poste;   // une mission commencée reste à son poste (comme le serveur)
    else if (mission) { var f0 = (file || []).filter(function (x) { return x.mission === mission.id && IDS.indexOf(x.poste) >= 0; })[0]; if (f0) poste = f0.poste; }
    var o = { mission: mission || null, poste: poste, etapes: {}, faite: false, commencee: false, xp: 0 };
    if (!mission || !poste) return o;
    if (row) {
      var et = row.etapes || {};
      ETAPES.forEach(function (k) { if (et[k]) o.etapes[k] = et[k].ok === true; });
      o.xp = Number(row.xp) || 0;
    }
    (file || []).forEach(function (x) { if (x.mission === mission.id && x.poste === poste && !(x.etape in o.etapes)) o.etapes[x.etape] = x.ok === true; });
    o.commencee = Object.keys(o.etapes).length > 0;
    o.faite = 'objectif' in o.etapes || !!(row && row.faite);
    return o;
  }
  // la file des étapes à envoyer (par enfant) : la première valeur d'une étape reste, comme au serveur
  function ajouterFile(file, e) {
    file = (file || []).slice();
    if (!file.some(function (x) { return x.mission === e.mission && x.poste === e.poste && x.etape === e.etape; })) file.push(e);
    return file;
  }
  // ---------- (v94) le suivi des éducs (Progrès › Missions) ----------
  // le poste principal d'un enfant d'après sa fiche terrain : comme le serveur (postesMission, js/core.js)
  var LONGS = { pilier: 'pil', talonneur: 'tal', 'troisieme-ligne': 'l3', 'demi-de-melee': 'm9', ouvreur: 'o10', centre: 'ctr', ailier: 'ail', arriere: 'arr' };
  function principalDe(t) {
    var ok = (t && t.postesOk) || [], pref = t && t.postesPref && t.postesPref.length ? t.postesPref : ok.slice(0, 1);
    function court(l) { for (var i = 0; i < l.length; i++) if (LONGS[l[i]]) return LONGS[l[i]]; return null; }
    return court(pref) || court(ok);
  }
  var NOMS_ETAPES = { place: 'Place-toi', cj: 'Caméra joueur', choix: 'Le choix' };
  var CHOIX_ARR = [{ balle: 'Sous le ballon', rideau: 'En 3e rideau', '': 'Pas de choix' }, { inter: 'Côté intérieur', exter: 'Côté extérieur', axe: 'Dans l\u2019axe', '': 'Pas de choix' }];
  // joueurs : [{ id, prenom, terrain, missionsPoste }] (les actifs) → par poste (ordre du terrain) : faites, commencées (n étapes),
  // pas commencées, l'étape la plus ratée (Place-toi, Caméra joueur, Le choix), et pour l'arrière ses deux choix ; puis « Sans poste »
  function suivi(joueurs, missionId) {
    var par = {}, sans = [], tot = { n: 0, faites: 0, commencees: 0 };
    (joueurs || []).forEach(function (j) {
      // la mission commencée compte à son poste (une ligne par enfant et par mission) ; sinon son poste principal d'aujourd'hui
      var row = null;
      (j.missionsPoste || []).forEach(function (r) { if (r && r.mission === missionId && IDS.indexOf(r.poste) >= 0) row = r; });
      var po = row ? row.poste : principalDe(j.terrain);
      if (!po) { sans.push({ id: j.id, prenom: j.prenom }); return; }
      var P = par[po] || (par[po] = { poste: poste(po), faites: [], commencees: [], pas: [], rates: {}, arr: [{}, {}] });
      var et = (row && row.etapes) || {}, n = ETAPES.filter(function (k) { return et[k]; }).length, x = { id: j.id, prenom: j.prenom, n: n };
      tot.n++;
      if (row && (row.faite || et.objectif)) { P.faites.push(x); tot.faites++; } else if (n) { P.commencees.push(x); tot.commencees++; } else P.pas.push(x);
      Object.keys(NOMS_ETAPES).forEach(function (k) { if (et[k] && et[k].ok === false) P.rates[k] = (P.rates[k] || 0) + 1; });
      if (po === 'arr' && et.cj && et.cj.valeur && Array.isArray(et.cj.valeur.choix)) et.cj.valeur.choix.forEach(function (c, i) { if (i < 2) P.arr[i][c] = (P.arr[i][c] || 0) + 1; });
    });
    function parNom(a, b) { return String(a.prenom).localeCompare(String(b.prenom), 'fr'); }
    var postes = IDS.filter(function (id) { return par[id]; }).map(function (id) {
      var P = par[id], best = null;
      Object.keys(NOMS_ETAPES).forEach(function (k) { if (P.rates[k] && (!best || P.rates[k] > best.n)) best = { etape: k, nom: NOMS_ETAPES[k], n: P.rates[k] }; });
      P.rate = best; [P.faites, P.commencees, P.pas].forEach(function (l) { l.sort(parNom); });
      P.choixArr = id === 'arr' ? P.arr.map(function (o, i) {
        return Object.keys(o).sort(function (a, b) { return o[b] - o[a]; }).map(function (c) { return { choix: c, nom: CHOIX_ARR[i][c] || c, n: o[c] }; });
      }) : null;
      delete P.rates; delete P.arr;
      return P;
    });
    return { postes: postes, sansPoste: sans.sort(parNom), total: tot };
  }
  function adresseEnfant(v) { return PAGE + '?enfant=1' + (v ? '&v=' + v : ''); }

  // (v95) l'identifiant long d'un poste (celui de la fiche terrain et de MC.POSTES) : « pil » → « pilier »
  function long(id) { for (var k in LONGS) if (LONGS[k] === id) return k; return ''; }
  return { POSTES: POSTES, IDS: IDS, PAGE: PAGE, poste: poste, long: long, cle: cle, sitNom: sitNom, adresse: adresse, lireMessage: lireMessage,
    mesAvis: mesAvis, monAvis: monAvis, grouper: grouper, compte: compte,
    MISSIONS: MISSIONS, ETAPES: ETAPES, lireEtape: lireEtape, valeurOk: valeurOk, heureParis: heureParis, missionDuMoment: missionDuMoment,
    etatEnfant: etatEnfant, ajouterFile: ajouterFile, adresseEnfant: adresseEnfant, principalDe: principalDe, suivi: suivi };
})();
