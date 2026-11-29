/* =========================================================
   Mode champion · M12 — Missions de poste (v92 : essai éducs, demande du propriétaire du 20/11/2026 ; v94 : la mission 1
   « Défendre » pour les enfants). Les éducs ouvrent la mission depuis Progrès › Missions et donnent leur avis.
   - #/mission-poste (enfant, v94) : la même page en plein écran (?enfant=1). « pret » → l'appli répond « init » (son prénom,
     son poste principal, ses étapes déjà faites : la page reprend à la première qui manque) ; « etape » → la file de
     l'appareil (mc-mpfile:<joueur>), envoyée dans l'ordre (action etapeMissionPoste ; sans réseau, elle attend la prochaine
     ouverture ou le retour du réseau), puis « etapeOk » ; « fermer » → l'Accueil.
   - Progrès › Missions : la section « Missions de poste » en haut (MC.mpSection) : l'entrée qui ouvre l'épisode, puis
     « Retours des éducs » (replié), rangés par poste puis par situation ; « Voir » rouvre l'épisode à cet endroit.
     Les avis ne retardent jamais l'écran : la copie gardée tout de suite, les avis frais redessinent l'écran en arrivant.
   - #/educ/missions/postes : l'épisode (missions-postes/index.html, même site) dans une iframe, en plein écran, sans les
     onglets du bas. L'enveloppe est posée dans <body> (comme les fenêtres) et non dans la page de l'écran (#app est sur sa
     propre couche : un élément fixe s'y placerait par rapport à elle) ; un redessin de l'appli ne la recharge pas ; elle part
     quand on quitte l'écran. Si la page ne répond pas (pas de réseau), un message et « Retour » par-dessus.
     La page parle à l'appli par postMessage : « pret » (l'appli répond « init » : pas de prénom pour un éduc, donc
     « Champion » ; et mes avis déjà donnés), « avis » (l'appli ouvre « Mon avis » et l'envoie avec la session de l'éduc :
     action retourMission ; puis « avisOk » à la page), « fermer » (Retour sur le choix du poste, « Missions »).
   Logique sans écran : js/mpostes.js.
   ========================================================= */
window.MC = window.MC || {};

