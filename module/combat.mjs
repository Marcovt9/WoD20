import {
  PHASES, hasInitiative, initiativeModifier, compareInitiative,
  createRoundOrder, phaseOrder, nextEligibleIndex, lifecycleEvents
} from "./combat-rules.mjs";

const STATE = "flags.WoD20.combat";
const HISTORY = "flags.WoD20.combatHistory";
const clone = value => foundry.utils.deepClone(value);

export class WoDCombat extends foundry.documents.Combat {
  get wodState() {
    return this.getFlag("WoD20", "combat") ?? {
      phase: PHASES.INITIATIVE, order: [], tieOrder: [], cursor: -1,
      roundKey: `legacy-${this.round}`
    };
  }

  get wodEligible() {
    return this.combatants.filter(c => !this.settings.skipDefeated || !c.isDefeated);
  }

  get wodCurrent() {
    const state = this.wodState;
    if (state.phase === PHASES.INITIATIVE) return null;
    return this.combatants.get(phaseOrder(state)[state.cursor]) ?? null;
  }

  get wodPending() {
    return this.wodEligible.filter(c => !hasInitiative(c.initiative));
  }

  canDeclare(combatant, user = game.user) {
    return this.wodState.phase === PHASES.DECLARATION && this.wodState.order.includes(combatant.id) &&
      (user.isGM || (this.wodCurrent?.id === combatant.id && combatant.testUserPermission(user, "OWNER")));
  }

  canReadDeclaration(combatant, user = game.user) {
    return user.isGM || combatant.testUserPermission(user, "OBSERVER");
  }

  async setDeclaration(id, text, roundKey) {
    const combatant = this.combatants.get(id);
    if (!combatant || !this.canDeclare(combatant) || roundKey !== this.wodState.roundKey) {
      return this._warn("DeclarationClosed");
    }
    return combatant.update({"flags.WoD20.declaration": {roundKey, text: String(text).trim().slice(0, 2000)}},
      {turnEvents: false});
  }

  _warn(key) {
    ui.notifications.warn(game.i18n.localize(`WOD20.Combat.${key}`));
    return this;
  }

  /** Only the GM moves phases. Ignore repeated clicks while a transition is pending. */
  async _transition(callback) {
    if (!game.user.isGM) return this._warn("GMOnly");
    if (this._wodTransition) return this;
    this._wodTransition = true;
    try { return await callback(); }
    finally { this._wodTransition = false; }
  }

  _newState(tieOrder = []) {
    return {phase: PHASES.INITIATIVE, order: [], tieOrder, cursor: -1, roundKey: foundry.utils.randomID()};
  }

  _participantData(combatant) {
    return {
      id: combatant.id, initiative: combatant.initiative,
      modifier: combatant.getFlag("WoD20", "initiativeModifier") ?? initiativeModifier(combatant)
    };
  }

  _sortCombatants(a, b) {
    // Foundry passes this method to Array.sort without binding `this`.
    const combat = a.parent;
    const state = combat.wodState;
    if (state.phase !== PHASES.INITIATIVE) {
      const rank = id => { const i = state.order.indexOf(id); return i < 0 ? Infinity : i; };
      const difference = rank(a.id) - rank(b.id);
      if (difference) return difference;
    }
    return compareInitiative(combat._participantData(a), combat._participantData(b)) || a.id.localeCompare(b.id);
  }

  /** Never let deletion of the last combatant implicitly increment the round. */
  setupTurns() {
    this.turns = [...this.combatants].sort(this._sortCombatants);
    const state = this.wodState;
    const id = state.phase === PHASES.RESOLUTION ? state.order[state.cursor] : null;
    const index = id ? this.turns.findIndex(c => c.id === id) : -1;
    this.turn = index < 0 ? null : index;
    this.current = this._getCurrentState();
    this.previous ??= clone(this.current);
    return this.turns;
  }

  _getCurrentState(combatant) {
    return {...super._getCurrentState(combatant), phase: this.wodState.phase,
      resolutionIndex: this.wodState.phase === PHASES.RESOLUTION ? this.wodState.cursor : -1};
  }

