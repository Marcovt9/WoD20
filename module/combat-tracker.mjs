import {PHASES, phaseOrder, nextEligibleIndex} from "./combat-rules.mjs";

export class WoDCombatTracker extends foundry.applications.sidebar.tabs.CombatTracker {
  static PARTS = {
    header: {template: "templates/sidebar/tabs/combat/header.hbs"},
    tracker: {template: "systems/WoD20/templates/combat/tracker.hbs"},
    footer: {template: "systems/WoD20/templates/combat/footer.hbs"}
  };

  _draftKey(id, combat = this.viewed) {
    return `${combat.id}:${combat.wodState.roundKey}:${id}`;
  }

  async _prepareCombatContext(context, options) {
    await super._prepareCombatContext(context, options);
    const combat = this.viewed;
    if (!combat) return;
    const state = combat.wodState;
    const phase = state.phase;
    let nextLabel = {
      initiative: "BeginDeclarations", declaration: "NextDeclaration", resolution: "NextAction"
    }[phase];
    if (phase !== PHASES.INITIATIVE && nextEligibleIndex(phaseOrder(state), state.cursor, combat.wodEligible.map(c => c.id)) < 0) {
      nextLabel = phase === PHASES.DECLARATION ? "BeginResolution" : "NewRound";
    }
    context.wodNext = `WOD20.Combat.${nextLabel}`;
    context.wodCanBegin = phase !== PHASES.INITIATIVE || (!combat.wodPending.length && !!combat.wodEligible.length);
  }

  async _prepareTrackerContext(context, options) {
    await super._prepareTrackerContext(context, options);
    const combat = this.viewed;
    if (!combat) return;
    const state = combat.wodState;
    const current = combat.wodCurrent;
    const eligible = new Set(combat.wodEligible.map(c => c.id));
    const order = phaseOrder(state);
    const drafts = this._wodDrafts ??= new Map();
    for (const turn of context.turns) {
      const combatant = combat.combatants.get(turn.id);
      turn.active = current?.id === turn.id;
      turn.css = [turn.active ? "active" : "", turn.hidden ? "hide" : "", turn.isDefeated ? "defeated" : ""].filter(Boolean).join(" ");
      turn.wodLate = state.phase !== PHASES.INITIATIVE && !state.order.includes(turn.id);
      turn.wodCanRoll = state.phase === PHASES.INITIATIVE;
      turn.wodEditInitiative = game.user.isGM && turn.wodCanRoll;
      turn.wodCanDeclare = turn.active && !turn.wodLate && combat.canDeclare(combatant);
      const declaration = combat.canReadDeclaration(combatant) ? combatant.getFlag("WoD20", "declaration") : null;
      turn.wodIntention = declaration?.roundKey === state.roundKey ? declaration.text : "";
      const draftKey = this._draftKey(turn.id);
      turn.wodDraftKey = draftKey;
      if (!turn.wodCanDeclare) drafts.delete(draftKey);
      turn.wodDraft = turn.wodCanDeclare ? (drafts.get(draftKey) ?? turn.wodIntention) : "";
      turn.wodExcluded = !eligible.has(turn.id);
    }
    if (state.phase !== PHASES.INITIATIVE) {
      const rank = id => { const i = order.indexOf(id); return i < 0 ? Infinity : i; };
      context.turns.sort((a, b) => rank(a.id) - rank(b.id));
    }
    context.wod = {
      phase: state.phase,
      phaseLabel: `WOD20.Combat.Phase.${state.phase}`,
      hint: `WOD20.Combat.Hint.${state.phase}`,
      currentName: current?.visible ? current.name : "",
      isInitiative: state.phase === PHASES.INITIATIVE,
      pending: combat.wodPending.filter(c => c.visible).length
    };
  }

  _attachFrameListeners() {
    super._attachFrameListeners();
    this.element.addEventListener("input", event => this._onDeclarationInput(event));
    this.element.addEventListener("focusout", event => this._onDeclarationFocusOut(event));
  }

