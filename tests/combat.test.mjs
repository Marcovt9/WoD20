import test, {beforeEach} from "node:test";
import assert from "node:assert/strict";
import {installFoundry, gm, player, warnings, hooks} from "./foundry-harness.mjs";

installFoundry();
const {WoDCombat} = await import("../module/combat.mjs");
const {WoDCombatant} = await import("../module/combatant.mjs");
foundry.documents.Combatant = WoDCombatant;
beforeEach(() => { game.user = gm; warnings.length = 0; hooks.length = 0; foundry.documents.collections.CombatEncounters.settings.skipDefeated = true; });

function make(rows = [{_id: "a", initiative: 10, testModifier: 5}, {_id: "b", initiative: 10, testModifier: 7}, {_id: "c", initiative: 4, testModifier: 2}]) {
  const combat = new WoDCombat({combatants: rows.map(c => ({name: c._id, flags: {}, ...c}))});
  combat.setupTurns();
  combat.events = [];
  for (const event of ["StartTurn", "EndTurn", "StartRound", "EndRound"]) {
    combat[`_on${event}`] = async (...args) => combat.events.push([event, ...args.map(a => a.id ?? a.round)]);
  }
  return combat;
}

async function resolve(combat) {
  await combat.startCombat();
  await combat.nextTurn();
  while (combat.wodState.phase === "declaration") await combat.nextTurn();
}

test("complete round: ascending declarations, descending actions, then new initiatives", async () => {
  const c = make();
  await c.startCombat();
  assert.equal(c.round, 1);
  assert.equal(c.turn, null);
  assert.deepEqual(c.events, [["StartRound", 1]]);
  await c.nextTurn();
  assert.deepEqual(c.wodState.order, ["b", "a", "c"]);
  assert.equal(hooks.filter(([name]) => name === "combatTurn").length, 0);
  for (const id of ["c", "a", "b"]) {
    assert.equal(c.wodCurrent.id, id);
    assert.equal(c.turn, null);
    await c.nextTurn();
  }
  assert.equal(c.round, 1);
  assert.equal(c.wodState.phase, "resolution");
  for (const id of ["b", "a", "c"]) {
    assert.equal(c.combatant.id, id);
    await c.nextTurn();
  }
  assert.equal(c.round, 2);
  assert.equal(c.turn, null);
  assert.equal(c.wodState.phase, "initiative");
  assert.ok(c.combatants.contents.every(p => p.initiative === 10));
  assert.equal(c.wodPending.length, 0);
  assert.equal(hooks.filter(([name]) => name === "combatTurn").length, 3);
  assert.deepEqual(c.events, [["StartRound", 1], ["StartTurn", "b", 1], ["EndTurn", "b", 1],
    ["StartTurn", "a", 1], ["EndTurn", "a", 1], ["StartTurn", "c", 1], ["EndTurn", "c", 1],
    ["EndRound", 1], ["StartRound", 2]]);
  assert.equal(c.operations.reduce((sum, op) => sum + (op.options.worldTime?.delta ?? 0), 0), 6);
});

test("unrolled participants block declarations; zero initiative is allowed", async () => {
  const c = make([{_id: "a", initiative: null}]);
  await c.startCombat();
  await c.nextTurn();
  assert.equal(c.wodState.phase, "initiative");
  assert.match(warnings.at(-1), /PendingInitiative/);
  await c.combatants.get("a").update({initiative: 0});
  await c.nextTurn();
  assert.equal(c.wodState.phase, "declaration");
});

test("single participant and blank declaration finish the same round correctly", async () => {
  const c = make([{_id: "a", initiative: 5}]);
  await c.startCombat();
  await c.nextTurn();
  await c.setDeclaration("a", "", c.wodState.roundKey);
  await c.nextTurn();
  assert.equal(c.round, 1);
  assert.equal(c.combatant.id, "a");
  await c.nextTurn();
  assert.equal(c.round, 2);
});

test("initiative and modifier remain fixed after declaration starts", async () => {
  const c = make();
  await c.combatants.get("a").update({initiative: 10});
  assert.equal(c.combatants.get("a").getFlag("WoD20", "initiativeModifier"), 5);
  c.combatants.get("a").actor.system.derivedTraits.initiativeMod.final = 99;
  await c.startCombat();
  await c.nextTurn();
  assert.deepEqual(c.wodState.order, ["b", "a", "c"]);
  await c.combatants.get("a").update({initiative: 99});
  assert.equal(c.combatants.get("a").initiative, 10);
  assert.deepEqual(c.wodState.order, ["b", "a", "c"]);
});

