import test from "node:test";
import assert from "node:assert/strict";
import {createRoundOrder, phaseOrder, nextEligibleIndex, lifecycleEvents, hasInitiative} from "../module/combat-rules.mjs";

test("total, modifier and saved random rank determine priority", () => {
  const rows = [
    {id: "a", initiative: 10, modifier: 5}, {id: "b", initiative: 10, modifier: 7},
    {id: "c", initiative: 12, modifier: 1}, {id: "d", initiative: 10, modifier: 5}
  ];
  const result = createRoundOrder(rows, [], () => 0);
  assert.deepEqual(result.order, ["c", "b", "d", "a"]);
  assert.equal(new Set(result.tieOrder).size, rows.length);
  assert.deepEqual(createRoundOrder(rows, result.tieOrder, () => { throw Error("Must not reroll"); }), result);
  assert.deepEqual(phaseOrder({...result, phase: "declaration"}), ["a", "d", "b", "c"]);
});

test("zero is a rolled initiative; missing and non-finite values are not", () => {
  assert.equal(hasInitiative(0), true);
  for (const value of [null, undefined, NaN, Infinity, "0"]) assert.equal(hasInitiative(value), false);
});

test("removed or defeated participants do not move the original cursor", () => {
  assert.equal(nextEligibleIndex(["a", "b", "c"], 0, ["a", "c"]), 2);
  assert.equal(nextEligibleIndex(["a", "b", "c"], 2, ["a", "c"], -1), 0);
  assert.equal(nextEligibleIndex(["a"], 0, []), -1);
});

test("declarations do not emit action lifecycle events", () => {
  const first = {round: 1, phase: "initiative", turn: null, combatantId: null};
  const declared = {...first, phase: "declaration"};
  assert.deepEqual(lifecycleEvents(first, declared), []);
  assert.deepEqual(lifecycleEvents(declared, declared), []);
  const resolving = {...first, phase: "resolution", turn: 0, resolutionIndex: 0, combatantId: "a"};
  assert.deepEqual(lifecycleEvents(declared, resolving).map(e => e.type), ["startTurn"]);
  assert.deepEqual(lifecycleEvents(resolving, {...first, round: 2}).map(e => e.type), ["endTurn", "endRound", "startRound"]);
  assert.deepEqual(lifecycleEvents(resolving, declared), []);
});

test("backward corrections do not reapply effects", () => {
  const state = {round: 2, phase: "resolution", resolutionIndex: 2, combatantId: "c"};
  assert.deepEqual(lifecycleEvents(state, {...state, resolutionIndex: 1, combatantId: "b"}), []);
  assert.deepEqual(lifecycleEvents(state, {...state, round: 1}), []);
});
