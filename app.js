(function () {
  'use strict';
  var D = { recettes: [], planning: [], rayons: [], placard: [], personnesDefaut: 2, liste: 'Courses' };
  var vue = 'Recettes';
  var ficheId = null, fichePers = 2;
  var exclusRepas = {};        /* repas décochés dans l'écran Courses */
  var cochesCourses = {};      /* choix « j'ai déjà / à acheter » faits à la main */
  var prisMagasin = {};        /* articles déjà mis dans le caddie */
  /* Ces choix sont gardés sur le téléphone : on les retrouve en rouvrant l'appli au magasin */
  function memoire(cle, valeur) {
    try {
      if (valeur === undefined) return JSON.parse(localStorage.getItem('recettes.' + cle) || '{}');
      localStorage.setItem('recettes.' + cle, JSON.stringify(valeur));
    } catch (e) { return {}; }
  }
  function sauverMemoire() { memoire('exclus', exclusRepas); memoire('coches', cochesCourses); memoire('pris', prisMagasin); }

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
  var minuterieToast = null;
  function toast(t, duree) {
    $('toast').textContent = t; $('toast').classList.remove('masque');
    clearTimeout(minuterieToast);
    minuterieToast = setTimeout(function () { $('toast').classList.add('masque'); }, duree || 2800);
  }
  function recette(id) { return D.recettes.filter(function (r) { return r.id === id; })[0]; }
  function vignette(r, cls) {
    return r && r.image ? '<img src="' + esc(r.image) + '" alt="" loading="lazy"' + (cls ? ' class="' + cls + '"' : '') + '>' : '<div class="sansImg">🍲</div>';
  }

  /* ------------------------------------------------ Textes, nombres, unités */
  function norm(t) {
    return String(t || '').toLowerCase().replace(/œ/g, 'oe').replace(/æ/g, 'ae')
      .normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’`]/g, '\'').replace(/\s+/g, ' ').trim();
  }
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
  /* « pièce(s) » → « pièce » ou « pièces » selon la quantité */
  function uniteAff(u, q) {
    if (!u) return '';
    var m = u.match(/^(.*)\(s\)$/);
    if (m) return m[1] + (q > 1 ? 's' : '');
    return u;
  }
  function texteIngredient(ing, facteur) {
    if (ing.qte == null) return { nom: ing.nom, q: ing.unite || '' };
    var q = ing.qte * facteur, u = norm(ing.unite);
    if (u === 'g' || u === 'ml') q = Math.round(q);
    var unite = /^pieces?\(s\)$|^piece\(s\)$/.test(u) ? '' : uniteAff(ing.unite, q);
    return { nom: ing.nom, q: (fmtQ(q) + ' ' + unite).trim() };
  }

  /* ------------------------------------------------ Dates */
  var JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
  var MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  function isoDe(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function dateDe(iso) { var p = iso.split('-'); return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2])); }
  function aujourdhui() { return isoDe(new Date()); }
  function joursAVenir(n) { var r = [], d = new Date(); for (var i = 0; i < n; i++) { r.push(isoDe(d)); d.setDate(d.getDate() + 1); } return r; }
  function nomJour(iso, court) {
    var d = dateDe(iso), j = JOURS[d.getDay()];
    if (court) j = j.slice(0, 3) + '.';
    return j.charAt(0).toUpperCase() + j.slice(1) + ' ' + d.getDate() + ' ' + MOIS[d.getMonth()];
  }

  /* ------------------------------------------------ Chargement */
  function recevoir(d) {
    D = d;
    D.recettes.sort(function (a, b) { return (b.ajouteeLe || 0) - (a.ajouteeLe || 0); });
    D.historique = D.historique || [];
    $('persDefaut').textContent = D.personnesDefaut;
    Donnees.ecrireCache(D);
    toutAfficher();
    if (ficheId && !$('fiche').classList.contains('masque')) afficherFiche();
  }
  /* Ouverture : d'abord ce qui est gardé sur le téléphone (instantané, marche sans réseau),
     puis mise à jour depuis le Google Sheet une fois les modifications en attente envoyées. */
  var derniereSynchro = 0;
  function charger() {
    exclusRepas = memoire('exclus'); cochesCourses = memoire('coches'); prisMagasin = memoire('pris');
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
  $('listeRecettes').addEventListener('click', function (e) { if (e.target.closest('#btnReessayer')) synchroniser(true); });
  /* En revenant dans l'appli (après quelques minutes), on récupère les changements faits par le foyer */
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden && Donnees.Auth.connecte() && Donnees.aBibliotheque() && Date.now() - derniereSynchro > 120000 &&
        $('cuisine').classList.contains('masque') && $('magasin').classList.contains('masque')) synchroniser(false);
  });
  Donnees.surEtat(function (etat) {
    var t = etat.attente ? (etat.horsLigne ? '📴 Hors ligne · ' + etat.attente + ' en attente' : '⏳ Envoi…') : '';
    $('etatSync').textContent = t;
    $('etatSync').classList.toggle('masque', !t);
    if (etat.erreur) toast('⚠️ ' + (etat.erreur.message || etat.erreur), 5000);
  });
  function toutAfficher() { afficherRecettes(); afficherSemaine(); afficherCourses(); afficherReglages(); }

  function changerVue(v) {
    vue = v;
    ['Recettes', 'Semaine', 'Courses', 'Reglages'].forEach(function (x) { $('vue' + x).classList.toggle('masque', x !== v); });
    Array.prototype.forEach.call(document.querySelectorAll('nav button'), function (b) { b.classList.toggle('actif', b.getAttribute('data-vue') === v); });
    $('titreVue').textContent = v === 'Recettes' ? 'Mes recettes' : v === 'Semaine' ? 'Ma semaine' : v === 'Courses' ? 'Liste de courses' : 'Réglages';
    if (v === 'Courses') afficherCourses();
    window.scrollTo(0, 0);
  }
  Array.prototype.forEach.call(document.querySelectorAll('nav button'), function (b) {
    b.addEventListener('click', function () { changerVue(b.getAttribute('data-vue')); });
  });

  /* ------------------------------------------------ Recettes */
  function afficherRecettes() {
    var q = norm($('recherche').value);
    var liste = D.recettes.filter(function (r) {
      if (!q) return true;
      if (norm(r.nom).indexOf(q) >= 0) return true;
      return (r.ingredients || []).some(function (i) { return norm(i.nom).indexOf(q) >= 0; });
    });
    if (!D.recettes.length) {
      $('listeRecettes').innerHTML = '<div class="vide">Aucune recette pour l’instant.<br>Colle ci-dessus le lien d’une recette : HelloFresh, Marmiton, Cuisine AZ, 750g…</div>';
      return;
    }
    if (!liste.length) { $('listeRecettes').innerHTML = '<div class="vide">Aucune recette ne correspond.</div>'; return; }
    $('listeRecettes').innerHTML = '<div class="grille">' + liste.map(function (r) {
      return '<button class="carte" data-id="' + esc(r.id) + '">' + vignette(r) +
        '<div class="t">' + esc(r.nom) + '</div><div class="m">' + esc([r.temps, r.ingredients.length + ' ingrédients'].filter(Boolean).join(' · ')) +
        (r.note ? ' <span class="pastille">· 📝</span>' : '') + '</div></button>';
    }).join('') + '</div>';
  }
  $('listeRecettes').addEventListener('click', function (e) {
    var c = e.target.closest('[data-id]'); if (c) ouvrirFiche(c.getAttribute('data-id'));
  });
  $('recherche').addEventListener('input', afficherRecettes);

  function importer(url) {
    url = String(url || '').trim();
    if (!url) { $('lien').focus(); return; }
    $('btnAjouter').disabled = true; $('btnAjouter').textContent = '…';
    toast('Récupération de la recette…', 15000);
    appel('importerRecette', url).then(function (res) {
      $('lien').value = '';
      if (!recette(res.recette.id)) D.recettes.unshift(res.recette);
      Donnees.ecrireCache(D);
      toast(res.deja ? 'Cette recette est déjà dans ta bibliothèque.' : '✅ Recette ajoutée');
      afficherRecettes();
      ouvrirFiche(res.recette.id);
    }).catch(function (e) { toast('⚠️ ' + (e.message || e), 5000); })
      .then(function () { $('btnAjouter').disabled = false; $('btnAjouter').textContent = 'Ajouter'; });
  }
  $('btnAjouter').addEventListener('click', function () { importer($('lien').value); });
  $('lien').addEventListener('keydown', function (e) { if (e.key === 'Enter') importer($('lien').value); });
  /* Coller un lien (ou un message de partage qui en contient un) lance l'ajout tout seul */
  $('lien').addEventListener('paste', function (e) {
    var t = (e.clipboardData || window.clipboardData).getData('text');
    if (/https?:\x2f\x2f\S+/i.test(t)) { e.preventDefault(); $('lien').value = t.replace(/\s+/g, ' ').trim(); importer(t); }
  });

  /* ------------------------------------------------ Fiche recette */
  function ouvrirFiche(id) {
    var r = recette(id); if (!r) return;
    ficheId = id; fichePers = D.personnesDefaut || r.portions;
    afficherFiche();
    $('fiche').classList.remove('masque'); $('fiche').scrollTop = 0;
  }
  function afficherFiche() {
    var r = recette(ficheId); if (!r) return;
    var f = fichePers / (r.portions || 2);
    var prevus = D.planning.filter(function (p) { return p.id === r.id && p.date >= aujourdhui(); });
    $('ficheTitreBarre').textContent = r.nom;
    $('ficheContenu').innerHTML =
      (r.image ? '<img class="photo" src="' + esc(r.image) + '" alt="">' : '') +
      '<div class="contenu">' +
      '<h1>' + esc(r.nom) + '</h1>' +
      '<div class="infos">' + esc([r.temps ? '⏱ ' + r.temps : '', 'Recette prévue pour ' + r.portions].filter(Boolean).join(' · ')) + '</div>' +
      (prevus.length ? '<div class="infos" style="color:var(--vert);font-weight:700;margin-top:6px">📅 Prévue ' + prevus.map(function (p) { return nomJour(p.date, true); }).join(', ') + '</div>' : '') +
      (function () {
        var h = (D.historique || []).filter(function (x) { return x.id === r.id; }).sort(function (a, b) { return a.date < b.date ? 1 : -1; });
        return h.length ? '<div class="infos" style="margin-top:4px">🕘 Faite ' + h.length + ' fois · dernière fois ' + nomJour(h[0].date, true).toLowerCase() + '</div>' : '';
      })() +
      (r.note ?
        '<div class="note"><b>📝 Pour la prochaine fois</b>' + esc(r.note) + '<br><button id="fNote">Modifier la note</button></div>' :
        '<div class="note" style="background:#fffdf5"><button id="fNote" style="padding:0">📝 Ajouter une note pour la prochaine fois</button></div>') +
      '<div class="actions">' +
        '<button class="btn" id="fCuisiner">🍳 Cuisiner</button>' +
        '<button class="btn second" id="fPlanifier">📅 Planifier</button>' +
        '<button class="btn second" id="fFaite">' + (estCuisinee(r.id, aujourdhui()) ? '✓ Cuisinée aujourd’hui' : '✓ On l’a faite aujourd’hui') + '</button>' +
      '</div>' +
      '<h2 style="display:flex;justify-content:space-between;align-items:center">Ingrédients ' +
        '<span class="personnes"><button data-fp="-1">−</button><span>' + fichePers + ' pers.</span><button data-fp="1">+</button></span></h2>' +
      '<ul class="ingredients">' + r.ingredients.map(function (i) {
        var t = texteIngredient(i, f);
        return '<li><span>' + esc(t.nom) + '</span><span class="q">' + esc(t.q) + '</span></li>';
      }).join('') + '</ul>' +
      '<h2>Préparation</h2>' +
      '<ol class="etapes">' + r.etapes.map(function (e) { return '<li>' + esc(e) + '</li>'; }).join('') + '</ol>' +
      '<div class="actions">' +
        (r.url ? '<button class="btn second" id="fSource">Voir la recette en ligne</button>' : '') +
        '<button class="btn danger" id="fSupprimer">🗑 Supprimer</button>' +
      '</div></div>';
  }
  $('ficheContenu').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    var r = recette(ficheId);
    if (b.hasAttribute('data-fp')) { fichePers = Math.max(1, Math.min(12, fichePers + Number(b.getAttribute('data-fp')))); afficherFiche(); return; }
    if (b.id === 'fCuisiner') ouvrirCuisine(r.id, fichePers);
    if (b.id === 'fPlanifier') choisirJour(r.id, fichePers);
    if (b.id === 'fNote') { demanderNote(r.id, false); return; }
    if (b.id === 'fFaite') { basculerCuisinee(r.id, aujourdhui(), fichePers); afficherFiche(); }
    if (b.id === 'fSource') window.open(r.url, '_blank');
    if (b.id === 'fSupprimer') {
      if (!confirm('Supprimer « ' + r.nom + ' » de ta bibliothèque ?')) return;
      appel('supprimerRecette', r.id).then(function () {
        D.recettes = D.recettes.filter(function (x) { return x.id !== r.id; });
        D.planning = D.planning.filter(function (p) { return p.id !== r.id; });
        $('fiche').classList.add('masque'); toutAfficher(); toast('Recette supprimée');
      }).catch(function (er) { toast('⚠️ ' + (er.message || er), 5000); });
    }
  });
  $('ficheRetour').addEventListener('click', function () { $('fiche').classList.add('masque'); });

  /* ------------------------------------------------ Choix dans une feuille du bas */
  function ouvrirChoix(html) { $('feuilleChoix').innerHTML = html; $('fondChoix').classList.remove('masque'); }
  function fermerChoix() { $('fondChoix').classList.add('masque'); }
  $('fondChoix').addEventListener('click', function (e) { if (e.target === $('fondChoix')) fermerChoix(); });

  function choisirJour(id, pers) {
    ouvrirChoix('<h3>Quel jour ?</h3>' + joursAVenir(14).map(function (j) {
      var deja = D.planning.filter(function (p) { return p.date === j; }).length;
      return '<button class="choix" data-jour="' + j + '"><span>' + nomJour(j) + (j === aujourdhui() ? ' (aujourd’hui)' : '') + '</span>' +
        (deja ? '<small style="margin-left:auto;color:var(--doux)">' + deja + ' repas</small>' : '') + '</button>';
    }).join(''));
    $('feuilleChoix').onclick = function (e) {
      var b = e.target.closest('[data-jour]'); if (!b) return;
      ajouterAuPlanning(b.getAttribute('data-jour'), id, pers);
      fermerChoix(); afficherFiche();
      toast('📅 Prévu ' + nomJour(b.getAttribute('data-jour'), true));
    };
  }
  function choisirRecette(jour) {
    if (!D.recettes.length) { toast('Ajoute d’abord une recette dans l’onglet Recettes.'); return; }
    ouvrirChoix('<h3>' + nomJour(jour) + '</h3>' + D.recettes.map(function (r) {
      return '<button class="choix" data-rid="' + esc(r.id) + '">' + vignette(r) + '<span>' + esc(r.nom) + '</span></button>';
    }).join(''));
    $('feuilleChoix').onclick = function (e) {
      var b = e.target.closest('[data-rid]'); if (!b) return;
      ajouterAuPlanning(jour, b.getAttribute('data-rid'), D.personnesDefaut);
      fermerChoix();
    };
  }

  /* ------------------------------------------------ Note pour la prochaine fois */
  function demanderNote(id, apresCuisine) {
    var r = recette(id); if (!r) return;
    ouvrirChoix('<h3>📝 ' + (apresCuisine ? 'Une remarque pour la prochaine fois ?' : 'Note pour la prochaine fois') + '</h3>' +
      '<p class="infos" style="margin-top:-6px">' + esc(r.nom) + ' — par exemple « moins de piment », « 5 min de cuisson en plus », « doubler la sauce ».</p>' +
      '<textarea class="zoneNote" id="texteNote" placeholder="Ta remarque…">' + esc(r.note || '') + '</textarea>' +
      '<div class="actions"><button class="btn second" id="noteAnnuler">' + (apresCuisine ? 'Pas de remarque' : 'Annuler') + '</button>' +
      '<button class="btn" id="noteOk">Enregistrer</button></div>');
    $('feuilleChoix').onclick = function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.id === 'noteAnnuler') { fermerChoix(); return; }
      if (b.id !== 'noteOk') return;
      var texte = $('texteNote').value.trim();
      r.note = texte; fermerChoix(); afficherFiche(); afficherRecettes();
      appel('enregistrerNote', r.id, texte).then(function () { toast(texte ? '📝 Note enregistrée' : 'Note effacée'); })
        .catch(function (er) { toast('⚠️ ' + (er.message || er), 5000); });
    };
    setTimeout(function () { if ($('texteNote')) $('texteNote').focus(); }, 150);
  }

  /* ------------------------------------------------ Planning */
  function sauverPlanning() {
    var limite = isoDe(new Date(Date.now() - 30 * 86400000));   /* on oublie ce qui a plus d'un mois */
    D.planning = D.planning.filter(function (p) { return p.date >= limite && recette(p.id); });
    appel('enregistrerPlanning', D.planning).catch(function (e) { toast('⚠️ Planning non enregistré : ' + (e.message || e), 5000); });
  }
  function ajouterAuPlanning(jour, id, pers) {
    D.planning.push({ date: jour, id: id, personnes: pers || D.personnesDefaut });
    sauverPlanning(); afficherSemaine(); afficherCourses();
  }
  function afficherSemaine() {
    var html = joursAVenir(14).map(function (j) {
      var repas = D.planning.map(function (p, i) { return { p: p, i: i }; }).filter(function (x) { return x.p.date === j; });
      return '<div class="jour"><div class="tete"><span>' + nomJour(j) + (j === aujourdhui() ? '<span class="aujourdhui">AUJOURD’HUI</span>' : '') + '</span>' +
        '<button class="plus" data-ajout="' + j + '">+ Ajouter</button></div>' +
        (repas.length ? repas.map(function (x) {
          var r = recette(x.p.id); if (!r) return '';
          return '<div class="prevu' + (estCuisinee(r.id, j) ? ' cuit' : '') + '">' + '<span data-ouvrir="' + esc(r.id) + '">' + vignette(r) + '</span>' +
            '<div class="n" data-ouvrir="' + esc(r.id) + '">' + esc(r.nom) + '<small>' + esc(r.temps || '') + '</small>' +
              (j === aujourdhui() ? '<button class="fait' + (estCuisinee(r.id, j) ? ' ok' : '') + '" style="margin-top:6px" data-faite="' + x.i + '">' + (estCuisinee(r.id, j) ? '✓ Faite' : 'On l’a faite ?') + '</button>' : '') + '</div>' +
            '<div class="personnes"><button data-pp="' + x.i + '" data-d="-1">−</button><span style="min-width:42px">' + x.p.personnes + ' p.</span><button data-pp="' + x.i + '" data-d="1">+</button></div>' +
            '<button class="x" data-retirer="' + x.i + '" title="Retirer">✕</button></div>';
        }).join('') : '<div class="jourVide">Rien de prévu</div>') + '</div>';
    }).join('');
    $('listeJours').innerHTML = html;
  }
  $('listeJours').addEventListener('click', function (e) {
    var t = e.target.closest('[data-ajout],[data-pp],[data-retirer],[data-ouvrir],[data-faite]'); if (!t) return;
    if (t.hasAttribute('data-faite')) {
      var pf = D.planning[Number(t.getAttribute('data-faite'))];
      basculerCuisinee(pf.id, pf.date, pf.personnes); return;
    }
    if (t.hasAttribute('data-ajout')) { choisirRecette(t.getAttribute('data-ajout')); return; }
    if (t.hasAttribute('data-ouvrir')) { ouvrirFiche(t.getAttribute('data-ouvrir')); return; }
    if (t.hasAttribute('data-pp')) {
      var p = D.planning[Number(t.getAttribute('data-pp'))];
      p.personnes = Math.max(1, Math.min(12, p.personnes + Number(t.getAttribute('data-d'))));
    }
    if (t.hasAttribute('data-retirer')) D.planning.splice(Number(t.getAttribute('data-retirer')), 1);
    sauverPlanning(); afficherSemaine(); afficherCourses();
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
  function demainDe(iso) { var d = dateDe(iso); d.setDate(d.getDate() + 1); return isoDe(d); }
  function marquerCuisinee(id, date, pers) {
    var r = recette(id); if (!r) return;
    D.historique = D.historique || [];
    D.historique.push({ date: date, id: id, nom: r.nom, personnes: pers || D.personnesDefaut });
    appel('noterCuisine', date, id, r.nom, pers || D.personnesDefaut).catch(function (e) { toast('⚠️ ' + (e.message || e), 5000); });

    var ailleurs = D.planning.filter(function (p) { return p.id === id && p.date > date; })[0];
    var dejaCeJour = D.planning.some(function (p) { return p.id === id && p.date === date; });
    var autresCeJour = D.planning.filter(function (p) { return p.date === date && p.id !== id && !estCuisinee(p.id, date); });
    var change = false;
    if (!dejaCeJour && ailleurs && autresCeJour.length) {
      var y = autresCeJour[0], ry = recette(y.id);
      if (confirm('« ' + r.nom + ' » était prévue ' + nomJour(ailleurs.date, true).toLowerCase() + '\nOn échange ? « ' + (ry ? ry.nom : '') + ' » passe à ce jour-là.')) {
        y.date = ailleurs.date; ailleurs.date = date; change = true;
        toast('🔁 « ' + (ry ? ry.nom : '') + ' » est maintenant prévue ' + nomJour(y.date, true).toLowerCase(), 4000);
      }
    } else if (!dejaCeJour && ailleurs) {
      var ancienJour = ailleurs.date;
      ailleurs.date = date; change = true;
      toast('« ' + r.nom + ' » n’est plus prévue ' + nomJour(ancienJour, true).toLowerCase() + ' : elle est faite', 3500);
    } else if (!dejaCeJour && autresCeJour.length) {
      var z = autresCeJour[0], rz = recette(z.id);
      if (confirm('« ' + (rz ? rz.nom : '') + ' » était prévue aujourd’hui. La reporter à demain ?')) { z.date = demainDe(date); change = true; }
      D.planning.push({ date: date, id: id, personnes: pers || D.personnesDefaut }); change = true;
    } else if (!dejaCeJour) {
      D.planning.push({ date: date, id: id, personnes: pers || D.personnesDefaut }); change = true;
    }
    if (change) sauverPlanning();
    afficherSemaine(); afficherCourses();
    if (!$('histo').classList.contains('masque')) afficherHisto();
  }
  function basculerCuisinee(id, date, pers) {
    if (estCuisinee(id, date)) {
      D.historique = D.historique.filter(function (h) { return !(h.id === id && h.date === date); });
      appel('retirerCuisine', date, id).catch(function () {});
      afficherSemaine(); afficherCourses(); if (!$('histo').classList.contains('masque')) afficherHisto();
      return;
    }
    marquerCuisinee(id, date, pers);
  }
  function afficherHisto() {
    var jours = [], d = new Date();
    for (var i = 0; i < 60; i++) { jours.push(isoDe(d)); d.setDate(d.getDate() - 1); }
    var html = jours.map(function (j) {
      var faits = (D.historique || []).filter(function (h) { return h.date === j; });
      var prevusNonFaits = D.planning.filter(function (p) { return p.date === j && !estCuisinee(p.id, j); });
      if (!faits.length && !prevusNonFaits.length) return '';
      return '<div class="jour"><div class="tete"><span>' + nomJour(j) + (j === aujourdhui() ? '<span class="aujourdhui">AUJOURD’HUI</span>' : '') + '</span></div>' +
        faits.map(function (h) {
          var r = recette(h.id);
          return '<div class="prevu cuit"><span data-hopen="' + esc(h.id) + '">' + vignette(r) + '</span>' +
            '<div class="n" data-hopen="' + esc(h.id) + '">' + esc(r ? r.nom : h.nom) + '<small>✓ Faite · ' + h.personnes + ' pers.</small></div>' +
            (r ? '<button class="fait ok" data-refaire="' + esc(h.id) + '">Refaire</button>' : '') + '</div>';
        }).join('') +
        prevusNonFaits.map(function (p) {
          var r = recette(p.id); if (!r) return '';
          return '<div class="prevu oublie"><span data-hopen="' + esc(p.id) + '">' + vignette(r) + '</span>' +
            '<div class="n" data-hopen="' + esc(p.id) + '">' + esc(r.nom) + '<small>Prévue, pas marquée comme faite</small></div>' +
            '<button class="fait" data-hfaite="' + esc(p.id) + '" data-hjour="' + j + '" data-hpers="' + p.personnes + '">Faite ?</button></div>';
        }).join('') + '</div>';
    }).join('');
    $('histoContenu').innerHTML = html || '<div class="vide">Rien pour l’instant.<br>Touche « Faite ? » dans ta semaine, ou termine une recette en mode Cuisiner.</div>';
  }
  $('btnHisto').addEventListener('click', function () { afficherHisto(); $('histo').classList.remove('masque'); $('histo').scrollTop = 0; });
  $('histoFermer').addEventListener('click', function () { $('histo').classList.add('masque'); });
  $('histoContenu').addEventListener('click', function (e) {
    var t = e.target.closest('[data-hopen],[data-refaire],[data-hfaite]'); if (!t) return;
    if (t.hasAttribute('data-refaire')) { var rr = recette(t.getAttribute('data-refaire')); choisirJour(rr.id, D.personnesDefaut); return; }
    if (t.hasAttribute('data-hfaite')) { basculerCuisinee(t.getAttribute('data-hfaite'), t.getAttribute('data-hjour'), Number(t.getAttribute('data-hpers'))); return; }
    ouvrirFiche(t.getAttribute('data-hopen'));
  });

  /* ------------------------------------------------ Courses */
  function cleRepas(p) { return p.date + '|' + p.id + '|' + p.personnes; }
  function repasAVenir() {
    var a = aujourdhui();
    return D.planning.filter(function (p) { return p.date >= a && recette(p.id) && !estCuisinee(p.id, p.date); })
      .sort(function (x, y) { return x.date < y.date ? -1 : x.date > y.date ? 1 : 0; });
  }
  function uniteBase(u) {
    var n = norm(u);
    var t = { g: ['g', 1], kg: ['g', 1000], mg: ['g', 0.001], ml: ['ml', 1], cl: ['ml', 10], dl: ['ml', 100], l: ['ml', 1000] };
    if (t[n]) return { cle: t[n][0], mult: t[n][1], aff: t[n][0] };
    if (/^selon/.test(n)) return { cle: 'gout', mult: 1, aff: '' };
    return { cle: n, mult: 1, aff: u };
  }
  function echappeRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  function rayonDe(nomNorm) {
    var meilleur = null, long = 0;
    D.rayons.forEach(function (r, i) {
      r.mots.forEach(function (m) {
        if (m.length > long && new RegExp('(^|[^a-z])' + echappeRe(m)).test(nomNorm)) { meilleur = i; long = m.length; }
      });
    });
    return meilleur;
  }
  function articles() {
    var carte = {}, ordre = [];
    repasAVenir().forEach(function (p) {
      if (exclusRepas[cleRepas(p)]) return;
      var r = recette(p.id), f = p.personnes / (r.portions || 2);
      r.ingredients.forEach(function (ing) {
        var n = norm(ing.nom), u = uniteBase(ing.unite), cle = n + '|' + u.cle;
        var a = carte[cle];
        if (!a) {
          a = carte[cle] = { cle: cle, nom: ing.nom, unite: u, qte: 0, aQte: false, recettes: [], rayon: rayonDe(n), placard: D.placard.indexOf(n) >= 0 };
          ordre.push(cle);
        }
        if (ing.qte != null) { a.qte += ing.qte * f * u.mult; a.aQte = true; }
        if (a.recettes.indexOf(r.nom) < 0) a.recettes.push(r.nom);
      });
    });
    return ordre.map(function (c) { return carte[c]; });
  }
  /* Quantité à acheter : on arrondit vers le haut ce qui s'achète à l'unité */
  function qteCourses(a) {
    if (!a.aQte) return '';
    var q = a.qte, c = a.unite.cle;
    if (c === 'g') return q >= 1000 ? fmtQ(Math.ceil(q / 100) / 10) + ' kg' : Math.ceil(q / 5) * 5 + ' g';
    if (c === 'ml') return q >= 1000 ? fmtQ(Math.ceil(q / 100) / 10) + ' l' : Math.ceil(q / 5) * 5 + ' ml';
    if (c === 'cc' || c === 'cs') return fmtQ(q) + ' ' + c;
    var n = Math.max(1, Math.ceil(q - 0.01));
    var aff = /^piece/.test(c) || !c ? '' : uniteAff(a.unite.aff, n);
    return (n + ' ' + aff).trim();
  }
  function aAcheter(a) { return cochesCourses[a.cle] !== undefined ? cochesCourses[a.cle] : !a.placard; }

  function afficherCourses() {
    var repas = repasAVenir();
    if (!repas.length) {
      $('choixRepas').innerHTML = '';
      $('listeCourses').innerHTML = '<div class="vide">Aucun repas prévu.<br>Planifie des recettes dans l’onglet <b>Semaine</b>, la liste se fera toute seule.</div>';
      return;
    }
    $('choixRepas').innerHTML = '<div class="bloc"><div class="tete">🍽️ Repas pris en compte</div>' + repas.map(function (p) {
      var k = cleRepas(p), r = recette(p.id);
      return '<label class="coche"><input type="checkbox" data-repas="' + esc(k) + '"' + (exclusRepas[k] ? '' : ' checked') + '>' +
        '<span class="n">' + esc(r.nom) + '<small>' + nomJour(p.date, true) + ' · ' + p.personnes + ' pers.</small></span></label>';
    }).join('') + '</div>';

    var liste = articles();
    var groupes = D.rayons.map(function (r) { return { titre: r.emoji + ' ' + r.nom, items: [] }; });
    var divers = { titre: '🛒 Divers', items: [] }, placard = { titre: '🏠 Déjà à la maison ? (placard)', items: [], placard: true };
    liste.forEach(function (a) {
      if (a.placard) placard.items.push(a);
      else if (a.rayon == null) divers.items.push(a);
      else groupes[a.rayon].items.push(a);
    });
    groupes.push(divers); groupes.push(placard);
    var nb = liste.filter(aAcheter).length;
    $('listeCourses').innerHTML = groupes.filter(function (g) { return g.items.length; }).map(function (g) {
      return '<div class="bloc"><div class="tete' + (g.placard ? ' placard' : '') + '">' + esc(g.titre) + '</div>' + g.items.map(function (a) {
        var oui = aAcheter(a);
        return '<label class="coche' + (oui ? '' : ' non') + '"><input type="checkbox" data-art="' + esc(a.cle) + '"' + (oui ? ' checked' : '') + '>' +
          '<span class="n">' + esc(a.nom) + '<small>' + esc(a.recettes.join(' · ')) + '</small></span><span class="q">' + esc(qteCourses(a)) + '</span></label>';
      }).join('') + '</div>';
    }).join('') +
      '<p class="infos" style="text-align:center;margin:4px 0 12px">Décoche ce que tu as déjà à la maison</p>' +
      '<button class="btn large" id="btnMagasin"' + (nb ? '' : ' disabled') + '>🛒 Au magasin : cocher ' + nb + ' article' + (nb > 1 ? 's' : '') + '</button>' +
      '<button class="btn large second" id="btnPartagerListe" style="margin-top:10px"' + (nb ? '' : ' disabled') + '>✉️ Envoyer la liste par SMS</button>';
  }
  /* La liste en texte, rayon par rayon (pour un SMS à quelqu'un qui fait les courses) */
  function texteListe() {
    var liste = articles().filter(aAcheter), lignes = [];
    function bloc(titre, items) {
      if (!items.length) return;
      lignes.push(titre);
      items.forEach(function (a) { var q = qteCourses(a); lignes.push('- ' + a.nom + (q ? ' : ' + q : '')); });
      lignes.push('');
    }
    D.rayons.forEach(function (r, i) { bloc(r.emoji + ' ' + r.nom, liste.filter(function (a) { return !a.placard && a.rayon === i; })); });
    bloc('🛒 Divers', liste.filter(function (a) { return !a.placard && a.rayon == null; }));
    bloc('🏠 Basiques', liste.filter(function (a) { return a.placard; }));
    return 'Liste de courses\n\n' + lignes.join('\n').trim();
  }
  $('vueCourses').addEventListener('change', function (e) {
    var t = e.target;
    if (t.hasAttribute('data-repas')) { if (t.checked) delete exclusRepas[t.getAttribute('data-repas')]; else exclusRepas[t.getAttribute('data-repas')] = true; sauverMemoire(); afficherCourses(); }
    if (t.hasAttribute('data-art')) { cochesCourses[t.getAttribute('data-art')] = t.checked; sauverMemoire(); afficherCourses(); }
  });
  $('vueCourses').addEventListener('click', function (e) {
    if (e.target.closest('#btnMagasin')) { ouvrirMagasin(); return; }
    if (e.target.closest('#btnPartagerListe')) {
      location.href = 'sms:?&body=' + encodeURIComponent(texteListe());
    }
  });

  /* ------------------------------------------------ Au magasin : grande liste à cocher, dans l'ordre des rayons */
  function ouvrirMagasin() {
    afficherMagasin();
    $('magasin').classList.remove('masque'); $('magasin').scrollTop = 0;
    garderEcranAllume();
  }
  function afficherMagasin() {
    var liste = articles().filter(aAcheter);
    var groupes = D.rayons.map(function (r) { return { titre: r.emoji + ' ' + r.nom, items: [] }; });
    var divers = { titre: '🛒 Divers', items: [] }, placard = { titre: '🏠 Basiques', items: [] };
    liste.forEach(function (a) {
      if (a.placard) placard.items.push(a);
      else if (a.rayon == null) divers.items.push(a);
      else groupes[a.rayon].items.push(a);
    });
    groupes.push(divers); groupes.push(placard);
    var faits = liste.filter(function (a) { return prisMagasin[a.cle]; }).length;
    $('magasinTitre').textContent = 'Au magasin · ' + faits + ' / ' + liste.length;
    $('magasinContenu').innerHTML =
      '<div class="progres"><div style="width:' + (liste.length ? Math.round(faits * 100 / liste.length) : 0) + '%"></div></div>' +
      groupes.filter(function (g) { return g.items.length; }).map(function (g) {
        var tri = g.items.slice().sort(function (x, y) { return (prisMagasin[x.cle] ? 1 : 0) - (prisMagasin[y.cle] ? 1 : 0); });
        var tousFaits = tri.every(function (a) { return prisMagasin[a.cle]; });
        return '<div class="bloc"' + (tousFaits ? ' style="opacity:.55"' : '') + '><div class="tete">' + esc(g.titre) + (tousFaits ? ' ✓' : '') + '</div>' + tri.map(function (a) {
          var fait = !!prisMagasin[a.cle];
          return '<button class="pris' + (fait ? ' fait' : '') + '" data-pris="' + esc(a.cle) + '"><span class="case">' + (fait ? '✓' : '') + '</span>' +
            '<span class="n">' + esc(a.nom) + '<small>' + esc(a.recettes.join(' · ')) + '</small></span><span class="q">' + esc(qteCourses(a)) + '</span></button>';
        }).join('') + '</div>';
      }).join('') +
      (faits && faits === liste.length ? '<div class="vide">🎉 Tout est dans le caddie !</div>' : '') +
      '<button class="btn large second" id="magasinRemise" style="margin-top:6px">Recommencer une nouvelle liste</button>';
  }
  $('magasinContenu').addEventListener('click', function (e) {
    var b = e.target.closest('[data-pris]');
    if (b) {
      var c = b.getAttribute('data-pris');
      if (prisMagasin[c]) delete prisMagasin[c]; else prisMagasin[c] = true;
      try { if (navigator.vibrate) navigator.vibrate(20); } catch (er) {}
      sauverMemoire(); afficherMagasin(); return;
    }
    if (e.target.closest('#magasinRemise')) {
      if (!confirm('Tout décocher pour repartir d’une liste neuve ?')) return;
      prisMagasin = {}; cochesCourses = {}; exclusRepas = {}; sauverMemoire(); afficherMagasin(); afficherCourses();
    }
  });
  $('magasinFermer').addEventListener('click', function () { $('magasin').classList.add('masque'); libererEcran(); afficherCourses(); });

  /* ------------------------------------------------ Réglages */
  function afficherReglages() {
    var h = '<h2>Pour combien de personnes ?</h2>' +
      '<div class="reglageLigne"><span>Par défaut</span><div class="personnes"><button data-rp="-1">−</button><span id="persReglage">' + D.personnesDefaut + ' pers.</span><button data-rp="1">+</button></div></div>' +
      '<h2>Ordre des rayons de mon magasin</h2>' +
      '<p class="aide">La liste de courses suit cet ordre. Monte ou descends un rayon avec les flèches.</p>' +
      '<div class="bloc">' + D.rayons.map(function (r, i) {
        return '<div class="ligneRayon"><span class="num">' + (i + 1) + '</span><span class="n">' + esc(r.emoji + ' ' + r.nom) + '</span>' +
          '<button class="fleche" data-monte="' + i + '"' + (i ? '' : ' disabled') + '>↑</button>' +
          '<button class="fleche" data-descend="' + i + '"' + (i < D.rayons.length - 1 ? '' : ' disabled') + '>↓</button></div>';
      }).join('') + '</div>' +
      '<p class="aide">Ou repartir d’un modèle (remplace l’ordre et les rayons ci-dessus) :</p>' +
      '<div class="ligneEdit"><select id="choixModele">' + (D.modeles || []).map(function (m) { return '<option>' + esc(m) + '</option>'; }).join('') + '</select>' +
      '<button class="btn second" id="btnModele">Appliquer</button></div>' +
      '<h2>Toujours à la maison</h2>' +
      '<p class="aide">Ces produits ne sont pas ajoutés aux courses (tu peux quand même les cocher si besoin).</p>' +
      '<div>' + D.placard.map(function (p, i) { return '<span class="puce">' + esc(p) + '<button data-retirerp="' + i + '">✕</button></span>'; }).join('') + '</div>' +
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
        '<p class="aide">Pour avoir les mêmes recettes, la même semaine et la même liste de courses à deux : indique l’adresse Gmail de l’autre personne, puis envoie-lui l’invitation.</p>' +
        '<div class="ligneEdit"><input type="email" id="emailFoyer" placeholder="adresse@gmail.com"><button class="btn" id="btnFoyer">Partager</button></div>' +
        '<div id="resultatFoyer"></div>' +
        '<p class="aide" style="margin-top:14px">On t’a invité(e) sur une liste ? Colle ici le lien reçu par SMS :</p>' +
        '<div class="ligneEdit"><input type="text" id="lienInvitation" placeholder="Lien d’invitation"><button class="btn second" id="btnRejoindre">Rejoindre</button></div>');
    h += '<h2>Mon compte</h2>' +
      '<div class="compte">Connecté(e) avec <b>' + esc(D.email || 'ton compte Google') + '</b>' +
      (D.sheetUrl ? '<br><a href="' + esc(D.sheetUrl) + '" target="_blank" rel="noopener" style="color:var(--vert);font-weight:700">Ouvrir le Google Sheet de la bibliothèque</a>' : '') +
      '<div class="actions"><button class="btn second" id="btnSynchro">🔄 Actualiser</button><button class="btn danger" id="btnDeconnexion">Se déconnecter</button></div></div>';
    if (!estInstallee()) {
      h += '<h2>Mettre l’appli sur l’écran d’accueil</h2>' +
        (invitationInstall ? '<button class="btn large" id="btnInstallerReglages">📲 Installer l’appli</button>' :
          '<p class="aide"><b>iPhone</b> (Safari) : bouton Partager ⬆️ puis « Sur l’écran d’accueil ».<br>' +
          '<b>Android</b> (Chrome) : menu ⋮ puis « Installer l’application » ou « Ajouter à l’écran d’accueil ».</p>');
    }
    h += '<p class="aide" style="text-align:center;margin-top:26px">Mes recettes · version ' + esc(window.CONFIG.VERSION) + '</p>';
    $('vueReglages').innerHTML = h;
  }
  function sauverRayons() {
    appel('enregistrerRayons', D.rayons.map(function (r) { return { nom: r.nom, emoji: r.emoji, motsTexte: r.motsTexte }; }))
      .catch(function (e) { toast('⚠️ ' + (e.message || e), 5000); });
  }
  function sauverPlacard() {
    afficherReglages(); afficherCourses();
    appel('enregistrerPlacard', D.placard).catch(function (e) { toast('⚠️ ' + (e.message || e), 5000); });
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
      D = { recettes: [], planning: [], rayons: [], placard: [], historique: [], personnesDefaut: 2 };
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
            'Si cette personne utilisait déjà ta liste, envoie-lui simplement l’invitation. Sinon, ouvre <a href="' + esc(r.sheet) + '" target="_blank" rel="noopener">ton fichier « Mes recettes »</a> et partage-le avec ' + esc(email) + ' (Éditeur).') +
          '<div class="actions" style="margin-top:10px"><a class="btn" style="text-decoration:none;text-align:center" href="' + esc('sms:?&body=' + encodeURIComponent(msg)) + '">Envoyer l’invitation par SMS</a>' +
          '<button class="btn second" data-copier="' + esc(msg) + '">Copier l’invitation</button></div></div>';
      }).catch(function (er) { toast('⚠️ ' + (er.message || er), 6000); })
        .then(function () { b.disabled = false; b.textContent = 'Partager'; });
      return;
    }
    if (b.id === 'btnQuitterFoyer') {
      if (!confirm('Ne plus utiliser la bibliothèque partagée ? (elle reste intacte pour l’autre personne)')) return;
      appel('quitterFoyer').then(function (d) { recevoir(d); toast('Tu es revenu(e) à ta propre bibliothèque'); if (!D.configure) ouvrirAccueil(); })
        .catch(function (er) { if (er.code !== 'aucune') toast('⚠️ ' + (er.message || er), 5000); });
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
          return '<label class="coche" style="background:#fff;border-radius:12px;margin-bottom:6px;border:none"><input type="checkbox" data-apl="' + esc(norm(p)) + '"' + (oui ? ' checked' : '') + '><span class="n">' + esc(p.charAt(0).toUpperCase() + p.slice(1)) + '</span></label>';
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

  /* ------------------------------------------------ Mode cuisine */
  var cuisine = { id: null, pers: 2, etape: 0 }, verrouEcran = null, minuteurs = {};
  function ouvrirCuisine(id, pers) {
    cuisine = { id: id, pers: pers, etape: 0 };
    $('ingCuisine').classList.add('masque');
    $('cuisine').classList.remove('masque');
    garderEcranAllume();
    afficherEtape();
  }
  function afficherEtape() {
    var r = recette(cuisine.id), n = r.etapes.length, i = cuisine.etape;
    $('cuisineNum').textContent = 'Étape ' + (i + 1) + ' / ' + n;
    $('noteCuisine').textContent = r.note ? '📝 ' + r.note : '';
    $('noteCuisine').classList.toggle('masque', !r.note || i > 0);
    $('cuisineTexte').textContent = r.etapes[i] || '';
    $('cuisinePrec').disabled = i === 0;
    $('cuisineSuiv').textContent = i === n - 1 ? '✓ Terminé' : 'Suivante →';
    /* Minuteurs proposés quand l'étape parle de minutes : « 10 min », « 10-12 minutes » */
    var vus = {}, html = '';
    String(r.etapes[i] || '').replace(/(\d+)\s*(?:[-–à]\s*(\d+)\s*)?min/gi, function (_, a, b) {
      var m = Number(b || a); if (!m || vus[m] || m > 240) return; vus[m] = 1;
      var cle = i + '-' + m, t = minuteurs[cle];
      html += '<button data-min="' + m + '" data-cle="' + cle + '" class="' + (t ? (t.reste <= 0 ? 'fini' : 'tourne') : '') + '">⏱ ' +
        (t ? (t.reste <= 0 ? 'C’est prêt !' : formatMinuteur(t.reste)) : m + ' min') + '</button>';
    });
    $('cuisineMinuteurs').innerHTML = html;
    $('ingCuisine').innerHTML = r.ingredients.map(function (x) {
      var t = texteIngredient(x, cuisine.pers / (r.portions || 2));
      return '<div><span>' + esc(t.nom) + '</span><span>' + esc(t.q) + '</span></div>';
    }).join('');
  }
  function formatMinuteur(s) { return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
  $('cuisineMinuteurs').addEventListener('click', function (e) {
    var b = e.target.closest('[data-cle]'); if (!b) return;
    var cle = b.getAttribute('data-cle'), t = minuteurs[cle];
    if (t) { clearInterval(t.id); delete minuteurs[cle]; afficherEtape(); return; }   /* toucher à nouveau = arrêter */
    t = minuteurs[cle] = { reste: Number(b.getAttribute('data-min')) * 60 };
    t.id = setInterval(function () {
      t.reste--;
      if (t.reste === 0) sonnerie();
      if (t.reste < -120) { clearInterval(t.id); }
      if (!$('cuisine').classList.contains('masque')) afficherEtape();
    }, 1000);
    afficherEtape();
  });
  function sonnerie() {
    try {
      var A = window.AudioContext || window.webkitAudioContext, a = new A();
      for (var k = 0; k < 6; k++) {
        var o = a.createOscillator(), g = a.createGain(), t0 = a.currentTime + k * 0.5;
        o.frequency.value = k % 2 ? 660 : 880; g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(0.4, t0 + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.4);
        o.connect(g); g.connect(a.destination); o.start(t0); o.stop(t0 + 0.42);
      }
      setTimeout(function () { a.close(); }, 3500);
    } catch (e) {}
    try { if (navigator.vibrate) navigator.vibrate([400, 200, 400, 200, 400]); } catch (e) {}
    toast('⏱ Minuteur terminé !', 5000);
  }
  function garderEcranAllume() {
    try { if (navigator.wakeLock) navigator.wakeLock.request('screen').then(function (v) { verrouEcran = v; }).catch(function () {}); } catch (e) {}
  }
  function libererEcran() { try { if (verrouEcran) verrouEcran.release(); } catch (e) {} verrouEcran = null; }
  $('cuisinePrec').addEventListener('click', function () { if (cuisine.etape > 0) { cuisine.etape--; afficherEtape(); } });
  $('cuisineSuiv').addEventListener('click', function () {
    var r = recette(cuisine.id);
    if (cuisine.etape < r.etapes.length - 1) { cuisine.etape++; afficherEtape(); return; }
    fermerCuisine();
    if (!estCuisinee(r.id, aujourdhui())) marquerCuisinee(r.id, aujourdhui(), cuisine.pers);
    toast('Bon appétit ! 😋', 3000);
    demanderNote(r.id, true);
  });
  function fermerCuisine() {
    $('cuisine').classList.add('masque'); libererEcran();
    Object.keys(minuteurs).forEach(function (k) { clearInterval(minuteurs[k].id); }); minuteurs = {};
  }
  $('cuisineFermer').addEventListener('click', fermerCuisine);
  $('cuisineIng').addEventListener('click', function () { $('ingCuisine').classList.toggle('masque'); });
  document.addEventListener('visibilitychange', function () { if (!document.hidden && !$('cuisine').classList.contains('masque')) garderEcranAllume(); });

  /* ------------------------------------------------ Installation sur l'écran d'accueil */
  var M = Donnees.memoire;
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
  function logo() { return '<img class="grosLogo" src="icones/icone-512.png" alt="">'; }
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
      exclusRepas = memoire('exclus'); cochesCourses = memoire('coches'); prisMagasin = memoire('pris');
      appel('creerBibliotheque').then(function (d) {
        masquerEcrans(); recevoir(d); derniereSynchro = Date.now();
        if (!D.configure) ouvrirAccueil(); else toast('✅ Bibliothèque retrouvée', 4000);
      }).catch(function (er) { toast('⚠️ ' + (er.message || er), 6000); b.disabled = false; b.textContent = '✨ Commencer ma bibliothèque'; });
    }
  });
  function rejoindre(lien, b) {
    var texteAvant = b.textContent;
    b.disabled = true; b.textContent = '…';
    exclusRepas = memoire('exclus'); cochesCourses = memoire('coches'); prisMagasin = memoire('pris');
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
