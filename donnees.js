/* =====================================================================
   MES RECETTES — couche données
   - Connexion Google (le « code secret » reste dans le script Lecteur de recettes)
   - Lecture / écriture du Google Sheet « Mes recettes » de la personne
     (même structure que la version Apps Script : les anciennes bibliothèques marchent telles quelles)
   - File d'attente : sans réseau, les modifications sont gardées sur le téléphone
     et envoyées dès que le réseau revient.
   ===================================================================== */
(function () {
  'use strict';
  var C = window.CONFIG;
  var SHEETS = 'https://sheets.googleapis.com/v4/spreadsheets';
  var DRIVE = 'https://www.googleapis.com/drive/v3/files';
  var SCOPES = ['openid', 'email', 'profile', 'https://www.googleapis.com/auth/spreadsheets', 'https://www.googleapis.com/auth/drive.file'].join(' ');
  var PERSONNES_DEFAUT = 2;

  var F_RECETTES = 'Recettes', F_PLANNING = 'Planning', F_RAYONS = 'Rayons', F_PLACARD = 'Placard',
      F_REGLAGES = 'Réglages', F_HISTORIQUE = 'Historique', F_COURSES = 'Courses';
  var ONGLETS = [F_RECETTES, F_PLANNING, F_RAYONS, F_PLACARD, F_REGLAGES, F_HISTORIQUE, F_COURSES];
  var COL_RECETTES = ['id', 'url', 'nom', 'image', 'portions', 'temps', 'ingredients', 'etapes', 'ajouteeLe', 'note', 'favori', 'etoiles', 'categories', 'rendement'];
  /* Colonne de chaque champ modifiable d'une recette */
  var COLONNE = { url: 'B', nom: 'C', image: 'D', portions: 'E', temps: 'F', ingredients: 'G', etapes: 'H', note: 'J', favori: 'K', etoiles: 'L', categories: 'M', rendement: 'N' };

  /* ---------------------------------------------------------------- Modèles de magasin
     Rayons dans l'ordre du parcours : nom, emoji, mots-clés (sans accents, en minuscules).
     Quand plusieurs mots-clés correspondent, le plus long gagne (« lait de coco » avant « lait »). */
  var MODELES = {
    'Leclerc Ussel': [
      ['Lait', '🥛', 'lait, lait demi-ecreme, lait entier, lait ecreme'],
      ['Boissons & apéritif', '🍷', 'vin, vin blanc, vin rouge, biere, cidre, porto, rhum, cognac, jus, jus de pomme, jus d\'orange, soda, eau, eau gazeuse, sirop, chips, crackers, olives, gateaux aperitif'],
      ['Boucherie', '🥩', 'boeuf, steak, steak hache, viande hachee, hache, porc, filet mignon, echine, cote de porc, veau, escalope de veau, agneau, gigot, roti, saucisse, saucisses, merguez, chipolata, chair a saucisse, boulettes, bourguignon, paleron, entrecote, bavette, joue de boeuf, rumsteak, rumsteck, rumsteack, romsteck, faux-filet, filet de boeuf, tournedos, onglet, basse cote, cote de boeuf, macreuse, jarret, plat de cote, carbonade, rouelle, travers de porc'],
      ['Volaille', '🍗', 'poulet, filet de poulet, blanc de poulet, cuisse de poulet, haut de cuisse, pilon, pilons, dinde, escalope de dinde, canard, magret, pintade, caille, volaille'],
      ['Charcuterie / traiteur (stand)', '🍖', 'jambon a la coupe, traiteur, pizza'],
      ['Saumon / surimi', '🍣', 'saumon, saumon fume, pave de saumon, truite fumee, surimi, sushi'],
      ['Poissonnerie', '🐟', 'cabillaud, dos de cabillaud, colin, merlu, lieu, thon, dorade, sole, poisson, filet de poisson, poisson blanc, crevettes, crevette, gambas, moules, saint-jacques, noix de saint-jacques, calamars, encornets'],
      ['Fruits & légumes', '🥕', 'oignon, oignon rouge, oignon nouveau, cebette, ail, gousse d\'ail, echalote, carotte, tomate, tomates, tomates cerises, poireau, courgette, pomme de terre, pommes de terre, patate douce, citron, citron vert, lime, persil, coriandre, ciboulette, basilic, menthe, aneth, thym frais, romarin, sauge, estragon, salade, laitue, roquette, mache, epinard, epinards, pousses, champignon, champignons, poivron, aubergine, gingembre, avocat, concombre, chou, chou-fleur, chou rouge, brocoli, radis, betterave, fenouil, celeri, haricots verts, petits pois, piment, pomme, pommes, poire, orange, mangue, ananas, banane, fraises, framboises, raisin, kiwi, courge, potiron, butternut, navet, panais, asperge, asperges, artichaut, edamame, endive, endives, legumes, patates douces'],
      ['Pâtisserie & boulangerie', '🥖', 'pain, baguette, pain de campagne, pain burger, pain a burger, bun, buns, ciabatta, focaccia, pita, naan, croissant, pain aux cereales, pain complet'],
      ['Fromagerie à la coupe', '🧀', 'fromage a la coupe, beaufort, morbier, tomme, saint-nectaire'],
      ['Fromage libre-service', '🧀', 'fromage, fromage rape, emmental, emmental rape, gruyere, comte, mozzarella, burrata, parmesan, grana padano, pecorino, feta, chevre, buche de chevre, cheddar, raclette, reblochon, roquefort, bleu, gorgonzola, brie, camembert, mascarpone, ricotta, fromage frais, boursin, halloumi, fromage a tartiner, cantal, salers, laguiole, fourme, fourme d\'ambert, munster, abondance, ossau-iraty, mimolette, coulommiers, saint-marcellin, epoisses, maroilles, tomme de savoie, fromage a raclette'],
      ['Charcuterie traiteur libre-service', '🥓', 'lardons, lardons fumes, allumettes, jambon, jambon blanc, jambon cru, jambon de bayonne, jambon de pays, chorizo, bacon, pancetta, coppa, speck, saucisson, saucisse de morteau, morteau, saucisse de montbeliard, rillettes, pate feuilletee, pate brisee, pate sablee, pate a pizza, pate a tarte, rouleau de pate, gnocchi, quenelles, knacki, saucisses de strasbourg, guanciale, poitrine fumee, poitrine de porc fumee, lard fume, joue de porc sechee, viande sechee, viande des grisons, lonzo, lomo, bresaola, diots, andouille, boudin'],
      ['Crème & beurre', '🧈', 'creme, creme fraiche, creme epaisse, creme liquide, creme semi-epaisse, creme entiere, creme fleurette, beurre, beurre doux, beurre demi-sel, margarine'],
      ['Yaourts & desserts', '🍶', 'yaourt, yaourts, yaourt grec, yaourt nature, skyr, fromage blanc, petits suisses, faisselle, creme dessert, compote'],
      ['Petit-déjeuner, farine, sucre & conserves', '🥫', 'pain de mie, brioche, cafe, the, chocolat, chocolat noir, chocolat au lait, chocolat patissier, cacao, confiture, miel, biscuit, biscuits, farine, sucre, sucre glace, sucre roux, cassonade, sucre vanille, levure, levure chimique, levure boulangere, maizena, fecule, chapelure, panko, amandes, poudre d\'amande, amandes effilees, noix, noisettes, raisins secs, conserve, tomates concassees, tomates pelees, pulpe de tomates, concentre de tomates, tomates en conserve, pois chiches, haricots rouges, haricots blancs, mais, mais doux, thon en boite, sardines, epices, cumin, curry, curry en poudre, paprika, paprika fume, curcuma, cannelle, muscade, noix de muscade, piment d\'espelette, piment en poudre, cayenne, piment de cayenne, herbes de provence, ras el hanout, garam masala, thym, thym seche, laurier, feuille de laurier, origan, cinq-epices, coriandre moulue, gingembre moulu, ail en poudre, sumac, za\'atar, cardamome, badiane, melange d\'epices, sel, poivre, poivre et sel, gros sel, fleur de sel, pain au lait, pains au lait, pain au chocolat, pains au chocolat, chocolatine, brioche tranchee'],
      ['Œufs', '🥚', 'oeuf, oeufs, jaune d\'oeuf, jaunes d\'oeufs, blanc d\'oeuf, blancs d\'oeufs'],
      ['Huile, riz, pâtes & produits du monde', '🍝', 'huile, huile d\'olive, huile de tournesol, huile de sesame, huile neutre, vinaigre, vinaigre balsamique, vinaigre de vin, moutarde, moutarde a l\'ancienne, ketchup, mayonnaise, cornichons, capres, soupe, bouillon, bouillon cube, bouillon de volaille, bouillon de legumes, fond de veau, riz, riz basmati, riz rond, risotto, pates, spaghetti, tagliatelles, tagliatelle, penne, fusilli, linguine, orzo, coquillettes, lasagnes, macaronis, nouilles, nouilles chinoises, vermicelles, puree, semoule, quinoa, boulgour, lentilles, lentilles vertes, lentilles corail, sauce tomate, coulis, coulis de tomates, passata, sauce, pesto, sauce soja, sriracha, sauce pimentee, tahini, lait de coco, creme de coco, pate de curry, tortilla, tortillas, wrap, wraps, galettes de ble, taco, tacos, sauce barbecue, beurre de cacahuete, cacahuetes, noix de cajou, sesame, graines de sesame'],
      ['Surgelés', '❄️', 'surgele, surgeles, surgelee, surgelees, glace, glaces'],
      ['Droguerie & hygiène', '🧴', 'papier cuisson, papier sulfurise, film alimentaire, papier aluminium, essuie-tout, sopalin, liquide vaisselle, lessive, sacs congelation']
    ],
    'Magasin classique': [
      ['Fruits & légumes', '🥕', 'oignon, oignon rouge, oignon nouveau, cebette, ail, gousse d\'ail, echalote, carotte, tomate, tomates, tomates cerises, poireau, courgette, pomme de terre, pommes de terre, patate douce, citron, citron vert, lime, persil, coriandre, ciboulette, basilic, menthe, aneth, thym frais, romarin, salade, laitue, roquette, mache, epinard, epinards, pousses, champignon, champignons, poivron, aubergine, gingembre, avocat, concombre, chou, chou-fleur, brocoli, radis, betterave, fenouil, celeri, haricots verts, petits pois, piment, pomme, poire, orange, mangue, ananas, banane, courge, potiron, butternut, navet, panais, asperge, artichaut, edamame, endive, legumes'],
      ['Boulangerie', '🥖', 'pain, baguette, pain burger, bun, buns, pain de mie, brioche, pita, naan, ciabatta, focaccia'],
      ['Boucherie & poissonnerie', '🥩', 'saucisse, saucisses, poulet, filet de poulet, cuisse de poulet, boeuf, steak, steak hache, viande hachee, hache, porc, veau, agneau, dinde, canard, escalope, merguez, boulettes, saumon, cabillaud, colin, merlu, thon, truite, lieu, poisson, crevettes, crevette, moules, surimi'],
      ['Charcuterie & traiteur', '🥓', 'lardons, jambon, chorizo, bacon, pancetta, coppa, saucisson, pate feuilletee, pate brisee, pate a pizza, pate a tarte, gnocchi'],
      ['Crèmerie & œufs', '🧀', 'creme, creme fraiche, creme epaisse, creme liquide, lait, beurre, fromage, fromage rape, fromage frais, mozzarella, parmesan, grana padano, emmental, gruyere, comte, feta, chevre, yaourt, oeuf, oeufs, mascarpone, ricotta, cheddar, raclette, reblochon, burrata, halloumi, skyr, fromage blanc'],
      ['Épicerie', '🥫', 'lentilles, lentilles vertes, lentilles corail, riz, pates, spaghetti, tagliatelles, penne, fusilli, linguine, orzo, semoule, quinoa, boulgour, bouillon, bouillon cube, sauce, sauce soja, sauce tomate, moutarde, ketchup, mayonnaise, vinaigre, farine, pois chiches, haricots rouges, haricots blancs, lait de coco, creme de coco, concentre de tomates, coulis, pulpe de tomates, passata, tomates concassees, miel, sucre, chapelure, panko, noix, amandes, noisettes, cacahuetes, noix de cajou, graines, sesame, sriracha, pesto, tahini, huile, huile d\'olive, capres, cornichons, nouilles, vermicelles, levure, fecule, maizena, chocolat, confiture, raisins secs, tortilla, tortillas, wrap, wraps, mais'],
      ['Épices', '🧂', 'thym, thym seche, laurier, origan, paprika, paprika fume, cumin, curry, curcuma, cannelle, muscade, piment d\'espelette, herbes de provence, ras el hanout, garam masala, epices, sel, poivre, poivre et sel, cinq-epices, coriandre moulue, gingembre moulu, ail en poudre, sumac, za\'atar, cardamome, badiane'],
      ['Boissons', '🍷', 'vin, vin blanc, vin rouge, biere, cidre, jus, eau, soda, sirop'],
      ['Surgelés', '❄️', 'surgele, surgeles, glace']
    ]
  };
  var MODELE_DEFAUT = 'Leclerc Ussel';
  /* Basiques qu'on a toujours à la maison : exclus des courses par défaut (nom exact, sans accents) */
  var PLACARD_DEFAUT = ['sel', 'poivre', 'poivre et sel', 'sel et poivre', 'huile', 'huile d\'olive', 'huile neutre', 'huile de tournesol', 'beurre', 'sucre', 'vinaigre'];

  /* ---------------------------------------------------------------- Mémoire du téléphone */
  function lire(cle, defaut) {
    try { var v = localStorage.getItem('mr.' + cle); return v == null ? defaut : JSON.parse(v); } catch (e) { return defaut; }
  }
  function ecrire(cle, v) {
    try { if (v == null) localStorage.removeItem('mr.' + cle); else localStorage.setItem('mr.' + cle, JSON.stringify(v)); } catch (e) {}
  }
  function erreur(message, code) { var e = new Error(message); if (code) e.code = code; return e; }
  function erreurReseau() { var e = erreur('Pas de connexion internet.'); e.reseau = true; return e; }
  function erreurConnexion() { return erreur('Il faut te reconnecter à Google.', 'connexion'); }

  /* ---------------------------------------------------------------- Petits outils */
  function b64url(octets) {
    var s = '', a = new Uint8Array(octets);
    for (var i = 0; i < a.length; i++) s += String.fromCharCode(a[i]);
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function aleatoire(n) { var a = new Uint8Array(n); crypto.getRandomValues(a); return b64url(a); }
  function decoderJwt(t) {
    try {
      var p = String(t).split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      while (p.length % 4) p += '=';
      return JSON.parse(decodeURIComponent(escape(atob(p))));
    } catch (e) { return {}; }
  }
  function normaliser(t) {
    return String(t == null ? '' : t).toLowerCase().replace(/œ/g, 'oe').replace(/æ/g, 'ae')
      .normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’`]/g, '\'').replace(/\s+/g, ' ').trim();
  }
  function deux(n) { return (n < 10 ? '0' : '') + n; }
  function isoDe(d) { return d.getFullYear() + '-' + deux(d.getMonth() + 1) + '-' + deux(d.getDate()); }
  function horodatageTexte(d) { return isoDe(d) + 'T' + deux(d.getHours()) + ':' + deux(d.getMinutes()) + ':' + deux(d.getSeconds()); }
  /* Les dates écrites par l'ancienne version peuvent revenir en « numéro de série » Google Sheets */
  function dateTexte(v) {
    if (typeof v === 'number') {
      var d = new Date(Math.round((v - 25569) * 86400000));
      return d.getUTCFullYear() + '-' + deux(d.getUTCMonth() + 1) + '-' + deux(d.getUTCDate());
    }
    var s = String(v == null ? '' : v).trim(), m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    return m ? m[3] + '-' + deux(Number(m[2])) + '-' + deux(Number(m[1])) : s.slice(0, 10);
  }
  function horodatage(v) {
    if (typeof v === 'number') return Math.round((v - 25569) * 86400000);
    var t = Date.parse(String(v || ''));
    return isNaN(t) ? 0 : t;
  }
  function jsonSur(t, defaut) { try { var v = JSON.parse(t); return v == null ? defaut : v; } catch (e) { return defaut; } }
  function texte(v) { return v == null ? '' : String(v); }
  function urlSheet(id) { return 'https://docs.google.com/spreadsheets/d/' + id + '/edit'; }
  /* Lien d'invitation, lien du Google Sheet ou identifiant seul → identifiant du Sheet */
  function idDepuisLien(t) {
    t = String(t || '');
    var m = t.match(/[?&]foyer=([\w-]{20,})/) || t.match(/\/spreadsheets\/d\/([\w-]{20,})/) || t.trim().match(/^([\w-]{25,})$/);
    return m ? m[1] : '';
  }

  /* ---------------------------------------------------------------- Lecture d'une ligne d'ingrédient (saisie à la main)
     Même code que le Lecteur de recettes. */
  var normaliser_ = normaliser;
  /* « 120 g Lentilles vertes » (HelloFresh), « 200 g de farine », « 2 cuillères à soupe d'huile » (Marmiton, Cuisine AZ…)
     → { qte: 120, unite: 'g', nom: 'Lentilles vertes' } */
  var FRACTIONS = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': 0.125 };
  var UNITES_LONGUES = [
    [/^cuill[eè]res?\s+(?:a|à)\s+soupe(?![a-zà-ÿ])/i, 'cs'], [/^c\.?\s?(?:a|à)\.?\s?s\.?(?=\s)/i, 'cs'], [/^cs(?![a-zà-ÿ])/i, 'cs'],
    [/^cuill[eè]res?\s+(?:a|à)\s+caf[eé](?![a-zà-ÿ])/i, 'cc'], [/^c\.?\s?(?:a|à)\.?\s?c\.?(?=\s)/i, 'cc'], [/^cc(?![a-zà-ÿ])/i, 'cc'],
    [/^verres?(?![a-zà-ÿ])/i, 'verre(s)'], [/^tasses?(?![a-zà-ÿ])/i, 'tasse(s)'], [/^pinc[eé]es?(?![a-zà-ÿ])/i, 'pincée(s)'],
    [/^gousses?(?![a-zà-ÿ])/i, 'gousse(s)'], [/^tranches?(?![a-zà-ÿ])/i, 'tranche(s)'], [/^bottes?(?![a-zà-ÿ])/i, 'botte(s)'],
    [/^brins?(?![a-zà-ÿ])/i, 'brin(s)'], [/^feuilles?(?![a-zà-ÿ])/i, 'feuille(s)'], [/^bo[iî]tes?(?![a-zà-ÿ])/i, 'boîte(s)'],
    [/^sachets?(?![a-zà-ÿ])/i, 'sachet(s)'], [/^paquets?(?![a-zà-ÿ])/i, 'paquet(s)'], [/^pots?(?![a-zà-ÿ])/i, 'pot(s)'],
    [/^rouleaux?(?![a-zà-ÿ])/i, 'rouleau(x)'], [/^filets?(?![a-zà-ÿ])(?=\s+(?:de|d'|d’))/i, 'filet(s)'], [/^morceaux?(?![a-zà-ÿ])/i, 'morceau(x)'],
    [/^litres?(?![a-zà-ÿ])/i, 'l'], [/^kilos?(?![a-zà-ÿ])/i, 'kg'], [/^grammes?(?![a-zà-ÿ])/i, 'g'], [/^bouteilles?(?![a-zà-ÿ])/i, 'bouteille(s)'],
    [/^(kg|g|mg|l|dl|cl|ml)(?![a-zà-ÿ])\.?/i, null]
  ];
  function lireIngredient_(texte) {
    var t = String(texte).replace(/\s+/g, ' ').trim();
    if (!t) return { qte: null, unite: '', nom: '', brut: '' };
    var m = t.match(/^selon (?:le|votre) go[uû]t\s+(.*)$/i);
    if (m) return { qte: null, unite: 'selon le goût', nom: nomPropre_(m[1]), brut: t };
    m = t.match(/^(\d+\s+\d+\s*\/\s*\d+|\d+\s*\/\s*\d+|\d+(?:[.,]\d+)?\s*[½¼¾⅓⅔⅛]?|[½¼¾⅓⅔⅛])\s*(.*)$/);
    if (!m) return { qte: null, unite: '', nom: nomPropre_(t), brut: t };
    var qte = nombre_(m[1]), reste = m[2];
    for (var i = 0; i < UNITES_LONGUES.length; i++) {
      var u = reste.match(UNITES_LONGUES[i][0]);
      if (u) {
        var unite = UNITES_LONGUES[i][1] || u[1].toLowerCase();
        return { qte: qte, unite: unite, nom: nomPropre_(reste.slice(u[0].length)), brut: t };
      }
    }
    var v = reste.match(/^(\S+)\s+(.+)$/);
    if (v && estUnite_(v[1])) return { qte: qte, unite: v[1], nom: nomPropre_(v[2]), brut: t };
    return { qte: qte, unite: '', nom: nomPropre_(reste), brut: t };
  }
  /* « de farine » → « Farine » ; « d'huile d'olive » → « Huile d'olive » */
  function nomPropre_(n) {
    n = String(n || '').replace(/^\s*(?:de |d'|d’|des |du )/i, '').replace(/^\s*(?:de la |de l'|de l’)/i, '').trim();
    n = n.replace(/\s*\((?:facultatif|optionnel)\)\s*$/i, '').trim();
    return n ? n.charAt(0).toUpperCase() + n.slice(1) : '';
  }
  function nombre_(s) {
    s = String(s).trim();
    var f = s.match(/^(?:(\d+)\s+)?(\d+)\s*\/\s*(\d+)$/);
    if (f) return Number(f[1] || 0) + Number(f[2]) / Number(f[3]);
    s = s.replace(/\s+/g, '');
    var frac = 0, dernier = s.slice(-1);
    if (FRACTIONS[dernier] !== undefined) { frac = FRACTIONS[dernier]; s = s.slice(0, -1); }
    return (s ? parseFloat(s.replace(',', '.')) : 0) + frac;
  }
  function estUnite_(u) {
    var n = normaliser_(u);
    if (['g', 'kg', 'mg', 'ml', 'cl', 'dl', 'l', 'cc', 'cs', 'c.c.', 'c.s.', 'c.a.c', 'c.a.s'].indexOf(n) >= 0) return true;
    if (/\(s\)$/.test(n)) return true;
    return /^(piece|paquet|sachet|pot|boite|botte|tranche|gousse|feuille|brin|tige|bouquet|tasse|verre|portion|barquette|boule|bocal|flacon|tube|pincee|cuillere)s?$/.test(n);
  }

  /* ---------------------------------------------------------------- Lecteur de recettes (Apps Script) */
  function lecteur(donnees) {
    if (/A_REMPLACER/.test(C.LECTEUR)) return Promise.reject(erreur('L’appli n’est pas encore configurée (adresse du lecteur de recettes dans config.js).'));
    return fetch(C.LECTEUR, { method: 'POST', body: JSON.stringify(donnees), redirect: 'follow' })
      .catch(function () { throw erreurReseau(); })
      .then(function (r) { return r.json().catch(function () { throw erreur('Le lecteur de recettes ne répond pas correctement.'); }); })
      .then(function (r) { if (r.erreur) throw erreur(r.erreur, r.code); return r; });
  }

  /* ---------------------------------------------------------------- Connexion Google */
  var rafraichissement = null;
  var Auth = {
    compte: function () { return lire('compte', null); },
    connecte: function () { var c = lire('compte', null); return !!(c && c.refresh); },
    /* Part vers la page de connexion Google ; on revient sur l'appli avec ?code=… */
    seConnecter: function () {
      if (/A_REMPLACER/.test(C.CLIENT_ID)) return Promise.reject(erreur('L’appli n’est pas encore configurée (ID client dans config.js).'));
      var verifier = aleatoire(48), etat = aleatoire(16), c = lire('compte', null);
      ecrire('pkce', { v: verifier, e: etat });
      return crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)).then(function (h) {
        var p = {
          client_id: C.CLIENT_ID, redirect_uri: C.ADRESSE, response_type: 'code', scope: SCOPES,
          code_challenge: b64url(h), code_challenge_method: 'S256', access_type: 'offline', prompt: 'consent', state: etat
        };
        if (c && c.email) p.login_hint = c.email;
        location.href = 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams(p).toString();
      });
    },
    /* Retour de Google : on échange le code contre les jetons (via le Lecteur) */
    retourGoogle: function (params) {
      var p = lire('pkce', null);
      ecrire('pkce', null);
      if (params.get('error')) return Promise.reject(erreur(params.get('error') === 'access_denied' ? 'Connexion annulée.' : 'Google a refusé la connexion (' + params.get('error') + ').'));
      if (!p || p.e !== params.get('state')) return Promise.reject(erreur('La connexion a été interrompue. Recommence.'));
      return lecteur({ action: 'jeton', code: params.get('code'), verifier: p.v }).then(function (j) {
        if (!/auth\/spreadsheets/.test(j.scope || '')) throw erreur('Il faut cocher la case qui autorise l’accès aux feuilles de calcul.', 'cases');
        var info = decoderJwt(j.id), ancien = lire('compte', null);
        if (ancien && ancien.email && info.email && ancien.email !== info.email) oublierBibliotheque();
        ecrire('compte', {
          email: info.email || '', prenom: info.given_name || '', refresh: j.refresh || (ancien && ancien.refresh) || '',
          access: j.access, expire: Date.now() + (Number(j.expire || 3600) - 120) * 1000
        });
        return true;
      });
    },
    jeton: function (forcer) {
      var c = lire('compte', null);
      if (!c || !c.refresh) return Promise.reject(erreurConnexion());
      if (!forcer && c.access && c.expire > Date.now()) return Promise.resolve(c.access);
      if (rafraichissement) return rafraichissement;
      rafraichissement = lecteur({ action: 'rafraichir', refresh: c.refresh }).then(function (j) {
        rafraichissement = null;
        c = lire('compte', c);
        c.access = j.access; c.expire = Date.now() + (Number(j.expire || 3600) - 120) * 1000;
        if (j.refresh) c.refresh = j.refresh;
        ecrire('compte', c);
        return c.access;
      }, function (e) {
        rafraichissement = null;
        if (e.code === 'reconnexion') { c.refresh = ''; c.access = ''; ecrire('compte', c); throw erreurConnexion(); }
        throw e;
      });
      return rafraichissement;
    },
    seDeconnecter: function () {
      var c = lire('compte', null);
      if (c && c.refresh) { try { fetch('https://oauth2.googleapis.com/revoke?token=' + encodeURIComponent(c.refresh), { method: 'POST', mode: 'no-cors' }); } catch (e) {} }
      ecrire('compte', null);
      oublierBibliotheque();
    }
  };
  function oublierBibliotheque() {
    try {
      Object.keys(localStorage).forEach(function (k) { if (k.indexOf('mr.cache.') === 0) localStorage.removeItem(k); });
    } catch (e) {}
    ecrire('sheetId', null); ecrire('sheetIdAvant', null); ecrire('file', null);
    file = []; CTX = null;
  }

  /* ---------------------------------------------------------------- Appels Google */
  function messageErreur(statut, j) {
    var m = (j && j.error && j.error.message) || '';
    if (statut === 403 && /has not been used|is disabled|not enabled/i.test(m)) return 'Une API Google n’est pas activée dans Google Cloud (Sheets ou Drive).';
    if (statut === 403) return 'Tu n’as pas accès à cette bibliothèque de recettes.';
    if (statut === 404) return 'Bibliothèque introuvable (le fichier a peut-être été supprimé).';
    if (statut === 429) return 'Google demande de patienter un peu. Réessaie dans une minute.';
    return 'Erreur Google (' + statut + ')' + (m ? ' : ' + m : '');
  }
  function gapi(methode, url, corps, dejaRafraichi) {
    return Auth.jeton(dejaRafraichi).then(function (t) {
      var o = { method: methode, headers: { Authorization: 'Bearer ' + t } };
      if (corps) { o.headers['Content-Type'] = 'application/json'; o.body = JSON.stringify(corps); }
      return fetch(url, o).catch(function () { throw erreurReseau(); });
    }).then(function (r) {
      if (r.status === 401 && !dejaRafraichi) return gapi(methode, url, corps, true);
      return r.text().then(function (t) {
        var j = {};
        try { j = t ? JSON.parse(t) : {}; } catch (e) {}
        if (r.ok) return j;
        var e = erreur(messageErreur(r.status, j)); e.status = r.status;
        throw e;
      });
    });
  }

  /* ---------------------------------------------------------------- Le Google Sheet */
  var CTX = null;   /* { id, onglets: { titre: sheetId } } */
  function idSheet() { return lire('sheetId', ''); }
  function plage(onglet, a1) { return '\'' + onglet + '\'!' + a1; }
  function urlValeurs(r) { return SHEETS + '/' + CTX.id + '/values/' + encodeURIComponent(r); }
  var BRUT = 'valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=SERIAL_NUMBER';

  function lireValeurs(onglet, a1) {
    return preparer().then(function () { return gapi('GET', urlValeurs(plage(onglet, a1)) + '?' + BRUT); })
      .then(function (j) { return j.values || []; });
  }
  function ecrireValeurs(onglet, a1, lignes) {
    return preparer().then(function () { return gapi('PUT', urlValeurs(plage(onglet, a1)) + '?valueInputOption=RAW', { values: lignes }); });
  }
  function viderPlage(onglet, a1) {
    return preparer().then(function () { return gapi('POST', urlValeurs(plage(onglet, a1)) + ':clear', {}); });
  }
  function ajouterLignes(onglet, a1, lignes) {
    return preparer().then(function () {
      return gapi('POST', urlValeurs(plage(onglet, a1)) + ':append?valueInputOption=RAW&insertDataOption=INSERT_ROWS', { values: lignes });
    });
  }
  function ecrirePlusieurs(data) {
    return preparer().then(function () { return gapi('POST', SHEETS + '/' + CTX.id + '/values:batchUpdate', { valueInputOption: 'RAW', data: data }); });
  }
  function majFeuille(id, requetes) { return gapi('POST', SHEETS + '/' + id + ':batchUpdate', { requests: requetes }); }
  /* Supprime les lignes (à partir de la ligne 2) pour lesquelles test(ligne) est vrai */
  function supprimerLignes(onglet, a1, test) {
    return lireValeurs(onglet, a1).then(function (l) {
      var req = [];
      for (var i = l.length - 1; i >= 0; i--) {
        if (test(l[i])) req.push({ deleteDimension: { range: { sheetId: CTX.onglets[onglet], dimension: 'ROWS', startIndex: i + 1, endIndex: i + 2 } } });
      }
      return req.length ? majFeuille(CTX.id, req) : null;
    });
  }

  /* Vérifie que le Sheet a bien ses 6 onglets (les ajoute sinon) */
  function preparer() {
    var id = idSheet();
    if (!id) return Promise.reject(erreur('Aucune bibliothèque choisie.', 'aucune'));
    if (CTX && CTX.id === id) return Promise.resolve(CTX);
    return gapi('GET', SHEETS + '/' + id + '?fields=' + encodeURIComponent('sheets.properties(sheetId,title)')).then(function (j) {
      var onglets = {};
      (j.sheets || []).forEach(function (s) { onglets[s.properties.title] = s.properties.sheetId; });
      var manquants = ONGLETS.filter(function (t) { return onglets[t] === undefined; });
      var ctx = { id: id, onglets: onglets };
      if (!manquants.length) { CTX = ctx; return CTX; }
      return majFeuille(id, manquants.map(function (t) { return { addSheet: { properties: { title: t } } }; })).then(function (r) {
        (r.replies || []).forEach(function (x) { onglets[x.addSheet.properties.title] = x.addSheet.properties.sheetId; });
        return remplirOnglets(id, manquants, onglets);
      }).then(function () { CTX = ctx; return CTX; });
    });
  }
  function contenuInitial(t) {
    if (t === F_RECETTES) return [COL_RECETTES];
    if (t === F_PLANNING) return [['date', 'id', 'personnes', 'repas']];
    if (t === F_COURSES) return [['type', 'cle', 'valeur', 'nom', 'quantite', 'maj']];
    if (t === F_RAYONS) return [['Rayon', 'Emoji', 'Mots-clés (séparés par des virgules)']].concat(MODELES[MODELE_DEFAUT]);
    if (t === F_PLACARD) return [['Toujours à la maison (exclu des courses par défaut)']].concat(PLACARD_DEFAUT.map(function (p) { return [p]; }));
    if (t === F_HISTORIQUE) return [['date', 'id', 'nom', 'personnes']];
    return [['Réglage', 'Valeur']];
  }
  function largeur(sid, col, px) {
    return { updateDimensionProperties: { range: { sheetId: sid, dimension: 'COLUMNS', startIndex: col, endIndex: col + 1 }, properties: { pixelSize: px }, fields: 'pixelSize' } };
  }
  function remplirOnglets(id, titres, onglets) {
    return gapi('POST', SHEETS + '/' + id + '/values:batchUpdate', {
      valueInputOption: 'RAW',
      data: titres.map(function (t) { return { range: plage(t, 'A1'), values: contenuInitial(t) }; })
    }).then(function () {
      var req = [];
      titres.forEach(function (t) {
        var sid = onglets[t];
        req.push({ updateSheetProperties: { properties: { sheetId: sid, gridProperties: { frozenRowCount: 1 } }, fields: 'gridProperties.frozenRowCount' } });
        req.push({ repeatCell: { range: { sheetId: sid, startRowIndex: 0, endRowIndex: 1 }, cell: { userEnteredFormat: { textFormat: { bold: true } } }, fields: 'userEnteredFormat.textFormat.bold' } });
        if (t === F_PLANNING || t === F_HISTORIQUE) {
          req.push({ repeatCell: { range: { sheetId: sid, startRowIndex: 1, startColumnIndex: 0, endColumnIndex: 1 }, cell: { userEnteredFormat: { numberFormat: { type: 'TEXT' } } }, fields: 'userEnteredFormat.numberFormat' } });
        }
        if (t === F_RAYONS) req.push(largeur(sid, 2, 700));
        if (t === F_PLACARD) req.push(largeur(sid, 0, 380));
      });
      return majFeuille(id, req);
    });
  }

  /* Première utilisation : retrouve le Sheet « Mes recettes » créé par l'appli (autre téléphone), sinon le crée */
  function creerBibliotheque() {
    var q = 'name = \'Mes recettes\' and mimeType = \'application/vnd.google-apps.spreadsheet\' and trashed = false';
    return gapi('GET', DRIVE + '?q=' + encodeURIComponent(q) + '&orderBy=' + encodeURIComponent('modifiedTime desc') + '&pageSize=5&fields=' + encodeURIComponent('files(id,name)'))
      .catch(function (e) { if (e.reseau || e.code === 'connexion') throw e; return { files: [] }; })
      .then(function (r) {
        if (r.files && r.files.length) return r.files[0].id;
        return gapi('POST', SHEETS, {
          properties: { title: 'Mes recettes', locale: 'fr_FR', timeZone: 'Europe/Paris' },
          sheets: ONGLETS.map(function (t) { return { properties: { title: t } }; })
        }).then(function (s) {
          var onglets = {};
          (s.sheets || []).forEach(function (x) { onglets[x.properties.title] = x.properties.sheetId; });
          return remplirOnglets(s.spreadsheetId, ONGLETS, onglets).then(function () { return s.spreadsheetId; });
        });
      })
      .then(function (id) { ecrire('sheetId', id); ecrire('sheetIdAvant', null); CTX = null; return donnees(); });
  }

  /* ---------------------------------------------------------------- Lecture de tout */
  function rayonObjet(l) {
    var mots = texte(l[2]);
    return { nom: texte(l[0]), emoji: texte(l[1]) || '🛒', motsTexte: mots, mots: mots.split(',').map(normaliser).filter(String) };
  }
  function ligneRecette(l) {
    return {
      id: texte(l[0]), url: texte(l[1]), nom: texte(l[2]), image: texte(l[3]), portions: Number(l[4]) || 2, temps: texte(l[5]),
      ingredients: jsonSur(l[6], []), etapes: jsonSur(l[7], []), ajouteeLe: horodatage(l[8]), note: texte(l[9]),
      favori: texte(l[10]) === 'oui', etoiles: Math.max(0, Math.min(5, Number(l[11]) || 0)),
      categories: texte(l[12]).split(',').map(function (x) { return x.trim(); }).filter(String),
      rendement: texte(l[13])
    };
  }
  function lignePlanning(l) {
    return { date: dateTexte(l[0]), id: texte(l[1]), personnes: Number(l[2]) || PERSONNES_DEFAUT, repas: texte(l[3]) === 'midi' ? 'midi' : 'soir' };
  }
  /* Onglet Courses : ce qui est partagé entre les téléphones du foyer
     libre = article ajouté à la main ; pris = mis dans le caddie ; achat = à acheter oui/non choisi à la main ;
     exclu = repas pas pris en compte dans la liste */
  function lireCoursesLignes(v) {
    var c = { pris: {}, achat: {}, exclu: {}, libres: [] };
    v.forEach(function (l) {
      var type = texte(l[0]), cle = texte(l[1]), val = texte(l[2]);
      if (!cle) return;
      if (type === 'libre') c.libres.push({ id: cle, nom: texte(l[3]), qte: texte(l[4]), ajoute: texte(l[5]) });
      else if (type === 'pris' && val) c.pris[cle] = true;
      else if (type === 'exclu' && val) c.exclu[cle] = true;
      else if (type === 'achat' && val) c.achat[cle] = val === 'oui';
    });
    return c;
  }
  function donnees() {
    return preparer().then(function () {
      var r = [plage(F_RECETTES, 'A2:N'), plage(F_PLANNING, 'A2:D'), plage(F_RAYONS, 'A2:C'), plage(F_PLACARD, 'A2:A'),
        plage(F_REGLAGES, 'A2:B'), plage(F_HISTORIQUE, 'A2:D'), plage(F_COURSES, 'A2:F')];
      return gapi('GET', SHEETS + '/' + CTX.id + '/values:batchGet?' + r.map(function (x) { return 'ranges=' + encodeURIComponent(x); }).join('&') + '&' + BRUT);
    }).then(function (j) {
      var v = (j.valueRanges || []).map(function (x) { return x.values || []; });
      while (v.length < 7) v.push([]);
      var reg = {};
      v[4].forEach(function (l) { if (texte(l[0])) reg[texte(l[0])] = texte(l[1]); });
      var limite = isoDe(new Date(Date.now() - 183 * 86400000)), c = Auth.compte() || {};
      return {
        prenom: reg.prenom || c.prenom || '', email: c.email || '', lien: C.ADRESSE,
        sheetId: CTX.id, sheetUrl: urlSheet(CTX.id), foyer: !!lire('sheetIdAvant', ''),
        configure: reg.configure === 'oui',
        recettes: v[0].filter(function (l) { return texte(l[0]); }).map(ligneRecette),
        planning: v[1].filter(function (l) { return texte(l[0]) && texte(l[1]); }).map(lignePlanning),
        historique: v[5].filter(function (l) { return texte(l[0]) && texte(l[1]); })
          .map(function (l) { return { date: dateTexte(l[0]), id: texte(l[1]), nom: texte(l[2]), personnes: Number(l[3]) || PERSONNES_DEFAUT }; })
          .filter(function (h) { return h.date >= limite; }),
        rayons: v[2].filter(function (l) { return texte(l[0]); }).map(rayonObjet),
        placard: v[3].map(function (l) { return normaliser(l[0]); }).filter(String),
        personnesDefaut: Number(reg.personnesDefaut) || PERSONNES_DEFAUT,
        anniversaires: jsonSur(reg.anniversaires, []),
        courses: lireCoursesLignes(v[6]),
        modeles: Object.keys(MODELES)
      };
    });
  }

  /* ---------------------------------------------------------------- Ajout d'une recette */
  function importerRecette(lien) {
    return preparer().then(function () { return lecteur({ action: 'lire', url: lien }); }).then(function (r) {
      var rec = r.recette;
      return lireValeurs(F_RECETTES, 'A2:A').then(function (ids) {
        if (ids.some(function (l) { return texte(l[0]) === rec.id; })) return { recette: rec, deja: true };
        rec.ajouteeLe = Date.now(); rec.note = '';
        rec.rendement = rec.rendement || '';
        return ajouterLignes(F_RECETTES, 'A:N', [[rec.id, rec.url, rec.nom, rec.image, rec.portions, rec.temps,
          JSON.stringify(rec.ingredients), JSON.stringify(rec.etapes), horodatageTexte(new Date()), '', '', '', '', rec.rendement]])
          .then(function () { return { recette: rec, deja: false }; });
      });
    });
  }

  /* ---------------------------------------------------------------- Modifications (passent par la file d'attente) */
  function ecrirePlanning(liste) {
    var lignes = (liste || []).filter(function (p) { return p && p.date && p.id; })
      .sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; })
      .map(function (p) { return [String(p.date), String(p.id), Number(p.personnes) || PERSONNES_DEFAUT, p.repas === 'midi' ? 'midi' : 'soir']; });
    return viderPlage(F_PLANNING, 'A2:D').then(function () {
      var data = [{ range: plage(F_PLANNING, 'D1'), values: [['repas']] }];
      if (lignes.length) data.push({ range: plage(F_PLANNING, 'A2:D' + (lignes.length + 1)), values: lignes });
      return ecrirePlusieurs(data);
    });
  }
  function ecrireReglages(o) {
    return lireValeurs(F_REGLAGES, 'A2:B').then(function (l) {
      var maj = [], nouveaux = [];
      Object.keys(o).forEach(function (cle) {
        var i = -1;
        l.forEach(function (x, k) { if (i < 0 && texte(x[0]) === cle) i = k; });
        if (i >= 0) maj.push({ range: plage(F_REGLAGES, 'B' + (i + 2)), values: [[String(o[cle])]] });
        else nouveaux.push([cle, String(o[cle])]);
      });
      return (maj.length ? ecrirePlusieurs(maj) : Promise.resolve()).then(function () {
        return nouveaux.length ? ajouterLignes(F_REGLAGES, 'A:B', nouveaux) : null;
      });
    });
  }
  function lignesRayons(rayons) {
    return (rayons || []).map(function (r) { return [String(r.nom || '').trim(), String(r.emoji || '🛒'), String(r.motsTexte || '')]; })
      .filter(function (r) { return r[0]; });
  }
  function ecrireRayons(lignes) {
    return viderPlage(F_RAYONS, 'A2:C').then(function () {
      return lignes.length ? ecrireValeurs(F_RAYONS, 'A2:C' + (lignes.length + 1), lignes) : null;
    });
  }
  function ecrirePlacard(liste) {
    var l = (liste || []).map(function (x) { return [String(x).trim()]; }).filter(function (x) { return x[0]; });
    return viderPlage(F_PLACARD, 'A2:A').then(function () {
      return l.length ? ecrireValeurs(F_PLACARD, 'A2:A' + (l.length + 1), l) : null;
    });
  }

  var OPERATIONS = {
    enregistrerPlanning: ecrirePlanning,
    supprimerRecette: function (id) {
      id = String(id);
      return supprimerLignes(F_RECETTES, 'A2:A', function (l) { return texte(l[0]) === id; })
        .then(function () { return lireValeurs(F_PLANNING, 'A2:D'); })
        .then(function (l) {
          var p = l.filter(function (x) { return texte(x[0]) && texte(x[1]); }).map(lignePlanning);
          var reste = p.filter(function (x) { return x.id !== id; });
          return reste.length === p.length ? null : ecrirePlanning(reste);
        });
    },
    noterCuisine: function (date, id, nom, personnes) {
      date = String(date); id = String(id);
      return lireValeurs(F_HISTORIQUE, 'A2:B').then(function (l) {
        if (l.some(function (x) { return dateTexte(x[0]) === date && texte(x[1]) === id; })) return null;
        return ajouterLignes(F_HISTORIQUE, 'A:D', [[date, id, String(nom || ''), Number(personnes) || PERSONNES_DEFAUT]]);
      });
    },
    retirerCuisine: function (date, id) {
      return supprimerLignes(F_HISTORIQUE, 'A2:B', function (x) { return dateTexte(x[0]) === String(date) && texte(x[1]) === String(id); });
    },
    enregistrerNote: function (id, note) { return OPERATIONS.majRecette(id, { note: String(note || '').slice(0, 2000) }); },
    /* Recette écrite à la main (ou copie) : ajoutée en bas de l'onglet Recettes */
    ajouterRecette: function (rec) {
      return lireValeurs(F_RECETTES, 'A2:A').then(function (ids) {
        if (ids.some(function (l) { return texte(l[0]) === rec.id; })) return null;
        return ecrirePlusieurs([{ range: plage(F_RECETTES, 'K1:N1'), values: [['favori', 'etoiles', 'categories', 'rendement']] }]).then(function () {
          return ajouterLignes(F_RECETTES, 'A:N', [[rec.id, rec.url || '', rec.nom, rec.image || '', Number(rec.portions) || 2, rec.temps || '',
            JSON.stringify(rec.ingredients || []), JSON.stringify(rec.etapes || []), horodatageTexte(new Date()), rec.note || '',
            rec.favori ? 'oui' : '', rec.etoiles || '', (rec.categories || []).join(', '), rec.rendement || '']]);
        });
      });
    },
    /* Modifie certains champs d'une recette : { nom, image, portions, temps, ingredients, etapes, note, favori, etoiles, categories } */
    majRecette: function (id, champs) {
      return lireValeurs(F_RECETTES, 'A2:A').then(function (l) {
        var i = -1;
        l.forEach(function (x, k) { if (i < 0 && texte(x[0]) === String(id)) i = k; });
        if (i < 0) return null;
        var data = [{ range: plage(F_RECETTES, 'J1:N1'), values: [['note', 'favori', 'etoiles', 'categories', 'rendement']] }];
        Object.keys(champs || {}).forEach(function (k) {
          if (!COLONNE[k]) return;
          var v = champs[k];
          if (k === 'ingredients' || k === 'etapes') v = JSON.stringify(v || []);
          else if (k === 'favori') v = v ? 'oui' : '';
          else if (k === 'categories') v = (v || []).join(', ');
          else if (k === 'portions' || k === 'etoiles') v = Number(v) || '';
          else v = String(v == null ? '' : v).slice(0, 49000);
          data.push({ range: plage(F_RECETTES, COLONNE[k] + (i + 2)), values: [[v]] });
        });
        return ecrirePlusieurs(data);
      });
    },
    /* Une ligne de l'onglet Courses : valeur vide = on l'enlève */
    marquerCourse: function (type, cle, valeur, nom, qte) {
      return lireValeurs(F_COURSES, 'A2:B').then(function (l) {
        var lignes = [];
        l.forEach(function (x, k) { if (texte(x[0]) === type && texte(x[1]) === cle) lignes.push(k); });
        var maj = horodatageTexte(new Date());
        if (!valeur) {
          if (!lignes.length) return null;
          return majFeuille(CTX.id, lignes.reverse().map(function (k) {
            return { deleteDimension: { range: { sheetId: CTX.onglets[F_COURSES], dimension: 'ROWS', startIndex: k + 1, endIndex: k + 2 } } };
          }));
        }
        var ligne = [type, cle, String(valeur), nom || '', qte || '', maj];
        if (lignes.length) return ecrireValeurs(F_COURSES, 'A' + (lignes[0] + 2) + ':F' + (lignes[0] + 2), [ligne]);
        return ajouterLignes(F_COURSES, 'A:F', [ligne]);
      });
    },
    /* Nouvelle liste : on oublie ce qui a été coché et les articles libres déjà pris */
    viderCourses: function () {
      return lireValeurs(F_COURSES, 'A2:C').then(function (l) {
        var pris = {};
        l.forEach(function (x) { if (texte(x[0]) === 'pris' && texte(x[2])) pris[texte(x[1])] = true; });
        var req = [];
        for (var k = l.length - 1; k >= 0; k--) {
          var t = texte(l[k][0]);
          if (t === 'pris' || t === 'achat' || t === 'exclu' || (t === 'libre' && pris['libre|' + texte(l[k][1])])) {
            req.push({ deleteDimension: { range: { sheetId: CTX.onglets[F_COURSES], dimension: 'ROWS', startIndex: k + 1, endIndex: k + 2 } } });
          }
        }
        return req.length ? majFeuille(CTX.id, req) : null;
      });
    },
    enregistrerReglage: function (cle, valeur) {
      var o = {}; o[cle] = typeof valeur === 'string' ? valeur : JSON.stringify(valeur);
      return ecrireReglages(o);
    },
    enregistrerPersonnesDefaut: function (n) {
      return ecrireReglages({ personnesDefaut: Math.max(1, Math.min(12, Number(n) || PERSONNES_DEFAUT)) });
    },
    enregistrerRayons: function (rayons) { return ecrireRayons(lignesRayons(rayons)); },
    enregistrerPlacard: ecrirePlacard
  };

  /* File d'attente : une modification à la fois, dans l'ordre, gardée sur le téléphone si pas de réseau */
  var file = lire('file', []) || [], enMarche = null, actif = null, horsLigne = false, ecouteurs = [];
  function signaler(erreurOp) {
    var etat = { attente: file.length, horsLigne: horsLigne, enCours: !!enMarche, erreur: erreurOp || null };
    ecouteurs.forEach(function (f) { try { f(etat); } catch (e) {} });
  }
  function sauverFile() { ecrire('file', file.length ? file : null); }
  function mettreEnFile(nom, args) {
    var dernier = file[file.length - 1];
    var remplace = dernier && dernier !== actif && dernier.nom === nom && dernier.sheet === idSheet() &&
      (nom === 'enregistrerPlanning' || nom === 'enregistrerRayons' || nom === 'enregistrerPlacard' ||
       (nom === 'marquerCourse' && dernier.args[0] === args[0] && dernier.args[1] === args[1]));
    if (remplace) dernier.args = args;
    else file.push({ nom: nom, args: args, sheet: idSheet() });
    sauverFile();
    return viderFile();
  }
  function viderFile() {
    if (enMarche) return enMarche;
    function suivant() {
      if (!file.length) return true;
      var op = file[0];
      if (op.sheet !== idSheet() || !OPERATIONS[op.nom]) { file.shift(); sauverFile(); return suivant(); }
      actif = op; signaler();
      return OPERATIONS[op.nom].apply(null, op.args || []).then(function () {
        actif = null; horsLigne = false;
        if (file[0] === op) file.shift();
        sauverFile();
        return suivant();
      }, function (e) {
        actif = null;
        if (e.reseau) { horsLigne = true; return false; }
        if (e.code === 'connexion' || e.code === 'aucune') throw e;
        if (file[0] === op) file.shift();
        sauverFile(); signaler(e);
        return suivant();
      });
    }
    enMarche = Promise.resolve().then(suivant).then(function (r) { enMarche = null; signaler(); return r; },
      function (e) { enMarche = null; signaler(); throw e; });
    signaler();
    return enMarche;
  }
  window.addEventListener('online', function () { if (file.length) viderFile().catch(function () {}); });

  /* ---------------------------------------------------------------- Assistant, foyer */
  function terminerConfiguration(choix) {
    choix = choix || {};
    var o = { personnesDefaut: Math.max(1, Math.min(12, Number(choix.personnes) || PERSONNES_DEFAUT)) };
    if (choix.prenom) o.prenom = String(choix.prenom).trim().slice(0, 40);
    return ecrireReglages(o)
      .then(function () { return choix.modele && MODELES[choix.modele] ? ecrireRayons(MODELES[choix.modele]) : null; })
      .then(function () { return choix.placard ? ecrirePlacard(choix.placard) : null; })
      .then(function () { return ecrireReglages({ configure: 'oui' }); })
      .then(donnees);
  }
  function partagerFoyer(email) {
    email = String(email || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(email)) return Promise.reject(erreur('Adresse e-mail incorrecte.'));
    return preparer().then(function () {
      var res = { lien: C.ADRESSE + '?foyer=' + CTX.id, sheet: urlSheet(CTX.id), partage: true };
      return gapi('POST', DRIVE + '/' + CTX.id + '/permissions?sendNotificationEmail=false&fields=id', { role: 'writer', type: 'user', emailAddress: email })
        .then(function () { return res; }, function (e) { if (e.reseau || e.code === 'connexion') throw e; res.partage = false; return res; });
    });
  }
  function rejoindreFoyer(lien) {
    var id = idDepuisLien(lien), c = Auth.compte() || {};
    if (!id) return Promise.reject(erreur('Je ne trouve pas d’invitation ni de lien de Google Sheet dans ce texte.'));
    return gapi('GET', SHEETS + '/' + id + '?fields=spreadsheetId').catch(function (e) {
      if (e.status === 403 || e.status === 404) {
        throw erreur('Tu n’as pas encore accès à cette liste. Demande à la personne de la partager avec ton adresse Google' + (c.email ? ' (' + c.email + ')' : '') + ', puis réessaie.');
      }
      throw e;
    }).then(function () {
      var actuel = idSheet();
      if (actuel !== id) {
        if (actuel && !lire('sheetIdAvant', '')) ecrire('sheetIdAvant', actuel);
        ecrire('sheetId', id);
      }
      CTX = null;
      return donnees();
    });
  }
  function quitterFoyer() {
    var avant = lire('sheetIdAvant', '');
    ecrire('sheetIdAvant', null);
    ecrire('sheetId', avant || null);
    CTX = null;
    return avant ? donnees() : Promise.reject(erreur('Aucune bibliothèque choisie.', 'aucune'));
  }

  /* ---------------------------------------------------------------- Ce que voit l'interface */
  window.Donnees = {
    Auth: Auth,
    pret: !/A_REMPLACER/.test(C.CLIENT_ID + C.LECTEUR),
    aBibliotheque: function () { return !!idSheet(); },
    donnees: donnees,
    creerBibliotheque: creerBibliotheque,
    importerRecette: importerRecette,
    terminerConfiguration: terminerConfiguration,
    partagerFoyer: partagerFoyer,
    rejoindreFoyer: rejoindreFoyer,
    quitterFoyer: quitterFoyer,
    estEcriture: function (nom) { return !!OPERATIONS[nom]; },
    relireRecette: function (url) { return lecteur({ action: 'lire', url: url }).then(function (r) { return r.recette; }); },
    lireCourses: function () { return lireValeurs(F_COURSES, 'A2:F').then(lireCoursesLignes); },
    lireIngredient: lireIngredient_,
    ecrire: function (nom, args) { return mettreEnFile(nom, args); },
    viderFile: viderFile,
    attente: function () { return file.length; },
    surEtat: function (f) { ecouteurs.push(f); },
    rayonsDuModele: function (nom) { return (MODELES[nom] || []).map(rayonObjet); },
    lignesRayons: lignesRayons,
    idDepuisLien: idDepuisLien,
    lireCache: function () { var id = idSheet(); return id ? lire('cache.' + id, null) : null; },
    ecrireCache: function (d) { var id = idSheet(); if (id && d) ecrire('cache.' + id, d); },
    memoire: { lire: lire, ecrire: ecrire }
  };
})();
