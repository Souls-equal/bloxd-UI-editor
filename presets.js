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
          labelBold: true, labelOffsetY: 0,
          actionType: "none", actionTarget: "", customCode: "", clickPad: 0.15
        };
      case "panel":
        return {
          type: "panel", name: "Panneau", x: 0, y: 0, w: 4.4, h: 2.8, depth: 0.2,
          fill: "#081429", borderEnabled: true, borderColor: "#274060", borderSize: 0.1,
          emissive: 0.45, label: "", labelSize: 44, labelColor: "#edf5ff",
          labelBold: true, labelOffsetY: 0.9,
          actionType: "none", actionTarget: "", customCode: "", clickPad: 0
        };
      case "text":
        return {
          type: "text", name: "Texte", x: 0, y: 0, w: 3, h: 0.6, depth: 0.001,
          fill: "#000000", borderEnabled: false, borderColor: "#000000", borderSize: 0,
          emissive: 0, label: "Texte", labelSize: 40, labelColor: "#f4f8ff",
          labelBold: true, labelOffsetY: 0,
          actionType: "none", actionTarget: "", customCode: "", clickPad: 0
        };
      case "decor":
        return {
          type: "decor", name: "Barre décorative", x: 0, y: 0, w: 0.9, h: 0.04, depth: 0.025,
          fill: "#4b97da", borderEnabled: false, borderColor: "#4b97da", borderSize: 0,
          emissive: 0.55, label: "", labelSize: 30, labelColor: "#f4f8ff",
          labelBold: true, labelOffsetY: 0,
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
      textLift: -0.55
    };
  }

  /* Le menu d'exemple fourni par l'utilisateur, recréé en coordonnées centrées (0,0). */
  function createDefaultProject() {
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

    return {
      app: "bloxd-ui-editor",
      version: 3,
      name: "Mon Menu Bloxd",
      settings: defaultSettings(),
      startScreenId: main.id,
      screens: [main, credits]
    };
  }

  function createEmptyProject() {
    var s = makeScreen("Principal");
    s.elements = [
      makeElement("text", { name: "Titre", x: 0, y: 1.2, label: "Mon Menu", labelSize: 52 })
    ];
    return {
      app: "bloxd-ui-editor",
      version: 3,
      name: "Nouveau projet",
      settings: defaultSettings(),
      startScreenId: s.id,
      screens: [s]
    };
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

  function createTemplateScreens(kind, homeId) {
    if (kind === "shop") return [shopScreen(homeId)];
    if (kind === "settings") return [settingsScreen(homeId)];
    if (kind === "pause") return [pauseScreen(homeId)];
    return [];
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
