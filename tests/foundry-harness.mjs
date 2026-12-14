/** In-memory document backend. Optionally executes the installed Foundry Combat class. */
import fs from "node:fs";
import path from "node:path";

const copy = value => structuredClone(value);
export const warnings = [];
export const hooks = [];
export const gm = {id: "gm", isGM: true, isActiveGM: true};
export const player = {id: "player", isGM: false, isActiveGM: false};
let sequence = 0;

export function expandObject(data) {
  const result = {};
  for (const [key, value] of Object.entries(data)) {
    const parts = key.split(".");
    let target = result;
    for (const part of parts.slice(0, -1)) target = target[part] ??= {};
    target[parts.at(-1)] = value;
  }
  return result;
}

function merge(target, data) {
  for (const [key, value] of Object.entries(data)) {
    if (value && typeof value === "object" && !Array.isArray(value)) merge(target[key] ??= {}, value);
    else target[key] = copy(value);
  }
  return target;
}

export class Collection extends Map {
  [Symbol.iterator]() { return this.values(); }
  get contents() { return [...this.values()]; }
  map(fn) { return this.contents.map(fn); }
  filter(fn) { return this.contents.filter(fn); }
  reduce(fn, initial) { return this.contents.reduce(fn, initial); }
  some(fn) { return this.contents.some(fn); }
}

class BaseDocument {
  getFlag(scope, key) { return this.flags?.[scope]?.[key]; }
  async _preUpdate() {}
  _onUpdate() {}
  _onUpdateDescendantDocuments() {}
  _onCreateDescendantDocuments() {}
  _onDeleteDescendantDocuments() {}
  updateSource(data) { merge(this, expandObject(data)); }
}

class TestCombatant extends BaseDocument {
  constructor(data, parent) {
    super();
    this.parent = parent;
    this.id = data._id;
    this.flags = {};
    merge(this, data);
    const modifier = data.testModifier ?? 0;
    this.actor = {system: {derivedTraits: {initiativeMod: {final: modifier}}}, render() {}};
    this.token = null;
  }
  get isDefeated() { return !!this.defeated; }
  get isOwner() { return this.testUserPermission(game.user, "OWNER"); }
  get visible() { return this.isOwner || !this.hidden; }
  testUserPermission(user, level = "OWNER") {
    const levels = {NONE: 0, LIMITED: 1, OBSERVER: 2, OWNER: 3};
    const ownership = this.owner === user.id ? levels.OWNER : (this.ownership?.[user.id] ?? this.ownership?.default ?? 0);
    return user.isGM || ownership >= levels[level];
  }
  toObject() {
    return {_id: this.id, name: this.name, flags: copy(this.flags), initiative: this.initiative,
      defeated: this.defeated, hidden: this.hidden, owner: this.owner, ownership: copy(this.ownership),
      testModifier: this.actor.system.derivedTraits.initiativeMod.final};
  }
  async update(data, options = {}) {
    if (!this.isOwner) throw Error("Permission denied");
    if (await this._preUpdate(data, options, game.user) === false) return undefined;
    merge(this, expandObject(data));
    this.parent._onUpdateDescendantDocuments(this.parent, "combatants", [this], [data], options, game.user.id);
    await this.parent._wodEvents;
    return this;
  }
  getInitiativeRoll() {
    return {total: 10, async evaluate() { return this; }, async toMessage(data) { return data; }};
  }
}

class CombatBackend extends BaseDocument {
  constructor(data) {
    super();
    this.id = "combat";
    this.round = data.round ?? 0;
    this.turn = data.turn ?? null;
    this.flags = copy(data.flags ?? {});
    this.active = false;
    this.combatants = new Collection();
    this.operations = [];
    this._loadCombatants(data.combatants ?? []);
  }
  _loadCombatants(rows) {
    for (const data of rows) {
      const c = this.combatants.get(data._id);
      if (c) merge(c, data);
      else this.combatants.set(data._id, new foundry.documents.Combatant(data, this));
    }
  }
  async update(data, options = {}) {
    if (!game.user.isGM) throw Error("Only GM may update combat flags");
    // Foundry's client backend expands dotted keys in the caller's update object in place.
    const expanded = expandObject(data);
    for (const key of Object.keys(data)) delete data[key];
    Object.assign(data, expanded);
    if (await this._preUpdate(data, options, game.user) === false) return this;
    this.operations.push({data: copy(data), options: copy(options)});
    const {combatants, ...rest} = expandObject(data);
    merge(this, rest);
    if (combatants) this._loadCombatants(combatants);
    this._onUpdate(data, options, game.user.id);
    await this._wodEvents;
    return this;
  }
  async updateEmbeddedDocuments(type, rows, options) {
    const result = [];
    for (const row of rows) result.push(await this.combatants.get(row._id).update(row, options));
    return result;
  }
  async remove(id) {
    const c = this.combatants.get(id);
    this.combatants.delete(id);
    this._onDeleteDescendantDocuments(this, "combatants", [c], [id], {}, game.user.id);
    await this._wodEvents;
  }
  async add(data) {
    this._loadCombatants([data]);
    this._onCreateDescendantDocuments(this, "combatants", [this.combatants.get(data._id)], [data], {}, game.user.id);
    await this._wodEvents;
  }
  toObject() { return {round: this.round, turn: this.turn, flags: copy(this.flags), combatants: this.combatants.map(c => c.toObject())}; }
}

