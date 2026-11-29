# (v94) Mission 1 « Défendre » : la page des missions de poste (missions-postes/index.html), seule puis dans une fenêtre de l'appli.
# - Les 8 postes se jouent de bout en bout (Place-toi, Caméra joueur — l'arrière : ses 2 décisions —, Le choix, Le geste, Mon objectif, la fin),
#   sans erreur de page, sans défilement (les écrans de jeu tiennent : 390 844, 390 664, 375 600, 360 640), le surnom tient en largeur.
# - Le médaillon « vu du dessus » dès l'image 1 et sur le mauvais geste ; les choix de l'arrière grisés pendant l'action.
# - Enfant (dans une fenêtre du même site, ?enfant=1) : « pret », puis l'appli envoie « init » ; chaque étape part une fois, au premier passage,
#   jamais quand on rejoue ; la reprise commence à la première étape pas faite ; sans poste : « Demande ton poste à ton éduc ».
# Site de démo (sh tests/mkdemo.sh), puis : python3 tests/e2e_mission1.py 390 844 (et 390 664 · 375 600 · 360 640 · 1180 820 · 820 1180)
import sys, os, json
from playwright.sync_api import sync_playwright
BASE = os.environ.get('BASE', 'http://localhost:8899/missions-postes/index.html')
W, H = (int(sys.argv[1]), int(sys.argv[2])) if len(sys.argv) > 2 else (390, 844)
POSTES = ['pil', 'tal', 'l3', 'm9', 'o10', 'ctr', 'ail', 'arr']
res = []; errs = []
def check(n, c, i=''): res.append((n, c)); print(('OK  ' if c else 'BAD ') + n, '' if c else i)
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': W, 'height': H}, is_mobile=W < 700, has_touch=True); pg = ctx.new_page()
    pg.on('pageerror', lambda e: errs.append(str(e)))
    ev = pg.evaluate
    # rien ne défile : ni la page, ni la zone de jeu
    tient = lambda: ev("(function(){var p=document.querySelector('.play')||document.querySelector('main'); return Math.max(document.documentElement.scrollHeight,document.body.scrollHeight)-innerHeight<=1 && (!p||p.scrollHeight-p.clientHeight<=1) && document.scrollingElement.scrollWidth<=document.documentElement.clientWidth+1})()")
    clic = lambda s: pg.click(s)
    pg.goto(BASE + '?v=94'); pg.wait_for_timeout(500)
    check('page seule : le choix du poste, prénom « Champion »', pg.query_selector('[data-act=post]') is not None and ev('MQ.MODE') == 'seule')
    for po in POSTES:
        ev("MQ.setPost('%s'); MQ.go('intro')" % po); pg.wait_for_timeout(150)
        check(po + ' · accroche : le surnom tient, « 5’ », Champion', ev("(function(h){return h.scrollWidth<=h.clientWidth+1})(document.getElementById('nick'))") and '5’' in pg.text_content('.stats') and 'Champion' in pg.text_content('main'))
        clic('[data-act=start]'); pg.wait_for_timeout(150); clic('.cta [data-act=ready]'); pg.wait_for_timeout(700)
        ev("(function(){var sc=MQ.sc()[0]; MQ.S.pos=sc.ideal||sc.start; document.getElementById('valid').disabled=false;})()")
        clic('#valid'); pg.wait_for_timeout(250)
        check(po + ' · Place-toi : bonne place à la place idéale, l\'écran tient', ev('MQ.S.res.s1') == 'ok' and tient(), ev('MQ.S.res.s1'))
        ev('MQ.S.done=true'); ev("MQ.go('cj')"); pg.wait_for_timeout(250)
        check(po + ' · Caméra joueur : la consigne', 'Touche JEU ! quand le ballon sort du ruck' in pg.inner_text('#plq').replace(' ', ' ') if po != 'arr' else True)
        if po == 'arr':
            clic('[data-act=argo]'); pg.wait_for_timeout(300)
            check('arr · les choix se voient, grisés, pendant l\'action', ev("document.querySelectorAll('.chx.off button[disabled]').length") == 2)
            for si in range(2):
                pg.wait_for_function("MQ.ar().ph==='decide'", timeout=15000); pg.wait_for_timeout(200)
                check('arr · décision %d : les choix allumés, l\'écran tient' % (si + 1), ev("document.querySelectorAll('.chx:not(.off) button:not([disabled])').length") >= 2 and tient())
                k = ev("(function(){var A=MQ.ar(); return %s})()" % ("'balle'" if si == 0 else "'exter'"))
                clic('[data-act=arpick][data-k=%s]' % k)
                pg.wait_for_function("MQ.ar().ph==='verdict'", timeout=15000); pg.wait_for_timeout(150)
                if si == 0:
                    clic('[data-act=arredo]'); pg.wait_for_function("MQ.ar().ph==='decide'", timeout=15000); clic('[data-act=arpick][data-k=rideau]')
                    pg.wait_for_function("MQ.ar().ph==='verdict'", timeout=15000)
                    check('arr · rejouer ne change pas la première réponse', ev('MQ.ar().res[0]') == 'ok' and ev('MQ.ar().ch[0]') == 'balle')
                    clic('[data-act=arnext]')
            check('arr · la caméra joueur : à revoir (2e décision ratée)', ev('MQ.S.res.cj') == 'near')
        else:
            clic('[data-act=cjgo]'); pg.wait_for_function("MQ.cj().ph==='wait'", timeout=8000)
            pg.wait_for_function("MQ.cj().d>=MQ.cj().tOut+.05", timeout=8000); ev('MQ.cjTap()')
            pg.wait_for_function("['freeze','end'].indexOf(MQ.cj().ph)>=0", timeout=15000)
            if ev('MQ.cj().ph') == 'freeze':
                pg.wait_for_timeout(700); ev("MQ.cjAnswer('hanches')"); pg.wait_for_timeout(150); clic('[data-act=cjcont]')
            pg.wait_for_function("MQ.cj().ph==='end'", timeout=15000); pg.wait_for_timeout(150)
            check(po + ' · Caméra joueur : « Jeu ! » pile, réussi, l\'écran tient', ev('MQ.S.res.cj') == 'ok' and tient(), ev('MQ.S.res.cj'))
        clic('[data-act=next]'); pg.wait_for_timeout(150); clic('.cta [data-act=ready]'); pg.wait_for_timeout(700)
        k = ev("MQ.sc()[1].choices.filter(function(c){return c.v==='ok'})[0].k"); clic('.ch[data-act=pick][data-k=%s]' % k); pg.wait_for_timeout(250)
        check(po + ' · Le choix : bonne réponse, l\'écran tient', ev('MQ.S.res.s2') == 'ok' and tient())
        ev('MQ.S.done=true'); ev("MQ.go('geste')"); pg.wait_for_timeout(2600)
        check(po + ' · Le geste, image 1 : le médaillon « vu du dessus », l\'écran tient', 'TA TÊTE SUR LE CÔTÉ' in pg.inner_html('#gsv') and tient())
        if po == 'pil':
            clic('[data-act=gbad]'); pg.wait_for_timeout(2600)
            check('le mauvais geste : la tête au milieu, barrée', 'TA TÊTE AU MILIEU' in pg.inner_html('#gsv') and tient()); clic('[data-act=gbad]')
        clic('[data-act=gnext]'); pg.wait_for_timeout(300); clic('[data-act=gnext]'); pg.wait_for_timeout(300); clic('[data-act=gnext]'); pg.wait_for_timeout(300)
        ev('MQ.g().t=13.3'); pg.wait_for_timeout(300)
        check(po + ' · Le geste : fait, sans étiquette sur le bonhomme', ev('MQ.S.res.geste') is True and 'BAS' not in pg.inner_html('#gsv'))
        clic('[data-act=next]'); pg.wait_for_timeout(150)
        check(po + ' · Mon objectif : celui du poste', pg.text_content('.obj b') == ev("MQ.OBJ['%s']" % po) and ev('document.scrollingElement.scrollWidth<=document.documentElement.clientWidth+1'))
        clic('[data-act=objok]'); pg.wait_for_timeout(150)
        check(po + ' · la fin : +XP', 'XP' in pg.text_content('.stars') and ev('document.scrollingElement.scrollWidth<=document.documentElement.clientWidth+1'))

    # ----- (relecture du 29/11) la première décision de « Caméra joueur » compte : revenir en arrière et rejouer ne la remplace pas -----
    ev("MQ.setPost('ctr'); MQ.S.done=true; MQ.go('cj')"); pg.wait_for_timeout(250)
    clic('[data-act=cjgo]'); pg.wait_for_function("MQ.cj().ph==='wait'", timeout=8000)
    pg.wait_for_function("MQ.cj().status==='late'", timeout=15000)   # pas touché : trop tard
    ev("MQ.go('sit',0)"); pg.wait_for_timeout(200); ev("MQ.go('cj')"); pg.wait_for_timeout(250)   # Retour, puis on y revient
    clic('[data-act=cjgo]'); pg.wait_for_function("MQ.cj().ph==='wait'", timeout=8000)
    pg.wait_for_function("MQ.cj().d>=MQ.cj().tOut+.05", timeout=8000); ev('MQ.cjTap()')
    pg.wait_for_function("['freeze','end'].indexOf(MQ.cj().ph)>=0", timeout=15000)
    if ev('MQ.cj().ph') == 'freeze':
        pg.wait_for_timeout(700); ev("MQ.cjAnswer('hanches')"); pg.wait_for_timeout(150); clic('[data-act=cjcont]')
    pg.wait_for_function("MQ.cj().ph==='end'", timeout=15000); pg.wait_for_timeout(150)
    check('Retour puis rejouer : la caméra joueur garde la 1re décision (trop tard)', ev('MQ.S.res.cj') == 'near' and ev('MQ.S.cj1.depart') == 'late', (ev('MQ.S.res.cj'), ev('MQ.S.cj1')))
    ev("MQ.setPost('arr'); MQ.S.done=true; MQ.go('cj')"); pg.wait_for_timeout(250)
    clic('[data-act=argo]'); pg.wait_for_function("MQ.ar().ph==='decide'", timeout=15000); pg.wait_for_timeout(200)
    clic('[data-act=arpick][data-k=rideau]'); pg.wait_for_function("MQ.ar().ph==='verdict'", timeout=15000)
    check('arrière : le titre dit la situation, le verdict est dans la fenêtre (pas deux fois)', 'Bonne réponse' not in pg.inner_text('#plq') and 'Mauvaise réponse' not in pg.inner_text('#plq') and 'Mauvaise réponse' in pg.inner_text('body'), pg.inner_text('#plq'))
    ev("MQ.go('sit',0)"); pg.wait_for_timeout(200); ev("MQ.go('cj')"); pg.wait_for_timeout(250)
    clic('[data-act=argo]')
    for k in ('balle', 'inter'):
        pg.wait_for_function("MQ.ar().ph==='decide'", timeout=15000); pg.wait_for_timeout(200)
        clic('[data-act=arpick][data-k=%s]' % k); pg.wait_for_function("MQ.ar().ph==='verdict'", timeout=15000); pg.wait_for_timeout(150)
        if k == 'balle': clic('[data-act=arnext]')
    check('arrière, Retour puis rejouer : la 1re réponse (3e rideau) compte', ev('MQ.S.res.cj') == 'near' and ev('MQ.S.ar1.ch[0]') == 'rideau', (ev('MQ.S.res.cj'), ev('MQ.S.ar1')))

    # ----- dans une fenêtre de l'appli (même site), mode enfant -----
    pg.goto(BASE + '?v=94'); pg.wait_for_timeout(300)
    ev("""window.__msgs=[]; window.addEventListener('message',function(e){ window.__msgs.push(e.data); });
      document.body.innerHTML='<iframe id="f" src="%s?enfant=1&v=94" style="position:fixed;inset:0;width:100%%;height:100%%;border:0"></iframe>'""" % BASE)
    pg.wait_for_function("window.__msgs.some(function(m){return m&&m.mp==='pret'})", timeout=8000)
    check('enfant : la page dit « pret »', ev("window.__msgs.some(function(m){return m&&m.mp==='pret'})"))
    f = pg.frame_locator('#f'); fr = [x for x in pg.frames if x.url.find('enfant=1') >= 0][0]
    check('enfant : en attendant l\'appli, « Un instant… »', 'Un instant' in fr.text_content('main'))
    ev("document.getElementById('f').contentWindow.postMessage({mp:'init',prenom:'Zorro',poste:'zz',etapes:{}},location.origin)"); pg.wait_for_timeout(200)
    check('enfant sans poste : « Demande ton poste à ton éduc »', 'Demande ton poste à ton éduc' in fr.text_content('main'))
    ev("document.getElementById('f').contentWindow.postMessage({mp:'init',prenom:'Zorro',poste:'tal',etapes:{},suivante:'2026-12-12',rdv:'2026-12-09',auj:'2026-12-05'},location.origin)"); pg.wait_for_timeout(250)
    check('enfant : l\'accroche avec le prénom de l\'appli, pas de menu « ? »', 'Zorro' in fr.text_content('main') and fr.query_selector('[data-act=menu]') is None)
    fr.click('[data-act=start]'); fr.wait_for_timeout(150); fr.click('.cta [data-act=ready]'); fr.wait_for_timeout(600)
    fr.evaluate("(function(){var sc=MQ.sc()[0]; MQ.S.pos=sc.ideal; document.getElementById('valid').disabled=false;})()"); fr.click('#valid'); fr.wait_for_timeout(200)
    et = lambda: ev("window.__msgs.filter(function(m){return m&&m.mp==='etape'})")
    m = et()
    check('enfant : Place-toi part une fois, avec sa valeur', len(m) == 1 and m[0] == {'mp': 'etape', 'mission': 'm1', 'poste': 'tal', 'etape': 'place', 'valeur': 'ok', 'ok': True}, m)
    fr.click('[data-act=back]'); fr.wait_for_timeout(150); fr.click('[data-act=back]'); fr.wait_for_timeout(150)
    fr.evaluate("(function(){var sc=MQ.sc()[0]; MQ.S.phase='ask'; MQ.render(); MQ.S.pos=[20,80]; document.getElementById('valid').disabled=false;})()"); fr.click('#valid'); fr.wait_for_timeout(200)
    check('enfant : rejouer n\'envoie rien, la première réponse reste', len(et()) == 1 and fr.evaluate('MQ.S.res.s1') == 'ok')
    # reprise : Place-toi et la caméra joueur déjà faites
    ev("document.getElementById('f').contentWindow.postMessage({mp:'init',prenom:'Zorro',poste:'tal',etapes:{place:true,cj:false}},location.origin)"); pg.wait_for_timeout(250)
    check('reprise : « Je reprends »', 'Je reprends' in fr.text_content('.cta'))
    fr.click('[data-act=start]'); fr.wait_for_timeout(200)
    check('reprise : la première étape pas faite (Le choix)', fr.evaluate("MQ.S.scr+MQ.S.i") == 'sit1')
    ev("document.getElementById('f').contentWindow.postMessage({mp:'init',prenom:'Zorro',poste:'tal',etapes:{place:true,cj:true,choix:true,geste:true,objectif:true}},location.origin)"); pg.wait_for_timeout(250)
    fr.click('[data-act=start]'); fr.wait_for_timeout(200)
    check('mission déjà faite : on rejoue depuis le début, sans XP', fr.evaluate("MQ.S.scr+MQ.S.i") == 'sit0' and fr.evaluate('MQ.S.round') == 1)
    # un message d'une autre fenêtre est ignoré
    fr.evaluate("window.postMessage({mp:'init',prenom:'Pirate',poste:'pil',etapes:{}},location.origin)"); pg.wait_for_timeout(200)
    check('un message qui ne vient pas de l\'appli est ignoré', fr.evaluate('MQ.S.post') == 'tal')
    fr.click('[data-act=back]'); fr.wait_for_timeout(100); fr.click('[data-act=back]'); fr.wait_for_timeout(100)
    check('Retour sur l\'accroche : « fermer » vers l\'appli', ev("window.__msgs.some(function(m){return m&&m.mp==='fermer'})"))

    check('aucune erreur de page', not errs, errs)
    b.close()
bad = [n for n, c in res if not c]
print('\n%d/%d OK' % (len(res) - len(bad), len(res)) + ('' if not bad else ' — ÉCHECS : ' + ' | '.join(bad)))
sys.exit(1 if bad else 0)
