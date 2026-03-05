/*Dice Roller para Scion*/

export class DiceRollerDialogue extends Application {
  constructor({dicePool=0, target_successes=0, penalty=0, flavor="Tirada", addBonusFlavor=false, title="Tirada", blindGMRoll=false, actorOverride=undefined, damageRoll=false, weaponDamage=0, armorPiercing=0, itemName="", itemImg="", itemRef=undefined, itemDescr="", spendAmmo=false, macro, actor={}, token={}, comment="", autoSuccess=0}, ...args){
    super(...args);
    this.dicePool = +dicePool;
    this.penalty = penalty;
    this.flavor = flavor;
    this.addBonusFlavor = addBonusFlavor;
    this.blindGMRoll = blindGMRoll;
    this.options.title = title;
    this.actorOverride = actorOverride;
    this._actorRef = actor || actorOverride || null;
    this.damageRoll = damageRoll;
    this.weaponDamage = weaponDamage;
    this.armorPiercing = armorPiercing;
    this.itemName = itemName;
    this.itemImg = itemImg;
    this.itemRef = itemRef;
    this.itemDescr = itemDescr;
    this.spendAmmo = spendAmmo;
    this.target_successes = target_successes;
    this.macro = macro;
    this.actor = actor;
    this.token = token;
    this.comment = comment;
    this.autoSuccess = +autoSuccess;
  }

  /* -------------------------------------------- */

  /**
   * Extend and override the default options used by the 5e Actor Sheet
   * @returns {Object}
   */
	static get defaultOptions() {
	  return foundry.utils.mergeObject(super.defaultOptions, {
  	  classes: ["worldbuilding", "dialogue", "mta-sheet"],
  	  template: "systems/WoD20/templates/dialogues/dialogue-diceRoller.html",
      resizable: true
    });
  }
  
  getData() {
    const data = super.getData();
    data.dicePool = this.dicePool;
    data.bonusDice = 0;
    data.spendAmmo = this.spendAmmo;
    data.ammoPerShot = 1;
    data.penalty = this.penalty;
    data.autoSuccess = this.autoSuccess;
    data.disciplineMode = "none";

    if(game.settings.get("mta", "showRollDifficulty")) data.enableDifficulty = true;

    return data;
  }
  
  _fetchInputs(html) {
    const dicePool_userMod_input = html.find('[name="dicePoolBonus"]');
    const autoSuccess_userMod_input = html.find('[name="autoSuccess"]');
    const dicePool_difficulty_input = html.find('[name="dicePoolDifficulty"]');
    const hasSpecialization_input = html.find('[name="hasSpecialization"]');
    const ammoPerShot_input = html.find('[name="ammoPerShot"]');
    const disciplineMode_input = html.find('[name="disciplineMode"]');

    let dicePool_userMod = dicePool_userMod_input.length ? +dicePool_userMod_input[0].value : 0;
    let autoSuccess_userMod = autoSuccess_userMod_input.length ? +autoSuccess_userMod_input[0].value : 0;

    // dificultad: default 6 si no hay input
    let dicePool_difficulty = dicePool_difficulty_input.length ? +dicePool_difficulty_input[0].value : 6;

    // especialización: checkbox
    let hasSpecialization = hasSpecialization_input.length ? hasSpecialization_input[0].checked : false;

    let ammoPerShot = ammoPerShot_input.length ? +ammoPerShot_input[0].value : 0;

    let disciplineMode = disciplineMode_input.length ? disciplineMode_input[0].value : "none";

    return {
      dicePool_userMod,
      autoSuccess_userMod,
      dicePool_difficulty,
      hasSpecialization,
      ammoPerShot,
      disciplineMode     // 👈 ahora todo está en uno
    };
  }
  
  activateListeners(html) {
    super.activateListeners(html);
    
    html.find('.roll-execute').click(ev => this._executeRoll(html, ev));
  }
  