(function () {
  var app = MC.app, ui = MC.ui, MP = MC.mpostes, esc = ui.esc, icon = ui.icon;
  var KEY = 'mc-retoursmp', lu = 0, enCours = null, OUV = false, ATTENTE = 6000;

  // ---------- les avis des éducs (action retoursMissions) ----------
  function tokIci() { var A = app.S.adult; return A && A.role === 'e' ? A.token : null; }
  function cache() { return app.S.cache.retoursMP || null; }
  function lsCopie() { var c = app.lsGet(KEY), t = tokIci(); return c && t && c.tok === t && c.data ? c.data : null; }
  function setCache(r, tok) { if (!tok || tokIci() !== tok) return false; app.S.cache.retoursMP = r; lu = Date.now(); app.lsSet(KEY, { tok: tok, data: r }); return true; }
  function surMissions() { return /^#\/educ\/missions(\?|$)/.test(location.hash); }
  function surPostes() { return /^#\/educ\/missions\/postes(\?|$)/.test(location.hash); }
  function redessiner() { if (surMissions() && !document.querySelector('.modal')) app.rerender(); }
  // redemandés au serveur (au plus une fois par minute, sauf « force ») ; la réponse ne vaut que pour le même éduc
  function charger(force) {
    var tok = tokIci();
    if (!tok) return Promise.resolve(null);
    if (!force && cache() && Date.now() - lu < 60000) return Promise.resolve(cache());
    if (enCours && enCours.tok === tok) return enCours.p;
    var avant = cache();
    lu = Date.now();
    var p = MC.api.call('retoursMissions', { token: tok }, { silent: true }).then(function (r) {
      enCours = null;
      var chg = !avant || JSON.stringify(r.retours) !== JSON.stringify(avant.retours);
      if (setCache(r, tok) && chg) { redessiner(); initPage(); }
      return cache();
    }, function (e) { enCours = null; throw e; });
    enCours = { tok: tok, p: p };
    return p;
  }
  // pour Progrès › Missions : ce qu'on a tout de suite (ou null), et les avis frais en fond
  MC.mpRetours = function () {
    var c = cache() || lsCopie();
    if (c && !cache()) app.S.cache.retoursMP = c;
    charger(false).catch(function () { });
    return c;
  };
  app.onRefresh(function (o) {
    if (!tokIci() || o.adult !== 'e' || !surMissions()) return null;
    return charger(true).catch(function () { });
  });

  // ---------- Progrès › Missions : la section ----------
  function jourTxt(iso) { return iso ? ui.fmtDate(String(iso).slice(0, 10)) : ''; }
  function avisTxt(a) { return a === 'revoir' ? 'À revoir' : 'C\'est juste'; }
  function ligne(x) {
    return '<li class="mpr ' + (x.avis === 'revoir' ? 'revoir' : 'juste') + '"><span class="mpra">' + (x.avis === 'revoir' ? '' : icon('check', 14) + ' ') + avisTxt(x.avis) + '</span>' +
      (x.texte ? '<span class="mprt">' + esc(x.texte) + '</span>' : '') +
      '<span class="mprq">' + esc(x.moi ? 'Moi' : x.parNom || 'Un éduc') + ' · ' + esc(jourTxt(x.date || x.maj)) + '</span></li>';
  }
  function liste(l) {
    return MP.grouper(l).map(function (g) {
      var P = g.poste;
      return '<div class="mpg" style="--pc:' + P.col + '"><div class="mpgh"><span class="mppa">' + esc(P.court) + '</span><b>' + esc(P.nom) + '</b>' +
        '<span class="mpgc">' + (g.juste ? '<span class="j">' + icon('check', 13) + ' ' + g.juste + '</span>' : '') + (g.revoir ? '<span class="r">' + g.revoir + ' à revoir</span>' : '') + '</span></div>' +
        g.sits.map(function (s) {
          var href = '#/educ/missions/postes?p=' + P.id + '&s=' + s.situation + (s.variante ? '&alt=1' : ''), nom = MP.sitNom(s.situation, s.variante);
          return '<div class="mps"><div class="mpsh"><span>' + esc(nom) + '</span><a class="mpvoir" href="' + esc(href) + '" aria-label="Voir : ' + esc(P.nom + ', ' + nom.toLowerCase()) + '">Voir ' + icon('right', 14) + '</a></div>' +
            '<ul class="mpl">' + s.retours.map(ligne).join('') + '</ul></div>';
        }).join('') + '</div>';
    }).join('');
  }
  // (v94) la section : la mission 1 (le suivi des enfants), le « Rappel au rassemblement », l'essai des éducs et leurs retours
  function actifsDe(gr) {
    return ((gr && gr.joueurs) || []).filter(function (p) { return p.joueur && p.joueur.actif && !/^test$/i.test(p.joueur.prenom); })
      .map(function (p) { return { id: p.joueur.id, prenom: p.joueur.prenom, terrain: p.terrain, missionsPoste: p.missionsPoste || [] }; });
  }
  function mission1() { var l = MC.CONFIG.MISSIONS_POSTE || []; for (var i = 0; i < l.length; i++) if (l[i].id === 'm1') return l[i]; return null; }
  var JOURS_FR = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
  function quand(iso) { var d = new Date(iso.slice(0, 10) + 'T12:00:00'), h = iso.slice(11, 13); return JOURS_FR[d.getDay()] + ' ' + d.getDate() + '/' + (d.getMonth() + 1) + (h ? ' à ' + Number(h) + ' h' : ''); }
  MC.mpSection = function (rd, gr) {
    var l = avisM1(rd && rd.retours), c = MP.compte(l), M = mission1();
    var t2 = 'Éducs seulement' + (rd ? ' · ' + (c.n ? c.n + ' retour' + (c.n > 1 ? 's' : '') + (c.revoir ? ' · ' + c.revoir + ' à revoir' : '') : 'pas encore de retour') : '');
    var suivi = '';
    if (M && gr) {
      var S = MP.suivi(actifsDe(gr), M.id), ouverte = M.ouverture <= MP.heureParis(), sp = S.sansPoste.length;
      suivi = '<li><a class="li mrow" href="#/educ/missions/suivi"><span class="mtag mpt">Poste</span><span class="grow"><span class="t1">Mission 1 · ' + esc(M.titre) + '</span><span class="t2">' +
        (ouverte ? S.total.faites + ' / ' + S.total.n + ' l\'ont faite' + (S.total.commencees ? ' · ' + S.total.commencees + ' en cours' : '') : 'Pour les enfants le ' + esc(quand(M.ouverture))) +
        (sp ? ' · <b style="color:var(--orange)">' + sp + ' sans poste</b>' : '') + '</span></span>' + icon('right', 16) + '</a></li>' +
        '<li><a class="li mrow" href="#/educ/missions/rappel"><span class="mtag mpt">Match</span><span class="grow"><span class="t1">Rappel au rassemblement</span><span class="t2">L\'objectif de chaque poste</span></span>' + icon('right', 16) + '</a></li>';
    }
    return '<section class="sec" data-cible="mpostes"><h2 class="h2">Missions de poste</h2><ul class="list">' + suivi + '<li><a class="li mrow" href="#/educ/missions/postes">' +
      '<span class="mtag mpt">Essai</span><span class="grow"><span class="t1">Essayer la mission 1</span><span class="t2">' + t2 + '</span></span>' + icon('right', 16) + '</a></li></ul>' +
      (l.length ? '<details class="mpret"' + (OUV ? ' open' : '') + '><summary>Retours des éducs</summary><div class="mpgs">' + liste(l) + '</div></details>' : '') +
      '</section>';
  };

  // (v94) le suivi de la mission 1 : par poste, qui l'a faite, commencée, pas commencée ; l'étape la plus ratée ; les choix de
  // l'arrière ; les enfants sans poste (ils voient « Demande ton poste à ton éduc »)
  function noms(l, cls, n) {
    return l.map(function (x) { return '<a class="mpsv ' + cls + '" href="#/educ/joueur/' + esc(x.id) + '">' + (cls === 'ok' ? icon('check', 13) + ' ' : '') + esc(x.prenom) + (n && x.n ? ' · ' + x.n + '/5' : '') + '</a>'; }).join('');
  }
  app.route('/educ/missions/suivi', function () {
    return MC.loadGroup().then(function (gr) {
      var M = mission1(), bar = MC.educBar(gr, 'Mission 1 · Défendre', '#/educ/missions', 'Missions');
      if (!M) return '<main class="screen">' + bar + '<div class="empty">Pas de mission de poste.</div></main>';
      var S = MP.suivi(actifsDe(gr), M.id), T = S.total, ouverte = M.ouverture <= MP.heureParis();
      var postes = S.postes.map(function (P) {
        var n = P.faites.length + P.commencees.length + P.pas.length;
        return '<section class="sec mpsp" style="--pc:' + P.poste.col + '"><div class="between"><h2 class="h2">' + esc(P.poste.nom) + '</h2><span class="hud">' + P.faites.length + ' / ' + n + '</span></div>' +
          '<div class="mpsvs">' + noms(P.faites, 'ok') + noms(P.commencees, 'enc', true) + noms(P.pas, 'pas') + '</div>' +
          (P.rate ? '<p class="small mpsr">Le plus raté : <b>' + esc(P.rate.nom) + '</b> (' + P.rate.n + ')</p>' : '') +
          (P.choixArr ? ['Ça tape', 'Ça ouvre'].map(function (t, i) { return P.choixArr[i].length ? '<p class="small mpsr">' + t + ' : ' + P.choixArr[i].map(function (c) { return esc(c.nom) + ' ' + c.n; }).join(' · ') + '</p>' : ''; }).join('') : '') +
          '</section>';
      }).join('');
      return '<main class="screen">' + bar +
        '<div class="head"><span class="kicker" style="color:var(--pink)">' + (ouverte ? 'Ouverte depuis le ' : 'Pour les enfants le ') + esc(quand(M.ouverture)) + '</span></div>' +
        '<div class="grid3"><div class="tile"><span class="v" style="color:var(--green)">' + T.faites + '</span><span class="l mpsl">faite</span></div>' +
        '<div class="tile"><span class="v" style="color:var(--orange)">' + T.commencees + '</span><span class="l mpsl">en cours</span></div>' +
        '<div class="tile"><span class="v">' + (T.n - T.faites - T.commencees) + '</span><span class="l mpsl">pas commencée</span></div></div>' +
        (S.sansPoste.length ? '<section class="sec mpsp sans"><div class="between"><h2 class="h2">Sans poste</h2><span class="hud" style="color:var(--orange)">' + S.sansPoste.length + '</span></div>' +
          '<div class="mpsvs">' + noms(S.sansPoste, 'pas') + '</div></section>' : '') +
        postes + '</main>';
    });
  }, { adult: 'e', nav: 'e:progres', bg: '#33122A' });

  // (v94) « Rappel au rassemblement » : l'objectif de chaque poste, en gros, lisible au bord du terrain ; qui joue où
  app.route('/educ/missions/rappel', function () {
    return MC.loadGroup().then(function (gr) {
      var M = mission1(), O = (window.MC_OBJECTIFS && M && MC_OBJECTIFS[M.id]) || {}, qui = {};
      actifsDe(gr).forEach(function (j) { var po = MP.principalDe(j.terrain); if (po) (qui[po] = qui[po] || []).push(j.prenom); });
      var cartes = MP.POSTES.filter(function (P) { return O[P.id]; }).map(function (P) {
        var l = (qui[P.id] || []).sort(function (a, b) { return a.localeCompare(b, 'fr'); });
        return '<li class="mprp" style="--pc:' + P.col + '"><span class="mprn">' + esc(P.nom) + '</span><span class="mpro">' + esc(O[P.id]) + '</span>' +
          (l.length ? '<span class="mprq">' + esc(l.join(' · ')) + '</span>' : '') + '</li>';
      }).join('');
      return '<main class="screen">' + MC.educBar(gr, 'Au rassemblement', '#/educ/missions', 'Missions') +
        '<div class="head"><span class="kicker" style="color:var(--pink)">Mission 1 · ' + esc(M ? M.titre : '') + '</span></div>' +
        '<ul class="mprl">' + cartes + '</ul></main>';
    });
  }, { adult: 'e', nav: 'e:progres', bg: '#33122A' });
  // le volet reste ouvert d'un affichage à l'autre (données fraîches, avis envoyé)
  document.addEventListener('toggle', function (e) { if (e.target && e.target.classList && e.target.classList.contains('mpret')) OUV = e.target.open; }, true);

  // ---------- l'épisode en plein écran ----------
  function versionIci() { var s = document.querySelector('script[src*="js/mpostes.js"]'), m = s && /[?&]v=(\d+)/.exec(s.getAttribute('src') || ''); return m ? m[1] : ''; }
  function enveloppe() { return document.getElementById('mpwrap'); }
  function cadre() { return document.getElementById('mpframe'); }
  var tmKo = 0;
  function retirer() { clearTimeout(tmKo); var w = enveloppe(); if (w) w.remove(); }
  function montrerKo(on) { var k = document.getElementById('mpko'); if (k) k.hidden = !on; }
  // la page ne répond pas (« pret » n'arrive pas) : un message et « Retour », par-dessus
  function surveiller() {
    clearTimeout(tmKo); montrerKo(false);
    tmKo = setTimeout(function () { if (cadre()) montrerKo(true); }, ATTENTE);
  }
  // mode : 'educ' (l'essai des éducs) ou 'enfant' (la mission de l'enfant connecté) ; retour : l'écran où « Retour » ramène
  function ouvrir(src, mode, retour) {
    var w = enveloppe();
    if (w && w.getAttribute('data-mode') !== mode) { retirer(); w = null; }
    if (!w) {
      w = document.createElement('div');
      w.id = 'mpwrap'; w.className = 'mpwrap'; w.setAttribute('data-mode', mode); w.setAttribute('data-retour', retour);
      // l'adresse dès la création (sinon une page vide se charge d'abord et passerait pour un échec)
      w.innerHTML = '<iframe id="mpframe" class="mpframe" data-src="' + esc(src) + '" src="' + esc(src) + '" title="' + (mode === 'enfant' ? 'Ma mission de poste' : 'Missions de poste (essai)') + '"></iframe>' +
        '<div class="mpko" id="mpko" role="alert" hidden><b>' + (mode === 'enfant' ? 'La mission ne s\'ouvre pas' : 'La mission ne s\'ouvre pas') + '</b><p>' + (mode === 'enfant' ? 'Vérifie le Wi-Fi ou la 4G, puis réessaie.' : 'Vérifiez le réseau, puis réessayez.') + '</p>' +
        '<div class="grid2"><button type="button" class="btn2" data-mp="ressayer">Réessayer</button><button type="button" class="btn" data-mp="retour">Retour</button></div></div>';
      document.body.appendChild(w);
      // hors de la page de l'écran : ses boutons ont leur propre écoute (la délégation de l'appli ne couvre que l'écran et les fenêtres)
      w.addEventListener('click', function (e) {
        var b = e.target.closest('[data-mp]');
        if (!b) return;
        if (b.getAttribute('data-mp') === 'retour') app.back(w.getAttribute('data-retour'));
        else { var fr = cadre(), s = fr && fr.getAttribute('data-src'); if (fr) { fr.setAttribute('data-src', ''); ouvrir(s, mode, retour); } }
      });
      var f = w.querySelector('iframe');
      // la page chargée sans son jeu (erreur du réseau, page introuvable) : le message tout de suite
      f.addEventListener('load', function () { var ok = false; try { ok = !!(f.contentWindow && f.contentWindow.MQ); } catch (e) { ok = false; } if (!ok) montrerKo(true); });
      surveiller();
      return;
    }
    var fr = cadre();
    if (fr.getAttribute('data-src') !== src) { fr.setAttribute('data-src', src); fr.setAttribute('src', src); surveiller(); }
  }
  app.route('/educ/missions/postes', function (p, q, cur) {
    ouvrir(MP.adresse(versionIci(), q || {}), 'educ', '#/educ/missions');
    // en quittant l'écran, l'épisode part (pas pour un simple redessin du même écran)
    if (cur) cur.cleanup = function () { setTimeout(function () { if (!surPostes()) retirer(); }, 0); };
    charger(false).then(initPage, function () { });
    return '<main class="mpfull"><h1 class="sr-only">Missions de poste (essai)</h1></main>';
  }, { adult: 'e' });

  function versPage(m) { var f = cadre(); if (f && f.contentWindow) { try { f.contentWindow.postMessage(m, location.origin); } catch (e) { } } }
  function modeIci() { var w = enveloppe(); return w ? w.getAttribute('data-mode') : ''; }
  // (v94) seuls les avis sur la mission 1 (la page d'aujourd'hui) ; ceux de l'épisode 1 (v92) parlaient d'une autre page
  function avisM1(l) { return (l || []).filter(function (x) { return x.episode === 'm1'; }); }
  function initPage() {
    if (!cadre()) return;
    if (modeIci() === 'enfant') { initEnfant(); return; }
    var c = cache(); versPage({ mp: 'init', mode: 'educ', prenom: '', mes: MP.mesAvis(avisM1(c && c.retours)) });
  }
  window.addEventListener('message', function (ev) {
    var f = cadre();
    if (!f || ev.source !== f.contentWindow || ev.origin !== location.origin) return;
    var m = MP.lireMessage(ev.data);
    if (!m) return;
    var enfant = modeIci() === 'enfant';
    if (m.mp === 'pret') { clearTimeout(tmKo); montrerKo(false); initPage(); }
    else if (m.mp === 'fermer') app.back(enfant ? '#/semaine' : '#/educ/missions');
    else if (m.mp === 'etape' && enfant) noterEtape(m);
    else if (m.mp === 'avis' && !enfant && !document.querySelector('.modal')) monAvis(m);
  });

  // ---------- (v94) la mission de la semaine de l'enfant ----------
  // #/mission-poste : la même page en plein écran (?enfant=1). Le poste vient de l'appli (le principal), jamais du choix de l'enfant.
  // Chaque étape part au serveur au premier passage (etapeMissionPoste) ; sans réseau, elle attend dans une file sur l'appareil
  // (par enfant) et repart à la prochaine occasion : l'enfant continue de jouer. Avant l'ouverture, ou sans poste : l'Accueil.
  function kidId() { var K = app.S.kid; return K && K.joueur ? K.joueur.id : null; }
  function fileKey() { var id = kidId(); return id ? 'mc-mpfile:' + id : null; }
  // la file en mémoire fait foi pendant la session (le stockage peut échouer sans rien dire : navigation privée, plein) ;
  // le stockage la garde d'une ouverture à l'autre
  var fileMem = {};
  function fileLire() {
    var k = fileKey(); if (!k) return [];
    if (!fileMem[k]) { var l = app.lsGet(k); fileMem[k] = Array.isArray(l) ? l : []; }
    return fileMem[k].slice();
  }
  function fileEcrire(l) { var k = fileKey(); if (!k) return; fileMem[k] = l && l.length ? l.slice() : []; app.lsSet(k, l && l.length ? l : null); }
  function missionIci() { return MP.missionDuMoment(MC.CONFIG.MISSIONS_POSTE, MP.heureParis()); }
  MC.mpEtat = function (me) { return MP.etatEnfant(me || app.S.me, missionIci(), fileLire()); };
  var envoi = null;
  // envoie la file, une étape après l'autre ; garde ce qui n'est pas parti (réseau, serveur pas encore à jour)
  function envoyerFile() {
    if (envoi) return envoi;
    var K = app.S.kid, who = kidId();
    if (!K || !who) return Promise.resolve();
    function suivante() {
      var l = fileLire(), e = l[0];
      if (!e || kidId() !== who) return Promise.resolve();
      return MC.api.call('etapeMissionPoste', { token: K.token, mission: e.mission, poste: e.poste, etape: e.etape, valeur: e.valeur, ok: e.ok }, { silent: true }).then(function (res) {
        if (kidId() !== who) return;
        fileEcrire(fileLire().slice(1));
        if (res && res.joueur) app.setMe(res);
        versPage({ mp: 'etapeOk', etape: e.etape });
        return suivante();
      }, function (err) {
        // refusée par le serveur (valeur ou poste qui ne va pas : code 'etape') : on ne la renverra jamais ; toute autre erreur
        // (réseau, serveur pas encore en v94 : « Action inconnue ») : elle attend la prochaine fois, avec le reste
        if (err && err.code === 'etape' && kidId() === who) { fileEcrire(fileLire().slice(1)); return suivante(); }
      });
    }
    envoi = suivante().then(function () { envoi = null; }, function () { envoi = null; });
    return envoi;
  }
  MC.mpEnvoyer = envoyerFile;
  window.addEventListener('online', function () { envoyerFile(); });
  setTimeout(function () { if (app.S.kid && fileLire().length) envoyerFile(); }, 2500);   // à l'ouverture de l'appli : ce qui attendait
  function noterEtape(m) {
    var et = MC.mpEtat();
    if (!et.mission || et.poste !== m.poste || et.mission.id !== m.mission) return;   // pas sa mission, pas son poste
    fileEcrire(MP.ajouterFile(fileLire(), { mission: m.mission, poste: m.poste, etape: m.etape, valeur: m.valeur, ok: m.ok }));
    envoyerFile();
  }
  function initEnfant() {
    var me = app.S.me, et = MC.mpEtat(me), M = et.mission;
    if (!M || !me) return;
    var h = MP.heureParis();   // sans poste (retiré entre-temps) : la page le dit (« Demande ton poste à ton éduc »)
    versPage({ mp: 'init', mode: 'enfant', prenom: (me.joueur && me.joueur.prenom) || '', poste: et.poste || '', etapes: et.etapes,
      ouverture: M.ouverture.slice(0, 10), suivante: (M.suivante || '').slice(0, 10), rdv: M.rdv || '', auj: h.slice(0, 10),
      avantSuivante: !M.suivante || h < M.suivante });
  }
  app.route('/mission-poste', function (p, q, cur) {
    return app.loadMe().then(function (me) {
      var et = MC.mpEtat(me);
      if (!et.mission || !et.poste) { app.go('#/semaine', true); return '<main></main>'; }
      ouvrir(MP.adresseEnfant(versionIci()), 'enfant', '#/semaine');
      if (cur) cur.cleanup = function () { setTimeout(function () { if (!/^#\/mission-poste(\?|$)/.test(location.hash)) retirer(); }, 0); };
      envoyerFile();
      return '<main class="mpfull"><h1 class="sr-only">Ma mission de poste</h1></main>';
    });
  }, { kid: true });

  // « Mon avis » : C'est juste / À revoir, et un mot (obligatoire pour « À revoir »)
  function monAvis(m) {
    var c = cache(), ex = MP.monAvis(c && c.retours, m), choix = ex ? ex.avis : null;
    function ph(a) { return a === 'revoir' ? 'Ce qui est à revoir (obligatoire)' : 'Un mot si vous voulez'; }
    function bouton(a, lab) { return '<button type="button" class="btn2 mpch ' + a + (choix === a ? ' on' : '') + '" data-av="' + a + '" aria-pressed="' + (choix === a) + '">' + lab + '</button>'; }
    ui.modal({
      title: 'Mon avis',
      body: '<p class="mpctx"><b>' + esc(m.titre) + '</b>' + (m.sous ? '<span>' + esc(m.sous) + '</span>' : '') + '</p>' +
        '<div class="grid2 mpav" role="group" aria-label="Mon avis">' + bouton('juste', icon('check', 16) + ' C\'est juste') + bouton('revoir', 'À revoir') + '</div>' +
        '<label class="sr-only" for="mptexte">Mon mot</label><textarea id="mptexte" class="txt" rows="4" maxlength="600" placeholder="' + esc(ph(choix)) + '">' + esc(ex ? ex.texte : '') + '</textarea>' +
        (ex ? '<p class="small" style="margin:0">Déjà donné le ' + esc(jourTxt(ex.date || ex.maj)) + ' : le nouveau le remplace.</p>' : ''),
      actions: [{ label: 'Envoyer', cls: 'btn', onClick: function (host, close) {
        var t = host.querySelector('#mptexte'), tx = t ? t.value.replace(/\s+/g, ' ').trim() : '', b = host.querySelector('.mbtns button[data-i="0"]'), tok = tokIci();
        if (!choix) { ui.toast('Choisissez « C\'est juste » ou « À revoir ».', true); return; }
        if (choix === 'revoir' && tx.length < 3) { ui.toast('Dites en quelques mots ce qui est à revoir.', true); if (t) t.focus(); return; }
        if (b) b.disabled = true;
        app.adultCall('retourMission', { episode: 'm1', poste: m.poste, situation: m.situation, variante: m.variante, avis: choix, texte: tx }).then(function (r) {
          var d = cache() || { retours: [] }, l = (d.retours || []).filter(function (x) { return x.id !== r.retour.id; });
          l.unshift(r.retour); setCache({ retours: l }, tok);
          versPage({ mp: 'avisOk', retour: { poste: r.retour.poste, situation: r.retour.situation, variante: r.retour.variante, avis: r.retour.avis } });
          close(true);
          ui.toast(r.nouveau ? 'Merci, avis envoyé' : 'Avis mis à jour');
        }).catch(function (e) {
          if (e.code === 'session') { close(null); return; }   // l'appli ramène à la connexion (et dit « Reconnectez-vous »)
          if (b) b.disabled = false; ui.toast(e.message, true);
        });
      } }, { label: 'Annuler', value: null, cls: 'btn2 grey' }],
      onOpen: function (host) {
        host.addEventListener('click', function (ev) {
          var o = ev.target.closest('[data-av]');
          if (!o) return;
          choix = o.getAttribute('data-av');
          Array.prototype.forEach.call(host.querySelectorAll('[data-av]'), function (x) { var on = x === o; x.classList.toggle('on', on); x.setAttribute('aria-pressed', String(on)); });
          var t = host.querySelector('#mptexte'); if (t) t.setAttribute('placeholder', ph(choix));
          if (choix === 'revoir' && t && !t.value.trim()) setTimeout(function () { t.focus(); }, 30);
        });
      }
    });
  }
})();
