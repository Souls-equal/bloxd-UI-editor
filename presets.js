/*
 * Bloxd UI Editor — presets.js
 * Fabrique de projets, d'écrans et d'éléments réutilisée par l'éditeur
 * et par les tests (Node). Aucun accès DOM ici.
 */
(function (global) {
  "use strict";

  var counter = 0;
  function uid(prefix) {
    counter += 1;
    return prefix + "_" + Date.now().toString(36) + "_" + counter + "_" + Math.random().toString(36).slice(2, 6);
  }

  function elementDefaults(type) {
    switch (type) {
      case "button":
        return {
          type: "button", name: "Bouton", x: 0, y: 0, w: 3.3, h: 0.78, depth: 0.16,
          fill: "#0c1b33", borderEnabled: true, borderColor: "#273e5e", borderSize: 0.125,
          emissive: 0.55, label: "BOUTON", labelSize: 38, labelColor: "#f4f8ff",
          labelBold: true, labelOffsetY: 0, locked: false,
          actionType: "none", actionTarget: "", customCode: "", clickPad: 0.15
        };
      case "panel":
        return {
          type: "panel", name: "Panneau", x: 0, y: 0, w: 4.4, h: 2.8, depth: 0.2,
          fill: "#081429", borderEnabled: true, borderColor: "#274060", borderSize: 0.1,
          emissive: 0.45, label: "", labelSize: 44, labelColor: "#edf5ff",
          labelBold: true, labelOffsetY: 0.9, locked: false,
          actionType: "none", actionTarget: "", customCode: "", clickPad: 0
        };
      case "text":
        return {
          type: "text", name: "Texte", x: 0, y: 0, w: 3, h: 0.6, depth: 0.001,
          fill: "#000000", borderEnabled: false, borderColor: "#000000", borderSize: 0,
          emissive: 0, label: "Texte", labelSize: 40, labelColor: "#f4f8ff",
          labelBold: true, labelOffsetY: 0, locked: false,
          actionType: "none", actionTarget: "", customCode: "", clickPad: 0
        };
      case "decor":
        return {
          type: "decor", name: "Barre décorative", x: 0, y: 0, w: 0.9, h: 0.04, depth: 0.025,
          fill: "#4b97da", borderEnabled: false, borderColor: "#4b97da", borderSize: 0,
          emissive: 0.55, label: "", labelSize: 30, labelColor: "#f4f8ff",
          labelBold: true, labelOffsetY: 0, locked: false,
          actionType: "none", actionTarget: "", customCode: "", clickPad: 0
        };
      default:
        return elementDefaults("panel");
    }
  }

  function makeElement(type, overrides) {
    var el = elementDefaults(type || "panel");
    el.id = uid("el");
    if (overrides) {
      for (var k in overrides) {
        if (Object.prototype.hasOwnProperty.call(overrides, k)) el[k] = overrides[k];
      }
    }
    if (!el.id || el.id.indexOf("el_") !== 0) el.id = uid("el");
    return el;
  }

  function makeScreen(name, elements) {
    return {
      id: uid("screen"),
      name: name || "Nouvel écran",
      elements: elements || []
    };
  }

  function defaultSettings() {
    return {
      planeY: 9,
      planeZ: 8,
      camera: [0, 9, 0],
      lookAt: [0, 9, 8],
      playerPos: [0, 7.4, 0],
      spawnPos: [0, 5, 0],
      fov: 65,
      blendMs: 700,
      hideHud: true,
      textLift: -0.55,
      renderStyle: "boxes"
    };
  }

  /* Traduction des contenus intégrés (projet par défaut, templates) :
     correspondance exacte FR -> EN appliquée aux champs name/label/
     customCode des projets construits ici, quand lang === "en".
     Le contenu utilisateur existant n'est jamais traduit. */
  var STRINGS_EN = {
    "Mon Menu Bloxd": "My Bloxd Menu",
    "Mon Menu": "My Menu",
    "Nouveau projet": "New project",
    "Principal": "Main",
    "Crédits": "Credits",
    "Titre": "Title",
    "Accent titre": "Title accent",
    "Bouton PLAY": "PLAY button",
    "Bouton CREDITS": "CREDITS button",
    "Panneau crédits": "Credits panel",
    "Accent crédits": "Credits accent",
    "Texte crédits 1": "Credits text 1",
    "Texte crédits 2": "Credits text 2",
    "Merci de jouer !": "Thanks for playing!",
    "Menu créé avec Bloxd UI Editor": "Menu created with Bloxd UI Editor",
    "Bouton BACK": "BACK button",
    "Boutique": "Shop",
    "Fond boutique": "Shop background",
    "Titre boutique": "Shop title",
    "Accent boutique": "Shop accent",
    "Épée en diamant": "Diamond sword",
    "Acheter 1": "Buy 1",
    "Acheter 2": "Buy 2",
    "Acheter 3": "Buy 3",
    "ACHETER": "BUY",
    "api.log(\"Achat : Épée en diamant\")": "api.log(\"Purchase: Diamond sword\")",
    "Bouclier renforcé": "Reinforced shield",
    "api.log(\"Achat : Bouclier renforcé\")": "api.log(\"Purchase: Reinforced shield\")",
    "Potion de soin x3": "Healing potion x3",
    "api.log(\"Achat : Potion de soin\")": "api.log(\"Purchase: Healing potion\")",
    "Retour boutique": "Shop back",
    "RETOUR": "BACK",
    "Paramètres": "Settings",
    "Fond paramètres": "Settings background",
    "Titre paramètres": "Settings title",
    "Accent paramètres": "Settings accent",
    "Libellé musique": "Music label",
    "Musique": "Music",
    "Musique ON/OFF": "Music ON/OFF",
    "ACTIVÉ": "ON",
    "// Bascule ta variable musique ici\napi.log(\"Musique : basculée\")": "// Toggle your music variable here\napi.log(\"Music: toggled\")",
    "Libellé qualité": "Quality label",
    "Qualité": "Quality",
    "Qualité bouton": "Quality button",
    "HAUTE": "HIGH",
    "api.log(\"Qualité : haute\")": "api.log(\"Quality: high\")",
    "Libellé volume": "Volume label",
    "Volume bouton": "Volume button",
    "api.log(\"Volume réglé\")": "api.log(\"Volume set\")",
    "Retour paramètres": "Settings back",
    "Fond pause": "Pause background",
    "Titre pause": "Pause title",
    "Accent pause": "Pause accent",
    "Reprendre": "Resume",
    "REPRENDRE": "RESUME",
    "Retour menu pause": "Pause back to menu",
    "MENU PRINCIPAL": "MAIN MENU",
    "Fond Knight": "Knight background",
    "Pointe épée": "Sword tip",
    "Bouclier 1G": "Shield 1L",
    "Bouclier 1D": "Shield 1R",
    "Bouclier 2G": "Shield 2L",
    "Bouclier 2D": "Shield 2R",
    "Bouclier 3G": "Shield 3L",
    "Bouclier 3D": "Shield 3R",
    "Lame": "Blade",
    "Garde": "Guard",
    "Poignée": "Grip",
    "Pommeau": "Pommel",
    "Titre Knight": "Knight title",
    "Sous-titre Knight": "Knight subtitle",
    "Lieu Château": "Location Castle",
    "Lieu Lac gelé": "Location Frozen Lake",
    "Lieu Tour": "Location Tower",
    "Description lieu": "Location description",
    "Réglage musique": "Music setting",
    "Réglage sons": "Sound setting",
    "Réglage difficulté": "Difficulty setting",
    "// Bascule ta variable musique ici\napi.log(\"Musique basculée\")": "// Toggle your music variable here\napi.log(\"Music toggled\")",
    "api.log(\"Sons de clic basculés\")": "api.log(\"Click sounds toggled\")",
    "api.log(\"Difficulté suivante\")": "api.log(\"Next difficulty\")",
    "Texte aide": "Help text",
    "Texte crédits": "Credits text"
  };

  function translateBuiltIn(obj, lang) {
    if (lang !== "en") return obj;
    (function walk(v) {
      if (Array.isArray(v)) { v.forEach(walk); return; }
      if (v && typeof v === "object") {
        Object.keys(v).forEach(function (k) {
          if ((k === "name" || k === "label" || k === "customCode") &&
              typeof v[k] === "string" && STRINGS_EN[v[k]]) {
            v[k] = STRINGS_EN[v[k]];
          } else {
            walk(v[k]);
          }
        });
      }
    })(obj);
    return obj;
  }

  /* Le menu d'exemple fourni par l'utilisateur, recréé en coordonnées centrées (0,0). */
  function createDefaultProject(lang) {
    var main = makeScreen("Principal");
    var credits = makeScreen("Crédits");
    credits.id = main.id + "_credits_name"; // remplacé ci-dessous par un vrai slug stable ? non : on garde uid unique
    credits.id = uid("screen");

    main.elements = [
      makeElement("text", { name: "Titre", x: 0, y: 1.95, w: 4, h: 0.8, label: "Placeholder", labelSize: 52, labelColor: "#edf5ff" }),
      makeElement("decor", { name: "Accent titre", x: 0, y: 1.42, w: 0.9, h: 0.035 }),
      makeElement("button", { name: "Bouton PLAY", x: 0, y: 0.7, w: 3.55, h: 0.96, label: "PLAY", labelSize: 38, actionType: "start", clickPad: 0.3 }),
      makeElement("button", { name: "Bouton CREDITS", x: 0, y: -0.6, w: 3.55, h: 0.96, label: "CREDITS", labelSize: 36, actionType: "goto", actionTarget: credits.id, clickPad: 0.3 })
    ];

    credits.elements = [
      makeElement("panel", { name: "Panneau crédits", x: 0, y: 0.05, w: 5.15, h: 3.55, label: "Placeholder", labelSize: 44, labelOffsetY: 0.95 }),
      makeElement("decor", { name: "Accent crédits", x: 0, y: 0.52, w: 0.85, h: 0.035 }),
      makeElement("text", { name: "Texte crédits 1", x: 0, y: 0.05, w: 4, h: 0.5, label: "Merci de jouer !", labelSize: 34, labelColor: "#d7e6f7" }),
      makeElement("text", { name: "Texte crédits 2", x: 0, y: -0.35, w: 4, h: 0.5, label: "Menu créé avec Bloxd UI Editor", labelSize: 26, labelColor: "#9db8d6" }),
      makeElement("button", { name: "Bouton BACK", x: 0, y: -1.2, w: 1.95, h: 0.68, label: "BACK", labelSize: 28, actionType: "goto", actionTarget: main.id, clickPad: 0.25 })
    ];

    var built = {
      app: "bloxd-ui-editor",
      version: 3,
      name: "Mon Menu Bloxd",
      settings: defaultSettings(),
      startScreenId: main.id,
      screens: [main, credits]
    };
    return translateBuiltIn(built, lang);
  }

  function createEmptyProject(lang) {
    var s = makeScreen("Principal");
    s.elements = [
      makeElement("text", { name: "Titre", x: 0, y: 1.2, label: "Mon Menu", labelSize: 52 })
    ];
    var built = {
      app: "bloxd-ui-editor",
      version: 3,
      name: "Nouveau projet",
      settings: defaultSettings(),
      startScreenId: s.id,
      screens: [s]
    };
    return translateBuiltIn(built, lang);
  }

  /* ---------- Templates d'écrans ajoutables au projet courant ---------- */

  function shopScreen(homeId) {
    var s = makeScreen("Boutique");
    s.elements = [
      makeElement("panel", { name: "Fond boutique", x: 0, y: 0, w: 5.6, h: 3.9 }),
      makeElement("text", { name: "Titre boutique", x: 0, y: 1.55, label: "Boutique", labelSize: 48 }),
      makeElement("decor", { name: "Accent boutique", x: 0, y: 1.15, w: 0.9, h: 0.04 }),
      makeElement("text", { name: "Item 1", x: -1.5, y: 0.55, label: "Épée en diamant", labelSize: 30, labelColor: "#d7e6f7" }),
      makeElement("button", { name: "Acheter 1", x: 1.65, y: 0.55, w: 1.9, h: 0.62, label: "ACHETER", labelSize: 26, actionType: "custom", customCode: "api.log(\"Achat : Épée en diamant\")" }),
      makeElement("text", { name: "Item 2", x: -1.5, y: -0.25, label: "Bouclier renforcé", labelSize: 30, labelColor: "#d7e6f7" }),
      makeElement("button", { name: "Acheter 2", x: 1.65, y: -0.25, w: 1.9, h: 0.62, label: "ACHETER", labelSize: 26, actionType: "custom", customCode: "api.log(\"Achat : Bouclier renforcé\")" }),
      makeElement("text", { name: "Item 3", x: -1.5, y: -1.05, label: "Potion de soin x3", labelSize: 30, labelColor: "#d7e6f7" }),
      makeElement("button", { name: "Acheter 3", x: 1.65, y: -1.05, w: 1.9, h: 0.62, label: "ACHETER", labelSize: 26, actionType: "custom", customCode: "api.log(\"Achat : Potion de soin\")" }),
      makeElement("button", { name: "Retour boutique", x: 0, y: -1.7, w: 1.9, h: 0.6, label: "RETOUR", labelSize: 26, actionType: "goto", actionTarget: homeId || "" })
    ];
    return s;
  }

  function settingsScreen(homeId) {
    var s = makeScreen("Paramètres");
    s.elements = [
      makeElement("panel", { name: "Fond paramètres", x: 0, y: 0, w: 5.2, h: 3.8 }),
      makeElement("text", { name: "Titre paramètres", x: 0, y: 1.45, label: "Paramètres", labelSize: 46 }),
      makeElement("decor", { name: "Accent paramètres", x: 0, y: 1.08, w: 0.9, h: 0.04 }),
      makeElement("text", { name: "Libellé musique", x: -1.4, y: 0.55, label: "Musique", labelSize: 32, labelColor: "#d7e6f7" }),
      makeElement("button", { name: "Musique ON/OFF", x: 1.5, y: 0.55, w: 2.1, h: 0.62, label: "ACTIVÉ", labelSize: 26, actionType: "custom", customCode: "// Bascule ta variable musique ici\napi.log(\"Musique : basculée\")" }),
      makeElement("text", { name: "Libellé qualité", x: -1.4, y: -0.3, label: "Qualité", labelSize: 32, labelColor: "#d7e6f7" }),
      makeElement("button", { name: "Qualité bouton", x: 1.5, y: -0.3, w: 2.1, h: 0.62, label: "HAUTE", labelSize: 26, actionType: "custom", customCode: "api.log(\"Qualité : haute\")" }),
      makeElement("text", { name: "Libellé volume", x: -1.4, y: -1.15, label: "Volume", labelSize: 32, labelColor: "#d7e6f7" }),
      makeElement("button", { name: "Volume bouton", x: 1.5, y: -1.15, w: 2.1, h: 0.62, label: "80 %", labelSize: 26, actionType: "custom", customCode: "api.log(\"Volume réglé\")" }),
      makeElement("button", { name: "Retour paramètres", x: 0, y: -1.75, w: 1.9, h: 0.6, label: "RETOUR", labelSize: 26, actionType: "goto", actionTarget: homeId || "" })
    ];
    return s;
  }

  function pauseScreen(homeId) {
    var s = makeScreen("Pause");
    s.elements = [
      makeElement("panel", { name: "Fond pause", x: 0, y: 0, w: 4.2, h: 3.2 }),
      makeElement("text", { name: "Titre pause", x: 0, y: 1.05, label: "Pause", labelSize: 48 }),
      makeElement("decor", { name: "Accent pause", x: 0, y: 0.68, w: 0.8, h: 0.04 }),
      makeElement("button", { name: "Reprendre", x: 0, y: 0.05, w: 2.9, h: 0.8, label: "REPRENDRE", labelSize: 30, actionType: "start", clickPad: 0.25 }),
      makeElement("button", { name: "Retour menu pause", x: 0, y: -0.95, w: 2.9, h: 0.8, label: "MENU PRINCIPAL", labelSize: 28, actionType: "goto", actionTarget: homeId || "", clickPad: 0.25 })
    ];
    return s;
  }

  /* Menu « Knight Fall » : blason en barres, colonne de boutons et fenêtres,
     dans l'esprit du script multilineTextBox fourni par l'utilisateur.
     Pensé pour le style de rendu « textboxes » (activé à l'ajout). */
  function knightScreens(lang) {
    var gold = "#e8b84a", navy = "#0e1b3f", silver = "#dbe4f3";
    function bar(name, x, y, w, h, fill) {
      return makeElement("decor", { name: name, x: x, y: y, w: w, h: h, fill: fill, borderEnabled: false });
    }
    var CX = -3.7;
    var main = makeScreen("Knight Fall");
    var places = makeScreen("Locations");
    var settings = makeScreen("Settings");
    var howto = makeScreen("How to play");
    var credits = makeScreen("Credits");
    function menuButton(name, y, label, fill, target) {
      return makeElement("button", {
        name: name, x: CX, y: y, w: 3.6, h: 0.4, fill: fill,
        borderEnabled: true, borderColor: "#41599e", borderSize: 0.04,
        label: label, labelSize: 20, actionType: "goto", actionTarget: target
      });
    }
    main.elements = [
      makeElement("panel", { name: "Fond Knight", x: -2.3, y: 0, w: 7.0, h: 6.2, fill: navy, borderEnabled: true, borderColor: gold, borderSize: 0.07, emissive: 0.25 }),
      bar("Pointe épée", CX, 2.78, 0.62, 0.3, "#9fadc9"),
      bar("Rim 1", CX, 2.48, 3.0, 0.26, gold),
      bar("Bouclier 1G", CX - 0.78, 2.48, 1.42, 0.22, "#8f1c2e"),
      bar("Bouclier 1D", CX + 0.78, 2.48, 1.42, 0.22, "#c22f42"),
      bar("Rim 2", CX, 2.2, 2.4, 0.22, gold),
      bar("Bouclier 2G", CX - 0.62, 2.2, 1.14, 0.19, "#8f1c2e"),
      bar("Bouclier 2D", CX + 0.62, 2.2, 1.14, 0.19, "#c22f42"),
      bar("Rim 3", CX, 1.94, 1.65, 0.22, gold),
      bar("Bouclier 3G", CX - 0.42, 1.94, 0.78, 0.19, "#8f1c2e"),
      bar("Bouclier 3D", CX + 0.42, 1.94, 0.78, 0.19, "#c22f42"),
      bar("Lame", CX, 1.42, 0.75, 0.72, silver),
      bar("Garde", CX, 1.0, 2.4, 0.24, gold),
      bar("Poignée", CX, 0.72, 0.75, 0.24, "#6e4326"),
      bar("Pommeau", CX, 0.48, 0.75, 0.18, gold),
      makeElement("text", { name: "Titre Knight", x: CX, y: 0.08, w: 5.2, h: 0.62, label: "KNIGHT FALL", labelSize: 44, labelColor: "#ffffff" }),
      makeElement("text", { name: "Sous-titre Knight", x: CX, y: -0.38, w: 4.2, h: 0.4, label: "a world of ice", labelSize: 22, labelColor: "#8fb3ff" }),
      makeElement("button", { name: "Knight PLAY", x: CX, y: -0.92, w: 3.6, h: 0.55, fill: "#d22a39", borderEnabled: true, borderColor: gold, borderSize: 0.055, label: "PLAY", labelSize: 34, actionType: "start", clickPad: 0.2 }),
      menuButton("Knight LOCATIONS", -1.62, "LOCATIONS", "#1d3068", places.id),
      menuButton("Knight SETTINGS", -2.1, "SETTINGS", "#1d3068", settings.id),
      menuButton("Knight HOW TO PLAY", -2.58, "HOW TO PLAY", "#1d3068", howto.id),
      menuButton("Knight CREDITS", -3.02, "CREDITS", "#1d3068", credits.id)
    ];
    function windowScreen(scr, title, rows) {
      scr.elements = [
        makeElement("panel", {
          name: (lang === "en" ? "Window " : "Fenêtre ") + title, x: 0.9, y: 0.05, w: 5.6, h: 4.7, fill: "#132350",
          borderEnabled: true, borderColor: gold, borderSize: 0.06,
          label: title.toUpperCase(), labelSize: 30, labelColor: "#ffffff", labelOffsetY: 1.95
        }),
        makeElement("button", { name: (lang === "en" ? "Close " : "Fermer ") + title, x: 3.28, y: 2.02, w: 0.85, h: 0.45, fill: "#c62f3c", borderEnabled: false, label: "X", labelSize: 24, actionType: "goto", actionTarget: main.id })
      ].concat(rows);
      return scr;
    }
    function rowButton(name, y, label, fill, code) {
      return makeElement("button", {
        name: name, x: 0.9, y: y, w: 4.9, h: 0.45, fill: fill, borderEnabled: false,
        label: label, labelSize: 22, actionType: "custom", customCode: code
      });
    }
    windowScreen(places, "Locations", [
      rowButton("Lieu Château", 1.35, "Castle Gate", "#2f7a57", "api.log(\"Castle Gate : Where the night begins.\")"),
      rowButton("Lieu Lac gelé", 0.8, "Frozen Lake", "#1d3068", "api.log(\"Frozen Lake : Thin ice. Walk slowly.\")"),
      rowButton("Lieu Tour", 0.25, "Watch Tower", "#1d3068", "api.log(\"Watch Tower : See them coming first.\")"),
      makeElement("text", { name: "Description lieu", x: 0.9, y: -0.6, w: 4.9, h: 0.5, label: "Where the night begins.", labelSize: 20, labelColor: "#a9c6ff" })
    ]);
    windowScreen(settings, "Settings", [
      rowButton("Réglage musique", 1.35, "Music: On", "#2f7a57", "// Bascule ta variable musique ici\napi.log(\"Musique basculée\")"),
      rowButton("Réglage sons", 0.8, "Click sounds: On", "#2f7a57", "api.log(\"Sons de clic basculés\")"),
      rowButton("Réglage difficulté", 0.25, "Difficulty: Normal", "#1d3068", "api.log(\"Difficulté suivante\")")
    ]);
    windowScreen(howto, "How to play", [
      makeElement("text", { name: "Texte aide", x: 0.9, y: 0.55, w: 5.0, h: 3.2, label: "Press PLAY to begin.\nA click skips the intro.\nStay near your friends.\nHold the line till dawn.\nX closes a window.", labelSize: 24, labelColor: "#dbe4f3" })
    ]);
    windowScreen(credits, "Credits", [
      makeElement("text", { name: "Texte crédits", x: 0.9, y: 0.6, w: 5.0, h: 2.6, label: "KNIGHT FALL\nMade by I_am_Fridgee\nMusic: Frozen Skies\nby Adigold", labelSize: 26, labelColor: "#dbe4f3" })
    ]);
    return [main, places, settings, howto, credits];
  }

  function createTemplateScreens(kind, homeId, lang) {
    var screens = [];
    if (kind === "shop") screens = [shopScreen(homeId)];
    else if (kind === "settings") screens = [settingsScreen(homeId)];
    else if (kind === "pause") screens = [pauseScreen(homeId)];
    else if (kind === "knight") screens = knightScreens(lang);
    return translateBuiltIn(screens, lang);
  }

  /* Remplit les champs manquants (anciens fichiers / import) sans écraser l'existant. */
  function normalizeProject(p) {
    if (!p || typeof p !== "object") return null;
    var out = {
      app: "bloxd-ui-editor",
      version: 1,
      name: (typeof p.name === "string" && p.name) ? p.name : "Mon Menu Bloxd",
      settings: defaultSettings(),
      startScreenId: p.startScreenId || "",
      screens: []
    };
    if (p.settings) {
      for (var k in out.settings) {
        if (Object.prototype.hasOwnProperty.call(p.settings, k)) out.settings[k] = p.settings[k];
      }
    }
    // v2 : les meshes Box Bloxd ont leur origine en bas du mesh (cf. codegen).
    // v3 : mesure en jeu (capture « Infos » / « Exit ») — le nametag Bloxd flotte
    // environ 0,5 unité au-dessus de la position de son mesh ; les anciennes
    // compensations positives (+0,13 puis +0,05) mettaient donc les textes trop
    // haut. On place désormais les meshes en dessous (valeur négative).
    var inVersion = parseInt(p.version, 10) || 1;
    out.version = Math.max(1, inVersion);
    if (inVersion < 2) {
      out.version = 2;
      if (out.settings.textLift === 0.13) out.settings.textLift = 0.05;
    }
    if (inVersion < 3) {
      out.version = 3;
      if (out.settings.textLift === 0.05 || out.settings.textLift === 0.13) out.settings.textLift = -0.55;
    }
    if (out.settings.renderStyle !== "textboxes") out.settings.renderStyle = "boxes";
    ["camera", "lookAt", "playerPos", "spawnPos"].forEach(function (key) {
      var v = out.settings[key];
      if (!Array.isArray(v) || v.length !== 3) out.settings[key] = defaultSettings()[key];
      else out.settings[key] = [num(v[0], 0), num(v[1], 9), num(v[2], 0)];
    });
    var screens = Array.isArray(p.screens) ? p.screens : [];
    out.screens = screens.map(function (s) {
      var els = Array.isArray(s.elements) ? s.elements : [];
      return {
        id: (s && s.id) ? String(s.id) : uid("screen"),
        name: (s && s.name) ? String(s.name) : "Écran",
        elements: els.map(function (raw) {
          var base = elementDefaults(raw && raw.type ? raw.type : "panel");
          var el = {};
          for (var kk in base) el[kk] = base[kk];
          if (raw) for (var k2 in raw) if (Object.prototype.hasOwnProperty.call(raw, k2)) el[k2] = raw[k2];
          el.id = (raw && raw.id) ? String(raw.id) : uid("el");
          if (["panel", "button", "text", "decor"].indexOf(el.type) === -1) el.type = "panel";
          el.locked = !!el.locked;
          el.isGroup = !!el.isGroup;
          el.x = num(el.x, 0); el.y = num(el.y, 0);
          el.w = Math.max(0.01, num(el.w, 1)); el.h = Math.max(0.01, num(el.h, 0.5));
          el.depth = Math.max(0.001, num(el.depth, 0.1));
          return el;
        })
      };
    });
    if (!out.screens.length) {
      var fresh = createEmptyProject();
      out.screens = fresh.screens;
      out.settings = fresh.settings;
    }
    var ids = {};
    out.screens.forEach(function (s) { ids[s.id] = true; });
    if (!ids[out.startScreenId]) out.startScreenId = out.screens[0].id;
    return out;
  }

  function num(v, fallback) {
    var n = parseFloat(v);
    return isFinite(n) ? n : fallback;
  }

  function slugify(text, fallback) {
    var s = String(text || "")
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .toLowerCase().replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "").replace(/_+/g, "_");
    if (!s) s = fallback || "element";
    if (/^[0-9]/.test(s)) s = "el_" + s;
    return s;
  }

  var api = {
    uid: uid,
    slugify: slugify,
    makeElement: makeElement,
    makeScreen: makeScreen,
    elementDefaults: elementDefaults,
    defaultSettings: defaultSettings,
    createDefaultProject: createDefaultProject,
    createEmptyProject: createEmptyProject,
    createTemplateScreens: createTemplateScreens,
    normalizeProject: normalizeProject
  };

  global.BloxdPresets = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