test("saved tie order survives reload, backtracking and restarting declarations", async () => {
  const c = make([{_id: "a", initiative: 10}, {_id: "b", initiative: 10}]);
  await c.startCombat();
  await c.nextTurn();
  const original = structuredClone(c.wodState.order);
  const loaded = new WoDCombat(c.toObject());
  loaded.setupTurns();
  assert.deepEqual(loaded.wodState.order, original);
  assert.equal(loaded.wodCurrent.id, original.at(-1));
  await loaded.previousTurn();
  await loaded.nextTurn();
  assert.deepEqual(loaded.wodState.order, original);
});

test("declaration permissions: own current participant only; GM can correct", async () => {
  const c = make([{_id: "a", initiative: 5, owner: "player"}, {_id: "b", initiative: 10, owner: "other"}]);
  await c.startCombat();
  await c.nextTurn();
  const key = c.wodState.roundKey;
  game.user = player;
  await c.setDeclaration("a", "Atacar", key);
  assert.equal(c.combatants.get("a").getFlag("WoD20", "declaration").text, "Atacar");
  await c.setDeclaration("b", "No autorizado", key);
  assert.equal(c.combatants.get("b").getFlag("WoD20", "declaration"), null);
  await c.nextTurn();
  assert.equal(c.wodCurrent.id, "a");
  game.user = gm;
  await c.nextTurn();
  game.user = player;
  await c.setDeclaration("a", "Demasiado tarde", key);
  assert.equal(c.combatants.get("a").getFlag("WoD20", "declaration").text, "Atacar");
});

test("previous round restores initiatives, intentions and order without rerolling", async () => {
  const c = make([{_id: "a", initiative: 5}]);
  await c.startCombat();
  await c.nextTurn();
  const key = c.wodState.roundKey;
  await c.setDeclaration("a", "Defender", key);
  await c.nextTurn();
  await c.nextTurn();
  assert.equal(c.combatants.get("a").getFlag("WoD20", "declaration"), null);
  await c.previousRound();
  assert.equal(c.round, 1);
  assert.equal(c.wodState.phase, "resolution");
  assert.equal(c.combatant.id, "a");
  assert.equal(c.combatants.get("a").initiative, 5);
  assert.equal(c.combatants.get("a").getFlag("WoD20", "declaration").text, "Defender");
});

test("remove the current declarer: advance continues with the next original participant", async () => {
  const c = make();
  await c.startCombat();
  await c.nextTurn();
  await c.remove("c");
  assert.equal(c.round, 1);
  await c.nextTurn();
  assert.equal(c.wodCurrent.id, "a");
});

test("remove the current resolver: no implicit round increment or skipped survivor", async () => {
  const c = make();
  await resolve(c);
  await c.remove("b");
  assert.equal(c.turn, null);
  assert.equal(c.round, 1);
  await c.nextTurn();
  assert.equal(c.combatant.id, "a");
});

test("late arrivals wait until the next round", async () => {
  const c = make();
  await resolve(c);
  await c.add({_id: "late", name: "late", initiative: 99, flags: {}});
  assert.equal(c.combatant.id, "b");
  assert.equal(c.wodState.order.includes("late"), false);
  await c.nextTurn();
  await c.nextTurn();
  await c.nextTurn();
  assert.equal(c.round, 2);
  assert.equal(c.combatants.get("late").initiative, 10);
});

test("defeated participants respect the combat setting", async () => {
  const c = make([{_id: "a", initiative: 5}, {_id: "b", initiative: null, defeated: true}]);
  await resolve(c);
  assert.deepEqual(c.wodState.order, ["a"]);
  await c.nextTurn();
  assert.equal(c.round, 2);
  foundry.documents.collections.CombatEncounters.settings.skipDefeated = false;
  assert.equal(c.wodEligible.length, 2);
});

test("double next click performs one transition", async () => {
  const c = make();
  await c.startCombat();
  await Promise.all([c.nextTurn(), c.nextTurn()]);
  assert.equal(c.wodState.phase, "declaration");
  assert.equal(c.wodState.cursor, 0);
});

test("native initiative rolling preserves null turn and snapshots modifiers", async () => {
  const c = make([{_id: "a", initiative: null, testModifier: 7}]);
  await c.startCombat();
  await c.rollInitiative("a");
  assert.equal(c.combatants.get("a").initiative, 10);
  assert.equal(c.combatants.get("a").getFlag("WoD20", "initiativeModifier"), 7);
  assert.equal(c.turn, null);
});

