// Import Modules
import { MtAActorSheet } from "./actor-sheet.js";
import { MtAItemSheet } from "./item-sheet.js";
import { ItemMtA } from "./item.js";
import { ActorMtA } from "./actor.js";
import { DiceRollerDialogue } from "./dialogue-diceRoller.js";
import { registerSystemSettings } from "./settings.js";
import * as templates from "./templates.js";
import { MTA } from "./config.js";
import { TokenHotBar } from "./token-macrobar.js";
import { TokenMTA } from "./token.js";
import { WoDCombat } from "./combat.mjs";
import { WoDCombatant } from "./combatant.mjs";
import { WoDCombatTracker } from "./combat-tracker.mjs";

const DICE_ROLLER_MACRO_FLAG = "diceRoller";
const DICE_ROLLER_MACRO_IMG = "systems/WoD20/icons/gui/d10.svg";
const DICE_ROLLER_MACRO_COMMAND = "game.mta?.openDiceRoller?.();";

/* -------------------------------------------- */
/*  Foundry VTT Initialization                  */
/* -------------------------------------------- */

Hooks.once("init", async function () {
  // Foundry registers core.language and loads translations after init. Its saved client
  // preference still takes precedence; this only supplies WoD20's default language.
  if (game.i18n.lang !== "es") {
    game.i18n.lang = "es";
    game.i18n.defaultModule = "core";
  }

  console.log(`Initializing MtA System`);
  CONFIG.debug.hooks = false;

  CONFIG.MTA = MTA;
  CONFIG.TinyMCE.toolbar = CONFIG.TinyMCE.toolbar.replace("styles", "styles fontfamily forecolor backcolor");
  CONFIG.Combat.initiative.formula = "1d10 + @derivedTraits.initiativeMod.final";

  CONFIG.Item.documentClass = ItemMtA;
  CONFIG.Actor.documentClass = ActorMtA;
  CONFIG.Token.objectClass = TokenMTA;
  CONFIG.Combat.documentClass = WoDCombat;
  CONFIG.Combatant.documentClass = WoDCombatant;
  CONFIG.ui.combat = WoDCombatTracker;

  // V13+: Cambiar duración de activación de tooltips
  if (ui.tooltip) {
    ui.tooltip.constructor.TOOLTIP_ACTIVATION_MS = 0;
  }

  CONFIG.JournalEntry.noteIcons = {
    Airport: "systems/WoD20/icons/notes/airport.svg",
    Anchor: "icons/svg/anchor.svg",
    Bag: "systems/WoD20/icons/notes/bag.svg",
    Barracks: "systems/WoD20/icons/notes/barracks.svg",
    Book: "icons/svg/book.svg",
    Bridge: "icons/svg/bridge.svg",
    Cave: "icons/svg/cave.svg",
    Chest: "icons/svg/chest.svg",
    City: "systems/WoD20/icons/notes/city.svg",
    Computer: "systems/WoD20/icons/notes/computer.svg",
    House: "icons/svg/house.svg",
    Island: "icons/svg/island.svg",
    Key: "icons/svg/key.svg",
    Mountain: "icons/svg/mountain.svg",
    "Oak Tree": "icons/svg/oak.svg",
    Obelisk: "icons/svg/obelisk.svg",
    Pentagram: "systems/WoD20/icons/notes/pentagram.svg",
    Pin: "systems/WoD20/icons/notes/pin.svg",
    Portal: "systems/WoD20/icons/notes/portal.svg",
    Ruins: "icons/svg/ruins.svg",
    Shop: "systems/WoD20/icons/notes/shop.svg",
    Sign: "systems/WoD20/icons/notes/sign.svg",
    Skull: "icons/svg/skull.svg",
    Spell: "systems/WoD20/icons/notes/spell.svg",
    Spirit: "systems/WoD20/icons/notes/spirit.svg",
    Tankard: "icons/svg/tankard.svg",
    "Temple Gate": "systems/WoD20/icons/notes/temple-gate.svg",
    Totem: "systems/WoD20/icons/notes/totem.svg",
    Tower: "systems/WoD20/icons/notes/tower.svg",
    Trap: "icons/svg/trap.svg",
    Village: "icons/svg/village.svg"
  };

  // Registrar settings aquí (game ya existe)
  registerSystemSettings();
  game.mta = game.mta || {};
  game.mta.openDiceRoller = () => {
    const diceRoller = new DiceRollerDialogue({});
    diceRoller.render(true);
    return diceRoller;
  };

  // Registrar sheets
  foundry.documents.collections.Actors.unregisterSheet("core", foundry.appv1.sheets.ActorSheet);
  foundry.documents.collections.Actors.registerSheet("cod2e", MtAActorSheet, { makeDefault: true });
  foundry.documents.collections.Items.unregisterSheet("core", foundry.appv1.sheets.ItemSheet);
  foundry.documents.collections.Items.registerSheet("cod2e", MtAItemSheet, { makeDefault: true });

  // Preload Handlebars Templates
  templates.preloadHandlebarsTemplates();
  templates.registerHandlebarsHelpers();

  Hooks.on("renderChatMessage", (message, html, data) => {
    if (game.settings.get("mta", "autoCollapseItemDescription")) {
      html.find(".card-description").hide();
    }

    if (data.message.blind && !game.user.isGM) {
      html.find(".dice-formula").html(`???`);
      html.find(".dice-tooltip").html(``);
      let total = html.find(".dice-total");
      total.html(`?`);
      total.removeClass("exceptionalSuccess dramaticFailure");
    }

    const actor = game.actors.get(data.message.speaker.actor);
    const senderName = html.find(".message-sender");

    // 👇 Marcar mensajes según characterType
    if (actor) {
      const type = actor.system?.characterType || "mortal";
      html.addClass(`${type.toLowerCase()}-chat`);
    } else {
      html.addClass(`mortal-chat`);
    }

    if (actor && !actor.getUserLevel(game.user)) {
      if (
        actor.prototypeToken.displayName === CONST.TOKEN_DISPLAY_MODES.ALWAYS ||
        actor.prototypeToken.displayName === CONST.TOKEN_DISPLAY_MODES.HOVER
      ) {
        senderName.text(actor.prototypeToken.name);
      } else senderName.text("???");
    }

    if (actor && actor.isOwner) return;
    else if (game.user.isGM || data.author.id === game.user.id) return;

    const chatCard = html.find(".chat-card");
    if (chatCard.length === 0) return;

    const buttons = chatCard.find("button[data-action]");
    buttons.each((i, btn) => {
      btn.style.display = "none";
    });
  });

  // 2. Cuando se carga el chat completo (ej: al recargar Foundry)
  Hooks.on("renderChatLog", (app, html, data) => {
    html.find(".message").each((i, el) => {
      const msgId = el.dataset.messageId;
      const message = game.messages.get(msgId);
      if (!message) return;

      const actor = game.actors.get(message.speaker.actor);
      if (actor) {
        const type = actor.system?.characterType || "unknown";
        el.classList.add(`${type.toLowerCase()}-chat`);
      } else {
        el.classList.add(`unknown-chat`);
      }
    });
  });


});

