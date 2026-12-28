/* =====================================================================
   MES RECETTES — interface (version 3.1)
   ===================================================================== */
(function () {
  'use strict';
  function coursesVides() { return { pris: {}, achat: {}, exclu: {}, libres: [] }; }
  var D = { recettes: [], planning: [], rayons: [], placard: [], historique: [], personnesDefaut: 2, courses: coursesVides(), anniversaires: [] };
  var vue = 'Recettes';
  var ficheId = null, fichePers = 2;
  var filtre = 'tous', indexSuggestion = 0;
  var M = Donnees.memoire;
  var VERSION_APPLI = '3.9';
  var CATEGORIES = ['Plat', 'Entrée', 'Soupe', 'Dessert', 'Apéro', 'Petit-déj', 'Enfants', 'Fête'];
  /* Ingrédients qui rendent une recette non végétarienne */
  var VIANDE = ['boeuf', 'steak', 'hache', 'porc', 'veau', 'agneau', 'gigot', 'poulet', 'volaille', 'dinde', 'canard', 'magret', 'lardon', 'jambon',
    'chorizo', 'bacon', 'saucisse', 'saucisson', 'merguez', 'chipolata', 'pancetta', 'coppa', 'speck', 'saumon', 'thon', 'cabillaud', 'colin',
    'merlu', 'lieu', 'truite', 'poisson', 'crevette', 'gambas', 'moule', 'saint-jacques', 'calamar', 'encornet', 'surimi', 'anchois', 'sardine',
    'foie gras', 'chapon', 'pintade', 'caille', 'lapin', 'escalope', 'filet mignon', 'roti', 'boulette', 'chair a saucisse', 'fond de veau',
    'morteau', 'montbeliard', 'diot', 'andouille', 'boudin', 'cervelas', 'knack', 'francfort', 'kassler', 'lard', 'poitrine fumee', 'poitrine de porc',
    'viande', 'kebab', 'gyros', 'nuggets', 'cordon bleu', 'rillettes', 'mortadelle', 'salami', 'rosette', 'bresaola', 'pastrami', 'porchetta',
    'gesier', 'rognon', 'tripes', 'haddock', 'maquereau', 'hareng', 'dorade', 'lotte', 'langoustine', 'homard', 'crabe', 'seiche', 'poulpe', 'palourde', 'huitre',
    'bouillon de volaille', 'bouillon de boeuf', 'gesier', 'rillettes', 'knacki', 'quenelle'];

  function $(id) { return document.getElementById(id); }
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', '\'': '&#39;' }[c]; }); }

  /* Toutes les lectures/écritures passent par donnees.js (Google Sheet de la personne).
     Les modifications partent dans une file d'attente : sans réseau, elles attendent sur le téléphone. */
  function appel(nom) {
    var args = Array.prototype.slice.call(arguments, 1), ecriture = Donnees.estEcriture(nom);
    if (ecriture) Donnees.ecrireCache(D);
    var p = ecriture ? Donnees.ecrire(nom, args) : Donnees[nom].apply(null, args);
    return p.then(function (r) { Donnees.ecrireCache(D); return r; }, function (e) {
      if (e && e.code === 'connexion') ouvrirConnexion();
      if (e && e.code === 'aucune') ouvrirDepart();
      throw e;
    });
  }
  function signalerErreur(e) { toast('⚠️ ' + ((e && e.message) || e), 5000); }

  var minuterieToast = null;
  function toast(t, duree) {
    var el = $('toast');
    el.classList.add('masque'); void el.offsetWidth;
    el.textContent = t; el.classList.remove('masque');
    clearTimeout(minuterieToast);
    minuterieToast = setTimeout(function () { el.classList.add('masque'); }, duree || 2800);
  }
  function vibrer(ms) { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) {} }
  function recette(id) { return D.recettes.filter(function (r) { return r.id === id; })[0]; }
  function vignette(r) {
    return r && r.image ? '<img src="' + esc(r.image) + '" alt="" loading="lazy" referrerpolicy="no-referrer" data-photo>' : '<div class="sansImg">🍲</div>';
  }
  /* Photo introuvable (site qui bloque, adresse périmée) : on met l'icône à la place */
  document.addEventListener('error', function (e) {
    var img = e.target;
    if (!img || img.tagName !== 'IMG' || !img.hasAttribute('data-photo')) return;
    if (img.classList.contains('photo')) { img.remove(); return; }
    var d = document.createElement('div'); d.className = 'sansImg'; d.textContent = '🍲';
    img.replaceWith(d);
  }, true);
  function court(t, n) { t = String(t || ''); n = n || 26; return t.length > n ? t.slice(0, n - 1).trim() + '…' : t; }

  /* ------------------------------------------------ Bouton « Coller » dans chaque champ de texte */
  function peutColler(el) {
    if (el.readOnly || el.disabled || el.getAttribute('data-coller')) return false;
    if (el.tagName === 'TEXTAREA') return true;
    var t = (el.getAttribute('type') || 'text').toLowerCase();
    return ['text', 'url', 'email'].indexOf(t) >= 0 && !el.hasAttribute('list');
  }
  function coller(el) {
    if (!navigator.clipboard || !navigator.clipboard.readText) { toast('Fais un appui long dans le champ, puis « Coller »'); el.focus(); return; }
    navigator.clipboard.readText().then(function (t) {
      if (!t || !t.trim()) { toast('Rien à coller : copie d’abord le texte'); return; }
      if (el.tagName === 'TEXTAREA') {
        var v = el.value;
        if (!v.trim()) el.value = t.trim();
        else if (el.getAttribute('data-vu') && typeof el.selectionStart === 'number') el.value = v.slice(0, el.selectionStart) + t + v.slice(el.selectionEnd);
        else el.value = v.replace(/\s*$/, '') + '\n' + t.trim();
      } else {
        el.value = t.replace(/\s+/g, ' ').trim();
      }
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      vibrer(15);
      if (el.id === 'lien' && /https?:\x2f\x2f\S+/i.test(el.value)) importer(el.value);
    }).catch(function () { toast('Autorise le presse-papiers, ou fais un appui long puis « Coller »', 4000); el.focus(); });
  }
  function equiperColler(el) {
    el.setAttribute('data-coller', '1');
    el.addEventListener('focus', function () { el.setAttribute('data-vu', '1'); });
    var env = document.createElement('span');
    env.className = 'avecColler' + (el.tagName === 'TEXTAREA' ? ' zone' : '');
    el.parentNode.insertBefore(env, el);
    env.appendChild(el);
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'btnColler'; b.textContent = '📋 Coller'; b.setAttribute('aria-label', 'Coller le texte copié');
    b.addEventListener('pointerdown', function (e) { e.preventDefault(); });   /* le champ garde le curseur */
    b.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); coller(el); });
    env.appendChild(b);
  }
  function equiperTout(racine) {
    Array.prototype.forEach.call((racine || document).querySelectorAll('input, textarea'), function (el) { if (peutColler(el)) equiperColler(el); });
  }
  equiperTout(document);
  new MutationObserver(function (liste) {
    liste.forEach(function (m) {
      Array.prototype.forEach.call(m.addedNodes, function (n) {
        if (n.nodeType !== 1) return;
        if ((n.tagName === 'INPUT' || n.tagName === 'TEXTAREA') && peutColler(n)) equiperColler(n); else if (n.querySelectorAll) equiperTout(n);
      });
    });
  }).observe(document.body, { childList: true, subtree: true });

  /* ------------------------------------------------ Textes, nombres, unités */
  function norm(t) {
    return String(t || '').toLowerCase().replace(/œ/g, 'oe').replace(/æ/g, 'ae')
      .normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’`]/g, '\'').replace(/\s+/g, ' ').trim();
  }
  function echappeRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  function contientMot(texteNorm, mot) { return new RegExp('(^|[^a-z])' + echappeRe(mot)).test(texteNorm); }
  var FR = [[0, ''], [0.25, '¼'], [1 / 3, '⅓'], [0.5, '½'], [2 / 3, '⅔'], [0.75, '¾'], [1, '']];
  function fmtQ(q) {
    if (q == null) return '';
    if (q >= 20) return String(Math.round(q));
    var e = Math.floor(q), f = q - e;
    for (var i = 0; i < FR.length; i++) {
      if (Math.abs(f - FR[i][0]) < 0.04) {
        if (FR[i][0] === 1) return String(e + 1);
        if (!FR[i][1]) return String(e);
        return (e ? e : '') + FR[i][1];
      }
    }
    return (Math.round(q * 10) / 10).toString().replace('.', ',');
  }
  function uniteAff(u, q) {
    if (!u) return '';
    var m = u.match(/^(.*)\(s\)$/);
    if (m) return m[1] + (q > 1 ? 's' : '');
    var x = u.match(/^(.*)\(x\)$/);
    if (x) return x[1] + (q > 1 ? 'x' : '');
    return u;
  }
  function texteIngredient(ing, facteur) {
    if (ing.qte == null) return { nom: ing.nom, q: ing.unite || '' };
    var q = ing.qte * facteur, u = norm(ing.unite);
    if (u === 'g' || u === 'ml') q = Math.round(q);
    var unite = /^pieces?\(s\)$|^piece\(s\)$/.test(u) ? '' : uniteAff(ing.unite, q);
    return { nom: ing.nom, q: (fmtQ(q) + ' ' + unite).trim() };
  }
  /* « 1 h 10 », « 45 min » → minutes */
  function minutes(t) {
    var m = String(t || '').match(/(?:(\d+)\s*h)?\s*(\d+)?\s*(?:min)?/i);
    if (!m) return 0;
    var h = Number(m[1] || 0), mn = Number(m[2] || 0);
    if (!m[1] && !/min/i.test(t)) return 0;
    return h * 60 + mn;
  }
  /* Pâtisseries, biscuits… : la recette se compte en pièces (« 30 bredele »), pas en personnes.
     On garde alors la quantité de la recette au lieu de la ramener au nombre de personnes. */
  function estFournee(r) {
    if (!r) return false;
    if (r.rendement === 'personnes') return false;
    if (r.rendement) return true;
    return (r.portions || 0) >= 12;
  }
  function uniteFournee(r) { return r && r.rendement && r.rendement !== 'personnes' ? r.rendement : 'pièces'; }
  function qteTexte(r, n, court) {
    if (!estFournee(r)) return n + (court ? ' p.' : ' pers.');
    var u = uniteFournee(r);
    return n + ' ' + (court && u.length > 8 ? u.slice(0, 7) + '.' : u);
  }
  function pasQuantite(r) { return estFournee(r) ? Math.max(1, Math.round((r.portions || 2) / 2)) : 1; }
  function bornerQuantite(r, n) {
    if (!estFournee(r)) return Math.max(1, Math.min(12, n));
    var pas = pasQuantite(r);
    return Math.max(pas, Math.min((r.portions || 2) * 6, n));
  }
  function quantiteDefaut(r) { return estFournee(r) ? (r.portions || 1) : D.personnesDefaut; }
  /* Entrée, plat ou dessert : d'après les catégories choisies, sinon d'après le nom */
  var NOMS_TYPE = { entree: 'Entrée', plat: 'Plat', dessert: 'Dessert' }, ORDRE_TYPE = { entree: 0, plat: 1, dessert: 2 };
  function typePlat(r) {
    var c = (r && r.categories) || [];
    if (c.indexOf('Dessert') >= 0) return 'dessert';
    if (c.indexOf('Entrée') >= 0 || c.indexOf('Soupe') >= 0) return 'entree';
    if (c.indexOf('Plat') >= 0) return 'plat';
    var n = norm(r && r.nom);
    if (/(^|[^a-z])(gateau|cake|cookie|brownie|muffin|madeleine|bredele|sable|biscuit|tiramisu|mousse au chocolat|fondant|clafoutis|flan|creme brulee|creme dessert|panna cotta|compote|crumble|cheesecake|macaron|meringue|glace|sorbet|beignet|gaufre|brioche|financier|cannele|eclair|tartelette|charlotte|buche|galette des rois|pain d.epices|tarte aux pommes|tarte au citron|tarte tatin|ile flottante|riz au lait|mousse au)/.test(n)) return 'dessert';
    if (/(^|[^a-z])(veloute|soupe|potage|salade|verrine|terrine|tartare|carpaccio|gaspacho|entree|oeufs mimosa)/.test(n)) return 'entree';
    return 'plat';
  }
  function etiquetteType(r) { var t = typePlat(r); return '<span class="typePlat t-' + t + '">' + NOMS_TYPE[t] + '</span>'; }
  function estRapide(r) { var n = minutes(r.temps); return n > 0 && n <= 30; }
  function estVege(r) {
    if (!r.ingredients || !r.ingredients.length) return false;
    /* Le nom compte aussi : « Rougail saucisses » n'est pas végé, même si l'ingrédient s'appelle « Morteau » */
    var nom = norm(r.nom);
    if (VIANDE.some(function (v) { return contientMot(nom, v); })) return false;
    return !r.ingredients.some(function (i) { var n = norm(i.nom); return VIANDE.some(function (v) { return contientMot(n, v); }); });
  }
  function ingredientsDeSaison(r) {
    var mots = Fetes.saison(new Date().getMonth()), vus = [];
    (r.ingredients || []).forEach(function (i) {
      var n = norm(i.nom).replace(/pommes? de terre/g, 'patate');
      mots.forEach(function (m) { if (vus.indexOf(m) < 0 && contientMot(n, m)) vus.push(m); });
    });
    return vus;
  }

  /* ------------------------------------------------ Dates */
  var JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
  var MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  var MOIS_LONGS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  function isoDe(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function dateDe(iso) { var p = iso.split('-'); return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2])); }
  function aujourdhui() { return isoDe(new Date()); }
  function plusJours(iso, n) { var d = dateDe(iso); d.setDate(d.getDate() + n); return isoDe(d); }
  function joursAVenir(n) { var r = [], d = new Date(); for (var i = 0; i < n; i++) { r.push(isoDe(d)); d.setDate(d.getDate() + 1); } return r; }
  function joursEntre(a, b) { return Math.round((dateDe(b) - dateDe(a)) / 86400000); }
  function nomJour(iso, court) {
    var d = dateDe(iso), j = JOURS[d.getDay()];
    if (court) j = j.slice(0, 3) + '.';
    return j.charAt(0).toUpperCase() + j.slice(1) + ' ' + d.getDate() + ' ' + MOIS[d.getMonth()];
  }
  function lundiDe(d) { var x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - (x.getDay() + 6) % 7); return isoDe(x); }
  function momentActuel() { return new Date().getHours() < 15 ? 'midi' : 'soir'; }
  function nomMoment(m) { return m === 'midi' ? 'midi' : 'soir'; }

  /* ------------------------------------------------ Thème clair / sombre */
  function appliquerTheme() {
    var t = M.lire('theme', 'auto');
    document.documentElement.setAttribute('data-theme', t === 'clair' || t === 'sombre' ? t : 'auto');
    majCouleurBarre();
  }
  function sombreActif() {
    var t = document.documentElement.getAttribute('data-theme');
    try { return t === 'sombre' || (t === 'auto' && window.matchMedia('(prefers-color-scheme: dark)').matches); } catch (e) { return t === 'sombre'; }
  }
  function majCouleurBarre() {
    var m = document.querySelector('meta[name="theme-color"]');
    if (m) m.setAttribute('content', sombreActif() ? '#152231' : '#24415E');
  }
  try { window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', majCouleurBarre); } catch (e) {}
  appliquerTheme();

  /* ------------------------------------------------ Petites illustrations pour les écrans vides */
  function illus(type) {
    var c = 'style="fill:var(--carte2)"', a = 'style="fill:var(--accent)"', p = 'style="fill:var(--prim)"', b = 'style="fill:var(--carte)"';
    if (type === 'assiette') return '<svg viewBox="0 0 120 96"><ellipse cx="60" cy="52" rx="40" ry="40" ' + c + '/><circle cx="60" cy="52" r="28" ' + b + '/><path d="M60 64 C46 55 50 43 60 49 C70 43 74 55 60 64 Z" ' + a + '/><rect x="8" y="22" width="5" height="56" rx="2.5" ' + p + '/><rect x="107" y="22" width="5" height="56" rx="2.5" ' + p + '/></svg>';
    if (type === 'calendrier') return '<svg viewBox="0 0 120 96"><rect x="22" y="14" width="76" height="70" rx="12" ' + c + '/><rect x="22" y="14" width="76" height="20" rx="10" ' + p + '/><rect x="36" y="6" width="6" height="16" rx="3" ' + a + '/><rect x="78" y="6" width="6" height="16" rx="3" ' + a + '/><g ' + b + '><rect x="34" y="44" width="14" height="12" rx="3"/><rect x="53" y="44" width="14" height="12" rx="3"/><rect x="72" y="44" width="14" height="12" rx="3"/><rect x="34" y="62" width="14" height="12" rx="3"/></g><rect x="53" y="62" width="14" height="12" rx="3" ' + a + '/></svg>';
    if (type === 'panier') return '<svg viewBox="0 0 120 96"><path d="M18 38 H102 L92 84 H28 Z" ' + c + '/><path d="M40 38 L56 12 M80 38 L64 12" stroke="var(--prim)" stroke-width="6" stroke-linecap="round" fill="none"/><circle cx="46" cy="30" r="9" ' + a + '/><rect x="58" y="20" width="12" height="22" rx="4" ' + p + '/><g ' + b + '><rect x="34" y="50" width="8" height="26" rx="4"/><rect x="56" y="50" width="8" height="26" rx="4"/><rect x="78" y="50" width="8" height="26" rx="4"/></g></svg>';
    return '<svg viewBox="0 0 120 96"><circle cx="60" cy="48" r="38" ' + c + '/><circle cx="60" cy="48" r="28" ' + b + '/><path d="M60 30 V48 L72 56" stroke="var(--accent)" stroke-width="6" stroke-linecap="round" fill="none"/></svg>';
  }

  /* ------------------------------------------------ Chargement */
  function recevoir(d) {
    D = d;
    D.recettes.sort(function (a, b) { return (b.ajouteeLe || 0) - (a.ajouteeLe || 0); });
    D.historique = D.historique || [];
    D.courses = D.courses || coursesVides();
    D.anniversaires = D.anniversaires || [];
    D.recettes.forEach(function (r) { r.categories = r.categories || []; r.etoiles = r.etoiles || 0; });
    $('persDefaut').textContent = D.personnesDefaut;
    Donnees.ecrireCache(D);
    majDecor();
    toutAfficher();
    if (ficheId && !$('fiche').classList.contains('masque')) afficherFiche();
    if (!$('magasin').classList.contains('masque')) afficherMagasin();
  }
  /* Ouverture : d'abord ce qui est gardé sur le téléphone (instantané, marche sans réseau),
     puis mise à jour depuis le Google Sheet une fois les modifications en attente envoyées. */
  var derniereSynchro = 0;
  function charger() {
    var cache = Donnees.lireCache();
    if (cache) { recevoir(cache); if (!D.configure) ouvrirAccueil(); }
    return synchroniser(!cache);
  }
  function synchroniser(bloquant) {
    return Donnees.viderFile().then(function (toutEnvoye) {
      if (toutEnvoye === false) { if (bloquant) throw new Error('Pas de connexion internet.'); return; }
      return appel('donnees').then(function (d) {
        derniereSynchro = Date.now();
        if (Donnees.attente() && !bloquant) return;   /* une modification vient d'être faite : on garde l'écran tel quel */
        recevoir(d);
        if (!D.configure) ouvrirAccueil();
      });
    }).catch(function (e) {
      if (e && (e.code === 'connexion' || e.code === 'aucune')) { if (e.code === 'connexion') ouvrirConnexion(); else ouvrirDepart(); return; }
      if (bloquant) $('listeRecettes').innerHTML = '<div class="vide">⚠️ ' + esc(e.message || e) + '<br><br><button class="btn" id="btnReessayer">Réessayer</button></div>';
    });
  }
  /* En revenant dans l'appli (après quelques minutes), on récupère les changements faits par le foyer */
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) return;
    if (Donnees.Auth.connecte() && Donnees.aBibliotheque() && Date.now() - derniereSynchro > 120000 &&
        $('cuisine').classList.contains('masque') && $('editeur').classList.contains('masque')) synchroniser(false);
    if (evDuJour && Fetes.evenement(new Date(), D.anniversaires).cle !== evDuJour.cle) majDecor();
  });
  Donnees.surEtat(function (etat) {
    var t = etat.attente ? (etat.horsLigne ? '📴 Hors ligne · ' + etat.attente + ' en attente' : '⏳ Envoi…') : '';
    $('etatSync').textContent = t;
    $('etatSync').classList.toggle('masque', !t);
    if (etat.erreur) signalerErreur(etat.erreur);
  });
  function toutAfficher() { afficherRecettes(); afficherSuggestion(); afficherSemaine(); afficherCourses(); afficherReglages(); }

  var TITRES = { Recettes: 'Mes recettes', Semaine: 'Ma semaine', Courses: 'Liste de courses', Reglages: 'Réglages' };
  function changerVue(v) {
    vue = v;
    ['Recettes', 'Semaine', 'Courses', 'Reglages'].forEach(function (x) { $('vue' + x).classList.toggle('masque', x !== v); });
    Array.prototype.forEach.call(document.querySelectorAll('nav button'), function (b) { b.classList.toggle('actif', b.getAttribute('data-vue') === v); });
    $('titreVue').textContent = TITRES[v];
    if (v === 'Courses') afficherCourses();
    if (v === 'Semaine') { afficherSemaine(); setTimeout(function () { var a = document.querySelector('.jour.auj'); if (a && a.getBoundingClientRect().top > window.innerHeight * .6) a.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, 60); }
    window.scrollTo(0, 0);
  }
  Array.prototype.forEach.call(document.querySelectorAll('nav button'), function (b) {
    b.addEventListener('click', function () { changerVue(b.getAttribute('data-vue')); });
  });

  /* ------------------------------------------------ Fêtes, saisons, anniversaires */
  var evDuJour = Fetes.evenement(new Date(), []);
  function majDecor() {
    evDuJour = Fetes.evenement(new Date(), D.anniversaires);
    $('logoEntete').innerHTML = Fetes.logoSvg(evDuJour);
    Fetes.decorer($('decor'), evDuJour.particules, 12);
    afficherBandeau();
  }
  function recettesPourFete(ev) {
    if (!ev || ev.saison) return [];
    if (ev.favoris) return D.recettes.filter(function (r) { return r.favori; }).sort(function (a, b) { return b.etoiles - a.etoiles; });
    var idees = (ev.idees || []).map(norm);
    return D.recettes.filter(function (r) {
      var t = norm(r.nom + ' ' + (r.ingredients || []).map(function (i) { return i.nom; }).join(' '));
      return idees.some(function (m) { return contientMot(t, m); });
    });
  }
  function afficherBandeau() {
    var ev = evDuJour, h = '';
    if (ev && !ev.saison && M.lire('bandeauMasque', '') !== aujourdhui() + ev.cle) {
      var idees = recettesPourFete(ev).slice(0, 3);
      h += '<div class="bandeau"><div class="decorBandeau" id="decorBandeau"></div>' +
        '<button class="fermer" id="fermerBandeau" aria-label="Masquer pour aujourd’hui">✕</button>' +
        '<div class="grandLogo">' + Fetes.logoSvg(ev) + '</div>' +
        '<div class="txt"><b>' + esc(ev.titre) + '</b><small>' + esc(ev.texte || '') + '</small>' +
        (idees.length ? '<div class="idees">' + idees.map(function (r) { return '<button data-idee="' + esc(r.id) + '">' + esc(court(r.nom, 24)) + '</button>'; }).join('') + '</div>' : '') +
        '</div></div>';
    }
    var m = new Date().getMonth(), nbSaison = D.recettes.filter(function (r) { return ingredientsDeSaison(r).length; }).length;
    h += '<div class="saison">🥕 <span>De saison en ' + MOIS_LONGS[m] + ' : ' + esc(Fetes.saisonAffichee(m, 5).join(', ')) + '…</span>' +
      (nbSaison ? '<button id="voirSaison">' + nbSaison + ' recette' + (nbSaison > 1 ? 's' : '') + '</button>' : '') + '</div>';
    $('bandeau').innerHTML = h;
    if ($('decorBandeau')) Fetes.decorer($('decorBandeau'), ev.particules || 'etoiles', 16);
    if (ev && ev.confettis && M.lire('confettisVus', '') !== aujourdhui() + ev.cle && Donnees.aBibliotheque()) {
      M.ecrire('confettisVus', aujourdhui() + ev.cle);
      setTimeout(function () { Fetes.confettis(90); }, 700);
    }
  }
  $('bandeau').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    if (b.id === 'fermerBandeau') { M.ecrire('bandeauMasque', aujourdhui() + evDuJour.cle); afficherBandeau(); return; }
    if (b.id === 'voirSaison') { filtre = 'saison'; afficherRecettes(); $('filtres').scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    if (b.hasAttribute('data-idee')) ouvrirFiche(b.getAttribute('data-idee'));
  });

  /* ------------------------------------------------ « On mange quoi ? » */
  function derniereFois(id) {
    var d = '';
    (D.historique || []).forEach(function (h) { if (h.id === id && h.date > d) d = h.date; });
    return d;
  }
  function prevueBientot(id) {
    var a = aujourdhui(), fin = plusJours(a, 7);
    return D.planning.some(function (p) { return p.id === id && p.date >= a && p.date <= fin; });
  }
  function hachage(t) { var h = 0; for (var i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) | 0; return Math.abs(h); }
  function suggestions() {
    var fete = recettesPourFete(evDuJour).map(function (r) { return r.id; }), a = aujourdhui();
    return D.recettes.filter(function (r) { return typePlat(r) === 'plat'; }).map(function (r) {
      var s = 0, raisons = [], sais = ingredientsDeSaison(r), der = derniereFois(r.id);
      if (fete.indexOf(r.id) >= 0) { s += 8; raisons.push(evDuJour.titre.replace(/ !$/, '')); }
      if (r.favori) { s += 3; raisons.push('❤️ favorite'); }
      if (r.etoiles) s += r.etoiles - 3;
      if (sais.length) { s += Math.min(6, 3 * sais.length); raisons.push('de saison : ' + sais.slice(0, 2).join(', ')); }
      if (!der) { s += 3; raisons.push('jamais cuisinée'); }
      else {
        var j = joursEntre(der, a);
        s += Math.min(6, j / 7);
        if (j >= 21) raisons.push('pas faite depuis ' + (j >= 60 ? Math.round(j / 30) + ' mois' : Math.round(j / 7) + ' semaines'));
      }
      if (prevueBientot(r.id)) s -= 10;
      return { r: r, s: s + (hachage(r.id + a) % 100) / 100, raisons: raisons };
    }).sort(function (x, y) { return y.s - x.s; }).slice(0, 8);
  }
  function afficherSuggestion() {
    var z = $('suggestion');
    if (!D.recettes.length) { z.innerHTML = ''; return; }
    var a = aujourdhui(), moment = momentActuel();
    var prevus = D.planning.filter(function (p) { return p.date === a && (p.repas || 'soir') === moment && recette(p.id) && !estCuisinee(p.id, a); });
    var prevu = prevus.filter(function (p) { return typePlat(recette(p.id)) === 'plat'; })[0] || prevus[0];
    var h;
    if (prevu) {
      var rp = recette(prevu.id);
      h = '<div class="suggestion"><div class="haut">Au menu ce ' + moment + '<span>🍽️</span></div><div class="corps">' + vignette(rp) +
        '<div style="flex:1;min-width:0"><div class="nom">' + esc(rp.nom) + '</div><div class="pourquoi">' + esc([rp.temps, qteTexte(rp, prevu.personnes)].filter(Boolean).join(' · ')) + '</div>' +
        '<div class="actions"><button class="btn accent" data-cuisiner="' + esc(rp.id) + '" data-pers="' + prevu.personnes + '">🍳 Cuisiner</button><button class="btn second" data-voir="' + esc(rp.id) + '">Voir</button></div></div></div></div>';
    } else {
      var liste = suggestions();
      if (!liste.length) { z.innerHTML = ''; return; }
      var s = liste[indexSuggestion % liste.length];
      h = '<div class="suggestion"><div class="haut">On mange quoi ce ' + moment + ' ?<span>💡</span></div><div class="corps" data-voir="' + esc(s.r.id) + '">' + vignette(s.r) +
        '<div style="flex:1;min-width:0"><div class="nom">' + esc(s.r.nom) + '</div><div class="pourquoi">' + esc(s.raisons.slice(0, 2).join(' · ') || s.r.temps || '') + '</div>' +
        '<div class="actions"><button class="btn" data-prevoir="' + esc(s.r.id) + '">📅 Ce ' + moment + '</button>' +
        (liste.length > 1 ? '<button class="btn second" id="autreIdee">🔀 Autre idée</button>' : '') + '</div></div></div></div>';
    }
    z.innerHTML = h;
  }
  $('suggestion').addEventListener('click', function (e) {
    var t = e.target.closest('[data-cuisiner],[data-voir],[data-prevoir],#autreIdee'); if (!t) return;
    if (t.id === 'autreIdee') { indexSuggestion++; afficherSuggestion(); return; }
    if (t.hasAttribute('data-cuisiner')) { ouvrirCuisine(t.getAttribute('data-cuisiner'), Number(t.getAttribute('data-pers'))); return; }
    if (t.hasAttribute('data-prevoir')) {
      ajouterAuPlanning(aujourdhui(), t.getAttribute('data-prevoir'), D.personnesDefaut, momentActuel());
      toast('📅 Prévu ce ' + momentActuel() + ' : bon appétit !');
      return;
    }
    if (t.hasAttribute('data-voir')) ouvrirFiche(t.getAttribute('data-voir'));
  });

  /* ------------------------------------------------ Recettes : filtres et liste */
  function filtresDisponibles() {
    var f = [['tous', 'Toutes']];
    if (D.recettes.some(function (r) { return r.favori; })) f.push(['favoris', '❤️ Favoris']);
    if (D.recettes.some(estRapide)) f.push(['rapide', '⏱ Rapides']);
    if (D.recettes.some(function (r) { return ingredientsDeSaison(r).length; })) f.push(['saison', '🥕 De saison']);
    if (D.recettes.some(estVege)) f.push(['vege', '🌱 Végé']);
    if (D.recettes.some(function (r) { return r.etoiles >= 4; })) f.push(['etoiles', '★ Les mieux notées']);
    if (D.recettes.some(function (r) { return !derniereFois(r.id); })) f.push(['pasfaites', '🆕 Pas encore faites']);
    [['entree', '🥗 Entrées'], ['plat', '🍲 Plats'], ['dessert', '🍰 Desserts']].forEach(function (t) {
      if (D.recettes.some(function (r) { return typePlat(r) === t[0]; })) f.push(['type:' + t[0], t[1]]);
    });
    CATEGORIES.forEach(function (c) {
      if (['Entrée', 'Plat', 'Dessert'].indexOf(c) < 0 && D.recettes.some(function (r) { return r.categories.indexOf(c) >= 0; })) f.push(['cat:' + c, c]);
    });
    return f;
  }
  function passeFiltre(r) {
    if (filtre === 'favoris') return r.favori;
    if (filtre === 'rapide') return estRapide(r);
    if (filtre === 'saison') return ingredientsDeSaison(r).length > 0;
    if (filtre === 'vege') return estVege(r);
    if (filtre === 'etoiles') return r.etoiles >= 4;
    if (filtre === 'pasfaites') return !derniereFois(r.id);
    if (filtre.indexOf('cat:') === 0) return r.categories.indexOf(filtre.slice(4)) >= 0;
    if (filtre.indexOf('type:') === 0) return typePlat(r) === filtre.slice(5);
    return true;
  }
  function etoilesTexte(n) { return n ? '<span class="etoilesMini">' + '★★★★★'.slice(0, n) + '</span>' : ''; }
  function afficherRecettes() {
    var f = filtresDisponibles();
    if (!f.some(function (x) { return x[0] === filtre; })) filtre = 'tous';
    $('filtres').innerHTML = f.length > 1 ? f.map(function (x) { return '<button data-filtre="' + esc(x[0]) + '"' + (x[0] === filtre ? ' class="actif"' : '') + '>' + esc(x[1]) + '</button>'; }).join('') : '';
    var q = norm($('recherche').value);
    var liste = D.recettes.filter(function (r) {
      if (!passeFiltre(r)) return false;
      if (!q) return true;
      if (norm(r.nom).indexOf(q) >= 0) return true;
      return (r.ingredients || []).some(function (i) { return norm(i.nom).indexOf(q) >= 0; });
    });
    if (filtre === 'etoiles' || filtre === 'favoris') liste.sort(function (a, b) { return b.etoiles - a.etoiles; });
    if (!D.recettes.length) {
      $('listeRecettes').innerHTML = '<div class="vide">' + illus('assiette') + '<b>Aucune recette pour l’instant</b><br>Colle ci-dessus le lien d’une recette (HelloFresh, Marmiton, Cuisine AZ, 750g…) ou écris-la à la main.</div>';
      return;
    }
    if (!liste.length) { $('listeRecettes').innerHTML = '<div class="vide">' + illus('assiette') + 'Aucune recette ne correspond.</div>'; return; }
    $('listeRecettes').innerHTML = '<div class="grille">' + liste.map(function (r, i) {
      return '<button class="carte" data-id="' + esc(r.id) + '" style="animation-delay:' + Math.min(i, 12) * 30 + 'ms">' + vignette(r) +
        (r.favori ? '<span class="coeurCarte">♥</span>' : '') +
        '<div class="t">' + esc(r.nom) + '</div><div class="m">' + [esc(r.temps), etoilesTexte(r.etoiles), r.note ? '<span class="pastilleNote">📝</span>' : '']
          .filter(Boolean).join(' · ') + '</div></button>';
    }).join('') + '</div>';
  }
  $('listeRecettes').addEventListener('click', function (e) {
    if (e.target.closest('#btnReessayer')) { synchroniser(true); return; }
    var c = e.target.closest('[data-id]'); if (c) ouvrirFiche(c.getAttribute('data-id'));
  });
  $('filtres').addEventListener('click', function (e) {
    var b = e.target.closest('[data-filtre]'); if (!b) return;
    filtre = b.getAttribute('data-filtre'); afficherRecettes();
  });
  $('recherche').addEventListener('input', afficherRecettes);
  /* Pendant une recherche : la case remonte tout en haut et le reste s'efface,
     pour que les résultats restent visibles au-dessus du clavier */
  function modeRecherche(oui) {
    $('vueRecettes').classList.toggle('enRecherche', oui);
    document.body.classList.toggle('clavier', oui);
    $('annulerRecherche').classList.toggle('masque', !oui);
    if (oui) window.scrollTo(0, 0);
  }
  $('recherche').addEventListener('focus', function () { modeRecherche(true); });
  $('recherche').addEventListener('blur', function () { setTimeout(function () { if (!$('recherche').value) modeRecherche(false); }, 200); });
  $('recherche').addEventListener('keydown', function (e) { if (e.key === 'Enter') $('recherche').blur(); });
  $('annulerRecherche').addEventListener('click', function () { $('recherche').value = ''; afficherRecettes(); $('recherche').blur(); modeRecherche(false); });

  /* Feuille du bas + clavier : la feuille reste au-dessus du clavier */
  if (window.visualViewport) {
    var ajusterFeuille = function () {
      var f = $('fondChoix');
      f.style.top = window.visualViewport.offsetTop + 'px';
      f.style.height = window.visualViewport.height + 'px';
    };
    window.visualViewport.addEventListener('resize', ajusterFeuille);
    window.visualViewport.addEventListener('scroll', ajusterFeuille);
  }

  function importer(url) {
    url = String(url || '').trim();
    if (!url) { $('lien').focus(); return; }
    $('btnAjouter').disabled = true; $('btnAjouter').textContent = '…';
    toast('Récupération de la recette…', 15000);
    appel('importerRecette', url).then(function (res) {
      $('lien').value = '';
      var deja = !!recette(res.recette.id);
      if (!deja) { res.recette.categories = []; res.recette.etoiles = 0; D.recettes.unshift(res.recette); }
      Donnees.ecrireCache(D);
      toast(res.deja ? 'Cette recette est déjà dans ta bibliothèque.' : '✅ Recette ajoutée');
      if (!res.deja) vibrer(30);
      afficherRecettes(); afficherBandeau(); afficherSuggestion();
      ouvrirFiche(res.recette.id);
    }).catch(signalerErreur)
      .then(function () { $('btnAjouter').disabled = false; $('btnAjouter').textContent = 'Ajouter'; });
  }
  $('btnAjouter').addEventListener('click', function () { importer($('lien').value); });
  $('lien').addEventListener('keydown', function (e) { if (e.key === 'Enter') importer($('lien').value); });
  $('lien').addEventListener('paste', function (e) {
    var t = (e.clipboardData || window.clipboardData).getData('text');
    if (/https?:\x2f\x2f\S+/i.test(t)) { e.preventDefault(); $('lien').value = t.replace(/\s+/g, ' ').trim(); importer(t); }
  });
  $('btnEcrire').addEventListener('click', function () { ouvrirEditeur(null); });

  /* ------------------------------------------------ Fiche recette */
  function ouvrirFiche(id) {
    var r = recette(id); if (!r) return;
    ficheId = id; fichePers = quantiteDefaut(r);
    afficherFiche();
    $('fiche').classList.remove('masque'); $('fiche').scrollTop = 0;
  }
  function afficherFiche() {
    var r = recette(ficheId); if (!r) return;
    var f = fichePers / (r.portions || 2);
    var prevus = D.planning.filter(function (p) { return p.id === r.id && p.date >= aujourdhui(); });
    var h = (D.historique || []).filter(function (x) { return x.id === r.id; }).sort(function (a, b) { return a.date < b.date ? 1 : -1; });
    var auto = [];
    if (estRapide(r)) auto.push('⏱ Rapide');
    if (estVege(r)) auto.push('🌱 Végé');
    if (ingredientsDeSaison(r).length) auto.push('🥕 De saison');
    $('ficheTitreBarre').textContent = r.nom;
    $('ficheContenu').innerHTML =
      (r.image ? '<img class="photo" src="' + esc(r.image) + '" alt="" referrerpolicy="no-referrer" data-photo>' : '') +
      '<div class="contenu">' +
      '<div class="titreFiche"><h1>' + esc(r.nom) + '</h1><button class="coeur' + (r.favori ? ' on' : '') + '" id="fFavori" aria-label="Favori">' + (r.favori ? '♥' : '♡') + '</button></div>' +
      '<div class="etoiles" id="fEtoiles">' + [1, 2, 3, 4, 5].map(function (n) { return '<button data-etoile="' + n + '" class="' + (n <= r.etoiles ? 'on' : '') + '" aria-label="' + n + ' étoile' + (n > 1 ? 's' : '') + '">★</button>'; }).join('') + '</div>' +
      ((r.categories.length || auto.length) ? '<div class="puces">' + r.categories.map(function (c) { return '<span class="puceCat">' + esc(c) + '</span>'; }).join('') +
        auto.map(function (c) { return '<span class="puceCat auto">' + esc(c) + '</span>'; }).join('') + '</div>' : '') +
      '<div class="infos" style="margin-top:8px">' + esc([r.temps ? '⏱ ' + r.temps : '', estFournee(r) ? 'Recette pour ' + r.portions + ' ' + uniteFournee(r) : 'Recette prévue pour ' + r.portions].filter(Boolean).join(' · ')) + '</div>' +
      (prevus.length ? '<div class="infos" style="color:var(--ok);font-weight:700;margin-top:6px">📅 Prévue ' + prevus.map(function (p) { return nomJour(p.date, true) + ' ' + nomMoment(p.repas); }).join(', ') + '</div>' : '') +
      (h.length ? '<div class="infos" style="margin-top:4px">🕘 Faite ' + h.length + ' fois · dernière fois ' + nomJour(h[0].date, true).toLowerCase() + '</div>' : '') +
      (r.note ?
        '<div class="note"><b>📝 Pour la prochaine fois</b>' + esc(r.note) + '<br><button id="fNote">Modifier la note</button></div>' :
        '<div class="note vide2"><button id="fNote" style="padding:0">📝 Ajouter une note pour la prochaine fois</button></div>') +
      '<div class="actions">' +
        '<button class="btn accent" id="fCuisiner">🍳 Cuisiner</button>' +
        '<button class="btn second" id="fPlanifier">📅 Planifier</button>' +
        '<button class="btn second" id="fFaite">' + (estCuisinee(r.id, aujourdhui()) ? '✓ Cuisinée aujourd’hui' : '✓ On l’a faite aujourd’hui') + '</button>' +
      '</div>' +
      '<h2 style="display:flex;justify-content:space-between;align-items:center">Ingrédients ' +
        '<span class="personnes"><button data-fp="-1" aria-label="Moins">−</button><span>' + esc(qteTexte(r, fichePers)) + '</span><button data-fp="1" aria-label="Plus">+</button></span></h2>' +
      (r.ingredients.length ? '<ul class="ingredients">' + r.ingredients.map(function (i) {
        var t = texteIngredient(i, f);
        return '<li><span>' + esc(t.nom) + '</span><span class="q">' + esc(t.q) + '</span></li>';
      }).join('') + '</ul>' : '<p class="infos">Pas d’ingrédients : touche « Modifier » pour les ajouter.</p>') +
      '<h2>Préparation</h2>' +
      (r.etapes.length ? '<ol class="etapes">' + r.etapes.map(function (e) { return '<li>' + esc(e) + '</li>'; }).join('') + '</ol>' : '<p class="infos">Pas d’étapes pour l’instant.</p>') +
      '<div class="actions">' +
        '<button class="btn second" id="fPartager">✉️ Envoyer par SMS</button>' +
        '<button class="btn second" id="fModifier">✏️ Modifier</button>' +
        (r.url ? '<button class="btn second" id="fRelire">🔄 Relire sur le site</button>' : '') +
        (r.url ? '<button class="btn second" id="fSource">🔗 Voir en ligne</button>' : '') +
        '<button class="btn danger" id="fSupprimer">🗑 Supprimer</button>' +
      '</div></div>';
  }
  $('ficheContenu').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    var r = recette(ficheId); if (!r) return;
    if (b.hasAttribute('data-fp')) { fichePers = bornerQuantite(r, fichePers + Number(b.getAttribute('data-fp')) * pasQuantite(r)); afficherFiche(); return; }
    if (b.id === 'fFavori') {
      r.favori = !r.favori; vibrer(20);
      appel('majRecette', r.id, { favori: r.favori }).catch(signalerErreur);
      afficherFiche(); afficherRecettes();
      if (r.favori) toast('♥ Ajoutée aux favoris');
      return;
    }
    if (b.hasAttribute('data-etoile')) {
      var n = Number(b.getAttribute('data-etoile'));
      r.etoiles = r.etoiles === n ? 0 : n;
      appel('majRecette', r.id, { etoiles: r.etoiles }).catch(signalerErreur);
      afficherFiche(); afficherRecettes(); return;
    }
    if (b.id === 'fCuisiner') ouvrirCuisine(r.id, fichePers);
    if (b.id === 'fPlanifier') choisirJour(r.id, fichePers);
    if (b.id === 'fNote') { demanderNote(r.id, false); return; }
    if (b.id === 'fFaite') { basculerCuisinee(r.id, aujourdhui(), fichePers, momentActuel()); afficherFiche(); }
    if (b.id === 'fSource') window.open(r.url, '_blank');
    if (b.id === 'fModifier') ouvrirEditeur(r.id);
    if (b.id === 'fRelire') relireRecette(r, b);
    if (b.id === 'fPartager') location.href = 'sms:?&body=' + encodeURIComponent(texteRecette(r, fichePers));
    if (b.id === 'fSupprimer') {
      if (!confirm('Supprimer « ' + r.nom + ' » de ta bibliothèque ?')) return;
      D.recettes = D.recettes.filter(function (x) { return x.id !== r.id; });
      D.planning = D.planning.filter(function (p) { return p.id !== r.id; });
      appel('supprimerRecette', r.id).catch(signalerErreur);
      $('fiche').classList.add('masque'); toutAfficher(); toast('Recette supprimée');
    }
  });
  $('ficheRetour').addEventListener('click', function () { $('fiche').classList.add('masque'); });

  /* Relire la recette sur le site : choisir une autre photo, ou tout reprendre (la note, les étoiles,
     le favori et les catégories sont gardés) */
  function relireRecette(r, bouton) {
    bouton.disabled = true; bouton.textContent = 'Lecture…';
    appel('relireRecette', r.url).then(function (n) {
      var images = (n.images && n.images.length ? n.images : [n.image]).filter(Boolean);
      if (r.image && images.indexOf(r.image) < 0 && !/^data:/.test(r.image)) images.push(r.image);
      var choisie = images[0] || '';
      ouvrirChoix('<h3>🔄 Ce que dit le site</h3>' +
        (images.length ? '<p class="infos" style="margin-top:-4px">Touche la bonne photo :</p><div class="choixPhotos">' + images.map(function (u, i) {
          return '<button data-photo-choix="' + esc(u) + '" class="' + (i === 0 ? 'on' : '') + '"><img src="' + esc(u) + '" alt="" referrerpolicy="no-referrer" onerror="this.parentNode.remove()"></button>';
        }).join('') + '</div>' : '<p class="infos">Le site ne donne aucune photo pour cette recette.</p>') +
        '<p class="infos">Sur le site : <b>' + esc(n.nom) + '</b> · ' + n.ingredients.length + ' ingrédients, ' + n.etapes.length + ' étapes' +
        ' (dans l’appli : ' + r.ingredients.length + ' et ' + r.etapes.length + ').</p>' +
        (images.length ? '<button class="btn large" id="relPhoto">🖼 Garder cette photo</button>' : '') +
        '<button class="btn large second" id="relTout" style="margin-top:8px">Tout reprendre du site</button>' +
        '<p class="infos" style="text-align:center;margin-top:8px">« Tout reprendre » remplace la photo, le nom, les ingrédients et les étapes. Ta note, tes étoiles, le favori et les catégories sont gardés.</p>');
      $('feuilleChoix').onclick = function (e) {
        var b = e.target.closest('button'); if (!b) return;
        if (b.hasAttribute('data-photo-choix')) {
          choisie = b.getAttribute('data-photo-choix');
          Array.prototype.forEach.call(document.querySelectorAll('.choixPhotos button'), function (x) { x.classList.toggle('on', x === b); });
          return;
        }
        var champs = null;
        if (b.id === 'relPhoto') champs = { image: choisie };
        if (b.id === 'relTout') {
          if (!confirm('Remplacer le nom, les ingrédients et les étapes par ceux du site ? (tes corrections à la main seront perdues)')) return;
          champs = { image: choisie, nom: n.nom, portions: n.portions, temps: n.temps, ingredients: n.ingredients, etapes: n.etapes };
          if (n.rendement) champs.rendement = n.rendement;
        }
        if (!champs) return;
        Object.keys(champs).forEach(function (k) { r[k] = champs[k]; });
        appel('majRecette', r.id, champs).catch(signalerErreur);
        fermerChoix(); afficherFiche(); afficherRecettes(); afficherSuggestion();
        toast(b.id === 'relPhoto' ? '🖼 Photo mise à jour' : '✅ Recette mise à jour depuis le site');
      };
    }).catch(signalerErreur).then(function () { bouton.disabled = false; bouton.textContent = '🔄 Relire sur le site'; });
  }

  /* La recette en texte, pour un SMS */
  function texteRecette(r, pers) {
    var f = pers / (r.portions || 2);
    return r.nom + '\n' + [estFournee(r) ? 'Pour ' + pers + ' ' + uniteFournee(r) : 'Pour ' + pers + ' personne' + (pers > 1 ? 's' : ''), r.temps].filter(Boolean).join(' · ') +
      '\n\nIngrédients :\n' + r.ingredients.map(function (i) { var t = texteIngredient(i, f); return '- ' + t.nom + (t.q ? ' : ' + t.q : ''); }).join('\n') +
      '\n\nPréparation :\n' + r.etapes.map(function (e, i) { return (i + 1) + '. ' + e; }).join('\n') +
      (r.note ? '\n\nAstuce : ' + r.note : '') +
      (r.url ? '\n\nLa recette en ligne : ' + r.url : '');
  }

  /* ------------------------------------------------ Écrire ou corriger une recette */
  var edition = null;
  function ligneIngredient(i) {
    if (i.brut) return i.brut;
    if (i.qte == null) return i.nom + (i.unite ? ' (' + i.unite + ')' : '');
    return (fmtQ(i.qte) + ' ' + uniteAff(i.unite, i.qte) + ' ' + i.nom).replace(/\s+/g, ' ').trim();
  }
  function ouvrirEditeur(id) {
    var r = id ? recette(id) : null;
    edition = {
      id: id, url: r ? r.url : '', rendement: r ? (estFournee(r) ? uniteFournee(r) : 'personnes') : 'personnes', nom: r ? r.nom : '', portions: r ? r.portions : (D.personnesDefaut || 4), temps: r ? r.temps : '', image: r ? r.image : '',
      categories: r ? r.categories.slice() : [],
      ingredients: r ? r.ingredients.map(ligneIngredient).join('\n') : '',
      etapes: r ? r.etapes.join('\n\n') : ''
    };
    $('editeurTitre').textContent = r ? 'Modifier la recette' : 'Nouvelle recette';
    afficherEditeur();
    $('editeur').classList.remove('masque'); $('editeur').scrollTop = 0;
  }
  function afficherEditeur() {
    var e = edition;
    $('editeurContenu').innerHTML =
      '<label>Photo</label><div class="photoEdit">' + (e.image ? '<img src="' + esc(e.image) + '" alt="" referrerpolicy="no-referrer">' : '<div class="sansImg">📷</div>') +
        '<div><button class="btn second" id="edPhoto" type="button">' + (e.image ? 'Changer' : 'Ajouter une photo') + '</button>' +
        (e.image ? ' <button class="lienBtn" id="edSansPhoto" type="button">Retirer</button>' : '') + '</div></div>' +
        '<input type="file" id="edFichier" accept="image/*" class="masque">' +
      '<label for="edNom">Nom de la recette</label><input class="champ" id="edNom" value="' + esc(e.nom) + '" placeholder="Ex. Hachis parmentier de mamie">' +
      '<label for="edUrl">Lien de la recette sur internet</label><input class="champ" id="edUrl" type="url" inputmode="url" value="' + esc(e.url) + '" placeholder="https://… (facultatif)">' +
        '<div class="aide">Après avoir changé le lien, touche « 🔄 Relire sur le site » dans la fiche pour reprendre la photo ou la recette.</div>' +
      '<div class="ligne2"><div><label for="edPortions">La recette donne</label><input class="champ" id="edPortions" type="number" min="1" max="200" value="' + esc(e.portions) + '"></div>' +
        '<div><label for="edUnite">en</label><input class="champ" id="edUnite" list="unitesRecette" value="' + esc(e.rendement) + '" placeholder="personnes">' +
        '<datalist id="unitesRecette"><option value="personnes"><option value="pièces"><option value="gâteaux"><option value="biscuits"><option value="parts"><option value="crêpes"><option value="verrines"></datalist></div></div>' +
        '<div class="aide">« personnes » : les quantités suivent le nombre de convives. Autre chose (biscuits, gâteaux…) : la recette garde sa quantité, et tu choisis combien de fournées.</div>' +
      '<label for="edTemps">Temps total</label><input class="champ" id="edTemps" value="' + esc(e.temps) + '" placeholder="Ex. 45 min">' +
      '<label>Catégories</label><div class="choixCat" id="edCats">' + CATEGORIES.map(function (c) {
        return '<button type="button" data-cat="' + esc(c) + '" class="' + (e.categories.indexOf(c) >= 0 ? 'on' : '') + '">' + esc(c) + '</button>';
      }).join('') + '</div>' +
      '<label for="edIng">Ingrédients</label><textarea id="edIng" placeholder="Un ingrédient par ligne :&#10;400 g de bœuf haché&#10;2 oignons&#10;20 cl de crème fraîche">' + esc(e.ingredients) + '</textarea>' +
        '<div class="aide">Un par ligne, avec la quantité au début : la liste de courses les comprendra.</div>' +
      '<label for="edEtapes">Préparation</label><textarea id="edEtapes" style="min-height:200px" placeholder="Une étape par ligne">' + esc(e.etapes) + '</textarea>' +
        '<div class="aide">Une étape par ligne (ou séparées par une ligne vide). Les durées comme « 10 min » deviennent des minuteurs.</div>' +
      '<div class="actions" style="margin-top:22px"><button class="btn large" id="edOk2">Enregistrer</button></div>';
  }
  function lireEditeur() {
    edition.nom = $('edNom').value.trim(); edition.url = ($('edUrl').value.match(/https?:\/\/[^\s"'<>]+/i) || [''])[0]; edition.portions = Number($('edPortions').value) || 2;
    edition.rendement = $('edUnite').value.trim().toLowerCase().slice(0, 20);
    if (!edition.rendement || /^pers/.test(edition.rendement)) edition.rendement = 'personnes';
    edition.temps = $('edTemps').value.trim(); edition.ingredients = $('edIng').value; edition.etapes = $('edEtapes').value;
  }
  $('editeurContenu').addEventListener('click', function (ev) {
    var b = ev.target.closest('button'); if (!b) return;
    if (b.hasAttribute('data-cat')) {
      var c = b.getAttribute('data-cat'), i = edition.categories.indexOf(c);
      if (i >= 0) edition.categories.splice(i, 1); else edition.categories.push(c);
      b.classList.toggle('on', i < 0); return;
    }
    if (b.id === 'edPhoto') { $('edFichier').click(); return; }
    if (b.id === 'edSansPhoto') { lireEditeur(); edition.image = ''; afficherEditeur(); return; }
    if (b.id === 'edOk2') enregistrerEdition();
  });
  $('editeurContenu').addEventListener('change', function (ev) {
    if (ev.target.id !== 'edFichier' || !ev.target.files[0]) return;
    lireEditeur();
    reduirePhoto(ev.target.files[0]).then(function (url) { edition.image = url; afficherEditeur(); })
      .catch(function () { toast('⚠️ Impossible de lire cette photo'); });
  });
  /* Photo réduite pour tenir dans une case du Google Sheet (moins de 48 000 caractères) */
  function reduirePhoto(fichier) {
    return new Promise(function (ok, ko) {
      var lecteur = new FileReader();
      lecteur.onerror = ko;
      lecteur.onload = function () {
        var img = new Image();
        img.onerror = ko;
        img.onload = function () {
          var tailles = [520, 440, 360, 300], qualites = [.72, .62, .52];
          for (var t = 0; t < tailles.length; t++) {
            for (var q = 0; q < qualites.length; q++) {
              var k = Math.min(1, tailles[t] / Math.max(img.width, img.height)), c = document.createElement('canvas');
              c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
              c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
              var url = c.toDataURL('image/jpeg', qualites[q]);
              if (url.length < 48000) return ok(url);
            }
          }
          ko(new Error('trop grande'));
        };
        img.src = lecteur.result;
      };
      lecteur.readAsDataURL(fichier);
    });
  }
  function enregistrerEdition() {
    lireEditeur();
    var e = edition;
    if (!e.nom) { toast('Donne un nom à la recette'); $('edNom').focus(); return; }
    var ingredients = e.ingredients.split('\n').map(function (l) { return l.trim(); }).filter(String)
      .map(function (l) { return Donnees.lireIngredient(l); }).filter(function (i) { return i.nom; });
    var t = e.etapes.replace(/\r/g, '').trim();
    var etapes = (/\n\s*\n/.test(t) ? t.split(/\n\s*\n/) : t.split('\n')).map(function (x) { return x.trim(); }).filter(String);
    var champs = { url: e.url, rendement: e.rendement, nom: e.nom, portions: e.portions, temps: e.temps, image: e.image, categories: e.categories, ingredients: ingredients, etapes: etapes };
    var r;
    if (e.id) {
      r = recette(e.id);
      Object.keys(champs).forEach(function (k) { r[k] = champs[k]; });
      appel('majRecette', r.id, champs).catch(signalerErreur);
      toast('✅ Recette modifiée');
    } else {
      r = { id: 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), note: '', favori: false, etoiles: 0, ajouteeLe: Date.now() };
      Object.keys(champs).forEach(function (k) { r[k] = champs[k]; });
      D.recettes.unshift(r);
      appel('ajouterRecette', r).catch(signalerErreur);
      toast('✅ Recette ajoutée'); vibrer(30);
    }
    $('editeur').classList.add('masque');
    toutAfficher();
    ouvrirFiche(r.id);
  }
  $('editeurOk').addEventListener('click', enregistrerEdition);
  $('editeurFermer').addEventListener('click', function () {
    if (confirm('Fermer sans enregistrer ?')) $('editeur').classList.add('masque');
  });

  /* ------------------------------------------------ Feuille du bas */
  function ouvrirChoix(html) { $('feuilleChoix').innerHTML = html; $('fondChoix').classList.remove('masque'); $('feuilleChoix').scrollTop = 0; }
  function fermerChoix() { $('fondChoix').classList.add('masque'); }
  $('fondChoix').addEventListener('click', function (e) { if (e.target === $('fondChoix')) fermerChoix(); });

  /* Quel jour, midi ou soir ? */
  function choisirJour(id, pers) {
    ouvrirChoix('<h3>Quand ?</h3>' + joursAVenir(14).map(function (j) {
      /* Ce qui est déjà prévu, midi et soir, pour voir où il reste de la place */
      var prevu = function (m) {
        return D.planning.filter(function (p) { return p.date === j && (p.repas || 'soir') === m && recette(p.id); })
          .map(function (p) { return court(recette(p.id).nom, 22); });
      };
      var midi = prevu('midi'), soir = prevu('soir');
      var lignes = (midi.length ? '<small>☀️ ' + esc(midi.join(', ')) + '</small>' : '') + (soir.length ? '<small>🌙 ' + esc(soir.join(', ')) + '</small>' : '');
      return '<div class="ligneJour"><div class="n">' + nomJour(j) + (j === aujourdhui() ? ' · aujourd’hui' : '') + lignes + '</div>' +
        '<button data-jour="' + j + '" data-moment="midi"' + (midi.length ? ' class="occupe"' : '') + '>☀️ Midi</button>' +
        '<button data-jour="' + j + '" data-moment="soir"' + (soir.length ? ' class="occupe"' : '') + '>🌙 Soir</button></div>';
    }).join(''));
    $('feuilleChoix').onclick = function (e) {
      var b = e.target.closest('[data-jour]'); if (!b) return;
      var j = b.getAttribute('data-jour'), m = b.getAttribute('data-moment');
      ajouterAuPlanning(j, id, pers, m);
      fermerChoix(); afficherFiche();
      toast('📅 Prévu ' + nomJour(j, true) + ' ' + m);
    };
  }
  /* Quelle recette pour ce jour-là ? (avec recherche) */
  function choisirRecette(jour, moment) {
    if (!D.recettes.length) { toast('Ajoute d’abord une recette dans l’onglet Recettes.'); return; }
    /* Ce qui est déjà prévu pour ce repas : on propose d'abord ce qui manque (plat, puis entrée ou dessert) */
    var deja = D.planning.filter(function (p) { return p.date === jour && (p.repas || 'soir') === moment && recette(p.id); })
      .map(function (p) { return typePlat(recette(p.id)); });
    var typeChoix = deja.indexOf('plat') < 0 ? 'plat' : 'tous', nouvelles = false;
    ouvrirChoix('<h3>' + nomJour(jour) + ' · ' + moment + '</h3>' +
      '<div class="filtres" id="typesChoix">' + [['tous', 'Tout'], ['entree', '🥗 Entrée'], ['plat', '🍲 Plat'], ['dessert', '🍰 Dessert']].map(function (t) {
        return '<button data-type="' + t[0] + '">' + t[1] + '</button>';
      }).join('') + '</div>' +
      '<div class="filtres"><button data-nouv="1" id="nouvChoix">🆕 Pas encore faites</button></div>' +
      '<input type="search" class="recherche" id="chercheChoix" placeholder="🔎 Chercher">' +
      '<div id="listeChoix"></div>');
    function liste() {
      Array.prototype.forEach.call(document.querySelectorAll('#typesChoix button'), function (b) { b.classList.toggle('actif', b.getAttribute('data-type') === typeChoix); });
      var q = norm($('chercheChoix').value);
      $('nouvChoix').classList.toggle('actif', nouvelles);
      var l = D.recettes.filter(function (r) { return (!q || norm(r.nom).indexOf(q) >= 0) && (typeChoix === 'tous' || typePlat(r) === typeChoix) && (!nouvelles || !derniereFois(r.id)); })
        .sort(function (a, b) { return (b.favori ? 1 : 0) - (a.favori ? 1 : 0); });
      $('listeChoix').innerHTML = l.map(function (r) {
        return '<button class="choix" data-rid="' + esc(r.id) + '">' + vignette(r) + '<span>' + (r.favori ? '♥ ' : '') + esc(r.nom) + '<br>' + etiquetteType(r) + '</span></button>';
      }).join('') || '<p class="infos">Aucune recette ne correspond.</p>';
    }
    liste();
    /* Taper un nom cherche dans toutes les recettes (entrées, plats et desserts) */
    $('chercheChoix').addEventListener('input', function () { if ($('chercheChoix').value) typeChoix = 'tous'; liste(); });
    $('feuilleChoix').onclick = function (e) {
      var t = e.target.closest('[data-type]');
      if (t) { typeChoix = t.getAttribute('data-type'); liste(); return; }
      if (e.target.closest('[data-nouv]')) { nouvelles = !nouvelles; liste(); return; }
      var b = e.target.closest('[data-rid]'); if (!b) return;
      ajouterAuPlanning(jour, b.getAttribute('data-rid'), D.personnesDefaut, moment);
      fermerChoix();
    };
  }

  /* ------------------------------------------------ Note pour la prochaine fois */
  function demanderNote(id, apresCuisine) {
    var r = recette(id); if (!r) return;
    ouvrirChoix('<h3>📝 ' + (apresCuisine ? 'Une remarque pour la prochaine fois ?' : 'Note pour la prochaine fois') + '</h3>' +
      '<p class="infos" style="margin-top:-6px">' + esc(r.nom) + ' — par exemple « moins de piment », « 5 min de cuisson en plus », « doubler la sauce ».</p>' +
      (apresCuisine ? '<p class="infos" style="margin:6px 0 4px">Ta note :</p><div class="etoiles" id="noteEtoiles">' + [1, 2, 3, 4, 5].map(function (n) { return '<button data-ne="' + n + '" class="' + (n <= r.etoiles ? 'on' : '') + '">★</button>'; }).join('') + '</div>' : '') +
      '<textarea class="zoneNote" id="texteNote" placeholder="Ta remarque…" style="margin-top:10px">' + esc(r.note || '') + '</textarea>' +
      '<div class="actions"><button class="btn second" id="noteAnnuler">' + (apresCuisine ? 'Pas de remarque' : 'Annuler') + '</button>' +
      '<button class="btn" id="noteOk">Enregistrer</button></div>');
    $('feuilleChoix').onclick = function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.hasAttribute('data-ne')) {
        var n = Number(b.getAttribute('data-ne'));
        r.etoiles = r.etoiles === n ? 0 : n;
        Array.prototype.forEach.call(document.querySelectorAll('#noteEtoiles button'), function (x) { x.classList.toggle('on', Number(x.getAttribute('data-ne')) <= r.etoiles); });
        appel('majRecette', r.id, { etoiles: r.etoiles }).catch(signalerErreur);
        return;
      }
      if (b.id === 'noteAnnuler') { fermerChoix(); afficherRecettes(); return; }
      if (b.id !== 'noteOk') return;
      var texte = $('texteNote').value.trim();
      var change = texte !== (r.note || '');
      r.note = texte; fermerChoix(); afficherFiche(); afficherRecettes();
      if (change) appel('enregistrerNote', r.id, texte).then(function () { toast(texte ? '📝 Note enregistrée' : 'Note effacée'); }).catch(signalerErreur);
    };
    if (!apresCuisine) setTimeout(function () { if ($('texteNote')) $('texteNote').focus(); }, 300);
  }

  /* ------------------------------------------------ Planning de la semaine */
  var debutSemaine = lundiDe(new Date());
  function sauverPlanning() {
    var limite = isoDe(new Date(Date.now() - 30 * 86400000));   /* on oublie ce qui a plus d'un mois */
    D.planning = D.planning.filter(function (p) { return p.date >= limite && recette(p.id); });
    appel('enregistrerPlanning', D.planning).catch(signalerErreur);
  }
  function ajouterAuPlanning(jour, id, pers, moment) {
    var rp = recette(id);
    if (estFournee(rp) && (!pers || pers === D.personnesDefaut)) pers = rp.portions;
    D.planning.push({ date: jour, id: id, personnes: pers || D.personnesDefaut, repas: moment === 'midi' ? 'midi' : 'soir' });
    sauverPlanning(); afficherSemaine(); afficherCourses(); afficherSuggestion();
  }
  function afficherSemaine() {
    var a = aujourdhui(), lundiActuel = lundiDe(new Date()), ecart = joursEntre(lundiActuel, debutSemaine) / 7;
    var dimanche = plusJours(debutSemaine, 6), dl = dateDe(debutSemaine), dd = dateDe(dimanche);
    $('titreSemaine').innerHTML = (ecart === 0 ? 'Cette semaine' : ecart === 1 ? 'Semaine prochaine' : ecart === -1 ? 'Semaine dernière' : 'Semaine') +
      '<small>du ' + dl.getDate() + (dl.getMonth() !== dd.getMonth() ? ' ' + MOIS[dl.getMonth()] : '') + ' au ' + dd.getDate() + ' ' + MOIS[dd.getMonth()] + '</small>';
    var h = '';
    for (var k = 0; k < 7; k++) {
      var j = plusJours(debutSemaine, k);
      h += '<div class="jour' + (j === a ? ' auj' : '') + (j < a ? ' passe' : '') + '" style="animation-delay:' + k * 35 + 'ms">' +
        '<div class="tete">' + nomJour(j) + (j === a ? ' <span class="tag">AUJOURD’HUI</span>' : '') + '</div>' +
        ['midi', 'soir'].map(function (m) {
          var repas = D.planning.map(function (p, i) { return { p: p, i: i }; })
            .filter(function (x) { return x.p.date === j && (x.p.repas || 'soir') === m && recette(x.p.id); })
            .sort(function (u, w) { return ORDRE_TYPE[typePlat(recette(u.p.id))] - ORDRE_TYPE[typePlat(recette(w.p.id))]; });
          return '<div class="moment"><div class="lib">' + (m === 'midi' ? '☀️ Midi' : '🌙 Soir') + '</div><div class="repas">' +
            repas.map(function (x) {
              var r = recette(x.p.id), cuit = estCuisinee(r.id, j);
              return '<div class="prevu' + (cuit ? ' cuit' : '') + '"><span data-ouvrir="' + esc(r.id) + '">' + vignette(r) + '</span>' +
                '<div class="n" data-ouvrir="' + esc(r.id) + '">' + (repas.length > 1 ? etiquetteType(r) : '') + esc(r.nom) + '<small>' + esc(r.temps || '') + '</small></div>' +
                '<button class="x" data-retirer="' + x.i + '" aria-label="Retirer">✕</button></div>' +
                '<div class="sousPrevu"><div class="personnes"><button data-pp="' + x.i + '" data-d="-1" aria-label="Moins">−</button><span>' + esc(qteTexte(r, x.p.personnes, true)) + '</span><button data-pp="' + x.i + '" data-d="1" aria-label="Plus">+</button></div>' +
                (j <= a ? '<button class="fait' + (cuit ? ' ok' : '') + '" data-faite="' + x.i + '">' + (cuit ? '✓ Faite' : 'On l’a faite ?') + '</button>' : '') + '</div>';
            }).join('') +
            '<button class="plus' + (repas.length ? ' petit' : '') + '" data-ajout="' + j + '" data-moment="' + m + '">' + (repas.length ? '+ Entrée, plat ou dessert' : '+ Ajouter') + '</button></div></div>';
        }).join('') + '</div>';
    }
    $('listeJours').innerHTML = h;
  }
  /* La barre de la semaine reste en haut de l'écran ; en changeant de semaine on revient au lundi */
  function changerSemaine(n) {
    debutSemaine = plusJours(debutSemaine, 7 * n); afficherSemaine();
    var v = $('vueSemaine'), haut = v.getBoundingClientRect().top + window.scrollY - 70;
    if (window.scrollY > haut) window.scrollTo({ top: Math.max(0, haut), behavior: 'smooth' });
  }
  $('semPrec').addEventListener('click', function () { changerSemaine(-1); });
  $('semSuiv').addEventListener('click', function () { changerSemaine(1); });
  $('listeJours').addEventListener('click', function (e) {
    var t = e.target.closest('[data-ajout],[data-pp],[data-retirer],[data-ouvrir],[data-faite]'); if (!t) return;
    if (t.hasAttribute('data-faite')) {
      var pf = D.planning[Number(t.getAttribute('data-faite'))];
      basculerCuisinee(pf.id, pf.date, pf.personnes, pf.repas); return;
    }
    if (t.hasAttribute('data-ajout')) { choisirRecette(t.getAttribute('data-ajout'), t.getAttribute('data-moment')); return; }
    if (t.hasAttribute('data-ouvrir')) { ouvrirFiche(t.getAttribute('data-ouvrir')); return; }
    if (t.hasAttribute('data-pp')) {
      var p = D.planning[Number(t.getAttribute('data-pp'))];
      var rq = recette(p.id);
      p.personnes = bornerQuantite(rq, p.personnes + Number(t.getAttribute('data-d')) * pasQuantite(rq));
    }
    if (t.hasAttribute('data-retirer')) D.planning.splice(Number(t.getAttribute('data-retirer')), 1);
    sauverPlanning(); afficherSemaine(); afficherCourses(); afficherSuggestion();
  });
  Array.prototype.forEach.call(document.querySelectorAll('[data-pd]'), function (b) {
    b.addEventListener('click', function () {
      D.personnesDefaut = Math.max(1, Math.min(12, D.personnesDefaut + Number(b.getAttribute('data-pd'))));
      $('persDefaut').textContent = D.personnesDefaut;
      appel('enregistrerPersonnesDefaut', D.personnesDefaut).catch(function () {});
    });
  });

  /* ------------------------------------------------ Historique : ce qu'on a vraiment cuisiné
     Si on fait une autre recette que celle prévue, les jours s'échangent pour ne rien perdre. */
  function estCuisinee(id, date) { return (D.historique || []).some(function (h) { return h.id === id && h.date === date; }); }
  function marquerCuisinee(id, date, pers, moment) {
    var r = recette(id); if (!r) return;
    moment = moment || momentActuel();
    D.historique = D.historique || [];
    D.historique.push({ date: date, id: id, nom: r.nom, personnes: pers || D.personnesDefaut });
    appel('noterCuisine', date, id, r.nom, pers || D.personnesDefaut).catch(signalerErreur);
    vibrer(25);

    var ailleurs = D.planning.filter(function (p) { return p.id === id && p.date > date; })[0];
    var dejaCeJour = D.planning.some(function (p) { return p.id === id && p.date === date; });
    var autresCeJour = D.planning.filter(function (p) { return p.date === date && (p.repas || 'soir') === moment && p.id !== id && !estCuisinee(p.id, date); });
    var change = false;
    if (!dejaCeJour && ailleurs && autresCeJour.length) {
      var y = autresCeJour[0], ry = recette(y.id);
      if (confirm('« ' + r.nom + ' » était prévue ' + nomJour(ailleurs.date, true).toLowerCase() + '\nOn échange ? « ' + (ry ? ry.nom : '') + ' » passe à ce jour-là.')) {
        var dy = y.date, my = y.repas;
        y.date = ailleurs.date; y.repas = ailleurs.repas; ailleurs.date = dy; ailleurs.repas = my; change = true;
        toast('🔁 « ' + (ry ? ry.nom : '') + ' » est maintenant prévue ' + nomJour(y.date, true).toLowerCase(), 4000);
      }
    } else if (!dejaCeJour && ailleurs) {
      var ancienJour = ailleurs.date;
      ailleurs.date = date; ailleurs.repas = moment; change = true;
      toast('« ' + r.nom + ' » n’est plus prévue ' + nomJour(ancienJour, true).toLowerCase() + ' : elle est faite', 3500);
    } else if (!dejaCeJour && autresCeJour.length) {
      var z = autresCeJour[0], rz = recette(z.id);
      if (confirm('« ' + (rz ? rz.nom : '') + ' » était prévue ce ' + moment + '. La reporter à demain ?')) { z.date = plusJours(date, 1); change = true; }
      D.planning.push({ date: date, id: id, personnes: pers || D.personnesDefaut, repas: moment }); change = true;
    } else if (!dejaCeJour) {
      D.planning.push({ date: date, id: id, personnes: pers || D.personnesDefaut, repas: moment }); change = true;
    }
    if (change) sauverPlanning();
    afficherSemaine(); afficherCourses(); afficherSuggestion();
    if (!$('histo').classList.contains('masque')) afficherHisto();
  }
  function basculerCuisinee(id, date, pers, moment) {
    if (estCuisinee(id, date)) {
      D.historique = D.historique.filter(function (h) { return !(h.id === id && h.date === date); });
      appel('retirerCuisine', date, id).catch(function () {});
      afficherSemaine(); afficherCourses(); afficherSuggestion(); if (!$('histo').classList.contains('masque')) afficherHisto();
      return;
    }
    marquerCuisinee(id, date, pers, moment);
  }
  function afficherHisto() {
    var jours = [], d = new Date();
    for (var i = 0; i < 60; i++) { jours.push(isoDe(d)); d.setDate(d.getDate() - 1); }
    var html = jours.map(function (j) {
      var faits = (D.historique || []).filter(function (h) { return h.date === j; });
      var prevusNonFaits = D.planning.filter(function (p) { return p.date === j && !estCuisinee(p.id, j); });
      if (!faits.length && !prevusNonFaits.length) return '';
      return '<div class="jourHisto"><div class="tete">' + nomJour(j) + (j === aujourdhui() ? ' · aujourd’hui' : '') + '</div>' +
        faits.map(function (h) {
          var r = recette(h.id);
          return '<div class="prevu cuit"><span data-hopen="' + esc(h.id) + '">' + vignette(r) + '</span>' +
            '<div class="n" data-hopen="' + esc(h.id) + '">' + esc(r ? r.nom : h.nom) + '<small>✓ Faite · ' + h.personnes + ' pers.</small></div>' +
            (r ? '<button class="fait ok" data-refaire="' + esc(h.id) + '">Refaire</button>' : '') + '</div>';
        }).join('') +
        prevusNonFaits.map(function (p) {
          var r = recette(p.id); if (!r) return '';
          return '<div class="prevu oublie"><span data-hopen="' + esc(p.id) + '">' + vignette(r) + '</span>' +
            '<div class="n" data-hopen="' + esc(p.id) + '">' + esc(r.nom) + '<small>Prévue ' + nomMoment(p.repas) + ', pas marquée comme faite</small></div>' +
            '<button class="fait" data-hfaite="' + esc(p.id) + '" data-hjour="' + j + '" data-hpers="' + p.personnes + '" data-hmoment="' + (p.repas || 'soir') + '">Faite ?</button></div>';
        }).join('') + '</div>';
    }).join('');
    $('histoContenu').innerHTML = html || '<div class="vide">' + illus('histo') + 'Rien pour l’instant.<br>Touche « On l’a faite ? » dans ta semaine, ou termine une recette en mode Cuisiner.</div>';
  }
  $('btnHisto').addEventListener('click', function () { afficherHisto(); $('histo').classList.remove('masque'); $('histo').scrollTop = 0; });
  $('histoFermer').addEventListener('click', function () { $('histo').classList.add('masque'); });
  $('histoContenu').addEventListener('click', function (e) {
    var t = e.target.closest('[data-hopen],[data-refaire],[data-hfaite]'); if (!t) return;
    if (t.hasAttribute('data-refaire')) { choisirJour(t.getAttribute('data-refaire'), D.personnesDefaut); return; }
    if (t.hasAttribute('data-hfaite')) { basculerCuisinee(t.getAttribute('data-hfaite'), t.getAttribute('data-hjour'), Number(t.getAttribute('data-hpers')), t.getAttribute('data-hmoment')); return; }
    ouvrirFiche(t.getAttribute('data-hopen'));
  });

  /* ------------------------------------------------ Courses
     Ce qui est coché ou ajouté est partagé avec le foyer (onglet Courses du Google Sheet). */
  function cleRepas(p) { return p.date + '|' + (p.repas || 'soir') + '|' + p.id; }
  function repasAVenir() {
    var a = aujourdhui();
    return D.planning.filter(function (p) { return p.date >= a && recette(p.id) && !estCuisinee(p.id, p.date); })
      .sort(function (x, y) { return x.date < y.date ? -1 : x.date > y.date ? 1 : (x.repas === 'midi' ? -1 : 1); });
  }
  /* Singulier « pour comparer » : oignons → oignon, poireaux → poireau, pommes de terre → pomme de terre.
     Les mots qui finissent déjà par s ou x au singulier (riz, noix…) donnent la même chose au singulier et au pluriel. */
  function singulier(t) {
    return norm(t).split(' ').map(function (m) {
      return m.length > 3 && /[sx]$/.test(m) && !/ss$/.test(m) ? m.slice(0, -1) : m;
    }).join(' ');
  }
  /* Ce qui ne s'achète pas « à la cuillère » : dans les courses, juste le nom (« Cayenne en poudre ») */
  function sansQuantiteCourses(u) {
    var n = norm(u).replace(/\((s|x)\)$/, '');
    return /^(cc|cs|c\.? ?a\.? ?[cs]\.?|cuil|pincee|pinc|soupcon|trait|filet|zeste|selon|qs|q\.s)/.test(n);
  }
  /* Vraies unités de mesure ; un mot qui n'en est pas une (« pâte(s) » dans « 1 pâte(s) Brisée ») fait partie du nom */
  var MESURES = /^(g|kg|mg|ml|cl|dl|l|cc|cs|c\.?c\.?|c\.?s\.?|c\.?a\.?c\.?|c\.?a\.?s\.?|pieces?|paquets?|sachets?|pots?|boites?|bottes?|tranches?|gousses?|feuilles?|brins?|tiges?|bouquets?|tasses?|verres?|portions?|barquettes?|boules?|bocal|bocaux|flacons?|tubes?|pincees?|cuil.*|rouleaux?|morceaux?|filets?|bouteilles?|litres?|kilos?|grammes?|selon.*|zestes?|traits?|soupcons?|qs|q\.s\.?|poignees?|doses?|briques?|canettes?|cubes?|blocs?|plaquettes?|tablettes?|carres?|branches?|bulbes?|tetes?|grappes?|noix|noisettes?|louches?|bols?|sachet.*|tranche.*)$/;
  /* Corrige ce que l'import a mal découpé, pour les courses :
     « C. à café d'herbes de Provence », « 1 pâte(s) Brisée », « Sel (une petite pincée…) », « Oignon(s) », « Oignon, émincé » */
  function reparerIngredient(ing) {
    var nom = String(ing.nom || ''), unite = String(ing.unite || ''), qte = ing.qte;
    var m = nom.match(/^\s*(?:c\.?|cuil\.?|cuill[eè]res?)\s*(?:a|à)\s*(?:caf[eé]|soupe|c\b\.?|s\b\.?)\s*(?:rases?|bomb[ée]es?)?\s*(?:de |d'|d’|des )?(.+)$/i);
    if (m) { nom = m[1]; unite = 'cc'; }
    m = nom.match(/^\s*(?:pinc[ée]es?|soup[cç]ons?|traits?)\s+(?:de |d'|d’)(.+)$/i);
    if (m) { nom = m[1]; unite = 'pincée(s)'; }
    var u = unite.replace(/\((s|x)\)$/i, '').trim();
    if (u && !MESURES.test(norm(u))) { nom = u + ' ' + nom.charAt(0).toLowerCase() + nom.slice(1); unite = ''; }
    var pluriel = nom.replace(/\((s|x)\)/gi, '$1'), sing = nom.replace(/\((s|x)\)/gi, '');
    var nettoyer = function (t) { t = t.replace(/\s*\([^)]*\)?/g, '').replace(/\s*,.*$/, '').replace(/\s+/g, ' ').trim(); return t.charAt(0).toUpperCase() + t.slice(1); };
    return { nom: nettoyer(sing), pluriel: nettoyer(pluriel), unite: unite, qte: qte };
  }
  /* Œufs entiers, jaunes, blancs : tout se compte en œufs à acheter */
  function sorteOeuf(nomNorm) {
    if (/^(gros |petits? |beaux? )?oeufs?( (entiers?|frais|bio|moyens?|extra.frais|de poule|plein air|fermiers?|durs?|calibre [a-z0-9]+))*$/.test(nomNorm)) return 'entier';
    if (/^jaunes? d.?oeufs?/.test(nomNorm)) return 'jaune';
    if (/^blancs? d.?oeufs?/.test(nomNorm)) return 'blanc';
    return null;
  }
  function uniteBase(u) {
    var n = norm(u);
    if (sansQuantiteCourses(u)) return { cle: 'sansq', mult: 1, aff: '' };
    if (!n || /^pieces?(\((s|x)\))?$/.test(n)) return { cle: 'piece', mult: 1, aff: '' };
    var t = { g: ['g', 1], kg: ['g', 1000], mg: ['g', 0.001], ml: ['ml', 1], cl: ['ml', 10], dl: ['ml', 100], l: ['ml', 1000] };
    if (t[n]) return { cle: t[n][0], mult: t[n][1], aff: t[n][0] };
    if (/^selon/.test(n)) return { cle: 'gout', mult: 1, aff: '' };
    return { cle: singulier(n.replace(/\((s|x)\)$/, '')), mult: 1, aff: u };
  }
  /* Produits que les mots-clés du magasin oublient souvent : rayon cherché par son nom, seulement si rien d'autre ne correspond */
  var RAYONS_SECOURS = [
    [/\b(morteau|montbeliard|saucisse fumee|saucisses fumees|diot|diots|andouille|andouillette|boudin|cervelas|knack|francfort|toulouse|guanciale|lonzo|lomo|bresaola|grisons)\b|\b(joue|viande|jambon|filet|magret|noix)( de [a-z]+)? sechee?s?\b|\b(poitrine|lard|jambonneau|palette)( de porc)? fumee?s?\b/, /charcuterie.*libre|charcuterie/],
    /* Épices : le rayon où se trouve le paprika */
    [/\b(cayenne|piment d.espelette|ras el hanout|garam masala|cinq.epices|quatre.epices|cardamome|clou de girofle|clous de girofle|badiane|fenugrec|sumac|zaatar|za.atar)\b/, null, 'paprika'],
  ];
  /* Les mots-clés du modèle de magasin intégré à l'appli (mis à jour à chaque version) servent de secours
     quand les mots-clés du Google Sheet ne reconnaissent pas un produit (« Cantal AOP », « Rumsteack ») */
  var modeleSecours = null;
  /* Où ce mot-clé apparaît-il dans le nom ? -1 si absent. Singulier et pluriel comptent pareil (« patates douces » / « patate douce ») */
  function positionMot(nomNorm, mot) {
    var m = new RegExp('(^|[^a-z])' + echappeRe(mot)).exec(nomNorm);
    if (m) return m.index + m[1].length;
    m = new RegExp('(^|[^a-z])' + echappeRe(singulier(mot))).exec(singulier(nomNorm));
    return m ? m.index + m[1].length : -1;
  }
  /* Le mot-clé le plus long gagne ; à longueur égale, celui qui vient en premier (« pains au lait » : pain, pas lait) */
  function meilleurMot(nomNorm, rayons) {
    var res = { i: null, mot: '' }, long = 0, pos = 1e9;
    rayons.forEach(function (r, i) {
      r.mots.forEach(function (m) {
        var p = positionMot(nomNorm, m);
        if (p < 0) return;
        if (m.length > long || (m.length === long && p < pos)) { res = { i: i, mot: m }; long = m.length; pos = p; }
      });
    });
    return res;
  }
  function rayonParModele(nomNorm) {
    var noms = D.rayons.map(function (r) { return norm(r.nom); });
    if (!modeleSecours || modeleSecours.pour !== noms.join('|')) {
      var mieux = null, score = 0;
      (D.modeles && D.modeles.length ? D.modeles : ['Leclerc Ussel', 'Magasin classique']).forEach(function (m) {
        var rs = Donnees.rayonsDuModele(m) || [], s = rs.filter(function (r) { return noms.indexOf(norm(r.nom)) >= 0; }).length;
        if (s > score) { score = s; mieux = rs; }
      });
      modeleSecours = { pour: noms.join('|'), rayons: mieux };
    }
    if (!modeleSecours.rayons) return null;
    var mm = meilleurMot(nomNorm, modeleSecours.rayons);
    if (mm.i == null) return null;
    var trouve = modeleSecours.rayons[mm.i];
    var i = noms.indexOf(norm(trouve.nom));
    return i >= 0 ? i : null;
  }
  function rayonDe(nomNorm) {
    var r0 = rayonPrincipal(nomNorm);
    return r0 != null ? r0 : rayonParModele(nomNorm);
  }
  function rayonPrincipal(nomNorm) {
    var mm = meilleurMot(nomNorm, D.rayons), meilleur = mm.i, motGagnant = mm.mot;
    /* Viennoiseries du petit-déjeuner (pains au lait, pains au chocolat) : le rayon de la brioche et du pain de mie,
       sauf si un rayon a ce mot-clé écrit exprès */
    if (/\b(pains? au lait|pains? au chocolat|chocolatines?|pains? brioches?)\b/.test(singulier(nomNorm)) || /\b(pains? au lait|pains? au chocolat)\b/.test(nomNorm)) {
      if (!/au lait|au chocolat|chocolatine|brioche/.test(motGagnant)) {
        var ip = -1;
        D.rayons.forEach(function (r, i) { if (ip < 0 && (r.mots.indexOf('brioche') >= 0 || r.mots.indexOf('pain de mie') >= 0)) ip = i; });
        if (ip >= 0) return ip;
      }
    }
    /* « Saucisse de Morteau » : la Morteau compte plus que « saucisse » (boucherie),
       sauf si « morteau » est écrit dans les mots-clés d'un rayon (choix de la famille) */
    for (var k = 0; k < RAYONS_SECOURS.length; k++) {
      if (!RAYONS_SECOURS[k][0].test(nomNorm) || RAYONS_SECOURS[k][0].test(motGagnant)) continue;
      var idx = -1;
      if (!RAYONS_SECOURS[k][1]) {
        /* repéré par un mot-clé (« paprika ») plutôt que par le nom du rayon */
        if (meilleur != null) break;
        D.rayons.forEach(function (r, i) { if (idx < 0 && r.mots.indexOf(RAYONS_SECOURS[k][2]) >= 0) idx = i; });
        if (idx >= 0) return idx;
        continue;
      }
      var dejaCharcut = meilleur != null && RAYONS_SECOURS[k][1].test(norm(D.rayons[meilleur].nom));
      if (dejaCharcut) break;
      D.rayons.forEach(function (r, i) { if (idx < 0 && /libre/.test(norm(r.nom)) && RAYONS_SECOURS[k][1].test(norm(r.nom))) idx = i; });
      if (idx < 0) D.rayons.forEach(function (r, i) { if (idx < 0 && RAYONS_SECOURS[k][1].test(norm(r.nom))) idx = i; });
      if (idx >= 0) return idx;
    }
    return meilleur;
  }
  function articles() {
    var carte = {}, ordre = [];
    repasAVenir().forEach(function (p) {
      if (D.courses.exclu[cleRepas(p)]) return;
      var r = recette(p.id), f = p.personnes / (r.portions || 2);
      var oeufs = { entier: 0, jaune: 0, blanc: 0, vu: false };
      r.ingredients.forEach(function (ing0) {
        var ing = reparerIngredient(ing0);
        var n = norm(ing.nom), u = uniteBase(ing.unite);
        var so = (u.cle === 'piece' || u.cle === 'sansq') ? sorteOeuf(n) : null;
        if (so) { oeufs.vu = true; if (ing.qte != null) oeufs[so] += ing.qte * f; return; }
        var cle = singulier(n) + '|' + u.cle;
        var a = carte[cle];
        if (!a) {
          a = carte[cle] = { cle: cle, nom: ing.nom, formes: [], unite: u, qte: 0, aQte: false, recettes: [], rayon: rayonDe(n), placard: estPlacard(n) };
          ordre.push(cle);
        }
        a.formes.push(ing);
        if (ing.qte != null && u.cle !== 'sansq') { a.qte += ing.qte * f * u.mult; a.aQte = true; }
        if (a.recettes.indexOf(r.nom) < 0) a.recettes.push(r.nom);
      });
      /* Dans une recette, jaunes et blancs viennent des mêmes œufs : entiers + le plus grand des deux */
      if (oeufs.vu) {
        var ce = 'oeuf|piece', ao = carte[ce];
        if (!ao) { ao = carte[ce] = { cle: ce, nom: 'Œufs', formes: [{ nom: 'Œuf', pluriel: 'Œufs' }], unite: uniteBase(''), qte: 0, aQte: false, recettes: [], rayon: rayonDe('oeufs'), placard: estPlacard('oeufs') }; ordre.push(ce); }
        var nbo = oeufs.entier + Math.max(oeufs.jaune, oeufs.blanc);
        if (nbo > 0) { ao.qte += nbo; ao.aQte = true; }
        if (ao.recettes.indexOf(r.nom) < 0) ao.recettes.push(r.nom);
      }
    });
    var liste = ordre.map(function (c) {
      var a = carte[c];
      /* Singulier ou pluriel selon la quantité : « Oignons 3 », « Pomme de terre 1 » */
      var plusieurs = a.aQte && a.unite.cle === 'piece' && a.qte > 1.01;
      var pl = a.formes.filter(function (x) { return x.pluriel !== x.nom || /[sx]$/i.test(x.nom); })[0];
      var sg = a.formes.filter(function (x) { return !/[sx]$/i.test(x.nom); })[0];
      if (plusieurs) a.nom = pl ? (pl.pluriel !== pl.nom ? pl.pluriel : pl.nom) : a.formes[0].nom;
      else a.nom = sg ? sg.nom : a.formes[0].nom;
      return a;
    });
    D.courses.libres.forEach(function (l) {
      liste.push({ cle: 'libre|' + l.id, id: l.id, nom: l.nom, qteTexte: l.qte, libre: true, recettes: [], rayon: rayonDe(norm(l.nom)), placard: false });
    });
    return liste;
  }
  /* Quantité à acheter : on arrondit vers le haut ce qui s'achète à l'unité */
  function qteCourses(a) {
    if (a.libre) return a.qteTexte || '';
    if (!a.aQte) return '';
    var q = a.qte, c = a.unite.cle;
    if (c === 'g') return q >= 1000 ? fmtQ(Math.ceil(q / 100) / 10) + ' kg' : Math.ceil(q / 5) * 5 + ' g';
    if (c === 'ml') return q >= 1000 ? fmtQ(Math.ceil(q / 100) / 10) + ' l' : Math.ceil(q / 5) * 5 + ' ml';
    if (c === 'cc' || c === 'cs') return fmtQ(q) + ' ' + c;
    var n = Math.max(1, Math.ceil(q - 0.01));
    var aff = /^piece/.test(c) || !c ? '' : uniteAff(a.unite.aff, n);
    return (n + ' ' + aff).trim();
  }
  /* Ce qui suit un basique sans en faire un autre produit : « poivre noir moulu », « sel fin de Guérande » (pas « sucre glace ») */
  var QUALIFS = /^((noir|blanc|gris|rose|moulu|du moulin|au moulin|en grain|fin|gro|de guerande|de mer|iode|fraichement moulu|frai|doux|demi.sel|extra vierge|vierge|neutre|de cuisine)( |$))+$/;
  /* « Sel et de poivre » → sel + poivre, tous les deux des basiques */
  function estPlacard(n) {
    var parts = singulier(n).split(/ et | ou /).map(function (x) { return x.replace(/^(de |d'|du |des )/, '').trim(); }).filter(String);
    return parts.length > 0 && parts.every(function (part) {
      return D.placard.some(function (p) {
        var sp = singulier(p);
        return part === sp || (part.indexOf(sp + ' ') === 0 && QUALIFS.test(part.slice(sp.length + 1)));
      });
    });
  }
  function aAcheter(a) { return D.courses.achat[a.cle] !== undefined ? D.courses.achat[a.cle] : !a.placard; }
  function sousTitre(a) { return a.libre ? '<span class="libreTag">✍️ ajouté à la main</span>' : esc(a.recettes.join(' · ')); }
  function grouper(liste, avecPlacard) {
    var groupes = D.rayons.map(function (r) { return { titre: r.emoji + ' ' + r.nom, items: [] }; });
    var divers = { titre: '🛒 Divers', items: [] }, placard = { titre: avecPlacard ? '🏠 Déjà à la maison ? (placard)' : '🏠 Basiques', items: [], placard: true };
    liste.forEach(function (a) {
      if (a.placard) placard.items.push(a);
      else if (a.rayon == null || !groupes[a.rayon]) divers.items.push(a);
      else groupes[a.rayon].items.push(a);
    });
    groupes.push(divers); groupes.push(placard);
    return groupes.filter(function (g) { return g.items.length; });
  }

  function afficherCourses() {
    var repas = repasAVenir(), liste = articles(), nb = liste.filter(aAcheter).length;
    $('pastilleCourses').textContent = nb;
    $('pastilleCourses').classList.toggle('masque', !nb);
    $('choixRepas').innerHTML = repas.length ? '<div class="bloc"><div class="tete">🍽️ Repas pris en compte</div>' + repas.map(function (p) {
      var k = cleRepas(p), r = recette(p.id);
      return '<label class="coche"><input type="checkbox" data-repas="' + esc(k) + '"' + (D.courses.exclu[k] ? '' : ' checked') + '>' +
        '<span class="n">' + esc(r.nom) + '<small>' + nomJour(p.date, true) + ' ' + nomMoment(p.repas) + ' · ' + esc(qteTexte(r, p.personnes)) + '</small></span></label>';
    }).join('') + '</div>' : '';
    if (!liste.length) {
      $('listeCourses').innerHTML = '<div class="vide">' + illus('panier') + '<b>La liste est vide</b><br>Planifie des recettes dans l’onglet <b>Semaine</b> : la liste se fait toute seule. Tu peux aussi ajouter des articles ci-dessus.</div>';
      return;
    }
    $('listeCourses').innerHTML = grouper(liste, true).map(function (g) {
      return '<div class="bloc"><div class="tete' + (g.placard ? ' placard' : '') + '">' + esc(g.titre) + '</div>' + g.items.map(function (a) {
        var oui = aAcheter(a);
        return '<label class="coche' + (oui ? '' : ' non') + '"><input type="checkbox" data-art="' + esc(a.cle) + '"' + (oui ? ' checked' : '') + '>' +
          '<span class="n">' + esc(a.nom) + '<small>' + sousTitre(a) + '</small></span><span class="q">' + esc(qteCourses(a)) + '</span>' +
          (a.libre ? '<button class="suppr" data-libre="' + esc(a.id) + '" aria-label="Retirer">✕</button>' : '') + '</label>';
      }).join('') + '</div>';
    }).join('') +
      '<p class="infos" style="text-align:center;margin:4px 0 12px">Décoche ce que tu as déjà à la maison</p>' +
      '<button class="btn large accent" id="btnMagasin"' + (nb ? '' : ' disabled') + '>🛒 Au magasin : ' + nb + ' article' + (nb > 1 ? 's' : '') + '</button>' +
      '<button class="btn large second" id="btnPartagerListe" style="margin-top:10px"' + (nb ? '' : ' disabled') + '>✉️ Envoyer la liste par SMS</button>';
  }
  function texteListe() {
    var lignes = [];
    grouper(articles().filter(aAcheter), false).forEach(function (g) {
      lignes.push(g.titre);
      g.items.forEach(function (a) { var q = qteCourses(a); lignes.push('- ' + a.nom + (q ? ' : ' + q : '')); });
      lignes.push('');
    });
    return 'Liste de courses\n\n' + lignes.join('\n').trim();
  }
  function marquer(type, cle, valeur, nom, qte) { appel('marquerCourse', type, cle, valeur || '', nom || '', qte || '').catch(signalerErreur); }
  $('vueCourses').addEventListener('change', function (e) {
    var t = e.target;
    if (t.hasAttribute('data-repas')) {
      var k = t.getAttribute('data-repas');
      if (t.checked) delete D.courses.exclu[k]; else D.courses.exclu[k] = true;
      marquer('exclu', k, t.checked ? '' : 'oui'); afficherCourses();
    }
    if (t.hasAttribute('data-art')) {
      var c = t.getAttribute('data-art'), a = articles().filter(function (x) { return x.cle === c; })[0];
      if (a && t.checked === !a.placard) { delete D.courses.achat[c]; marquer('achat', c, ''); }
      else { D.courses.achat[c] = t.checked; marquer('achat', c, t.checked ? 'oui' : 'non'); }
      afficherCourses();
    }
  });
  $('vueCourses').addEventListener('click', function (e) {
    if (e.target.closest('#btnMagasin')) { ouvrirMagasin(); return; }
    if (e.target.closest('#btnPartagerListe')) { location.href = 'sms:?&body=' + encodeURIComponent(texteListe()); return; }
    var s = e.target.closest('[data-libre]');
    if (s) {
      e.preventDefault();
      var id = s.getAttribute('data-libre');
      D.courses.libres = D.courses.libres.filter(function (l) { return l.id !== id; });
      delete D.courses.pris['libre|' + id];
      marquer('libre', id, ''); marquer('pris', 'libre|' + id, '');
      afficherCourses();
    }
  });
  /* Article ajouté à la main : « 2 litres de lait » → Lait · 2 l, rangé dans son rayon */
  function ajouterArticle() {
    var t = $('nouvelArticle').value.trim();
    if (!t) { $('nouvelArticle').focus(); return; }
    var ing = Donnees.lireIngredient(t), nom = ing.nom || t;
    var qte = ing.qte != null ? (fmtQ(ing.qte) + ' ' + uniteAff(ing.unite, ing.qte)).trim() : '';
    var id = Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
    D.courses.libres.push({ id: id, nom: nom, qte: qte, ajoute: aujourdhui() });
    marquer('libre', id, 'oui', nom, qte);
    $('nouvelArticle').value = '';
    var r = rayonDe(norm(nom));
    toast('➕ ' + nom + ' → ' + (r != null && D.rayons[r] ? D.rayons[r].emoji + ' ' + D.rayons[r].nom : 'Divers'));
    vibrer(15);
    afficherCourses();
  }
  $('btnArticle').addEventListener('click', ajouterArticle);
  $('nouvelArticle').addEventListener('keydown', function (e) { if (e.key === 'Enter') ajouterArticle(); });

  /* ------------------------------------------------ Au magasin : grande liste à cocher, partagée en direct */
  var minuterieMagasin = null, magasinEnLigne = true, feteFinCourses = false;
  function ouvrirMagasin() {
    feteFinCourses = false;
    afficherMagasin();
    $('magasin').classList.remove('masque'); $('magasin').scrollTop = 0;
    garderEcranAllume();
    clearInterval(minuterieMagasin);
    minuterieMagasin = setInterval(rafraichirMagasin, 5000);
    rafraichirMagasin();
  }
  function fermerMagasin() {
    clearInterval(minuterieMagasin); minuterieMagasin = null;
    $('magasin').classList.add('masque'); if (!Object.keys(minuteurs).length) libererEcran(); afficherCourses();
  }
  /* Toutes les 5 secondes : ce que l'autre a coché */
  function rafraichirMagasin() {
    if (document.hidden || Donnees.attente()) return;
    Donnees.lireCourses().then(function (c) {
      magasinEnLigne = true;
      if (Donnees.attente()) return;
      if (JSON.stringify(c) !== JSON.stringify(D.courses)) { D.courses = c; Donnees.ecrireCache(D); afficherMagasin(); }
      else majDirect();
    }).catch(function () { magasinEnLigne = false; majDirect(); });
  }
  function majDirect() {
    var el = $('direct'); if (!el) return;
    el.innerHTML = magasinEnLigne ? '<i></i> Liste partagée en direct avec ton foyer' : '📴 Hors ligne : tes coches seront envoyées au retour du réseau';
  }
  function afficherMagasin() {
    var liste = articles().filter(aAcheter);
    var faits = liste.filter(function (a) { return D.courses.pris[a.cle]; }).length;
    $('magasinTitre').textContent = 'Au magasin · ' + faits + ' / ' + liste.length;
    $('magasinContenu').innerHTML =
      '<div class="progres"><div style="width:' + (liste.length ? Math.round(faits * 100 / liste.length) : 0) + '%"></div></div>' +
      '<div class="direct" id="direct"></div>' +
      grouper(liste, false).map(function (g) {
        var tri = g.items.slice().sort(function (x, y) { return (D.courses.pris[x.cle] ? 1 : 0) - (D.courses.pris[y.cle] ? 1 : 0); });
        var tousFaits = tri.every(function (a) { return D.courses.pris[a.cle]; });
        return '<div class="bloc"' + (tousFaits ? ' style="opacity:.55"' : '') + '><div class="tete">' + esc(g.titre) + (tousFaits ? ' ✓' : '') + '</div>' + tri.map(function (a) {
          var fait = !!D.courses.pris[a.cle];
          return '<button class="pris' + (fait ? ' fait' : '') + '" data-pris="' + esc(a.cle) + '"><span class="case">' + (fait ? '✓' : '') + '</span>' +
            '<span class="n">' + esc(a.nom) + '<small>' + sousTitre(a) + '</small></span><span class="q">' + esc(qteCourses(a)) + '</span></button>';
        }).join('') + '</div>';
      }).join('') +
      (faits && faits === liste.length ? '<div class="vide">🎉 <b>Tout est dans le caddie !</b></div>' : '') +
      '<button class="btn large second" id="magasinRemise" style="margin-top:6px">Recommencer une nouvelle liste</button>';
    majDirect();
    if (liste.length && faits === liste.length && !feteFinCourses) { feteFinCourses = true; Fetes.confettis(80); vibrer([60, 40, 60]); }
    if (faits < liste.length) feteFinCourses = false;
  }
  $('magasinContenu').addEventListener('click', function (e) {
    var b = e.target.closest('[data-pris]');
    if (b) {
      var c = b.getAttribute('data-pris'), oui = !D.courses.pris[c];
      if (oui) D.courses.pris[c] = true; else delete D.courses.pris[c];
      vibrer(20);
      marquer('pris', c, oui ? 'oui' : '');
      afficherMagasin(); return;
    }
    if (e.target.closest('#magasinRemise')) {
      if (!confirm('Tout décocher pour repartir d’une liste neuve ? (pour toi et ton foyer)')) return;
      D.courses.libres = D.courses.libres.filter(function (l) { return !D.courses.pris['libre|' + l.id]; });
      D.courses.pris = {}; D.courses.achat = {}; D.courses.exclu = {};
      appel('viderCourses').catch(signalerErreur);
      afficherMagasin(); afficherCourses();
    }
  });
  $('magasinFermer').addEventListener('click', fermerMagasin);

  /* ------------------------------------------------ Réglages */
  function dateAnniv(md) { var p = String(md).split('-'); return Number(p[1]) + ' ' + MOIS_LONGS[Number(p[0]) - 1]; }
  function afficherReglages() {
    var theme = M.lire('theme', 'auto');
    var h = '<h2>Apparence</h2><div class="segment" id="choixTheme">' +
      [['auto', '📱 Auto'], ['clair', '☀️ Clair'], ['sombre', '🌙 Sombre']].map(function (t) {
        return '<button data-theme="' + t[0] + '" class="' + (theme === t[0] ? 'on' : '') + '">' + t[1] + '</button>';
      }).join('') + '</div>' +
      '<p class="aide" style="margin-top:6px">« Auto » suit le réglage du téléphone (sombre le soir s’il est réglé ainsi).</p>' +
      '<h2>Anniversaires</h2><p class="aide">Le jour J, l’appli se met en fête et propose un gâteau.</p>' +
      '<div>' + D.anniversaires.map(function (a, i) { return '<span class="puce">🎂 ' + esc(a.prenom) + ' · ' + esc(dateAnniv(a.date)) + '<button data-retirera="' + i + '" aria-label="Retirer">✕</button></span>'; }).join('') + '</div>' +
      '<div class="ligneEdit"><input type="text" id="annivPrenom" placeholder="Prénom"><input type="date" id="annivDate" aria-label="Date"><button class="btn second" id="btnAnniv">Ajouter</button></div>' +
      '<h2>Pour combien de personnes ?</h2>' +
      '<div class="reglageLigne" style="margin-top:0"><span>Par défaut</span><div class="personnes"><button data-rp="-1">−</button><span id="persReglage">' + D.personnesDefaut + ' pers.</span><button data-rp="1">+</button></div></div>' +
      '<h2>Ordre des rayons de mon magasin</h2>' +
      '<p class="aide">La liste de courses suit cet ordre. Monte ou descends un rayon avec les flèches.</p>' +
      '<div class="bloc">' + D.rayons.map(function (r, i) {
        return '<div class="ligneRayon"><span class="num">' + (i + 1) + '</span><span class="n">' + esc(r.emoji + ' ' + r.nom) + '</span>' +
          '<button class="fleche" data-monte="' + i + '"' + (i ? '' : ' disabled') + ' aria-label="Monter">↑</button>' +
          '<button class="fleche" data-descend="' + i + '"' + (i < D.rayons.length - 1 ? '' : ' disabled') + ' aria-label="Descendre">↓</button></div>';
      }).join('') + '</div>' +
      '<p class="aide">Ou repartir d’un modèle (remplace l’ordre et les rayons ci-dessus) :</p>' +
      '<div class="ligneEdit"><select id="choixModele">' + (D.modeles || []).map(function (m) { return '<option>' + esc(m) + '</option>'; }).join('') + '</select>' +
      '<button class="btn second" id="btnModele">Appliquer</button></div>' +
      '<h2>Toujours à la maison</h2>' +
      '<p class="aide">Ces produits ne sont pas ajoutés aux courses (tu peux quand même les cocher si besoin).</p>' +
      '<div>' + D.placard.map(function (p, i) { return '<span class="puce">' + esc(p) + '<button data-retirerp="' + i + '" aria-label="Retirer">✕</button></span>'; }).join('') + '</div>' +
      '<div class="ligneEdit"><input type="text" id="nouveauPlacard" placeholder="Ajouter (ex. moutarde)"><button class="btn second" id="btnPlacard">Ajouter</button></div>';
    var message = 'Je te partage mon appli de recettes et de liste de courses : ' + D.lien +
      '\n1. Ouvre le lien et installe l’appli sur ton écran d’accueil (c’est expliqué à l’ouverture).' +
      '\n2. Ouvre l’appli et connecte-toi avec ton compte Google. Si Google affiche « Google n’a pas validé cette application » : ' +
      'touche « Paramètres avancés », puis « Accéder à Mes recettes », puis coche « Tout sélectionner » et « Continuer ».' +
      '\nTes recettes restent dans ton propre Google Drive.';
    h += '<h2>Partager l’appli</h2>' +
      '<p class="aide">Le même lien pour tout le monde. Chacun se connecte avec son compte Google et garde ses recettes dans son propre Drive : personne ne voit celles des autres.</p>' +
      '<div class="personne"><input class="lienTexte" readonly value="' + esc(D.lien) + '">' +
      '<div class="actions"><a class="btn" style="text-decoration:none;text-align:center" href="' + esc('sms:?&body=' + encodeURIComponent(message)) + '">Envoyer par SMS</a>' +
      '<button class="btn second" data-copier="' + esc(message) + '">Copier le message</button></div></div>';
    h += '<h2>Ma liste en commun avec mon foyer</h2>' +
      (D.foyer ?
        '<p class="aide">Tu utilises une bibliothèque partagée : recettes, semaine et courses sont communes.</p>' +
        '<button class="btn second" id="btnQuitterFoyer">Revenir à ma propre bibliothèque</button>' :
        '<p class="aide">Pour avoir les mêmes recettes, la même semaine et la même liste de courses à plusieurs : indique l’adresse Gmail de l’autre personne, puis envoie-lui l’invitation.</p>' +
        '<div class="ligneEdit"><input type="email" id="emailFoyer" placeholder="adresse@gmail.com"><button class="btn" id="btnFoyer">Partager</button></div>' +
        '<div id="resultatFoyer"></div>' +
        '<p class="aide" style="margin-top:14px">On t’a invité(e) sur une liste ? Colle ici le lien reçu par SMS :</p>' +
        '<div class="ligneEdit"><input type="text" id="lienInvitation" placeholder="Lien d’invitation"><button class="btn second" id="btnRejoindre">Rejoindre</button></div>');
    h += '<h2>Mon compte</h2>' +
      '<div class="compte">Connecté(e) avec <b>' + esc(D.email || 'ton compte Google') + '</b>' +
      (D.sheetUrl ? '<br><a href="' + esc(D.sheetUrl) + '" target="_blank" rel="noopener" style="font-weight:700">Ouvrir le Google Sheet de la bibliothèque</a>' : '') +
      '<div class="actions"><button class="btn second" id="btnSynchro">🔄 Actualiser</button><button class="btn danger" id="btnDeconnexion">Se déconnecter</button></div></div>';
    if (!estInstallee()) {
      h += '<h2>Mettre l’appli sur l’écran d’accueil</h2>' +
        (invitationInstall ? '<button class="btn large" id="btnInstallerReglages">📲 Installer l’appli</button>' :
          '<p class="aide"><b>iPhone</b> (Safari) : bouton Partager ⬆️ puis « Sur l’écran d’accueil ».<br>' +
          '<b>Android</b> (Chrome) : menu ⋮ puis « Installer l’application » ou « Ajouter à l’écran d’accueil ».</p>');
    }
    h += '<p class="aide" style="text-align:center;margin-top:26px">Mes recettes · version ' + esc(VERSION_APPLI) + ' · <a href="confidentialite.html">confidentialité</a></p>';
    $('vueReglages').innerHTML = h;
  }
  function sauverRayons() {
    appel('enregistrerRayons', D.rayons.map(function (r) { return { nom: r.nom, emoji: r.emoji, motsTexte: r.motsTexte }; })).catch(signalerErreur);
  }
  function sauverPlacard() {
    afficherReglages(); afficherCourses();
    appel('enregistrerPlacard', D.placard).catch(signalerErreur);
  }
  function copier(texte) {
    function secours() {
      var t = document.createElement('textarea'); t.value = texte; document.body.appendChild(t); t.select();
      try { document.execCommand('copy'); toast('Copié'); } catch (e) { toast('Sélectionne le lien et copie-le'); }
      t.remove();
    }
    try { navigator.clipboard.writeText(texte).then(function () { toast('Copié'); }, secours); } catch (e) { secours(); }
  }
  $('vueReglages').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    if (b.hasAttribute('data-theme')) { M.ecrire('theme', b.getAttribute('data-theme')); appliquerTheme(); afficherReglages(); return; }
    if (b.hasAttribute('data-retirera')) {
      D.anniversaires.splice(Number(b.getAttribute('data-retirera')), 1);
      appel('enregistrerReglage', 'anniversaires', D.anniversaires).catch(signalerErreur);
      afficherReglages(); majDecor(); return;
    }
    if (b.id === 'btnAnniv') {
      var prenom = $('annivPrenom').value.trim(), d = $('annivDate').value;
      if (!prenom) { $('annivPrenom').focus(); return; }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) { toast('Choisis la date d’anniversaire'); return; }
      D.anniversaires.push({ prenom: prenom.slice(0, 30), date: d.slice(5) });
      D.anniversaires.sort(function (x, y) { return x.date < y.date ? -1 : 1; });
      appel('enregistrerReglage', 'anniversaires', D.anniversaires).catch(signalerErreur);
      afficherReglages(); majDecor(); toast('🎂 Anniversaire ajouté'); return;
    }
    if (b.hasAttribute('data-rp')) {
      D.personnesDefaut = Math.max(1, Math.min(12, D.personnesDefaut + Number(b.getAttribute('data-rp'))));
      $('persReglage').textContent = D.personnesDefaut + ' pers.'; $('persDefaut').textContent = D.personnesDefaut;
      appel('enregistrerPersonnesDefaut', D.personnesDefaut).catch(function () {});
      return;
    }
    if (b.hasAttribute('data-monte') || b.hasAttribute('data-descend')) {
      var i = Number(b.getAttribute('data-monte') || b.getAttribute('data-descend')), j = b.hasAttribute('data-monte') ? i - 1 : i + 1;
      var x = D.rayons[i]; D.rayons[i] = D.rayons[j]; D.rayons[j] = x;
      afficherReglages(); afficherCourses(); sauverRayons(); return;
    }
    if (b.id === 'btnModele') {
      var m = $('choixModele').value;
      if (!confirm('Remplacer tes rayons par le modèle « ' + m + ' » ?')) return;
      D.rayons = Donnees.rayonsDuModele(m);
      afficherReglages(); afficherCourses(); sauverRayons(); toast('Rayons mis à jour');
      return;
    }
    if (b.id === 'btnSynchro') { toast('Actualisation…'); synchroniser(false).then(function () { toast('✅ À jour'); }); return; }
    if (b.id === 'btnDeconnexion') {
      if (Donnees.attente() && !confirm('Des modifications ne sont pas encore envoyées (pas de réseau). Te déconnecter quand même ? Elles seront perdues.')) return;
      if (!confirm('Te déconnecter de ton compte Google sur ce téléphone ? Tes recettes restent dans ton Google Drive.')) return;
      Donnees.Auth.seDeconnecter();
      D = { recettes: [], planning: [], rayons: [], placard: [], historique: [], personnesDefaut: 2, courses: coursesVides(), anniversaires: [] };
      toutAfficher(); ouvrirConnexion();
      return;
    }
    if (b.id === 'btnInstallerReglages') { lancerInstallation(); return; }
    if (b.id === 'btnRejoindre') {
      var lienInv = $('lienInvitation').value.trim(); if (!lienInv) { $('lienInvitation').focus(); return; }
      rejoindre(lienInv, b);
      return;
    }
    if (b.hasAttribute('data-retirerp')) { D.placard.splice(Number(b.getAttribute('data-retirerp')), 1); sauverPlacard(); return; }
    if (b.id === 'btnPlacard') {
      var v = norm($('nouveauPlacard').value); if (!v) return;
      if (D.placard.indexOf(v) < 0) D.placard.push(v);
      sauverPlacard(); return;
    }
    if (b.hasAttribute('data-copier')) { copier(b.getAttribute('data-copier')); return; }
    if (b.id === 'btnFoyer') {
      var email = $('emailFoyer').value.trim(); if (!email) { $('emailFoyer').focus(); return; }
      b.disabled = true; b.textContent = '…';
      appel('partagerFoyer', email).then(function (r) {
        var msg = 'Voici notre liste de recettes et de courses en commun : ' + r.lien +
          '\n1. Ouvre le lien et installe l’appli sur ton écran d’accueil (si ce n’est pas déjà fait).' +
          '\n2. Dans l’appli, connecte-toi avec ton compte Google ' + email + ' (si Google affiche « Google n’a pas validé cette application » : « Paramètres avancés », « Accéder à Mes recettes », coche « Tout sélectionner », « Continuer »).' +
          '\n3. Choisis « J’ai reçu une invitation » et colle ce message.';
        $('resultatFoyer').innerHTML = '<div class="personne" style="margin-top:10px">' +
          (r.partage ? '✅ La liste est partagée avec <b>' + esc(email) + '</b>.' :
            '⚠️ Je n’ai pas pu donner l’accès automatiquement (ça arrive avec une bibliothèque créée avant l’appli). ' +
            'Si cette personne utilisait déjà ta liste, envoie-lui simplement l’invitation. Sinon, ouvre <a href="' + esc(r.sheet) + '" target="_blank" rel="noopener">ton fichier « Mes recettes »</a>, bouton <b>Partager</b>, et ajoute ' + esc(email) + ' en Éditeur.') +
          '<div class="actions" style="margin-top:10px"><a class="btn" style="text-decoration:none;text-align:center" href="' + esc('sms:?&body=' + encodeURIComponent(msg)) + '">Envoyer l’invitation par SMS</a>' +
          '<button class="btn second" data-copier="' + esc(msg) + '">Copier l’invitation</button></div></div>';
      }).catch(signalerErreur)
        .then(function () { b.disabled = false; b.textContent = 'Partager'; });
      return;
    }
    if (b.id === 'btnQuitterFoyer') {
      if (!confirm('Ne plus utiliser la bibliothèque partagée ? (elle reste intacte pour l’autre personne)')) return;
      appel('quitterFoyer').then(function (d) { recevoir(d); toast('Tu es revenu(e) à ta propre bibliothèque'); if (!D.configure) ouvrirAccueil(); })
        .catch(function (er) { if (er.code !== 'aucune') signalerErreur(er); });
    }
  });
  /* ------------------------------------------------ Premier lancement : 4 petites questions */
  var assistant = { etape: 0, prenom: '', personnes: 2, modele: '', placard: [] };
  var PLACARD_PROPOSE = ['sel', 'poivre', 'huile', 'huile d\'olive', 'beurre', 'sucre', 'farine', 'vinaigre', 'moutarde', 'ail', 'oignon', 'lait', 'oeufs'];
  function ouvrirAccueil() {
    assistant = { etape: 0, prenom: D.prenom || '', personnes: D.personnesDefaut || 2, modele: (D.modeles || [])[0] || '', placard: D.placard.slice() };
    afficherAccueil();
    $('accueil').classList.remove('masque');
  }
  function afficherAccueil() {
    var a = assistant, h = '<div class="etapesAccueil">Étape ' + (a.etape + 1) + ' sur 4</div>';
    if (a.etape === 0) {
      h += '<h1>Bienvenue 👋</h1>' +
        '<p>Cette appli garde tes recettes, prépare ta semaine de repas et fait ta liste de courses, rangée dans l’ordre des rayons de ton magasin.</p>' +
        '<p>Tes recettes sont enregistrées dans ton propre Google Drive (fichier « Mes recettes »).</p>' +
        '<label class="infos" for="accPrenom" style="font-weight:700">Ton prénom</label>' +
        '<div class="ligneEdit" style="margin-top:6px"><input type="text" id="accPrenom" value="' + esc(a.prenom) + '" placeholder="Prénom"></div>';
    } else if (a.etape === 1) {
      h += '<h1>Tu cuisines pour combien de personnes ?</h1>' +
        '<div class="reglageLigne"><span>D’habitude</span><div class="personnes"><button data-ap="-1">−</button><span>' + a.personnes + ' pers.</span><button data-ap="1">+</button></div></div>' +
        '<p class="infos">Tu pourras toujours changer pour un repas précis.</p>';
    } else if (a.etape === 2) {
      h += '<h1>Ton magasin</h1><p>La liste de courses suivra l’ordre de ses rayons.</p>' +
        (D.modeles || []).map(function (m) {
          var detail = /leclerc/i.test(m) ? 'Le Leclerc d’Ussel, rayon par rayon' : 'Un ordre simple qui marche dans la plupart des supermarchés';
          return '<button class="choixModele' + (a.modele === m ? ' actif' : '') + '" data-am="' + esc(m) + '">' + esc(m) + '<small>' + detail + '</small></button>';
        }).join('') +
        '<p class="infos">Tu pourras ranger les rayons comme tu veux dans Réglages.</p>';
    } else {
      h += '<h1>Qu’as-tu toujours à la maison ?</h1><p>Ces produits ne seront pas ajoutés aux courses.</p>' +
        PLACARD_PROPOSE.map(function (p) {
          var oui = a.placard.indexOf(norm(p)) >= 0;
          return '<label class="coche" style="background:var(--carte);border-radius:12px;margin-bottom:6px;border:none"><input type="checkbox" data-apl="' + esc(norm(p)) + '"' + (oui ? ' checked' : '') + '><span class="n">' + esc(p.charAt(0).toUpperCase() + p.slice(1)) + '</span></label>';
        }).join('');
    }
    h += '<div class="actions" style="margin-top:22px">' +
      (a.etape ? '<button class="btn second" id="accPrec">← Retour</button>' : '') +
      '<button class="btn" id="accSuiv">' + (a.etape < 3 ? 'Suivant →' : 'C’est parti !') + '</button></div>';
    $('accueilContenu').innerHTML = h;
  }
  $('accueilContenu').addEventListener('click', function (e) {
    var a = assistant, b = e.target.closest('button');
    if (!b) return;
    if (b.hasAttribute('data-ap')) { a.personnes = Math.max(1, Math.min(12, a.personnes + Number(b.getAttribute('data-ap')))); afficherAccueil(); return; }
    if (b.hasAttribute('data-am')) { a.modele = b.getAttribute('data-am'); afficherAccueil(); return; }
    if (b.id === 'accPrec') { a.etape--; afficherAccueil(); return; }
    if (b.id === 'accSuiv') {
      if (a.etape === 0 && $('accPrenom')) a.prenom = $('accPrenom').value.trim();
      if (a.etape < 3) { a.etape++; afficherAccueil(); return; }
      b.disabled = true; b.textContent = 'Un instant…';
      appel('terminerConfiguration', { prenom: a.prenom, personnes: a.personnes, modele: a.modele, placard: a.placard }).then(function (d) {
        recevoir(d); $('accueil').classList.add('masque'); toast('✅ C’est prêt ! Ajoute ta première recette.', 4000);
      }).catch(function (er) { toast('⚠️ ' + (er.message || er), 5000); b.disabled = false; b.textContent = 'C’est parti !'; });
    }
  });
  $('accueilContenu').addEventListener('change', function (e) {
    var t = e.target; if (!t.hasAttribute('data-apl')) return;
    var v = t.getAttribute('data-apl'), i = assistant.placard.indexOf(v);
    if (t.checked && i < 0) assistant.placard.push(v);
    if (!t.checked && i >= 0) assistant.placard.splice(i, 1);
  });

  /* ------------------------------------------------ Mode cuisine
     Glisser vers la gauche / la droite pour changer d'étape.
     Minuteurs réglables, qui continuent même en quittant le mode cuisine,
     avec alarme sonore et visuelle en plein écran. */
  var cuisine = { id: null, pers: 2, etape: 0 }, verrouEcran = null;
  function ouvrirCuisine(id, pers, etape) {
    var r = recette(id); if (!r) return;
    cuisine = { id: id, pers: pers || quantiteDefaut(r), etape: Math.min(etape || 0, Math.max(0, r.etapes.length - 1)) };
    $('ingCuisine').classList.add('masque');
    $('cuisine').classList.remove('masque'); $('cuisine').scrollTop = 0;
    garderEcranAllume();
    afficherEtape(0);
    majMinuteurs();
  }
  function afficherEtape(sens) {
    var r = recette(cuisine.id); if (!r) return;
    var n = r.etapes.length, i = cuisine.etape;
    $('cuisineNum').textContent = 'Étape ' + (i + 1) + ' / ' + Math.max(1, n);
    $('noteCuisine').textContent = r.note ? '📝 ' + r.note : '';
    $('noteCuisine').classList.toggle('masque', !r.note || i > 0);
    var t = $('cuisineTexte');
    t.textContent = r.etapes[i] || 'Pas d’étapes pour cette recette.';
    t.classList.remove('glisseG', 'glisseD');
    if (sens) { void t.offsetWidth; t.classList.add(sens > 0 ? 'glisseG' : 'glisseD'); }
    $('cuisinePoints').innerHTML = n > 1 ? r.etapes.map(function (_, k) { return '<span class="' + (k === i ? 'on' : '') + '"></span>'; }).join('') +
      (i === 0 ? '<div class="astuce">Glisse vers la gauche pour l’étape suivante</div>' : '') : '';
    $('cuisinePrec').disabled = i === 0;
    $('cuisineSuiv').textContent = i >= n - 1 ? '✓ Terminé' : 'Suivante →';
    $('ingCuisine').innerHTML = r.ingredients.map(function (x) {
      var q = texteIngredient(x, cuisine.pers / (r.portions || 2));
      return '<div><span>' + esc(q.nom) + '</span><span>' + esc(q.q) + '</span></div>';
    }).join('');
    afficherMinuteursEtape();
  }
  function etapeSuivante() {
    var r = recette(cuisine.id);
    if (cuisine.etape < r.etapes.length - 1) { cuisine.etape++; afficherEtape(1); $('cuisine').scrollTop = 0; return true; }
    return false;
  }
  function etapePrecedente() {
    if (cuisine.etape > 0) { cuisine.etape--; afficherEtape(-1); $('cuisine').scrollTop = 0; return true; }
    return false;
  }
  $('cuisinePrec').addEventListener('click', etapePrecedente);
  $('cuisineSuiv').addEventListener('click', function () {
    if (etapeSuivante()) return;
    var r = recette(cuisine.id);
    fermerCuisine();
    if (!estCuisinee(r.id, aujourdhui())) marquerCuisinee(r.id, aujourdhui(), cuisine.pers);
    toast('Bon appétit ! 😋', 3000);
    Fetes.confettis(45);
    demanderNote(r.id, true);
  });
  /* Glisser du doigt sur l'écran de cuisine */
  var toucher = null;
  $('cuisine').addEventListener('touchstart', function (e) {
    toucher = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now() } : null;
  }, { passive: true });
  $('cuisine').addEventListener('touchend', function (e) {
    if (!toucher || !e.changedTouches.length) return;
    var dx = e.changedTouches[0].clientX - toucher.x, dy = e.changedTouches[0].clientY - toucher.y, duree = Date.now() - toucher.t;
    toucher = null;
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5 || duree > 900) return;
    if (dx < 0) { if (!etapeSuivante()) toast('C’est la dernière étape : touche « ✓ Terminé »'); }
    else etapePrecedente();
  }, { passive: true });
  function fermerCuisine() {
    $('cuisine').classList.add('masque');
    if (!Object.keys(minuteurs).length) libererEcran();
    majMinuteurs();
  }
  $('cuisineFermer').addEventListener('click', fermerCuisine);
  $('cuisineIng').addEventListener('click', function () { $('ingCuisine').classList.toggle('masque'); });

  /* ---------- Minuteurs ---------- */
  var minuteurs = {}, tic = null, audio = null, alarme = null, sonnerieBoucle = null;
  function restant(t) { return t.pause != null ? t.pause : Math.ceil((t.fin - Date.now()) / 1000); }
  function formatMinuteur(s) {
    s = Math.max(0, s);
    var h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
    return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0');
  }
  /* Durées citées dans l'étape : « 10 min », « 10-12 minutes », « 1 h 15 » */
  function dureesEtape(texte) {
    var vus = {}, l = [];
    String(texte || '').replace(/(\d+)\s*h\s*(\d+)?|(\d+)\s*(?:[-–à]\s*(\d+)\s*)?min/gi, function (_, h, hm, a, b) {
      var m = h ? Number(h) * 60 + Number(hm || 0) : Number(b || a);
      if (m && m <= 600 && !vus[m]) { vus[m] = 1; l.push(m); }
    });
    return l;
  }
  function afficherMinuteursEtape() {
    var r = recette(cuisine.id); if (!r) return;
    var i = cuisine.etape, h = '';
    Object.keys(minuteurs).forEach(function (c) {
      var t = minuteurs[c], s = restant(t);
      h += '<button data-min-cle="' + esc(c) + '" class="' + (t.sonne ? 'fini' : t.pause != null ? 'pause' : 'tourne') + '">' +
        (t.sonne ? '🔔 C’est prêt !' : (t.pause != null ? '⏸ ' : '⏱ ') + formatMinuteur(s)) + '<small>' + esc(t.nom) + '</small></button>';
    });
    dureesEtape(r.etapes[i]).forEach(function (m) {
      if (minuteurs[cuisine.id + '|' + i + '|' + m]) return;
      h += '<button data-min-nouveau="' + m + '">⏱ ' + m + ' min</button>';
    });
    h += '<button class="ajoutMin" data-min-nouveau="0">＋ Minuteur</button>';
    remplir($('cuisineMinuteurs'), h);
  }
  /* On ne réécrit que si ça change (sinon les animations redémarrent toutes les demi-secondes) */
  function remplir(el, h) { if (el.dataset.h !== h) { el.innerHTML = h; el.dataset.h = h; } }
  $('cuisineMinuteurs').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    if (b.hasAttribute('data-min-cle')) { var c = b.getAttribute('data-min-cle'); if (minuteurs[c] && minuteurs[c].sonne) ouvrirAlarme(c); else reglerMinuteur(c); return; }
    var m = Number(b.getAttribute('data-min-nouveau'));
    reglerMinuteur(null, m || 5, m ? cuisine.id + '|' + cuisine.etape + '|' + m : 'libre|' + Date.now());
  });
  /* Feuille de réglage : durée à lancer, ou minuteur en cours (± minutes, pause, arrêt) */
  var reglage = null;
  function reglerMinuteur(cle, minutesProposees, nouvelleCle) {
    var t = cle ? minuteurs[cle] : null;
    reglage = t ? { cle: cle } : { cle: null, nouvelleCle: nouvelleCle, secondes: minutesProposees * 60 };
    var nomEtape = cuisine.id && recette(cuisine.id) ? 'Étape ' + (cuisine.etape + 1) : 'Minuteur';
    if (!t) reglage.nom = nomEtape;
    ouvrirChoix('<h3>⏱ ' + esc(t ? t.nom : nomEtape) + '</h3>' +
      '<div class="grandChrono" id="chrono">' + formatMinuteur(t ? restant(t) : reglage.secondes) + '</div>' +
      '<div class="reglerMin"><button data-ajuste="-300">−5</button><button data-ajuste="-60">−1</button><button data-ajuste="60">+1</button><button data-ajuste="300">+5</button></div>' +
      '<p class="infos" style="text-align:center;margin:6px 0 0">minutes</p>' +
      (t ? '<div class="actions"><button class="btn second" id="minPause">' + (t.pause != null ? '▶ Reprendre' : '⏸ Pause') + '</button><button class="btn danger" id="minStop">Arrêter</button></div>' :
        '<div class="presets">' + [1, 3, 5, 10, 15, 20, 30, 45, 60].map(function (m) { return '<button data-preset="' + m + '">' + m + ' min</button>'; }).join('') + '</div>' +
        '<button class="btn large accent" id="minLancer">▶ Lancer le minuteur</button>'));
    $('feuilleChoix').onclick = function (e) {
      var b = e.target.closest('button'); if (!b) return;
      var tm = reglage.cle ? minuteurs[reglage.cle] : null;
      if (b.hasAttribute('data-ajuste')) {
        var d = Number(b.getAttribute('data-ajuste'));
        if (tm) {
          if (tm.pause != null) tm.pause = Math.max(10, tm.pause + d);
          else tm.fin = Math.max(Date.now() + 10000, tm.fin + d * 1000);
          tm.sonne = false;
        } else reglage.secondes = Math.max(60, Math.min(600 * 60, reglage.secondes + d));
        majMinuteurs(); return;
      }
      if (b.hasAttribute('data-preset')) { reglage.secondes = Number(b.getAttribute('data-preset')) * 60; majMinuteurs(); return; }
      if (b.id === 'minLancer') { lancerMinuteur(reglage.nouvelleCle, reglage.nom, reglage.secondes); fermerChoix(); return; }
      if (b.id === 'minPause' && tm) {
        if (tm.pause != null) { tm.fin = Date.now() + tm.pause * 1000; tm.pause = null; b.textContent = '⏸ Pause'; }
        else { tm.pause = restant(tm); b.textContent = '▶ Reprendre'; }
        majMinuteurs(); return;
      }
      if (b.id === 'minStop') { arreterMinuteur(reglage.cle); fermerChoix(); }
    };
  }
  function lancerMinuteur(cle, nom, secondes) {
    debloquerSon();
    minuteurs[cle] = { nom: nom, fin: Date.now() + secondes * 1000, pause: null, sonne: false, recette: cuisine.id, etape: cuisine.etape };
    garderEcranAllume();
    toast('⏱ Minuteur lancé : ' + formatMinuteur(secondes));
    majMinuteurs();
  }
  function arreterMinuteur(cle) {
    delete minuteurs[cle];
    if (alarme === cle) fermerAlarme();
    if (!Object.keys(minuteurs).length && $('cuisine').classList.contains('masque')) libererEcran();
    majMinuteurs();
  }
  /* Toutes les demi-secondes : affichage + déclenchement des alarmes */
  function majMinuteurs() {
    var cles = Object.keys(minuteurs);
    cles.forEach(function (c) {
      var t = minuteurs[c];
      if (!t.sonne && t.pause == null && restant(t) <= 0) { t.sonne = true; if (!alarme) ouvrirAlarme(c); }
    });
    if (cles.length && !tic) tic = setInterval(majMinuteurs, 500);
    if (!cles.length && tic) { clearInterval(tic); tic = null; }
    if (!$('cuisine').classList.contains('masque')) afficherMinuteursEtape();
    if ($('chrono') && reglage) $('chrono').textContent = formatMinuteur(reglage.cle ? (minuteurs[reglage.cle] ? restant(minuteurs[reglage.cle]) : 0) : reglage.secondes);
    var barre = $('barreMinuteurs'), visible = cles.length && $('cuisine').classList.contains('masque');
    barre.classList.toggle('masque', !visible);
    if (visible) {
      remplir(barre, cles.map(function (c) {
        var t = minuteurs[c];
        return '<button data-barre="' + esc(c) + '" class="' + (t.sonne ? 'fini' : '') + '">' + (t.sonne ? '🔔 C’est prêt !' : (t.pause != null ? '⏸ ' : '⏱ ') + formatMinuteur(restant(t))) +
          ' · ' + esc(t.nom) + '</button>';
      }).join(''));
    }
  }
  $('barreMinuteurs').addEventListener('click', function (e) {
    var b = e.target.closest('[data-barre]'); if (!b) return;
    var t = minuteurs[b.getAttribute('data-barre')]; if (!t) return;
    if (t.sonne) { ouvrirAlarme(b.getAttribute('data-barre')); return; }
    if (t.recette && recette(t.recette)) ouvrirCuisine(t.recette, cuisine.id === t.recette ? cuisine.pers : quantiteDefaut(recette(t.recette)), t.etape);
    else reglerMinuteur(b.getAttribute('data-barre'));
  });

  /* ---------- Alarme : plein écran qui clignote + sonnerie répétée + vibrations ---------- */
  function debloquerSon() {
    try {
      if (navigator.audioSession) navigator.audioSession.type = 'playback';   /* iPhone : sonne même en mode silencieux */
      if (!audio) { var A = window.AudioContext || window.webkitAudioContext; audio = new A(); }
      if (audio.state === 'suspended') audio.resume();
      var o = audio.createOscillator(), g = audio.createGain();
      g.gain.value = 0.0001; o.connect(g); g.connect(audio.destination); o.start(); o.stop(audio.currentTime + 0.05);
    } catch (e) {}
  }
  function bip() {
    try {
      if (!audio) debloquerSon();
      if (audio.state === 'suspended') audio.resume();
      for (var k = 0; k < 4; k++) {
        var o = audio.createOscillator(), g = audio.createGain(), t0 = audio.currentTime + k * 0.32;
        o.type = 'square'; o.frequency.value = k % 2 ? 784 : 1046;
        g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.35, t0 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.26);
        o.connect(g); g.connect(audio.destination); o.start(t0); o.stop(t0 + 0.28);
      }
    } catch (e) {}
    vibrer([300, 150, 300]);
  }
  function ouvrirAlarme(cle) {
    var t = minuteurs[cle]; if (!t) return;
    alarme = cle;
    var r = t.recette ? recette(t.recette) : null;
    $('alarme').innerHTML = '<div class="ico">⏰</div><b>C’est prêt !</b>' +
      '<div style="font-size:1.1rem;opacity:.9">' + esc(t.nom) + (r ? ' · ' + esc(r.nom) : '') + '</div>' +
      '<button class="btn" id="alarmeOk">OK, j’arrête</button><button class="btn second" id="alarmePlus">+ 1 minute</button>';
    $('alarme').classList.remove('masque');
    clearInterval(sonnerieBoucle);
    bip();
    var debut = Date.now();
    sonnerieBoucle = setInterval(function () { if (Date.now() - debut > 180000) clearInterval(sonnerieBoucle); else bip(); }, 2200);
  }
  function fermerAlarme() {
    clearInterval(sonnerieBoucle); sonnerieBoucle = null;
    $('alarme').classList.add('masque');
    alarme = null;
    var autre = Object.keys(minuteurs).filter(function (c) { return minuteurs[c].sonne; })[0];
    if (autre) setTimeout(function () { ouvrirAlarme(autre); }, 400);
  }
  $('alarme').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b || !alarme) return;
    var c = alarme;
    if (b.id === 'alarmePlus' && minuteurs[c]) { minuteurs[c].sonne = false; minuteurs[c].fin = Date.now() + 60000; fermerAlarme(); majMinuteurs(); return; }
    if (b.id === 'alarmeOk') { delete minuteurs[c]; fermerAlarme(); if (!Object.keys(minuteurs).length && $('cuisine').classList.contains('masque')) libererEcran(); majMinuteurs(); }
  });

  function garderEcranAllume() {
    try { if (navigator.wakeLock && !verrouEcran) navigator.wakeLock.request('screen').then(function (v) { verrouEcran = v; v.addEventListener('release', function () { verrouEcran = null; }); }).catch(function () {}); } catch (e) {}
  }
  function libererEcran() { try { if (verrouEcran) verrouEcran.release(); } catch (e) {} verrouEcran = null; }
  /* De retour dans l'appli : l'écran reste allumé, et un minuteur fini pendant l'absence sonne tout de suite */
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) return;
    if (!$('cuisine').classList.contains('masque') || Object.keys(minuteurs).length) garderEcranAllume();
    majMinuteurs();
  });

  /* ------------------------------------------------ Installation sur l'écran d'accueil */

  var invitationInstall = null;   /* Android / Chrome : fenêtre d'installation proposée par le navigateur */
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault(); invitationInstall = e;
    if (!$('installer').classList.contains('masque')) afficherInstallation();
    if (D.rayons && D.rayons.length) afficherReglages();
  });
  window.addEventListener('appinstalled', function () {
    invitationInstall = null;
    toast('✅ Appli installée : ouvre-la depuis ton écran d’accueil', 6000);
    if (!$('installer').classList.contains('masque')) afficherInstallation();
  });
  function estInstallee() { return window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; }
  function plateforme() {
    var ua = navigator.userAgent;
    if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'ios';
    if (/Android/.test(ua)) return 'android';
    return 'autre';
  }
  function lancerInstallation() {
    if (!invitationInstall) return;
    invitationInstall.prompt();
    invitationInstall.userChoice.then(function () { invitationInstall = null; afficherInstallation(); }).catch(function () {});
  }
  function logo() { return Fetes.logoSvg(evDuJour, 'grosLogo'); }
  function masquerEcrans() { ['installer', 'connexion', 'depart'].forEach(function (x) { $(x).classList.add('masque'); }); }
  function ouvrirInstallation() { masquerEcrans(); afficherInstallation(); $('installer').classList.remove('masque'); }
  function afficherInstallation() {
    var p = plateforme(), inv = M.lire('invitation', ''), h = logo() + '<h1>Mes recettes</h1>' +
      '<p>Tes recettes, ta semaine de repas et ta liste de courses rangée dans l’ordre des rayons de ton magasin.</p>';
    if (p === 'ios') {
      h += '<p><b>Installe-la sur ton écran d’accueil :</b></p><div class="etapesInstall">' +
        '<div><b class="n">1</b><span>Touche le bouton <b>Partager</b> ⬆️ de Safari (en bas de l’écran ; sur les iPhone récents, il est dans le menu <b>···</b>).</span></div>' +
        '<div><b class="n">2</b><span>Fais défiler et touche <b>« Sur l’écran d’accueil »</b>, puis <b>« Ajouter »</b>.</span></div>' +
        '<div><b class="n">3</b><span>Ferme Safari et ouvre <b>Recettes</b> depuis ton écran d’accueil.</span></div></div>';
    } else if (invitationInstall) {
      h += '<button class="btn large" id="btnInstaller">📲 Installer l’appli</button>' +
        '<p class="infos">Ensuite, ouvre <b>Recettes</b> depuis ton écran d’accueil.</p>';
    } else {
      h += '<p><b>Installe-la sur ton écran d’accueil :</b></p><div class="etapesInstall">' +
        '<div><b class="n">1</b><span>Touche le menu <b>⋮</b> de Chrome (en haut à droite).</span></div>' +
        '<div><b class="n">2</b><span>Touche <b>« Installer l’application »</b> (ou « Ajouter à l’écran d’accueil »), puis <b>« Installer »</b>.</span></div>' +
        '<div><b class="n">3</b><span>Ouvre <b>Recettes</b> depuis ton écran d’accueil.</span></div></div>';
    }
    if (inv) {
      h += '<div class="encadre">📩 <b>Tu as reçu une invitation.</b> Une fois l’appli ouverte, choisis « J’ai reçu une invitation » et colle le lien. ' +
        'Touche ce bouton pour le copier maintenant :<div class="actions" style="margin:10px 0 0"><button class="btn second" id="btnCopierInvitation">📋 Copier l’invitation</button></div></div>';
    }
    h += '<button class="lien" id="btnNavigateur">Continuer sans installer</button>';
    $('installerContenu').innerHTML = h;
  }
  $('installerContenu').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    if (b.id === 'btnInstaller') lancerInstallation();
    if (b.id === 'btnCopierInvitation') copier(M.lire('invitation', ''));
    if (b.id === 'btnNavigateur') { M.ecrire('installPasse', true); suite(); }
  });

  /* ------------------------------------------------ Connexion Google */
  function ouvrirConnexion(message) {
    masquerEcrans();
    var h = logo() + '<h1>Bienvenue 👋</h1>' +
      '<p>Connecte-toi avec ton compte Google : tes recettes seront enregistrées dans ton propre Google Drive, personne d’autre ne les voit.</p>' +
      (message ? '<div class="encadre">⚠️ ' + esc(message) + '</div>' : '') +
      (Donnees.pret ? '<button class="btn large" id="btnGoogle">Se connecter avec Google</button>' :
        '<div class="encadre">⚙️ L’appli n’est pas encore configurée : il manque l’ID client Google et l’adresse du lecteur de recettes dans <b>config.js</b>.</div>') +
      '<div class="encadre"><b>Google va peut-être afficher « Google n’a pas validé cette application ».</b> C’est normal pour une appli familiale. Touche :<br>' +
      '1. « Paramètres avancés »<br>2. « Accéder à Mes recettes (non sécurisé) »<br>3. coche <b>« Tout sélectionner »</b>, puis « Continuer ».</div>' +
      (plateforme() === 'ios' && estInstallee() ? '<p class="infos">Sur iPhone, il faut retaper ton mot de passe Google une seule fois : l’appli ne partage pas la connexion de Safari.</p>' : '');
    $('connexionContenu').innerHTML = h;
    $('connexion').classList.remove('masque');
  }
  $('connexionContenu').addEventListener('click', function (e) {
    var b = e.target.closest('#btnGoogle'); if (!b) return;
    b.disabled = true; b.textContent = 'Ouverture de Google…';
    Donnees.Auth.seConnecter().catch(function (er) { b.disabled = false; b.textContent = 'Se connecter avec Google'; toast('⚠️ ' + (er.message || er), 5000); });
  });

  /* ------------------------------------------------ Première fois : nouvelle bibliothèque ou liste partagée */
  function ouvrirDepart() {
    masquerEcrans();
    var inv = M.lire('invitation', ''), peutColler = !!(navigator.clipboard && navigator.clipboard.readText);
    $('departContenu').innerHTML = logo() + '<h1>Ta bibliothèque de recettes</h1>' +
      '<button class="btn large" id="btnCreer">✨ Commencer ma bibliothèque</button>' +
      '<p class="infos" style="margin-top:28px">Tu as reçu une invitation pour une liste en commun, ou tu as déjà un fichier « Mes recettes » ? Colle le lien ici :</p>' +
      '<div class="ligneEdit"><input type="text" id="lienDepart" placeholder="Lien d’invitation ou du Google Sheet" value="' + esc(inv) + '"></div>' +
      '<div class="actions">' + (peutColler ? '<button class="btn second" id="btnColler">📋 Coller</button>' : '') +
      '<button class="btn" id="btnRejoindreDepart">J’ai reçu une invitation</button></div>';
    $('depart').classList.remove('masque');
  }
  $('departContenu').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    if (b.id === 'btnColler') {
      navigator.clipboard.readText().then(function (t) { $('lienDepart').value = String(t || '').trim(); }).catch(function () { toast('Appuie longuement dans la case, puis « Coller »', 4000); });
      return;
    }
    if (b.id === 'btnRejoindreDepart') {
      var l = $('lienDepart').value.trim(); if (!l) { $('lienDepart').focus(); toast('Colle d’abord le lien reçu'); return; }
      rejoindre(l, b); return;
    }
    if (b.id === 'btnCreer') {
      b.disabled = true; b.textContent = 'Création dans ton Google Drive…';
      appel('creerBibliotheque').then(function (d) {
        masquerEcrans(); recevoir(d); derniereSynchro = Date.now();
        if (!D.configure) ouvrirAccueil(); else toast('✅ Bibliothèque retrouvée', 4000);
      }).catch(function (er) { toast('⚠️ ' + (er.message || er), 6000); b.disabled = false; b.textContent = '✨ Commencer ma bibliothèque'; });
    }
  });
  function rejoindre(lien, b) {
    var texteAvant = b.textContent;
    b.disabled = true; b.textContent = '…';
    appel('rejoindreFoyer', lien).then(function (d) {
      M.ecrire('invitation', null);
      masquerEcrans(); recevoir(d); derniereSynchro = Date.now();
      changerVue('Recettes');
      toast('✅ Vous partagez maintenant la même liste', 4000);
      if (!D.configure) ouvrirAccueil();
    }).catch(function (er) { toast('⚠️ ' + (er.message || er), 7000); })
      .then(function () { b.disabled = false; b.textContent = texteAvant; });
  }

  /* ------------------------------------------------ Démarrage
     ?code=…   retour de la connexion Google
     ?foyer=ID invitation à une liste en commun
     ?url=…    recette partagée vers l'appli (Android : bouton Partager → Recettes) */
  function demarrer() {
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(function () {});
    var q = new URLSearchParams(location.search);
    var retourGoogle = q.get('code') || q.get('error');
    if (q.get('foyer')) M.ecrire('invitation', window.CONFIG.ADRESSE + '?foyer=' + q.get('foyer'));
    var partage = [q.get('url'), q.get('text'), q.get('title')].filter(function (x) { return x && /https?:\x2f\x2f/i.test(x); })[0];
    if (partage) M.ecrire('aImporter', partage);
    if (location.search) history.replaceState(null, '', location.pathname);
    (retourGoogle ? Donnees.Auth.retourGoogle(q) : Promise.resolve()).then(suite, function (e) {
      ouvrirConnexion(e.code === 'cases' ?
        'Il faut autoriser l’accès aux feuilles de calcul : recommence et coche « Tout sélectionner » sur l’écran de Google.' : (e.message || String(e)));
    });
  }
  function suite() {
    masquerEcrans();
    if (!estInstallee() && !Donnees.Auth.connecte() && !M.lire('installPasse', false) && plateforme() !== 'autre') { ouvrirInstallation(); return; }
    if (!Donnees.Auth.connecte()) { ouvrirConnexion(); return; }
    if (!Donnees.aBibliotheque()) { ouvrirDepart(); return; }
    charger().then(function () {
      var inv = M.lire('invitation', '');
      if (inv) {
        M.ecrire('invitation', null);
        if (Donnees.idDepuisLien(inv) !== D.sheetId && confirm('Tu as ouvert une invitation à une liste en commun. L’utiliser maintenant ?')) {
          rejoindre(inv, document.createElement('button'));
          return;
        }
      }
      var aImporter = M.lire('aImporter', '');
      if (aImporter && D.configure) { M.ecrire('aImporter', null); importer(aImporter); }
    });
  }
  demarrer();
})();