test("no participants and all participants removed do not crash", async () => {
  const empty = make([]);
  await empty.startCombat();
  await empty.nextTurn();
  assert.match(warnings.at(-1), /NoParticipants/);
  const c = make([{_id: "a", initiative: 5}]);
  await resolve(c);
  await c.remove("a");
  await c.nextTurn();
  assert.equal(c.round, 2);
  assert.equal(c.turn, null);
});

test("second round uses fresh results and the opposite order without duplicate round events", async () => {
  const c = make([{_id: "a", initiative: 10}, {_id: "b", initiative: 5}]);
  await resolve(c);
  await c.nextTurn();
  await c.nextTurn();
  await c.combatants.get("a").update({initiative: 2});
  await c.combatants.get("b").update({initiative: 20});
  await c.nextTurn();
  assert.equal(c.wodCurrent.id, "a");
  await c.nextTurn();
  await c.nextTurn();
  assert.equal(c.combatant.id, "b");
  assert.equal(c.events.filter(e => e[0] === "StartRound").length, 2);
});

test("reset clears active declarations and allows rolling again", async () => {
  const c = make([{_id: "a", initiative: 5}]);
  await c.startCombat();
  await c.nextTurn();
  const key = c.wodState.roundKey;
  await c.setDeclaration("a", "Old intention", key);
  await c.resetAll();
  assert.equal(c.wodState.phase, "initiative");
  assert.equal(c.round, 1);
  assert.equal(c.combatants.get("a").initiative, null);
  await c.combatants.get("a").update({initiative: 6});
  await c.nextTurn();
  await c.setDeclaration("a", "Stale save", key);
  assert.equal(c.combatants.get("a").getFlag("WoD20", "declaration"), null);
});

test("region and movement events fire only for action turns", async () => {
  const c = make([{_id: "a", initiative: 5}]);
  const events = [];
  c.combatants.get("a").token = {
    regions: [{_triggerEvent: async name => events.push(name)}],
    clearMovementHistory: async () => events.push("clearMovement")
  };
  await c.startCombat();
  await c.nextTurn();
  assert.deepEqual(events, ["tokenRoundStart"]);
  await c.nextTurn();
  assert.deepEqual(events, ["tokenRoundStart", "clearMovement", "tokenTurnStart"]);
  await c.nextTurn();
  assert.deepEqual(events, ["tokenRoundStart", "clearMovement", "tokenTurnStart", "tokenTurnEnd", "tokenRoundEnd", "tokenRoundStart"]);
});

test("first-round rolls are manual; later rounds automatically roll eligible PCs and NPCs once", async () => {
  const c = make([
    {_id: "pc", initiative: null, owner: "player", testModifier: 4},
    {_id: "npc", initiative: null, hidden: true, testModifier: 6},
    {_id: "defeated", initiative: null, defeated: true}
  ]);
  const rolls = [];
  const rollInitiative = c.rollInitiative.bind(c);
  c.rollInitiative = async (ids, options) => {
    rolls.push({round: c.round, ids: [...ids]});
    return rollInitiative(ids, options);
  };
  await c.startCombat();
  assert.equal(rolls.length, 0);
  assert.equal(c.wodPending.length, 2);
  await c.rollInitiative(["pc", "npc"]);
  await c.nextTurn();
  while (c.wodState.phase === "declaration") await c.nextTurn();
  c.combatants.get("pc").actor.system.derivedTraits.initiativeMod.final = 9;
  await Promise.all([c.nextRound(), c.nextRound()]);
  assert.deepEqual(rolls, [{round: 1, ids: ["pc", "npc"]}, {round: 2, ids: ["pc", "npc"]}]);
  assert.equal(c.combatants.get("defeated").initiative, null);
  assert.equal(c.combatants.get("pc").getFlag("WoD20", "initiativeModifier"), 9);
  assert.equal(c.wodState.phase, "initiative");
  assert.equal(c.turn, null);
  await c.nextTurn();
  while (c.wodState.phase === "declaration") await c.nextTurn();
  await c.nextRound();
  assert.equal(rolls.length, 3);
  assert.equal(rolls[2].round, 3);
  const saved = c.toObject();
  const reloaded = new WoDCombat(saved);
  reloaded.setupTurns();
  assert.deepEqual(reloaded.toObject(), saved);
});

test("automatic rolling waits for round-start modifier changes", async () => {
  const c = make([{_id: "a", initiative: 5, testModifier: 2}]);
  await resolve(c);
  c._onStartRound = async () => {
    await new Promise(resolve => setTimeout(resolve, 5));
    c.combatants.get("a").actor.system.derivedTraits.initiativeMod.final = 8;
  };
  await c.nextTurn();
  assert.equal(c.combatants.get("a").getFlag("WoD20", "initiativeModifier"), 8);
});