/**
 * Localización de CONFIG
 */
Hooks.once("setup", function () {
  const toLocalize = [
    "attributes_physical",
    "attributes_social",
    "attributes_mental",
    "derivedTraits",
    "disciplines_common",
    "disciplines_unique",
    "vampire_traits",
    "scion_traits"
  ];

  const noSort = [
    "attributes_physical",
    "attributes_social",
    "attributes_mental",
    "derivedTraits"
  ];

  for (let o of toLocalize) {
    if (!CONFIG.MTA[o]) {
      console.warn(`⚠️ No se encontró CONFIG.MTA.${o}, se salta en la localización`);
      continue;
    }

    const localized = Object.entries(CONFIG.MTA[o]).map(([k, v]) => {
      return [k, game.i18n.localize(v)];
    });

    if (!noSort.includes(o)) {
      localized.sort((a, b) => a[1].localeCompare(b[1]));
    }

    CONFIG.MTA[o] = localized.reduce((obj, [k, v]) => {
      obj[k] = v;
      return obj;
    }, {});
  }
});

/**
 * Once ready
 */
Hooks.once("ready", async function () {
  if (game.user.isGM) {
    await ensureDiceRollerMacro();
  }
  CONFIG.MTA.TOKENBAR = TokenHotBar.tokenHotbarInit();
  foundry.utils.debounce(createTokenBar, 200);

});

