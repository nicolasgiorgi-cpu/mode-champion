/* =========================================================
   Mode champion · M12 — règles du jeu (étoiles, XP, grades,
   badges, niveaux, ligues). Tout est recalculé à partir des
   séances et des records : rien n'est stocké en double.
   ========================================================= */
window.MC = window.MC || {};

MC.logic = (function () {
  var C = MC.CONTENT, CFG = MC.CONFIG;
  // ce qui est ouvert aux enfants et aux parents (voir MC.CONFIG.ENFANTS)
  function ouvert(k) { return !MC.ouvert || MC.ouvert(k); }

  // ---------- Dates (jour local, format AAAA-MM-JJ) ----------
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function iso(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parse(s) { var p = String(s).split('-'); return new Date(+p[0], +p[1] - 1, +p[2], 12); }
  var fakeToday = null;
  function today() { return fakeToday || iso(new Date()); }
  function addDays(s, n) { var d = parse(s); d.setDate(d.getDate() + n); return iso(d); }
  function dow(s) { return (parse(s).getDay() + 6) % 7; } // 0 = lundi … 6 = dimanche
  function monday(s) { return addDays(s, -dow(s)); }
  function daysBetween(a, b) { return Math.round((parse(b) - parse(a)) / 86400000); }
  function dayType(s) { return C.SEMAINE[dow(s)]; }

  // colonne du tableau (0..5) pour un jour de la semaine (vendredi = -1)
  var SLOT_OF_DOW = [0, 1, 2, 3, -1, 4, 5];
  function slotOf(seance) {
    if (seance.type === 'club') return dow(seance.date) === 2 ? 2 : 4;
    var j = C.JOURS[seance.type];
    return j ? j.slot : -1;
  }
  function isMaison(type) { return !!(C.JOURS[type] && C.JOURS[type].maison); }

  // ---------- Index par semaine ----------
  function weeks(seances) {
    var W = {};
    (seances || []).forEach(function (s) {
      var sl = slotOf(s);
      if (sl < 0) return;
      var m = monday(s.date);
      var w = W[m] || (W[m] = { mon: m, slots: [[], [], [], [], [], []] });
      w.slots[sl].push(s);
    });
    return W;
  }
  function weekInfo(W, mon) {
    var w = W[mon];
    var filled = [false, false, false, false, false, false], n = 0;
    if (w) for (var i = 0; i < 6; i++) if (w.slots[i].length) { filled[i] = true; n++; }
    return { mon: mon, filled: filled, stars: n, bonus: n === 6, slots: w ? w.slots : [[], [], [], [], [], []] };
  }

  // ---------- Série (étoiles d'affilée, le vendredi ne compte pas) ----------
  function streaks(W, seances) {
    var t = today();
    function filledOn(d) { var sl = SLOT_OF_DOW[dow(d)]; if (sl < 0) return null; var w = W[monday(d)]; return !!(w && w.slots[sl].length); }
    var cur = 0, d = t, first = true;
    for (var i = 0; i < 400; i++) {
      var f = filledOn(d);
      if (f === null) { d = addDays(d, -1); continue; }
      if (f) cur++;
      else if (!first) break;
      first = false;
      d = addDays(d, -1);
    }
    // meilleure série
    var best = 0, run = 0;
    var dates = (seances || []).map(function (s) { return s.date; }).sort();
    if (dates.length) {
      d = dates[0];
      var guard = 0;
      while (d <= t && guard++ < 800) {
        var f2 = filledOn(d);
        if (f2 === true) { run++; if (run > best) best = run; }
        else if (f2 === false && d !== t) run = 0;
        d = addDays(d, 1);
      }
    }
    return { cur: cur, best: Math.max(best, cur) };
  }

  // ---------- Cycles ----------
  function cycleAt(date) {
    var list = CFG.CYCLES, c = null;
    for (var i = 0; i < list.length; i++) if (list[i].debut <= date) c = { n: list[i].n, debut: list[i].debut, i: i };
    if (!c) c = { n: list[0].n, debut: list[0].debut, i: 0 };
    var next = list[c.i + 1];
    c.nbSemaines = next ? Math.max(8, Math.round(daysBetween(c.debut, next.debut) / 7)) : 8;
    c.fin = addDays(c.debut, c.nbSemaines * 7 - 1);
    c.semaine = Math.min(c.nbSemaines, Math.floor(daysBetween(c.debut, date) / 7) + 1);
    return c;
  }
  function board(W, cycle) {
    var t = today(), rows = [], total = 0;
    for (var w = 0; w < cycle.nbSemaines; w++) {
      var mon = addDays(cycle.debut, 7 * w), wi = weekInfo(W, mon), cells = [];
      for (var d = 0; d < 7; d++) {
        var date = addDays(mon, d), type = C.SEMAINE[d], sl = SLOT_OF_DOW[d], st;
        if (sl < 0) st = 'rest';
        else if (wi.filled[sl]) st = 'done';
        else if (date === t) st = 'today';
        else if (date < t) st = 'missed';
        else st = 'todo';
        cells.push({ date: date, type: type, st: st, color: C.JOURS[type].color });
      }
      var stars = wi.stars + (wi.bonus ? 1 : 0);
      total += stars;
      rows.push({ n: w + 1, mon: mon, cells: cells, stars: stars, bonus: wi.bonus, current: t >= mon && t <= addDays(mon, 6) });
    }
    return { rows: rows, total: total, max: cycle.nbSemaines * 7 };
  }

  // ---------- Records ----------
  function testDef(id) {
    for (var i = 0; i < C.TESTS.length; i++) if (C.TESTS[i].id === id) return C.TESTS[i];
    return C.DEFI_TESTS[id] || null;
  }
  function isSm(r) { return !!(r && r.extra && r.extra.sm); }
  function better(test, a, b) { // a meilleur que b ?
    if (b === null || b === undefined) return true;
    return test && test.moinsMieux ? a < b : a > b;
  }
  // meilleurs records par test (et par mode SM / normal)
  function bests(records, opts) {
    opts = opts || {};
    var out = {};
    (records || []).forEach(function (r) {
      if (opts.confirmed && r.statut !== 'ok') return;
      if (r.statut === 'refuse') return;
      var t = testDef(r.test), key = r.test + (isSm(r) ? ':sm' : '');
      if (!out[key] || better(t, r.valeur, out[key].valeur)) out[key] = r;
    });
    return out;
  }
  function bilanRecords(records, bilan) {
    var out = {};
    (records || []).forEach(function (r) { if (String(r.bilan) === String(bilan) && r.statut !== 'refuse') out[r.test] = r; });
    return out;
  }
  // (v75, lot E4) le bilan en cours = celui du cycle en cours (le bilan n clôt le cycle n ; avant le cycle 1, le bilan 0) :
  // il se remplit pendant tout le cycle, il n'a plus de date à attendre
  function currentBilan() {
    var t = today(), list = CFG.BILANS, cy = CFG.CYCLES;
    if (!cy || !cy.length || t < cy[0].debut) return list[0];
    var n = cycleAt(t).n;
    for (var i = 0; i < list.length; i++) if (list[i].n === n) return list[i];
    return list[list.length - 1];
  }
  function nextBilan() {
    var t = today(), list = CFG.BILANS;
    for (var i = 0; i < list.length; i++) if (list[i].date >= t) return list[i];
    return null;
  }

  // ---------- Niveau à partir d'un résultat de test ----------
  function levelFromTest(testId, valeur, extra) {
    var t = testDef(testId);
    if (!t || t.cle === undefined) return null;
    var v = Number(valeur);
    if (!isFinite(v)) return null;
    if (t.special === 'tract') {
      if (extra && extra.sm) { var s = t.sm.seuils; return v <= s[0] ? 1 : v <= s[1] ? 2 : 3; }
      if (v >= 5) return 3;
      var el = extra && extra.elastique, nb = extra && Number(extra.nbElastique);
      // élastiques Decathlon 10 / 20 / 30 kg (anciennement fin / moyen / fort)
      if (el === 'fin' || el === 'moyen' || el === '10' || el === '20') return 3;
      if ((el === 'fort' || el === '30') && nb >= 5) return 2;
      return 1;
    }
    if (!t.seuils) return null;
    if (t.moinsMieux) return v > t.seuils[0] ? 1 : v >= t.seuils[1] ? 2 : 3;
    return v <= t.seuils[0] ? 1 : v <= t.seuils[1] ? 2 : 3;
  }
  // niveaux proposés par un bilan : { cle: niveau }
  function levelsFromBilan(valeurs, current) {
    var out = {};
    valeurs.forEach(function (v) {
      var t = testDef(v.test);
      if (!t || !t.cle || !t.seuils && !t.special) return;
      var n = levelFromTest(v.test, v.valeur, v.extra);
      if (!n) return;
      var cur = (current && current[t.cle]) || 1;
      if (cur === 4 && n === 3) n = 4; // le N4 ne vient pas du bilan : on le garde
      out[t.cle] = n;
    });
    return out;
  }

  // ---------- Ressenti par clé de niveau dans une séance ----------
  function feelFor(seance, cle, niveau) {
    var d = seance.details || {};
    if (seance.mode === 'guidee' && d.exos) {
      var fs = [];
      d.exos.forEach(function (e) {
        var ex = C.EXOS[e.id];
        if (!ex || ex.cle !== cle || Number(e.niveau) !== niveau || !e.ressenti) return;
        fs.push(e.ressenti);
      });
      if (!fs.length) return null;
      if (fs.indexOf('dur') >= 0) return 'dur';
      if (fs.every(function (f) { return f === 'facile'; })) return 'facile';
      return 'bien';
    }
    if (seance.mode === 'rapide' && seance.ressenti) {
      var j = C.JOURS[seance.type];
      if (!j || !j.exos) return null;
      var has = j.exos.some(function (id) { return C.EXOS[id].cle === cle; });
      if (!has) return null;
      if (d.niveau && Number(d.niveau) !== niveau) return null;
      return seance.ressenti;
    }
    return null;
  }
  // propositions de changement de niveau
  function proposals(data) {
    var niv = (data.joueur && data.joueur.niveaux) || {};
    var out = [];
    Object.keys(C.CLES).forEach(function (cle) {
      if (cle === 'flamant') return;
      var cur = niv[cle] || 1, last = '';
      (data.journal || []).forEach(function (j) {
        if (!j.data) return;
        if ((j.type === 'niveau' || j.type === 'niveau_refus') && j.data.cle === cle && j.cree > last) last = j.cree;
        if (j.type === 'bilan_niveaux' && j.cree > last && (!j.data.niveaux || j.data.niveaux[cle] !== undefined)) last = j.cree;   // (v75) seulement les clés de cet envoi
      });
      var ses = (data.seances || []).filter(function (s) { return s.cree > last; }).sort(function (a, b) { return a.cree < b.cree ? 1 : -1; });
      var feels = [];
      for (var i = 0; i < ses.length && feels.length < 2; i++) {
        var f = feelFor(ses[i], cle, cur);
        if (f) feels.push(f);
      }
      if (feels.length < 2) return;
      if (feels[0] === 'facile' && feels[1] === 'facile' && cur < 4) out.push({ cle: cle, de: cur, a: cur + 1, sens: 'up' });
      if (feels[0] === 'dur' && feels[1] === 'dur' && cur > 1) out.push({ cle: cle, de: cur, a: cur - 1, sens: 'down' });
    });
    return out;
  }

  // ---------- Badges ----------
  // Champion : la 1re séance où un exercice a été réussi en niveau 4 (version complète, pas la mini)
  function n4Exploit(data) {
    var hit = null;
    (data.seances || []).forEach(function (s) {
      var d = s.details || {}, ok = false;
      var enMini = !!(d.options && d.options.mini);
      if (s.mode === 'guidee' && d.exos) ok = d.exos.some(function (e) { return Number(e.niveau) === 4 && e.fait && !(enMini && e.mini); });
      else if (isMaison(s.type) && Number(d.niveau) === 4) ok = true;
      if (ok && (!hit || s.date < hit.date)) hit = s;
    });
    return hit;
  }
  function badgesOf(data, W, st) {
    var recs = (data.records || []).filter(function (r) { return r.statut === 'ok'; });
    var res = {};
    function anyRec(test, cond) {
      var hit = null;
      recs.forEach(function (r) { if (r.test === test && cond(r) && (!hit || r.date < hit.date)) hit = r; });
      return hit;
    }
    C.BADGES.forEach(function (b) {
      var ok = null;
      if (b.id === 'accroche') ok = anyRec('susp', function (r) { return r.valeur >= b.seuil; });
      else if (b.id === 'cros') ok = anyRec('tract', function (r) { return isSm(r) ? r.valeur >= b.seuilSm : r.valeur >= b.seuil; });
      else if (b.id === 'capuozzo') ok = anyRec('corde', function (r) { return r.valeur >= b.seuil; });
      else if (b.id === 'roc') ok = anyRec('planche', function (r) { return r.valeur >= b.seuil; });
      else if (b.id === 'flamant') ok = anyRec('flamant', function (r) { return r.valeur >= b.seuil; });
      else if (b.id === 'meafou') ok = anyRec('squats_affilee', function (r) { return r.valeur >= b.seuil; }) || anyRec('squats', function (r) { return r.valeur >= b.seuil; });
      else if (b.id === 'dupont') {
        var nav = recs.filter(function (r) { return r.test === 'navette'; }).sort(function (a, c) { return a.date < c.date ? -1 : a.date > c.date ? 1 : (a.cree < c.cree ? -1 : 1); });
        if (nav.length >= 2) { var f = nav[0].valeur; for (var i = 1; i < nav.length; i++) if (nav[i].valeur < f) { ok = nav[i]; break; } }
      } else if (b.id === 'champion') {
        ok = n4Exploit(data);
      } else if (b.equipe) {
        // (v76, lot E6) un badge pour tous : la jauge du défi d'équipe pleine (le serveur le dit, défis finis compris)
        var de = (data.defisEquipe || []).filter(function (x) { return x.id === b.equipe; })[0];
        // (relecture v76) un défi fini sans jauge pleine : son badge disparaît des trophées (et du compte des badges)
        if (de && de.fini && !de.plein) { res[b.id] = { earned: false, tier: 0, cache: true }; return; }
        ok = de && de.plein ? { date: de.date || '' } : null;
      } else if (b.paliers) {
        // nombre de jours différents avec une séance de ce type
        var jours = {}, dates = [];
        (data.seances || []).forEach(function (s) { if (s.type === b.jour && !jours[s.date]) { jours[s.date] = 1; dates.push(s.date); } });
        dates.sort();
        var n = dates.length, tier = 0;
        b.paliers.forEach(function (p, i) { if (n >= p) tier = i + 1; });
        var nxt = b.paliers[tier] || null;
        res[b.id] = {
          earned: tier > 0, tier: tier, count: n, date: tier ? dates[b.paliers[tier - 1] - 1] : '',
          next: nxt, prog: nxt ? Math.min(n, nxt) + ' / ' + nxt : n + ' séances'
        };
        return;
      } else if (b.id === 'legende') {
        CFG.CYCLES.forEach(function (c) { var cy = cycleAt(c.debut); if (board(W, cy).total >= 56) ok = { date: c.debut }; });
      } else if (b.id === 'premiere') { if (st.totalStars >= 1) ok = { date: st.firstDate }; }
      else if (b.id === 'parfaite') { if (st.perfectWeeks >= 1) ok = { date: st.firstPerfect }; }
      else if (b.id === 'serie7') { if (st.bestStreak >= 7) ok = { date: '' }; }
      else if (b.id === 'fidele') { if (st.maison >= 25) ok = { date: '' }; }
      else if (b.mission) {
        var mf = missionFaite(data, b.mission);
        if (mf) ok = { date: mf.date || '' };
        else { res[b.id] = { earned: false, tier: 0, prog: 'Mission à faire' }; return; }
      }
      res[b.id] = ok ? { earned: true, tier: 1, date: ok.date || '' } : { earned: false, tier: 0 };
    });
    // progression pour les badges de régularité
    res.serie7.prog = Math.min(st.bestStreak, 7) + ' / 7';
    res.fidele.prog = Math.min(st.maison, 25) + ' / 25';
    return res;
  }

  // « poste » et « copains » : deux missions rangées sur la même ligne « jeu10 » (voir js/missions.js)
  function missionFaite(data, id) {
    if (id === 'poste' || id === 'copains') {
      var j = missionOf(data, 'jeu10'), r = (j && j.reponses) || {};
      var ok = id === 'poste' ? !!(r.postes && r.postes.length) : !!r.copainsFait;
      return ok ? { date: String((j.faite && j.date) || j.maj || j.cree || '').slice(0, 10) } : null;
    }
    var mi = missionOf(data, id);
    return mi && mi.faite ? { date: mi.date || '' } : null;
  }
  function missionOf(data, id) {
    var l = (data && data.missions) || [];
    for (var i = 0; i < l.length; i++) if (l[i].mission === id) return l[i];
    return null;
  }

  // ---------- XP et grades ----------
  function gradeOf(xp) {
    var g = 0;
    for (var i = 0; i < C.GRADES.length; i++) if (xp >= C.GRADES[i].xp) g = i;
    var cur = C.GRADES[g], nxt = C.GRADES[g + 1] || null;
    return { i: g, nom: cur.nom, xp: cur.xp, next: nxt, pct: nxt ? Math.min(100, Math.round((xp - cur.xp) / (nxt.xp - cur.xp) * 100)) : 100 };
  }

  // ---------- Tout le profil d'un joueur ----------
  function compute(data) {
    var X = C.XP, seances = data.seances || [], W = weeks(seances);
    var xp = 0, totalStars = 0, perfectWeeks = 0, maison = 0, firstDate = '', firstPerfect = '';
    Object.keys(W).sort().forEach(function (mon) {
      var wi = weekInfo(W, mon);
      for (var i = 0; i < 6; i++) {
        var list = wi.slots[i];
        if (!list.length) continue;
        var hasHome = list.some(function (s) { return isMaison(s.type); });
        var hasClub = list.some(function (s) { return s.type === 'club'; });
        if (i <= 3 && hasHome) { xp += X.seance; maison++; }
        if ((i === 2 || i === 4) && hasClub) xp += X.club;
        if (i === 5) xp += X.recup;
        var d0 = list.map(function (s) { return s.date; }).sort()[0];
        if (!firstDate || d0 < firstDate) firstDate = d0;
      }
      totalStars += wi.stars + (wi.bonus ? 1 : 0);
      if (wi.bonus) { xp += X.bonus; perfectWeeks++; if (!firstPerfect) firstPerfect = addDays(mon, 6); }
    });
    // niveaux montés : des XP seulement quand on dépasse le plus haut niveau déjà atteint sur cet exercice
    // (redescendre puis remonter ne rapporte rien ; les niveaux réglés par le bilan ou un adulte comptent comme atteints)
    var maxLv = {};
    function reach(cle, n) { n = Number(n) || 1; if (n > (maxLv[cle] || 1)) maxLv[cle] = n; }
    (data.journal || []).slice().sort(function (a, b) { return (a.cree || a.date || '') < (b.cree || b.date || '') ? -1 : 1; }).forEach(function (j) {
      var d = j.data || {};
      if (j.type === 'bilan_niveaux' && d.niveaux) Object.keys(d.niveaux).forEach(function (c) { reach(c, d.niveaux[c]); });
      else if (j.type === 'niveau_adulte' && d.changes) Object.keys(d.changes).forEach(function (c) { reach(c, d.changes[c].de); reach(c, d.changes[c].a); });
      else if (j.type === 'niveau' && d.cle) {
        reach(d.cle, d.de);
        if (d.a > d.de && d.a > (maxLv[d.cle] || 1)) xp += X.niveau;
        reach(d.cle, d.a);
      }
    });
    // premiers pas réussis (une seule fois)
    if ((data.journal || []).some(function (j) { return j.type === 'premiers_pas'; })) xp += X.premiersPas || 0;
    // missions accomplies : la mission spéciale (XP.mission), les missions du groupe (leurs propres XP, gardés sur la ligne)
    (data.missions || []).forEach(function (m) {
      if (m.mission === 'jeu10') {   // 2 missions sur cette ligne : le poste, puis les copains
        var r = m.reponses || {};
        if (r.postes && r.postes.length) xp += X.mission || 0;
        if (r.copainsFait && ouvert('copains')) xp += X.mission || 0;
        return;
      }
      if (!m.faite) return;
      if (!ouvert('missionsEducs')) return;   // V1 : les missions des éducs ne sont pas ouvertes aux enfants
      if (m.reponses && m.reponses.xp !== undefined) xp += Number(m.reponses.xp) || 0;
      else xp += X.mission || 0;
    });
    // (v94) missions de poste : les XP gardés sur la ligne par le serveur (15 par étape, 75 au plus, au premier passage)
    (data.missionsPoste || []).forEach(function (m) { xp += Math.max(0, Math.min(75, Number(m.xp) || 0)); });
    // étoiles Skills validées par un éduc
    // (V1, 28/10) tant que les Skills ne sont pas ouverts aux enfants, leurs XP attendent : ils arriveront d'un coup à l'ouverture
    var nbEtoiles = (data.etoiles || []).length;
    if (ouvert('skills')) {
      xp += nbEtoiles * (X.etoile || 0);
      // (Skills v2) une étoile qui brille (vue au plateau) rapporte en plus
      xp += (data.etoiles || []).filter(function (e) { return !!e.brille; }).length * (X.brille || 0);
    }
    // records battus (confirmés)
    var recOk = (data.records || []).filter(function (r) { return r.statut === 'ok'; }).sort(function (a, b) { return (a.date + a.cree) < (b.date + b.cree) ? -1 : 1; });
    var best = {}, recordsBattus = 0, jourTente = {};
    recOk.forEach(function (r) {
      var k = r.test + (isSm(r) ? ':sm' : ''), t = testDef(r.test);
      var bat = best[k] !== undefined && better(t, r.valeur, best[k]);
      if (bat) { xp += X.record; recordsBattus++; }
      else if (r.bilan === 'defi') jourTente[r.date] = 1;   // (v74, E3) une tentative qui ne bat pas le record : +10 XP, une fois par jour
      if (best[k] === undefined || better(t, r.valeur, best[k])) best[k] = r.valeur;
    });
    xp += Object.keys(jourTente).length * (X.tentative || 0);
    // (v75, lot E4) un bilan complet : les 12 épreuves faites dans un cycle (une fois par cycle)
    var bilansComplets = 0;
    (CFG.CYCLES || []).forEach(function (cy) { if (cy.n >= GRILLE_DEPUIS && cy.debut <= today() && bilanCycle(data.records, cy.n).faitsOk >= C.TESTS.length) bilansComplets++; });
    xp += bilansComplets * (X.bilanComplet || 0);
    var sk = streaks(W, seances);
    var st = { totalStars: totalStars, perfectWeeks: perfectWeeks, maison: maison, bestStreak: sk.best, firstDate: firstDate, firstPerfect: firstPerfect };
    var badges = badgesOf(data, W, st);
    var nbBadges = 0, nbPaliers = 0;
    Object.keys(badges).forEach(function (k) { if (badges[k].earned) { nbBadges++; nbPaliers += badges[k].tier || 1; } });
    var nbBadgesTot = C.BADGES.filter(function (b) { return !(badges[b.id] && badges[b.id].cache); }).length;
    xp += nbPaliers * X.badge; // chaque palier (bronze, argent, or) rapporte comme un badge
    var cy = cycleAt(today());
    var bd = board(W, cy);
    var thisWeek = weekInfo(W, monday(today()));
    return {
      W: W, xp: xp, bilansComplets: bilansComplets, grade: gradeOf(xp), stars: totalStars, streak: sk.cur, bestStreak: sk.best, maison: maison,
      perfectWeeks: perfectWeeks, badges: badges, nbBadges: nbBadges, nbBadgesTot: nbBadgesTot, recordsBattus: recordsBattus,
      cycle: cy, board: bd, week: thisWeek, niveaux: (data.joueur && data.joueur.niveaux) || {},
      bests: bests(data.records, {}), bestsOk: bests(data.records, { confirmed: true }),
      proposals: proposals(data), seancesCount: seances.length, etoilesSkills: nbEtoiles
    };
  }
  function niveau(data, cle) { return ((data.joueur && data.joueur.niveaux) || {})[cle] || 1; }
  // niveau « principal » d'une séance (le plus fréquent parmi ses exercices)
  function dayLevel(niveaux, type) {
    var j = C.JOURS[type];
    if (!j || !j.exos) return 1;
    var count = {}, bestN = 1, bestC = 0;
    j.exos.forEach(function (id) { var n = niveaux[C.EXOS[id].cle] || 1; count[n] = (count[n] || 0) + 1; if (count[n] > bestC || (count[n] === bestC && n > bestN)) { bestC = count[n]; bestN = n; } });
    return bestN;
  }

  // ---------- Classement par ligue ----------
  function league(L, meId, testId, mode) {
    var t = testDef(testId), cle = t.cle, me = null;
    L.joueurs.forEach(function (p) { if (p.id === meId) me = p; });
    var mySm = !!(t.sm && me && me.materiel === 'mini');
    var lv = function (p) { return (p.niveaux && p.niveaux[cle]) || 1; };
    var myLv = me ? lv(me) : 1;
    // valeurs par joueur
    var vals = {};
    L.records.forEach(function (r) {
      if (r.test !== testId || r.statut !== 'ok') return;
      if (t.sm && isSm(r) !== mySm) return;
      (vals[r.joueurId] = vals[r.joueurId] || []).push(r);
    });
    var rows = [];
    L.joueurs.forEach(function (p) {
      var rs = vals[p.id];
      if (!rs || !rs.length) return;
      rs.sort(function (a, b) { return (a.date + a.cree) < (b.date + b.cree) ? -1 : 1; });
      var first = rs[0].valeur, b = null;
      rs.forEach(function (r) { if (b === null || better(t, r.valeur, b)) b = r.valeur; });
      var prog = rs.length >= 2 ? (t.moinsMieux ? first - b : b - first) : null;
      rows.push({ p: p, lv: lv(p), best: b, prog: prog, n: rs.length });
    });
    // ligue : même niveau, élargie aux niveaux voisins si trop peu de joueurs
    var lo = myLv, hi = myLv, min = CFG.LIGUE_MIN || 5;
    function inLeague(r) { return r.lv >= lo && r.lv <= hi; }
    var guard = 0;
    while (rows.filter(inLeague).length < min && (lo > 1 || hi < 4) && guard++ < 6) {
      if (lo > 1 && (guard % 2 === 1 || hi >= 4)) lo--; else if (hi < 4) hi++; else lo--;
    }
    var list = rows.filter(inLeague);
    if (mode === 'prog') {
      list = list.filter(function (r) { return r.prog !== null; });
      list.sort(function (a, b) { return b.prog - a.prog; });
    } else {
      list.sort(function (a, b) { return t.moinsMieux ? a.best - b.best : b.best - a.best; });
    }
    var rank = 0, prev = null;
    list.forEach(function (r, i) { var v = mode === 'prog' ? r.prog : r.best; if (v !== prev) rank = i + 1; prev = v; r.rank = rank; });
    return { lo: lo, hi: hi, myLv: myLv, rows: list, sm: mySm, test: t };
  }

  // (v73, lot E5) les podiums de toute l'équipe (n'importe qui peut gagner) ; rang partagé en cas d'égalité
  function rangs(rows, cle) {
    var rank = 0, prev = null;
    rows.forEach(function (r, i) { var v = cle(r); if (v !== prev) rank = i + 1; prev = v; r.rank = rank; });
    return rows;
  }
  // Progrès du mois : le nombre de fois où il a battu son record ces 30 derniers jours (résultats qui comptent,
  // comme « Ça bouge ») ; à égalité, le plus gros progrès en pourcentage (sur chaque épreuve, du repère à son
  // meilleur du mois, additionnés). Un 1er résultat n'est pas un progrès.
  function progresMois(L, jour) {
    var depuis = addDays(jour || today(), -30), par = {};
    (L.records || []).forEach(function (r) {
      if (r.statut !== 'ok' || !testDef(r.test)) return;
      var k = r.joueurId + '|' + r.test + '|' + (isSm(r) ? 1 : 0);
      (par[k] = par[k] || []).push(r);
    });
    var gens = {};
    (L.joueurs || []).forEach(function (p) { gens[p.id] = { p: p, n: 0, pct: 0 }; });
    Object.keys(par).forEach(function (k) {
      var l = par[k], t = testDef(l[0].test), avant = null, mois = null, g = gens[l[0].joueurId];
      if (!g) return;
      // dans l'ordre : le meilleur d'avant le mois sert de repère ; s'il n'y en a pas, le 1er résultat du mois ;
      // chaque résultat du mois qui bat le meilleur jusque-là est un record battu
      l.sort(function (a, b) { return (a.date + (a.cree || '')) < (b.date + (b.cree || '')) ? -1 : 1; });
      var n = 0;
      l.forEach(function (r) {
        var v = Number(r.valeur);
        if (!isFinite(v)) return;
        if (r.date < depuis || avant === null) { if (avant === null || better(t, v, avant)) avant = v; return; }
        if (better(t, v, mois === null ? avant : better(t, mois, avant) ? mois : avant)) n++;
        if (mois === null || better(t, v, mois)) mois = v;
      });
      if (!n) return;
      g.n += n;
      g.pct += avant ? Math.abs(mois - avant) / Math.abs(avant) : 1;
    });
    var rows = Object.keys(gens).map(function (id) { return gens[id]; }).filter(function (g) { return g.n > 0; });
    rows.forEach(function (g) { g.pct = Math.round(g.pct * 100); });
    rows.sort(function (a, b) { return b.n - a.n || b.pct - a.pct; });
    return rangs(rows, function (r) { return r.n + '|' + r.pct; });
  }
  // Régularité : les étoiles des 4 dernières semaines (celle-ci comprise), bonus de la semaine parfaite compris
  function regularite(L, jour) {
    var t = jour || today(), mon0 = addDays(monday(t), -21), par = {};
    (L.seances || []).forEach(function (s) { if (s.date >= mon0 && s.date <= t) (par[s.joueurId] = par[s.joueurId] || []).push(s); });
    var rows = (L.joueurs || []).map(function (p) {
      var W = weeks(par[p.id] || []), n = 0;
      for (var w = 0; w < 4; w++) { var wi = weekInfo(W, addDays(mon0, w * 7)); n += wi.stars + (wi.bonus ? 1 : 0); }
      return { p: p, etoiles: n };
    }).filter(function (r) { return r.etoiles > 0; });
    rows.sort(function (a, b) { return b.etoiles - a.etoiles; });
    return rangs(rows, function (r) { return r.etoiles; });
  }
  // le podium (les rangs 1 à 3, ex aequo compris), puis « toi et tes voisins » (celui devant, toi, celui derrière) :
  // jamais le bas du tableau. rows : les lignes classées, avec leur rang (rank) ; mi : la place de l'enfant (-1 : pas classé)
  function podiumVoisins(rows, mi) {
    var keep = {}, n = rows.length;
    rows.forEach(function (r, k) { if (r.rank <= 3) keep[k] = 1; });
    if (mi >= 0) [mi - 1, mi, mi + 1].forEach(function (k) { if (k >= 0 && k < n) keep[k] = 1; });
    return keep;
  }

  // ---------- (v75, lot E4) le bilan qui se remplit ----------
  // Le bilan d'un cycle n : pour chaque épreuve, le meilleur des lignes « bilan n » et des tentatives (défis) datées dans
  // le cycle ; un résultat retiré par la famille ne compte pas ; un exploit en attente remplit sa case (à part, en attente).
  // Pas de nouvelle table : tout se calcule à partir des records. Décision de Nicolas : validé le 10/11.
  // La grille démarre avec le cycle 2 (16/11/2026) : le Bilan 1 clôt le cycle 1 avant que le record du jour existe (revue du 09/11)
  var GRILLE_DEPUIS = 2, EPREUVE = {};
  C.TESTS.forEach(function (t) { EPREUVE[t.id] = 1; });
  function cycleDef(n) {
    var list = CFG.CYCLES || [];
    for (var i = 0; i < list.length; i++) if (list[i].n === n) return cycleAt(list[i].debut);
    return null;
  }
  function bilanCycle(records, n) {
    var c = cycleDef(n), cases = {}, faits = 0;
    (records || []).forEach(function (r) {
      if (r.statut === 'refuse') return;
      var t = testDef(r.test);
      if (!t || !EPREUVE[r.test]) return;   // (relecture) les 12 épreuves du bilan seulement (pas le défi Meafou)
      if (!(String(r.bilan) === String(n) || (n >= GRILLE_DEPUIS && r.bilan === 'defi' && c && r.date >= c.debut && r.date <= c.fin))) return;
      var cs = cases[r.test] = cases[r.test] || { ok: null, att: null }, k = r.statut === 'ok' ? 'ok' : 'att';
      if (!cs[k] || (isSm(cs[k]) === isSm(r) ? better(t, Number(r.valeur), Number(cs[k].valeur)) : !isSm(r))) cs[k] = r;
    });
    var faitsOk = 0;
    Object.keys(cases).forEach(function (k) { faits++; if (cases[k].ok) faitsOk++; });
    // faitsOk : les cases qui comptent déjà (un exploit en attente remplit sa case, mais ses XP attendent la confirmation)
    return { n: n, cycle: c, cases: cases, faits: faits, faitsOk: faitsOk, tot: C.TESTS.length };
  }
  // les bilans de la saison, une ligne par épreuve et par bilan : le bilan 0 tel quel, puis chaque cycle commencé
  // (pour « Ma progression » et le suivi des éducs : une valeur par épreuve et par cycle)
  function recordsParCycle(records) {
    var out = (records || []).filter(function (r) { return String(r.bilan) === '0' && r.statut !== 'refuse'; }), t = today();
    (CFG.CYCLES || []).forEach(function (cy) {
      if (cy.debut > t) return;
      var B = bilanCycle(records, cy.n);
      Object.keys(B.cases).forEach(function (id) {
        var cs = B.cases[id], r = cs.ok || cs.att;
        out.push({ id: r.id, joueurId: r.joueurId, bilan: String(cy.n), test: id, valeur: r.valeur, extra: r.extra || null, statut: cs.ok ? 'ok' : r.statut, exploit: r.exploit || '', date: r.date, cree: r.cree });
      });
    });
    return out;
  }

  // ---------- (v76, lot E6) les compteurs ----------
  // Les répétitions (ou les secondes) de chaque exercice compté, dans les séances guidées depuis une date (le début de la saison).
  // Mêmes règles que la jauge d'équipe au serveur (repsExo dans js/core.js) : une dose « par jambe » ou « par côté » compte les deux,
  // une série de plus de 100 répétitions (ou 600 s) est écartée ; la variante mini matériel ne compte pas quand c'est un autre mouvement.
  var SERIE_MAX = 100, SERIE_MAX_S = 600;
  function repsExo(e, temps) {
    if (!e || !Array.isArray(e.series)) return 0;
    var k = /\/ (jambe|côté)$/.test(String(e.dose || '')) ? 2 : 1, n = 0;
    e.series.forEach(function (v) { v = Number(v); if (isFinite(v) && v > 0 && v <= (temps ? SERIE_MAX_S : SERIE_MAX)) n += Math.round(v) * k; });
    return n;
  }
  function compteurs(seances, depuis) {
    var tot = {}, par = {};
    C.COMPTEURS.forEach(function (c) { par[c.exo] = c; });
    (seances || []).forEach(function (s) {
      if (s.mode !== 'guidee' || !s.details || !Array.isArray(s.details.exos) || (depuis && s.date < depuis)) return;
      s.details.exos.forEach(function (e) {
        var c = e && par[e.id];
        if (!c || (c.sansMini && e.mini)) return;
        var n = repsExo(e, c.temps);
        if (n) tot[e.id] = (tot[e.id] || 0) + n;
      });
    });
    return C.COMPTEURS.map(function (c) { return { exo: c.exo, nom: c.nom, temps: !!c.temps, n: tot[c.exo] || 0 }; }).filter(function (c) { return c.n > 0; });
  }

  // ---------- (v74, lot E3) le record du jour ----------
  // Une épreuve par jour de séance à la maison, liée au thème du jour (lundi le haut du corps, mardi l'explosivité,
  // mercredi le cardio, jeudi les jambes) ; les 12 épreuves tournent en 4 semaines. Décisions de Nicolas (10/11) :
  // une tentative par épreuve et par jour, deux épreuves par jour au plus (le serveur le vérifie aussi, js/core.js).
  var DU_JOUR = { cros: ['susp', 'tract', 'pompes', 'planche'], capuozzo: ['saut', 'navette', 'corde'], dupont: ['corde1', 'burpees'], meafou: ['squats', 'chaise', 'flamant'] };
  var TENTATIVES_JOUR = 2;
  // les épreuves tentées ce jour-là (défis et records du jour, sauf ceux que la famille a retirés)
  function tentativesDu(records, jour) {
    var out = [];
    (records || []).forEach(function (r) { if (r.bilan === 'defi' && r.date === jour && r.statut !== 'refuse' && out.indexOf(r.test) < 0) out.push(r.test); });
    return out;
  }
  // '' = il peut tenter l'épreuve aujourd'hui ; 'fait' = déjà tentée ; 'plein' = deux épreuves déjà tentées
  function peutTenter(records, testId, jour) {
    var faites = tentativesDu(records, jour || today());
    return faites.indexOf(testId) >= 0 ? 'fait' : faites.length >= TENTATIVES_JOUR ? 'plein' : '';
  }
  // l'épreuve du jour : { test, type, etat } (etat : '' | 'fait' | 'plein') ; null le vendredi et le week-end
  function recordDuJour(records, jour) {
    var d = jour || today(), type = C.SEMAINE[dow(d)], l = DU_JOUR[type];
    if (!l) return null;
    var k = Math.floor(daysBetween('2026-01-05', monday(d)) / 7), i0 = ((k % l.length) + l.length) % l.length, rot = l.slice(i0).concat(l.slice(0, i0));
    // (v75, lot E4) d'abord une épreuve du thème pas encore faite dans le cycle : le bilan se remplit en 4 semaines.
    // Le choix ne regarde que ce qui était fait avant aujourd'hui, pour ne pas changer d'épreuve dans la journée.
    var avant = (records || []).filter(function (r) { return r.date < d; }), cn = cycleAt(d).n, fait = cn >= GRILLE_DEPUIS ? bilanCycle(avant, cn).cases : {};
    var id = rot.filter(function (x) { return !fait[x]; })[0] || rot[0];
    return { test: id, type: type, etat: peutTenter(records, id, d) };
  }

  // Classement de tout le groupe sur une épreuve (vue des éducs), filtré sur un niveau (0 = tous)
  function ranking(L, testId, mode, lvFilter, sm) {
    var t = testDef(testId), cle = t.cle, vals = {}, rows = [];
    L.records.forEach(function (r) {
      if (r.test !== testId || r.statut !== 'ok') return;
      if (t.sm && isSm(r) !== !!sm) return;
      (vals[r.joueurId] = vals[r.joueurId] || []).push(r);
    });
    L.joueurs.forEach(function (p) {
      var rs = vals[p.id], lv = (p.niveaux && p.niveaux[cle]) || 1;
      if (!rs || !rs.length || (lvFilter && lv !== lvFilter)) return;
      rs.sort(function (a, b) { return (a.date + a.cree) < (b.date + b.cree) ? -1 : 1; });
      var first = rs[0].valeur, b = null;
      rs.forEach(function (r) { if (b === null || better(t, r.valeur, b)) b = r.valeur; });
      rows.push({ p: p, lv: lv, best: b, prog: rs.length >= 2 ? (t.moinsMieux ? first - b : b - first) : null, n: rs.length });
    });
    if (mode === 'prog') { rows = rows.filter(function (r) { return r.prog !== null; }); rows.sort(function (a, b) { return b.prog - a.prog; }); }
    else rows.sort(function (a, b) { return t.moinsMieux ? a.best - b.best : b.best - a.best; });
    var rank = 0, prev = null;
    rows.forEach(function (r, i) { var v = mode === 'prog' ? r.prog : r.best; if (v !== prev) rank = i + 1; prev = v; r.rank = rank; });
    return { rows: rows, test: t };
  }

  return {
    ranking: ranking,
    today: today, addDays: addDays, dow: dow, monday: monday, daysBetween: daysBetween, dayType: dayType, iso: iso,
    slotOf: slotOf, weeks: weeks, weekInfo: weekInfo, cycleAt: cycleAt, board: board,
    testDef: testDef, isSm: isSm, better: better, bests: bests, bilanRecords: bilanRecords, currentBilan: currentBilan, nextBilan: nextBilan,
    levelFromTest: levelFromTest, levelsFromBilan: levelsFromBilan, proposals: proposals, compute: compute, gradeOf: gradeOf,
    niveau: niveau, dayLevel: dayLevel, league: league, progresMois: progresMois, regularite: regularite, podiumVoisins: podiumVoisins,
    recordDuJour: recordDuJour, peutTenter: peutTenter, tentativesDu: tentativesDu, DU_JOUR: DU_JOUR, TENTATIVES_JOUR: TENTATIVES_JOUR,
    bilanCycle: bilanCycle, recordsParCycle: recordsParCycle, cycleDef: cycleDef, GRILLE_DEPUIS: GRILLE_DEPUIS, compteurs: compteurs,
    _setToday: function (d) { fakeToday = d; }
  };
})();