  async _executeRoll(html, ev) {
    const modifiers = this._fetchInputs(html);

    let dicePool = modifiers.dicePool_userMod;
    let autoSuccess = modifiers.autoSuccess_userMod;
    const flavor = (this.flavor || "Tirada")
                + (modifiers.dicePool_userMod > 0 ? " + " + modifiers.dicePool_userMod 
                : modifiers.dicePool_userMod < 0 ? " - " + -modifiers.dicePool_userMod 
                : "");

    const rollReturn = {};

    // 👇 Intentar obtener el actor de forma robusta
    let actor = this.actor || this.actorOverride || null;

    // Si no es un Actor real, descartamos
    if (!(actor instanceof Actor)) {
      actor = null;
    }

    // Si sigue vacío, buscamos el "character" asignado al usuario
    if (!actor && game.user.character) {
      actor = game.user.character;
    }

    // Si tampoco, probamos con el primer token controlado
    if (!actor && canvas.tokens.controlled.length > 0) {
      actor = canvas.tokens.controlled[0].actor;
    }

    if (!actor) {
      console.warn("DiceRollerDialogue: no se encontró actor, no se aplican disciplinas físicas.");
    } 

    // 👇 APLICAR DISCIPLINAS FÍSICAS SOLO PARA VAMPIRO
    if (modifiers.disciplineMode !== "none" && actor) {
      let disciplineValue = 0;

      const strLabel = game.i18n.localize("MTA.attributes_physical.strength");
      const dexLabel = game.i18n.localize("MTA.attributes_physical.dexterity");
      const staLabel = game.i18n.localize("MTA.attributes_physical.stamina");

      if (this.flavor.includes(strLabel)) {
        disciplineValue = actor.system?.disciplines_common?.potence?.value || 0;
      } else if (this.flavor.includes(dexLabel)) {
        disciplineValue = actor.system?.disciplines_common?.celerity?.value || 0;
      } else if (this.flavor.includes(staLabel)) {
        disciplineValue = actor.system?.disciplines_common?.fortitude?.value || 0;
      }

      if (disciplineValue > 0) {
        if (modifiers.disciplineMode === "dice") {
          dicePool += disciplineValue;
        } else if (modifiers.disciplineMode === "autosuccess") {
          autoSuccess += disciplineValue;
        }
      }
    }

    if (this.damageRoll) {
      await DiceRollerDialogue.rollWithDamage({
        dicePool,
        autoSuccess,
        rollReturn,
        flavor,
        blindGMRoll: this.blindGMRoll,
        actorOverride: this.actor ?? this.actorOverride,
        weaponDamage: this.weaponDamage,
        armorPiercing: this.armorPiercing,
        itemImg: this.itemImg,
        itemName: this.itemName,
        itemRef: this.itemRef,
        itemDescr: this.itemDescr,
        spendAmmo: this.spendAmmo,
        ammoPerShot: modifiers.ammoPerShot,
        comment: this.comment,
        difficulty: modifiers.dicePool_difficulty,        // 👈 nuevo
        hasSpecialization: modifiers.hasSpecialization   // 👈 nuevo
      });
    } else {
      await DiceRollerDialogue.rollToChat({
        dicePool,
        autoSuccess,
        rollReturn,
        flavor,
        blindGMRoll: this.blindGMRoll,
        actorOverride: this.actor ?? this.actorOverride,
        comment: this.comment,
        difficulty: modifiers.dicePool_difficulty,        // 👈 nuevo
        hasSpecialization: modifiers.hasSpecialization   // 👈 nuevo
      });
    }

    if (this.macro) {
      this.actor.setFlag("mta", "rollReturn", rollReturn.roll);
      this.macro.execute({ actor: this.actor, token: this.actor.token ?? this.actor.getActiveTokens[0] });
    }
  }
  