  async _writeState(state, {direction = 1, turnEvents = true} = {}) {
    const id = state.phase === PHASES.RESOLUTION ? state.order[state.cursor] : null;
    // All frozen participants precede late arrivals in the native resolution list.
    const ids = state.order.filter(id => this.combatants.has(id));
    const turn = id ? ids.indexOf(id) : -1;
    const data = {[STATE]: state, turn: turn < 0 ? null : turn};
    const options = {direction, turnEvents};
    if (state.phase === PHASES.RESOLUTION) {
      options.worldTime = {delta: this.wodState.phase === PHASES.RESOLUTION
        ? this.getTimeDelta(this.round, this.turn, this.round, data.turn) : 0};
      Hooks.callAll("combatTurn", this, data, options);
    }
    await this.update(data, options);
    return this;
  }

  _resetCombatants({preserveInitiative = false} = {}) {
    return this.combatants.map(c => {
      const data = c.toObject();
      if (!preserveInitiative) data.initiative = null;
      data.flags ??= {};
      data.flags.WoD20 = {...data.flags.WoD20, declaration: null,
        initiativeModifier: preserveInitiative ? this._participantData(c).modifier : null};
      return data;
    });
  }

  async startCombat() {
    return this._transition(async () => {
      if (this.round > 0) return this;
      const data = {round: 1, turn: null, [STATE]: this._newState(), [HISTORY]: [],
        combatants: this._resetCombatants({preserveInitiative: true})};
      this._playCombatSound("startEncounter");
      Hooks.callAll("combatStart", this, data);
      await this.update(data);
      return this;
    });
  }

  async _beginDeclarations() {
    if (!this.wodEligible.length) return this._warn("NoParticipants");
    if (this.wodPending.length) return this._warn("PendingInitiative");
    const old = this.wodState;
    const sorted = createRoundOrder(this.wodEligible.map(c => this._participantData(c)), old.tieOrder);
    return this._writeState({...old, ...sorted, phase: PHASES.DECLARATION, cursor: 0});
  }

  async nextTurn() {
    if (this.round === 0) return this.startCombat();
    return this._transition(async () => {
      const state = clone(this.wodState);
      if (state.phase === PHASES.INITIATIVE) return this._beginDeclarations();
      const eligible = this.wodEligible.map(c => c.id);
      const index = nextEligibleIndex(phaseOrder(state), state.cursor, eligible);
      if (index >= 0) return this._writeState({...state, cursor: index});
      if (state.phase === PHASES.DECLARATION) {
        const first = nextEligibleIndex(state.order, -1, eligible);
        if (first < 0) return this._advanceRound();
        return this._writeState({...state, phase: PHASES.RESOLUTION, cursor: first});
      }
      return this._advanceRound();
    });
  }

  async nextRound() {
    if (this.round === 0) return this.startCombat();
    return this._transition(() => this.wodState.phase === PHASES.RESOLUTION
      ? this._advanceRound() : this._warn("FinishPhases"));
  }

  _snapshot() {
    return {round: this.round, state: clone(this.wodState),
      combatants: this.combatants.map(c => ({id: c.id, initiative: c.initiative,
        modifier: c.getFlag("WoD20", "initiativeModifier") ?? null,
        declaration: clone(c.getFlag("WoD20", "declaration") ?? null)}))};
  }

  async _advanceRound() {
    const history = [...(this.getFlag("WoD20", "combatHistory") ?? []), this._snapshot()];
    const round = this.round + 1;
    const state = this._newState();
    // Foundry expands dotted keys in the update object in place. Keep the guard independently.
    const roundKey = state.roundKey;
    const data = {round, turn: null, [STATE]: state, [HISTORY]: history,
      combatants: this._resetCombatants()};
    const options = {direction: 1, worldTime: {delta: this.getTimeDelta(this.round, this.turn, round, null)}};
    Hooks.callAll("combatRound", this, data, options);
    await this.update(data, options);
    // Run on the GM advancing the round, once the round-start effects have settled.
    // Keeping this out of render/update hooks prevents rerolls on other clients or reload.
    await this._wodEvents;
    if (this.round === round && this.wodState.roundKey === roundKey
      && this.wodState.phase === PHASES.INITIATIVE) {
      const ids = this.wodPending.map(c => c.id);
      if (ids.length) await this.rollInitiative(ids);
    }
    return this;
  }