Hooks.on("renderChatLog", (app, html, data) => ItemMtA.chatListeners(html));

$(document).ready(() => {
  const diceIconSelector = "#chat-controls .chat-control-icon .fa-dice-d20";
  $(document).on("click", diceIconSelector, ev => {
    ev.preventDefault();
    game.mta?.openDiceRoller?.();
  });
});

Hooks.on("renderActorDirectory", (app, html, data) => {
  const $html = $(html);  // envolver en jQuery
  const actorListItems = $html.find('.actor');

  actorListItems.toArray().forEach(v => {
    const id = v.dataset.documentId;
    if (id) {
      const actor = game.actors.get(id);
      if (actor) {
        const characterType = actor.type === "character"
          ? actor.system.characterType
          : actor.system.ephemeralType;
        const color = game.user.isGM || actor.system.isTypeKnown
          ? CONFIG.MTA.typeColors[characterType]
          : CONFIG.MTA.typeColors["unknown"];
        $(v).find('img').css("border", "1px solid " + color);
      } else {
        console.log("ERROR: invalid actor found.");
      }
    }
  });
});


async function ensureDiceRollerMacro() {
  const hasDiceRollerFlag = macro => {
    const flags = macro.flags || {};
    return flags?.WoD20?.macroType === DICE_ROLLER_MACRO_FLAG || flags?.mta?.macroType === DICE_ROLLER_MACRO_FLAG;
  };

  const macro = game.macros.find(m =>
    hasDiceRollerFlag(m) ||
    m.command?.trim() === DICE_ROLLER_MACRO_COMMAND ||
    m.name === game.i18n.localize("MTA.DiceRoller")
  );
  if (macro) return macro;

  const name = game.i18n.localize("MTA.DiceRoller");
  const observerLevel =
    foundry?.CONST?.DOCUMENT_PERMISSION_LEVELS?.OBSERVER ??
    foundry?.CONST?.DOCUMENT_OWNERSHIP_LEVELS?.OBSERVER ??
    CONST?.DOCUMENT_PERMISSION_LEVELS?.OBSERVER ??
    CONST?.DOCUMENT_OWNERSHIP_LEVELS?.OBSERVER ??
    2;

  return Macro.create({
    name,
    type: "script",
    img: DICE_ROLLER_MACRO_IMG,
    command: DICE_ROLLER_MACRO_COMMAND,
    flags: {
      WoD20: {
        macroType: DICE_ROLLER_MACRO_FLAG
      }
    },
    ownership: {
      default: observerLevel
    }
  }, { renderSheet: false });
}


const createTokenBar = () => {
  const controlled = canvas.tokens.controlled;
  if (controlled.length) {
    CONFIG.MTA.TOKENBAR.tokens = controlled;
    CONFIG.MTA.TOKENBAR.render(true);
  } else {
    CONFIG.MTA.TOKENBAR.close();
  }
};

Hooks.on("controlToken", foundry.utils.debounce(createTokenBar, 200));
Hooks.on("updateActor", foundry.utils.debounce(createTokenBar, 200));
Hooks.on("updateItem", foundry.utils.debounce(createTokenBar, 200));
Hooks.on("updateToken", foundry.utils.debounce(createTokenBar, 200));
