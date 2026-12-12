/* =====================================================================
   MES RECETTES — fêtes, saisons, anniversaires
   - quel décor selon la date (logo déguisé, particules dans le bandeau)
   - fruits et légumes de saison
   - confettis
   ===================================================================== */
(function () {
  'use strict';

  function deux(n) { return (n < 10 ? '0' : '') + n; }
  function jourAn(d) { return deux(d.getMonth() + 1) + '-' + deux(d.getDate()); }
  function ajouter(d, n) { var x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() + n); return x; }
  function meme(a, b) { return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate(); }
  function entre(d, debut, fin) { var t = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); return t >= debut.getTime() && t <= fin.getTime(); }

  /* Dimanche de Pâques (calcul de Meeus) */
  function paques(y) {
    var a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25),
        g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4,
        l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451),
        mois = Math.floor((h + l - 7 * m + 114) / 31), jour = ((h + l - 7 * m + 114) % 31) + 1;
    return new Date(y, mois - 1, jour);
  }
  /* Fête des mères : dernier dimanche de mai, ou premier dimanche de juin si c'est la Pentecôte */
  function feteDesMeres(y) {
    var d = new Date(y, 4, 31);
    while (d.getDay() !== 0) d.setDate(d.getDate() - 1);
    if (meme(d, ajouter(paques(y), 49))) d.setDate(d.getDate() + 7);
    return d;
  }
  /* Fête des pères : troisième dimanche de juin */
  function feteDesPeres(y) {
    var d = new Date(y, 5, 1);
    while (d.getDay() !== 0) d.setDate(d.getDate() + 1);
    d.setDate(d.getDate() + 14);
    return d;
  }

  var IDEES = {
    noel: ['foie gras', 'chapon', 'dinde', 'buche', 'saumon fume', 'huitre', 'marron', 'chataigne', 'pain d\'epices', 'saint-jacques', 'magret', 'canard'],
    nouvelAn: ['foie gras', 'saumon', 'saint-jacques', 'huitre', 'blini', 'toast', 'champagne', 'gambas'],
    galette: ['galette', 'frangipane', 'pate feuilletee', 'poudre d\'amande', 'amande'],
    crepes: ['crepe', 'farine', 'beignet', 'gaufre'],
    valentin: ['chocolat', 'fondant', 'fraise', 'framboise', 'saint-jacques'],
    paques: ['agneau', 'gigot', 'oeuf', 'chocolat', 'asperge'],
    halloween: ['potiron', 'citrouille', 'courge', 'butternut', 'potimarron'],
    gateau: ['gateau', 'fondant', 'chocolat', 'tarte', 'mascarpone', 'cake'],
    ete: ['tomate', 'courgette', 'barbecue', 'salade', 'grill']
  };

  /* Le décor du jour : le premier qui correspond gagne */
  function evenement(date, anniversaires) {
    var d = new Date(date.getFullYear(), date.getMonth(), date.getDate()), y = d.getFullYear(), md = jourAn(d);
    var fetes = (anniversaires || []).filter(function (a) { return a && a.date === md && a.prenom; }).map(function (a) { return a.prenom; });
    if (fetes.length) {
      return { cle: 'anniv-' + md, titre: 'Joyeux anniversaire ' + fetes.join(' et ') + ' !', texte: 'Un gâteau ce soir ?',
        centre: 'gateau', particules: 'ballons', idees: IDEES.gateau, confettis: true };
    }
    if (md === '12-31') return { cle: 'reveillon', titre: 'Réveillon du Nouvel An', texte: 'Un menu de fête pour finir l’année ?', acc: 'fete', particules: 'confettis', idees: IDEES.nouvelAn };
    if (md === '01-01') return { cle: 'nouvelan', titre: 'Bonne année ' + y + ' !', texte: 'Que cette année soit gourmande.', acc: 'fete', particules: 'confettis', idees: IDEES.nouvelAn, confettis: true };
    if (md >= '12-24' && md <= '12-26') return { cle: 'noel', titre: 'Joyeux Noël !', texte: 'Le repas de fête est prêt ?', acc: 'bonnet', particules: 'flocons', idees: IDEES.noel };
    if (md >= '12-01' && md <= '12-23') {
      var n = Math.round((new Date(y, 11, 24) - d) / 86400000);
      return { cle: 'avent', titre: 'Noël dans ' + n + ' jour' + (n > 1 ? 's' : ''), texte: 'Et si on préparait le menu de fête ?', acc: 'bonnet', particules: 'flocons', idees: IDEES.noel };
    }
    if (md >= '01-02' && md <= '01-15') return { cle: 'galette', titre: 'C’est la saison de la galette !', texte: 'Qui aura la fève ?', acc: 'couronne', particules: 'etoiles', idees: IDEES.galette };
    var p = paques(y), mardiGras = ajouter(p, -47);
    if (md === '02-01' || md === '02-02') return { cle: 'chandeleur', titre: 'Chandeleur : place aux crêpes !', texte: 'Une pièce dans la main pour la première.', centre: 'crepe', particules: 'etoiles', idees: IDEES.crepes };
    if (meme(d, mardiGras) || meme(d, ajouter(mardiGras, -1))) return { cle: 'mardigras', titre: 'Mardi gras', texte: 'Crêpes, gaufres ou beignets ?', centre: 'crepe', particules: 'confettis', idees: IDEES.crepes };
    if (md === '02-14') return { cle: 'valentin', titre: 'Bonne Saint-Valentin', texte: 'Un dîner en amoureux ?', centre: 'coeurRose', particules: 'coeurs', idees: IDEES.valentin };
    if (entre(d, ajouter(p, -2), ajouter(p, 1))) return { cle: 'paques', titre: 'Joyeuses Pâques !', texte: 'La chasse aux œufs est ouverte.', centre: 'oeufs', particules: 'petales', idees: IDEES.paques };
    var meres = feteDesMeres(y);
    if (meme(d, meres) || meme(d, ajouter(meres, -1))) return { cle: 'meres', titre: 'Bonne fête aux mamans !', texte: 'On lui cuisine son plat préféré ?', centre: 'fleur', particules: 'petales', idees: [], favoris: true };
    var peres = feteDesPeres(y);
    if (meme(d, peres) || meme(d, ajouter(peres, -1))) return { cle: 'peres', titre: 'Bonne fête aux papas !', texte: 'On lui cuisine son plat préféré ?', centre: 'noeud', particules: 'etoiles', idees: [], favoris: true };
    if (md === '07-14') return { cle: 'quatorze', titre: 'Bon 14 Juillet !', texte: 'Pique-nique ou barbecue ?', acc: 'drapeau', particules: 'etincelles', idees: IDEES.ete };
    if (md >= '10-25' && md <= '10-31') return { cle: 'halloween', titre: md === '10-31' ? 'Joyeux Halloween !' : 'Halloween approche', texte: 'Une soupe de potiron qui fait peur ?', centre: 'citrouille', particules: 'feuilles', idees: IDEES.halloween };
    /* Saisons : un décor discret, sans bandeau */
    if (md >= '09-23' && md <= '11-30') return { cle: 'automne', saison: true, acc: 'feuille', particules: 'feuilles' };
    if (md >= '03-20' && md <= '06-20') return { cle: 'printemps', saison: true, acc: 'fleurCoin', particules: 'petales' };
    if (md >= '06-21' && md <= '09-22') return { cle: 'ete', saison: true, acc: 'soleil', particules: '' };
    return { cle: 'hiver', saison: true, acc: 'flocon', particules: 'flocons' };
  }

  /* ---------------------------------------------------------------- Fruits et légumes de saison (France) */
  var MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  var SAISON = [
    'poireau, chou, carotte, celeri, endive, potiron, navet, panais, mache, topinambour, orange, clementine, pomme, poire, kiwi',
    'poireau, chou, endive, carotte, celeri, navet, panais, epinard, mache, orange, citron, pomme, poire, kiwi',
    'poireau, epinard, carotte, chou-fleur, endive, radis, navet, blette, citron, pomme, poire, kiwi',
    'asperge, radis, epinard, petits pois, artichaut, carotte, oignon nouveau, blette, rhubarbe, pomme',
    'asperge, petits pois, radis, artichaut, courgette, epinard, feve, fraise, rhubarbe, cerise',
    'courgette, tomate, haricots verts, petits pois, concombre, aubergine, fraise, cerise, abricot, melon, framboise',
    'tomate, courgette, aubergine, poivron, concombre, haricots verts, mais, peche, abricot, melon, framboise, myrtille',
    'tomate, aubergine, poivron, courgette, mais, haricots verts, peche, prune, melon, figue, mure, myrtille',
    'tomate, aubergine, poivron, courgette, champignon, brocoli, raisin, figue, prune, pomme, poire',
    'potiron, potimarron, courge, butternut, champignon, chataigne, chou, poireau, celeri, brocoli, pomme, poire, raisin, coing',
    'potiron, potimarron, courge, butternut, poireau, chou, chou-fleur, endive, celeri, panais, chataigne, pomme, poire, clementine, kiwi',
    'potiron, butternut, poireau, chou, endive, celeri, panais, topinambour, mache, clementine, orange, pomme, poire, kiwi'
  ].map(function (t) { return t.split(',').map(function (x) { return x.trim(); }); });
  var AFFICHE = { celeri: 'céleri', mache: 'mâche', clementine: 'clémentine', epinard: 'épinard', chataigne: 'châtaigne', peche: 'pêche', mure: 'mûre', feve: 'fève', mais: 'maïs' };
  function saison(mois) { return SAISON[mois]; }
  function saisonAffichee(mois, n) {
    return SAISON[mois].slice(0, n || 6).map(function (x) { return AFFICHE[x] || x; });
  }

  /* ---------------------------------------------------------------- Le logo (l'assiette), déguisé selon le jour */
  var CENTRES = {
    coeur: '<path d="M60 74 C44 63 49 49 60 56 C71 49 76 63 60 74 Z" fill="#E8743B"/>',
    coeurRose: '<path class="bat" d="M60 76 C42 64 47 47 60 54 C73 47 78 64 60 76 Z" fill="#E84C6A"/>',
    crepe: '<g class="saute"><ellipse cx="60" cy="62" rx="20" ry="20" fill="#F2C46B"/><circle cx="52" cy="56" r="3" fill="#D9973A"/><circle cx="66" cy="66" r="2.5" fill="#D9973A"/><circle cx="63" cy="53" r="2" fill="#D9973A"/><circle cx="54" cy="69" r="2" fill="#D9973A"/></g>',
    citrouille: '<ellipse cx="51" cy="65" rx="10" ry="12" fill="#E8743B"/><ellipse cx="69" cy="65" rx="10" ry="12" fill="#E8743B"/><ellipse cx="60" cy="65" rx="11" ry="13" fill="#F08A45"/><rect x="58" y="48" width="4" height="7" rx="1.5" fill="#4E7D3A"/><path d="M53 62 l4 3 l-4 2 Z M67 62 l-4 3 l4 2 Z" fill="#5A2A12"/><path d="M53 71 q7 5 14 0" stroke="#5A2A12" stroke-width="2" fill="none"/>',
    gateau: '<rect x="44" y="62" width="32" height="14" rx="3" fill="#F7B6C8"/><rect x="44" y="60" width="32" height="5" rx="2.5" fill="#FFFFFF"/><rect x="58.5" y="47" width="3" height="13" rx="1.2" fill="#4A90D9"/><path class="flamme" d="M60 39 q4 5 0 8 q-4 -3 0 -8 Z" fill="#F4B63F"/>',
    oeufs: '<ellipse cx="52" cy="64" rx="8" ry="11" fill="#7EC8E3"/><path d="M45 63 q7 -4 14 0" stroke="#FFFFFF" stroke-width="2" fill="none"/><ellipse cx="68" cy="64" rx="8" ry="11" fill="#F4B63F"/><path d="M61 66 q7 4 14 0" stroke="#E8743B" stroke-width="2" fill="none"/>',
    fleur: '<g fill="#F48FB1"><circle cx="60" cy="52" r="7"/><circle cx="70" cy="60" r="7"/><circle cx="66" cy="72" r="7"/><circle cx="54" cy="72" r="7"/><circle cx="50" cy="60" r="7"/></g><circle cx="60" cy="63" r="6" fill="#F4C542"/>',
    noeud: '<path d="M60 62 L44 52 L44 72 Z M60 62 L76 52 L76 72 Z" fill="#E8743B"/><rect x="55" y="57" width="10" height="10" rx="3" fill="#C85A25"/>'
  };
  var ACCESSOIRES = {
    bonnet: '<g transform="translate(70 -10) rotate(16)"><path d="M2 36 Q16 -6 46 8 Q34 20 38 36 Z" fill="#D93A3A"/><rect x="-4" y="30" width="48" height="12" rx="6" fill="#FFFFFF"/><circle cx="46" cy="8" r="7" fill="#FFFFFF"/></g>',
    fete: '<g transform="translate(74 -26) rotate(14)"><path d="M0 42 L19 0 L38 42 Z" fill="#F4B63F"/><path d="M8 24 L30 24 M4 34 L34 34" stroke="#E8743B" stroke-width="4"/><circle cx="19" cy="0" r="5" fill="#E84C6A"/></g>',
    couronne: '<g transform="translate(34 -22)"><path d="M0 30 L0 6 L13 18 L26 0 L39 18 L52 6 L52 30 Z" fill="#F4C542" stroke="#C99A1E" stroke-width="2" stroke-linejoin="round"/><circle cx="13" cy="24" r="3" fill="#D93A3A"/><circle cx="26" cy="24" r="3" fill="#4A90D9"/><circle cx="39" cy="24" r="3" fill="#2F7D5B"/></g>',
    drapeau: '<g transform="translate(88 -18)"><rect x="0" y="0" width="3" height="40" fill="#C9C2B4"/><rect x="3" y="2" width="9" height="18" fill="#2A4CA3"/><rect x="12" y="2" width="9" height="18" fill="#FFFFFF"/><rect x="21" y="2" width="9" height="18" fill="#D93A3A"/></g>',
    feuille: '<g transform="translate(92 -8) rotate(25)"><path d="M10 0 L13 8 L21 5 L17 13 L24 17 L15 19 L16 28 L10 22 L4 28 L5 19 L-4 17 L3 13 L-1 5 L7 8 Z" fill="#D9762B"/><rect x="9" y="22" width="2" height="10" fill="#8A4B1C"/></g>',
    fleurCoin: '<g transform="translate(96 -6)"><g fill="#F48FB1"><circle cx="0" cy="-7" r="6"/><circle cx="7" cy="0" r="6"/><circle cx="0" cy="7" r="6"/><circle cx="-7" cy="0" r="6"/></g><circle cx="0" cy="0" r="4.5" fill="#F4C542"/></g>',
    soleil: '<g transform="translate(100 2)"><g stroke="#F4B63F" stroke-width="3" stroke-linecap="round"><path d="M0 -17 V-12 M0 12 V17 M-17 0 H-12 M12 0 H17 M-12 -12 L-9 -9 M9 9 L12 12 M-12 12 L-9 9 M9 -9 L12 -12"/></g><circle cx="0" cy="0" r="9" fill="#F4C542"/></g>',
    flocon: '<g transform="translate(100 2)" stroke="#CFE6FF" stroke-width="3" stroke-linecap="round"><path d="M0 -14 V14 M-12 -7 L12 7 M-12 7 L12 -7"/></g>'
  };
  function logoSvg(ev, classe) {
    ev = ev || {};
    var centre = CENTRES[ev.centre] || CENTRES.coeur;
    return '<svg class="' + (classe || '') + '" viewBox="0 0 120 120" role="img" aria-label="Mes recettes" style="overflow:visible">' +
      '<rect width="120" height="120" rx="27" fill="#24415E"/>' +
      '<circle cx="60" cy="62" r="33" fill="#FFF6E9"/><circle cx="60" cy="62" r="23" fill="none" stroke="#E9D9BE" stroke-width="2"/>' + centre +
      '<g fill="#FFF6E9"><rect x="12" y="30" width="2.4" height="16" rx="1.2"/><rect x="16.3" y="30" width="2.4" height="16" rx="1.2"/><rect x="20.6" y="30" width="2.4" height="16" rx="1.2"/>' +
      '<path d="M12 44 H23 Q23 50 18 50 Q12 50 12 44 Z"/><rect x="15.5" y="48" width="4" height="46" rx="2"/>' +
      '<path d="M102 30 Q110 42 108 62 L106 62 L106 94 Q106 96 104 96 Q102 96 102 94 Z"/></g>' +
      (ACCESSOIRES[ev.acc] || '') + '</svg>';
  }

  /* ---------------------------------------------------------------- Particules (flocons, confettis…) */
  var COULEURS = ['#E8743B', '#F4B63F', '#2F7D5B', '#4A90D9', '#E84C6A', '#8E6BD8'];
  function hasard(a, b) { return a + Math.random() * (b - a); }
  function bouge() { try { return !window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return true; } }
  function decorer(conteneur, type, nombre) {
    if (!conteneur) return;
    conteneur.innerHTML = '';
    if (!type || !bouge()) return;
    var n = nombre || 14, h = '';
    for (var i = 0; i < n; i++) {
      var style = 'left:' + hasard(0, 100).toFixed(1) + '%;animation-delay:-' + hasard(0, 9).toFixed(1) + 's;animation-duration:' + hasard(5, 10).toFixed(1) + 's;';
      var contenu = '';
      if (type === 'flocons') { contenu = '❄'; style += 'font-size:' + hasard(8, 15).toFixed(0) + 'px;opacity:' + hasard(.5, .95).toFixed(2); }
      else if (type === 'confettis') style += 'background:' + COULEURS[i % COULEURS.length] + ';width:6px;height:9px';
      else if (type === 'feuilles') { contenu = ['🍂', '🍁'][i % 2]; style += 'font-size:' + hasard(11, 16).toFixed(0) + 'px'; }
      else if (type === 'coeurs') { contenu = '♥'; style += 'color:#F48FB1;font-size:' + hasard(10, 16).toFixed(0) + 'px'; }
      else if (type === 'petales') style += 'background:' + ['#F8BBD0', '#FFFFFF', '#F48FB1'][i % 3] + ';width:7px;height:7px;border-radius:60% 0 60% 0';
      else if (type === 'etoiles' || type === 'etincelles') { contenu = '✦'; style += 'color:' + (type === 'etoiles' ? '#F4C542' : COULEURS[i % COULEURS.length]) + ';font-size:' + hasard(8, 14).toFixed(0) + 'px'; }
      else if (type === 'ballons') { contenu = ''; style += 'background:' + COULEURS[i % COULEURS.length] + ';width:12px;height:15px;border-radius:50% 50% 45% 45%'; }
      h += '<span class="particule p-' + type + '" style="' + style + '">' + contenu + '</span>';
    }
    conteneur.innerHTML = h;
  }

  /* Confettis sur tout l'écran (fin des courses, anniversaire…) */
  function confettis(nombre) {
    if (!bouge()) return;
    var c = document.createElement('div');
    c.className = 'pluieConfettis'; c.setAttribute('aria-hidden', 'true');
    var h = '';
    for (var i = 0; i < (nombre || 70); i++) {
      h += '<span style="left:' + hasard(0, 100).toFixed(1) + '%;background:' + COULEURS[i % COULEURS.length] +
        ';animation-delay:' + hasard(0, .6).toFixed(2) + 's;animation-duration:' + hasard(1.8, 3.2).toFixed(2) + 's;width:' +
        hasard(6, 10).toFixed(0) + 'px;height:' + hasard(8, 14).toFixed(0) + 'px"></span>';
    }
    c.innerHTML = h;
    document.body.appendChild(c);
    setTimeout(function () { c.remove(); }, 4200);
  }

  window.Fetes = {
    evenement: evenement, paques: paques, feteDesMeres: feteDesMeres, feteDesPeres: feteDesPeres,
    saison: saison, saisonAffichee: saisonAffichee, nomMois: function (m) { return MOIS[m]; },
    logoSvg: logoSvg, decorer: decorer, confettis: confettis
  };
})();