  async previousTurn() {
    return this._transition(async () => {
      if (!this.round) return this;
      const state = clone(this.wodState);
      if (state.phase === PHASES.INITIATIVE) return this._restorePreviousRound();
      const eligible = this.wodEligible.map(c => c.id);
      const previous = nextEligibleIndex(phaseOrder(state), state.cursor, eligible, -1);
      if (previous >= 0) return this._writeState({...state, cursor: previous}, {direction: -1, turnEvents: false});
      if (state.phase === PHASES.RESOLUTION) {
        const order = [...state.order].reverse();
        const cursor = nextEligibleIndex(order, order.length, eligible, -1);
        return this._writeState({...state, phase: PHASES.DECLARATION, cursor}, {direction: -1, turnEvents: false});
      }
      return this._writeState({...state, phase: PHASES.INITIATIVE, cursor: -1}, {direction: -1, turnEvents: false});
    });
  }

  async previousRound() {
    return this._transition(() => this._restorePreviousRound());
  }

  async _restorePreviousRound() {
    const history = clone(this.getFlag("WoD20", "combatHistory") ?? []);
    const previous = history.pop();
    if (!previous) return this._warn("NoPreviousRound");
    const saved = new Map(previous.combatants.map(c => [c.id, c]));
    const combatants = this.combatants.map(c => {
      const data = c.toObject();
      const old = saved.get(c.id);
      data.initiative = old?.initiative ?? null;
      data.flags ??= {};
      data.flags.WoD20 = {...data.flags.WoD20, initiativeModifier: old?.modifier ?? null,
        declaration: old?.declaration ?? null};
      return data;
    });
    const ids = previous.state.order.filter(id => this.combatants.has(id));
    const id = previous.state.phase === PHASES.RESOLUTION ? previous.state.order[previous.state.cursor] : null;
    const index = ids.indexOf(id);
    const turn = index < 0 ? null : index;
    const options = {direction: -1, turnEvents: false,
      worldTime: {delta: this.getTimeDelta(this.round, this.turn, previous.round, turn)}};
    const data = {round: previous.round, turn, combatants, [STATE]: previous.state, [HISTORY]: history};
    Hooks.callAll("combatRound", this, data, options);
    await this.update(data, options);
    return this;
  }

  async resetAll() {
    return this._transition(async () => {
      await this.update({turn: null, [STATE]: this._newState(this.wodState.tieOrder),
        combatants: this._resetCombatants()}, {turnEvents: false});
      return this;
    });
  }

  async rollInitiative(ids, options = {}) {
    if (this.wodState.phase !== PHASES.INITIATIVE) return this._warn("InitiativeLocked");
    return super.rollInitiative(ids, {...options, updateTurn: false});
  }

  _onUpdate(changed, options, userId) {
    // Flag changes can freeze/unfreeze the order without modifying any Combatant.
    this.turns = [...this.combatants].sort(this._sortCombatants);
    super._onUpdate(changed, options, userId);
    if (ui.combat?.viewed === this) ui.combat.render();
  }

  /** Replace native null-turn handling: a new round must not start an action yet. */
  async _manageTurnEvents() {
    const previous = clone(this.previous ?? this.current);
    const current = clone(this.current);
    const events = lifecycleEvents(previous, current);
    const run = async () => {
      if (game.user.isActiveGM) {
        for (const {type, state} of events) {
          const context = {round: state.round, turn: state.turn, skipped: false};
          const isTurn = type.endsWith("Turn");
          const combatant = this.combatants.get(state.combatantId);
          if (isTurn && !combatant) continue;
          const method = `_on${type[0].toUpperCase()}${type.slice(1)}`;
          if (isTurn) await this[method](combatant, context);
          else await this[method](context);
          if (type === "startTurn" && combatant.token) await this._clearMovementHistoryOnStartTurn(combatant, context);
          const eventKey = {startTurn: "TOKEN_TURN_START", endTurn: "TOKEN_TURN_END",
            startRound: "TOKEN_ROUND_START", endRound: "TOKEN_ROUND_END"}[type];
          const eventName = CONST.REGION_EVENTS?.[eventKey];
          if (eventName) {
            const promises = [];
            for (const c of isTurn ? [combatant] : this.combatants) {
              for (const region of c.token?.regions ?? []) {
                promises.push(region._triggerEvent(eventName, {token: c.token, combatant: c, combat: this, ...context}));
              }
            }
            await Promise.allSettled(promises);
          }
        }
      }
      if (events.length) Hooks.callAll("combatTurnChange", this, previous, current);
    };
    this._wodEvents = (this._wodEvents ?? Promise.resolve()).then(run).catch(error => console.error("WoD20 combat lifecycle", error));
    return this._wodEvents;
  }
}