  _declarationEditor(input) {
    if (!input.matches(".wod20-intention-input")) return null;
    const combat = this.viewed;
    const id = input.closest("[data-combatant-id]").dataset.combatantId;
    if (!combat || combat.wodCurrent?.id !== id || !combat.canDeclare(combat.wodCurrent)) return null;
    const key = this._draftKey(id, combat);
    if (input.dataset.draftKey !== key) return null;
    return {combat, id, key};
  }

  _onDeclarationInput(event) {
    const editor = this._declarationEditor(event.target);
    if (!editor) return;
    (this._wodDrafts ??= new Map()).set(editor.key, event.target.value);
    clearTimeout(this._wodAutosaveTimer);
    if (!event.isComposing) {
      this._wodAutosaveTimer = setTimeout(() => this._flushDeclaration(editor.combat, editor.id), 350);
    }
  }

  _onDeclarationFocusOut(event) {
    const editor = this._declarationEditor(event.target);
    if (!editor) return;
    (this._wodDrafts ??= new Map()).set(editor.key, event.target.value);
    return this._flushDeclaration(editor.combat, editor.id);
  }

  // Foundry replaces the tracker on document updates. Preserve in-progress text and selection.
  _preSyncPartState(partId, newElement, priorElement, state) {
    super._preSyncPartState(partId, newElement, priorElement, state);
    if (partId !== "tracker") return;
    const input = priorElement.querySelector(".wod20-intention-input:focus");
    if (input) state.wodEditor = {key: input.dataset.draftKey, value: input.value,
      start: input.selectionStart, end: input.selectionEnd, direction: input.selectionDirection};
  }

  _syncPartState(partId, newElement, priorElement, state) {
    super._syncPartState(partId, newElement, priorElement, state);
    if (partId !== "tracker" || !state.wodEditor) return;
    const input = newElement.querySelector(".wod20-intention-input");
    const saved = state.wodEditor;
    if (input?.dataset.draftKey !== saved.key) return;
    input.value = saved.value;
    input.focus();
    input.setSelectionRange(saved.start, saved.end, saved.direction);
  }

  _onCombatantMouseDown(event, target) {
    if (event.target.closest(".wod20-intention-editor")) return;
    return super._onCombatantMouseDown(event, target);
  }

  _flushDeclaration(combat = this.viewed, id = combat?.wodCurrent?.id) {
    clearTimeout(this._wodAutosaveTimer);
    if (!combat || !id) return this._wodSaveQueue ?? Promise.resolve(true);
    const key = this._draftKey(id, combat);
    if (!this._wodDrafts?.has(key)) return this._wodSaveQueue ?? Promise.resolve(true);
    const text = this._wodDrafts.get(key);
    const roundKey = combat.wodState.roundKey;
    // Serialize writes so a slow request cannot overwrite newer text (including an empty field).
    this._wodSaveQueue = (this._wodSaveQueue ?? Promise.resolve()).then(async () => {
      const combatant = combat.combatants.get(id);
      if (combat.wodState.roundKey !== roundKey || combat.wodCurrent?.id !== id ||
          !combatant || !combat.canDeclare(combatant)) return true;
      try {
        const saved = combatant.getFlag("WoD20", "declaration");
        if (saved?.roundKey !== roundKey || saved.text !== text.trim().slice(0, 2000)) {
          const result = await combat.setDeclaration(id, text, roundKey);
          if (result?.id !== id) return false;
        }
        if (this._wodDrafts.get(key) === text) this._wodDrafts.delete(key);
        return true;
      } catch (error) {
        ui.notifications.error(error.message);
        return false;
      }
    });
    const pending = this._wodSaveQueue;
    return pending.finally(() => {
      if (this._wodSaveQueue === pending) this._wodSaveQueue = null;
    });
  }

  async close(options = {}) {
    await this._flushDeclaration();
    return super.close(options);
  }

  async _onClickAction(event, target) {
    if (this._wodActionPending) return;
    this._wodActionPending = true;
    target.disabled = true;
    try {
      // Finish pending edits before moving turns or switching encounters.
      if (!await this._flushDeclaration()) return;
      return await super._onClickAction(event, target);
    } finally {
      target.disabled = false;
      this._wodActionPending = false;
    }
  }
}