class TestCombat extends CombatBackend {
  constructor(data) { super(data); this.turns = []; this.current = this._getCurrentState(); }
  get combatant() { return this.turn === null ? null : this.turns[this.turn]; }
  get settings() { return foundry.documents.collections.CombatEncounters.settings; }
  get started() { return this.round > 0; }
  _getCurrentState() { return {round: this.round, turn: this.turn, combatantId: this.combatant?.id ?? null}; }
  _onUpdate(data, options) {
    const prior = copy(this.current);
    if (data.combatants) this.setupTurns();
    else this.current = this._getCurrentState();
    this.previous = prior;
    const changed = ["round", "turn", "combatantId"].some(k => prior[k] !== this.current[k]);
    if (changed && options.turnEvents !== false) this._manageTurnEvents();
  }
  _onUpdateDescendantDocuments(parent, collection, docs, changes, options) {
    this._onUpdate({combatants: []}, options);
  }
  _onCreateDescendantDocuments() { this._onUpdate({combatants: []}, {}); }
  _onDeleteDescendantDocuments() { this._onUpdate({combatants: []}, {}); }
  _playCombatSound() {}
  async _onStartTurn() {}
  async _onEndTurn() {}
  async _onStartRound() {}
  async _onEndRound() {}
  async _clearMovementHistoryOnStartTurn(c) { await c.token.clearMovementHistory(); }
  getTimeDelta(fromRound, fromTurn, toRound, toTurn) {
    return (toRound - fromRound) * CONFIG.time.roundTime + ((toTurn ?? 0) - (fromTurn ?? 0)) * CONFIG.time.turnTime;
  }
  async rollInitiative(ids) {
    for (const id of typeof ids === "string" ? [ids] : ids) {
      const c = this.combatants.get(id);
      if (!c?.isOwner) continue;
      const roll = c.getInitiativeRoll();
      await roll.evaluate();
      await c.update({initiative: roll.total}, {turnEvents: false});
    }
    return this;
  }
}

export function installFoundry() {
  globalThis.game = {user: gm, settings: {get: () => "publicroll"}, i18n: {localize: k => k, format: k => k}};
  globalThis.ui = {notifications: {warn: m => warnings.push(m), info() {}, error() {}}, combat: {render() {}}};
  globalThis.canvas = {ready: false};
  globalThis.Hooks = {callAll: (...args) => hooks.push(args)};
  globalThis.CONFIG = {time: {roundTime: 6, turnTime: 0}, Combat: {sounds: {}}, debug: {combat: false}};
  globalThis.CONST = {COMBAT_ANNOUNCEMENTS: ["startEncounter", "yourTurn", "nextUp"], DICE_ROLL_MODES: {PRIVATE: "gmroll"}, REGION_EVENTS: {
    TOKEN_TURN_START: "tokenTurnStart", TOKEN_TURN_END: "tokenTurnEnd", TOKEN_ROUND_START: "tokenRoundStart", TOKEN_ROUND_END: "tokenRoundEnd"
  }};
  globalThis.foundry = {
    utils: {deepClone: copy, randomID: () => `round-${++sequence}`, expandObject, debounce: fn => fn,
      setProperty: (obj, key, value) => merge(obj, expandObject({[key]: value})),
      mergeObject: (a, b) => merge(a, b), escapeHTML: s => s},
    documents: {Combat: TestCombat, Combatant: TestCombatant,
      ChatMessage: {implementation: {getSpeaker: () => ({}), create: async () => {}}},
      collections: {CombatEncounters: {settings: {skipDefeated: true}}}}
  };
  if (process.env.WOD20_FOUNDRY_APP) {
    // Read licensed local source only; never modify or redistribute Foundry files.
    const file = path.join(process.env.WOD20_FOUNDRY_APP, "client/documents/combat.mjs");
    const source = fs.readFileSync(file, "utf8").replace(/^import .*;\r?\n/gm, "")
      .replace("export default class Combat", "class Combat");
    foundry.documents.Combat = new Function("BaseCombat", "ClientDocumentMixin", `${source}\nreturn Combat;`)(CombatBackend, base => base);
  }
}
