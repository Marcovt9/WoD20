import {PHASES, hasInitiative, initiativeModifier} from "./combat-rules.mjs";

export class WoDCombatant extends foundry.documents.Combatant {
  /** Capture the modifier before the asynchronous dice evaluation. */
  getInitiativeRoll(formula) {
    this._wodRolledModifier = initiativeModifier(this);
    return super.getInitiativeRoll(formula);
  }

  async _preUpdate(data, options, user) {
    if (await super._preUpdate(data, options, user) === false) return false;
    const state = this.parent.wodState;
    if (Object.hasOwn(data, "initiative")) {
      if (state.phase !== PHASES.INITIATIVE) {
        this._wodRolledModifier = undefined;
        ui.notifications.warn(game.i18n.localize("WOD20.Combat.InitiativeLocked"));
        return false;
      }
      foundry.utils.setProperty(data, "flags.WoD20.initiativeModifier", hasInitiative(data.initiative)
        ? (this._wodRolledModifier ?? initiativeModifier(this)) : null);
      this._wodRolledModifier = undefined;
    }
    const expanded = foundry.utils.expandObject(data);
    const declaration = expanded.flags?.WoD20?.declaration;
    if (declaration !== undefined) {
      if (!this.parent.canDeclare(this, user) || declaration?.roundKey !== state.roundKey
        || typeof declaration.text !== "string" || declaration.text.length > 2000) return false;
    }
  }
}