  static async _roll({
    characterType = "Vampire",   // 👈 default
    dicePool = 1,
    autoSuccess = 0,
    exceptionalTarget = 5,
    hasSpecialization = false,
    difficulty = 6
  }) {
    if (characterType === "Scion") {
      return this._rollScion({dicePool, autoSuccess, exceptionalTarget});
    } else {
      // default Vampire
      return this._rollVampire({dicePool, autoSuccess, hasSpecialization, difficulty});
    }
  }

  static async _rollScion({dicePool=1, autoSuccess=0, exceptionalTarget=5}) {
    const targetNumString = "cs>=7";

    let roll = new Roll(dicePool + "d10" + targetNumString);
    await roll.evaluate();

    // Especialización: cada 10 cuenta como +1 éxito
    for (let i = 0; i < roll.terms[0].number; i++) {
      if (roll.terms[0].results[i].result === 10) {
        roll._total = roll._total + 1;
      }
    }

    roll._total = roll._total + autoSuccess;
    if (roll.total >= exceptionalTarget) roll.exceptionalSuccess = true;

    return roll;
  }

  static async _rollVampire({dicePool=1, autoSuccess=0, hasSpecialization=false, difficulty=6}) {
    // La dificultad es un parámetro (default 6)
    const targetNumString = "cs>=" + difficulty;

    let roll = new Roll(dicePool + "d10" + targetNumString);
    await roll.evaluate();

    // Si hay especialización, cada 10 cuenta como +1 éxito adicional
    if (hasSpecialization) {
      for (let i = 0; i < roll.terms[0].number; i++) {
        if (roll.terms[0].results[i].result === 10) {
          roll._total = roll._total + 1;
        }
      }
    }

    roll._total = roll._total + autoSuccess;
    return roll;
  }
  

  static async rollToHtml({dicePool = 1, autoSuccess = 0, flavor = "Tirada", showFlavor = true, exceptionalTarget = 5, blindGMRoll = false, rollReturn,
  comment = "", 
  actorOverride,                // 👈 añadimos esto
  hasSpecialization = false,
  difficulty = 6
}) {   
    const characterType = actorOverride?.system?.characterType ?? "Vampire"; // 👈 default

    let roll = await DiceRollerDialogue._roll({characterType, dicePool: dicePool, autoSuccess: autoSuccess, exceptionalTarget: exceptionalTarget, hasSpecialization, difficulty});
    if(rollReturn) rollReturn.roll = roll;
    //Create Roll Message
    let speaker = ChatMessage.getSpeaker();
    
    if(!showFlavor) flavor = undefined;

    let chatData = {
      user: game.user.id,
      speaker: speaker,
      flavor: flavor
    };
    let rollMode = blindGMRoll ? "blindroll" : game.settings.get("core", "rollMode");
    chatData = ChatMessage.applyRollMode(chatData, rollMode);
    
    let html = await roll.render(chatData);
    if(roll.dramaticFailure) html = html.replace('class="dice-total"', 'class="dice-total dramaticFailure"');
    else if(roll.exceptionalSuccess) html = html.replace('class="dice-total"', 'class="dice-total exceptionalSuccess"');

    if(comment) html += `<div class="comment">${comment.replaceAll('\n', '<br>')}</div>`;

    return html;
  }

  
  static async rollToChat({dicePool=1, autoSuccess=0, exceptionalTarget=5, flavor="Tirada", blindGMRoll=false, actorOverride=undefined, rollReturn={}, comment="",
  hasSpecialization = false, difficulty = 6}){
    
    const templateData = {
      roll: await DiceRollerDialogue.rollToHtml({
        dicePool,
        autoSuccess,
        exceptionalTarget,
        showFlavor: false,
        blindGMRoll,
        rollReturn,
        comment,
        actorOverride,             // 👈 importante
        hasSpecialization,  // 👈 o true si corresponde
        difficulty              // 👈 configurable
      })
    };
    
    //Create Roll Message
    let rollMode = blindGMRoll ? "blindroll" : game.settings.get("core", "rollMode");
    let speaker = actorOverride ? ChatMessage.getSpeaker({actor: actorOverride}) : ChatMessage.getSpeaker();
    
    // Render the chat card template
    const template = `systems/WoD20/templates/chat/roll-template.html`;
    const html = await renderTemplate(template, templateData);

    // Basic chat message data
    let chatData = {
      user: game.user.id,
      // type: CONST.CHAT_MESSAGE_STYLES.ROLL,
      content: html,
      speaker: speaker,
      flavor: flavor,
      sound: CONFIG.sounds.dice,
      roll: rollReturn.roll,
      rolls: [rollReturn.roll],
      rollMode: rollMode
    };

    // Toggle default roll mode
    chatData = ChatMessage.applyRollMode(chatData, rollMode);

    // Create the chat message
    return ChatMessage.create(chatData);
  }

  static async rollWithDamage({dicePool=1,
    exceptionalTarget=5, 
    flavor="Attack", 
    blindGMRoll=false, 
    actorOverride=undefined,
    itemImg = "",
    itemName = "",
    itemDescr = "",
    weaponDamage = 0,
    armorPiercing = 0,
    itemRef=undefined, // for reloading of firearms
    spendAmmo=false,
    ammoPerShot=0, 
    rollReturn={},
    comment="",
    autoSuccess=0
  }) {
    const templateData = {
      data: {
        description: itemDescr,
        rolls: [ {
          title: "Hit Roll",
          html: await DiceRollerDialogue.rollToHtml({
            dicePool: dicePool,  
            autoSuccess: autoSuccess, 
            exceptionalTarget: exceptionalTarget, 
            showFlavor: false,
            blindGMRoll: blindGMRoll,
            rollReturn: rollReturn, 
            comment,
            actorOverride,             // 👈 importante
            hasSpecialization: false,  // 👈 o true si corresponde
            difficulty: 6              // 👈 configurable
          })
        }],
      },
      item: {
        img: itemImg,
        name: itemName
      }
    };

    templateData.data.summary = rollReturn.roll.total ? (rollReturn.roll.total + weaponDamage) + " damage inflicted!": "Attack missed!"
    if(armorPiercing && rollReturn.roll.total) templateData.data.summary += " (" + armorPiercing + " AP)";
    if(spendAmmo) templateData.data.summaryAddendum = ammoPerShot + " ammo spent";

    if(spendAmmo && ammoPerShot) {
      if(itemRef) {
        if(!itemRef.system.magazine) {
          ui.notifications.error(`No magazine inside the weapon!`);
          return;
        }
        let ammo = itemRef.system.magazine.system.quantity;
        ammo -= ammoPerShot;
        if(ammo < 0) {
          ui.notifications.error(`Not enough ammo available inside the weapon to shoot!`);
          return;
        } else {
          itemRef.update({
            _id: itemRef.id,
            'system.magazine.system.quantity': ammo
          });
        }
      } else {
        ui.notifications.warn(`No weapon reference was given (no ammo subtracted).`);
      }
    }

    //Create Roll Message
    let rollMode = blindGMRoll ? "blindroll" : game.settings.get("core", "rollMode");
    let speaker = actorOverride ? ChatMessage.getSpeaker({actor: actorOverride}) : ChatMessage.getSpeaker();

    // Render the chat card template
    const template = `systems/WoD20/templates/chat/item-card.html`;
    const html = await renderTemplate(template, templateData);

     // Basic chat message data
     let chatData = {
      user: game.user.id,
      //type: CONST.CHAT_MESSAGE_STYLES.ROLL,
      content: html,
      speaker: speaker,
      flavor: flavor,
      sound: CONFIG.sounds.dice,
      roll: rollReturn.roll,
      rolls: [rollReturn.roll],
      rollMode: rollMode
    };

    chatData = ChatMessage.applyRollMode(chatData,rollMode);
    // Create the chat message
    return ChatMessage.create(chatData);
  }
}