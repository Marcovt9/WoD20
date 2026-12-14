import test, {beforeEach} from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {createRequire} from "node:module";
import {installFoundry, gm, player} from "./foundry-harness.mjs";

installFoundry();
foundry.applications = {sidebar: {tabs: {CombatTracker: class {
  async _prepareCombatContext(context) { Object.assign(context, {combat: this.viewed, hasCombat: !!this.viewed, user: game.user}); }
  async _prepareTrackerContext(context) {
    context.user = game.user;
    context.turns = this.viewed.turns.filter(c => c.visible).map(c => ({id: c.id, name: c.name,
      initiative: c.initiative, isOwner: c.isOwner, isDefeated: c.isDefeated, hidden: c.hidden}));
  }
  async _onClickAction(event, target) { return this.viewed[target.dataset.action](); }
  _preSyncPartState() {}
  _syncPartState() {}
}}}};
const {WoDCombat} = await import("../module/combat.mjs");
const {WoDCombatant} = await import("../module/combatant.mjs");
const {WoDCombatTracker} = await import("../module/combat-tracker.mjs");
foundry.documents.Combatant = WoDCombatant;
beforeEach(() => { game.user = gm; });

async function make() {
  const c = new WoDCombat({combatants: [
    {_id: "a", name: "Visible", initiative: 3, owner: "player", flags: {}},
    {_id: "b", name: "Secret NPC", initiative: 8, hidden: true, flags: {}}
  ]});
  c.setupTurns();
  await c.startCombat();
  await c.nextTurn();
  const tracker = new WoDCombatTracker();
  tracker.viewed = c;
  return {c, tracker};
}

test("tracker follows declaration order and displays current intention", async () => {
  const {c, tracker} = await make();
  await c.setDeclaration("a", "Defender", c.wodState.roundKey);
  const context = {};
  await tracker._prepareTrackerContext(context, {});
  assert.deepEqual(context.turns.map(t => t.id), ["a", "b"]);
  assert.equal(context.turns[0].active, true);
  assert.equal(context.turns[0].wodIntention, "Defender");
  assert.equal(context.turns[0].wodEditInitiative, false);
  assert.deepEqual(context.turns.filter(t => t.wodCanDeclare).map(t => t.id), ["a"]);
  await c.nextTurn();
  await tracker._prepareTrackerContext(context, {});
  assert.deepEqual(context.turns.filter(t => t.wodCanDeclare).map(t => t.id), ["b"]);
  assert.equal(context.turns[0].wodIntention, "Defender");
  await c.nextTurn();
  await tracker._prepareTrackerContext(context, {});
  assert.deepEqual(context.turns.map(t => t.id), ["b", "a"]);
  assert.ok(context.turns.every(t => !t.wodCanDeclare));
});

test("hidden names and intentions are not exposed in player tracker context", async () => {
  const {c, tracker} = await make();
  await c.setDeclaration("b", "Secret intention", c.wodState.roundKey);
  await c.nextTurn();
  game.user = player;
  const context = {};
  await tracker._prepareTrackerContext(context, {});
  assert.deepEqual(context.turns.map(t => t.id), ["a"]);
  assert.equal(context.wod.currentName, "");
  assert.equal(context.turns[0].wodCanDeclare, false);
  assert.equal(JSON.stringify(context).includes("Secret"), false);
});

for (const [role, level, canRead, canWrite] of [
  ["GM", 0, true, true], ["Owner", 3, true, true],
  ["Observer", 2, true, false], ["Limited", 1, false, false], ["None", 0, false, false]
]) {
  test(`${role} declaration permissions apply to visible participants`, async () => {
    const {c, tracker} = await make();
    const other = c.combatants.get("b");
    await other.update({hidden: false, ownership: {player: level}});
    await c.setDeclaration("b", "Atacar al intruso", c.wodState.roundKey);
    await c.nextTurn();
    game.user = role === "GM" ? gm : player;
    const context = {};
    await tracker._prepareTrackerContext(context, {});
    const row = context.turns.find(t => t.id === "b");
    assert.equal(row.wodCanDeclare, canWrite);
    assert.equal(row.wodIntention, canRead ? "Atacar al intruso" : "");
    if (!canRead) assert.equal(JSON.stringify(context).includes("Atacar al intruso"), false);

    const declaration = {roundKey: c.wodState.roundKey, text: "Nueva acción"};
    if (!canWrite) {
      assert.equal(await other._preUpdate({"flags.WoD20.declaration": declaration}, {}, game.user), false);
    }
    await c.setDeclaration("b", declaration.text, declaration.roundKey);
    assert.equal(other.getFlag("WoD20", "declaration").text, canWrite ? "Nueva acción" : "Atacar al intruso");
  });
}

test("default Observer permission grants read access without edit access", async () => {
  const {c, tracker} = await make();
  await c.combatants.get("b").update({hidden: false, ownership: {default: 2}});
  await c.setDeclaration("b", "Vigilar", c.wodState.roundKey);
  await c.nextTurn();
  game.user = player;
  const context = {};
  await tracker._prepareTrackerContext(context, {});
  const row = context.turns.find(t => t.id === "b");
  assert.equal(row.wodIntention, "Vigilar");
  assert.equal(row.wodCanDeclare, false);
});

test("revoked permissions remove declarations and stale drafts from tracker context", async () => {
  const {c, tracker} = await make();
  await c.setDeclaration("a", "Texto guardado", c.wodState.roundKey);
  const combatant = c.combatants.get("a");
  const key = tracker._draftKey("a");
  game.user = player;
  tracker._wodDrafts = new Map([[key, "Borrador privado"]]);
  const context = {};
  await tracker._prepareTrackerContext(context, {});
  assert.equal(context.turns[0].wodDraft, "Borrador privado");

  combatant.owner = undefined;
  combatant.ownership = {player: 2};
  await tracker._prepareTrackerContext(context, {});
  assert.equal(context.turns[0].wodIntention, "Texto guardado");
  assert.equal(context.turns[0].wodDraft, "");
  assert.equal(tracker._wodDrafts.has(key), false);

  combatant.ownership.player = 1;
  await tracker._prepareTrackerContext(context, {});
  assert.equal(context.turns[0].wodIntention, "");
  assert.equal(JSON.stringify(context).includes("Texto guardado"), false);
});

test("owners still see their hidden participant's declaration", async () => {
  const {c, tracker} = await make();
  await c.combatants.get("a").update({hidden: true});
  await c.setDeclaration("a", "Ocultarme", c.wodState.roundKey);
  game.user = player;
  const context = {};
  await tracker._prepareTrackerContext(context, {});
  assert.deepEqual(context.turns.map(t => t.id), ["a"]);
  assert.equal(context.turns[0].wodIntention, "Ocultarme");
});

test("unsaved draft survives unrelated tracker rerenders", async () => {
  const {tracker} = await make();
  tracker._wodDrafts = new Map([[tracker._draftKey("a"), "Draft"]]);
  const context = {};
  await tracker._prepareTrackerContext(context, {});
  assert.equal(context.turns[0].wodDraft, "Draft");
  await tracker._prepareTrackerContext(context, {});
  assert.equal(context.turns[0].wodDraft, "Draft");
});

test("GM next action saves draft and ignores simultaneous clicks", async () => {
  const {c, tracker} = await make();
  tracker._wodDrafts = new Map([[tracker._draftKey("a"), "Attack"]]);
  const target = {dataset: {action: "nextTurn"}};
  await Promise.all([tracker._onClickAction({}, target), tracker._onClickAction({}, target)]);
  assert.equal(c.wodCurrent.id, "b");
  assert.equal(c.wodState.phase, "declaration");
  assert.equal(c.combatants.get("a").getFlag("WoD20", "declaration").text, "Attack");
});

function editorInput(tracker, value = "") {
  const id = tracker.viewed.wodCurrent.id;
  return {value, dataset: {draftKey: tracker._draftKey(id)},
    matches: selector => selector === ".wod20-intention-input",
    closest: () => ({dataset: {combatantId: id}})};
}

test("player typing automatically saves after a pause without a notification", async () => {
  const {c, tracker} = await make();
  game.user = player;
  const input = editorInput(tracker, "Defender");
  let notices = 0;
  const prior = ui.notifications.info;
  ui.notifications.info = () => notices++;
  try {
    tracker._onDeclarationInput({target: input});
    await new Promise(resolve => setTimeout(resolve, 400));
    await tracker._wodSaveQueue;
    assert.equal(c.combatants.get("a").getFlag("WoD20", "declaration").text, "Defender");
    assert.equal(notices, 0);
  } finally { ui.notifications.info = prior; }
});

test("leaving the field immediately saves edits and clearing saves an empty declaration", async () => {
  const {c, tracker} = await make();
  game.user = player;
  const input = editorInput(tracker, "Defender");
  tracker._onDeclarationInput({target: input});
  await tracker._onDeclarationFocusOut({target: input});
  assert.equal(c.combatants.get("a").getFlag("WoD20", "declaration").text, "Defender");
  input.value = "";
  tracker._onDeclarationInput({target: input});
  await tracker._onDeclarationFocusOut({target: input});
  assert.equal(c.combatants.get("a").getFlag("WoD20", "declaration").text, "");
});

test("slow autosave requests keep the latest text and finish before advancing", async () => {
  const {c, tracker} = await make();
  const save = c.setDeclaration.bind(c);
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  c.setDeclaration = async (...args) => { await gate; return save(...args); };
  const input = editorInput(tracker, "Primera versión");
  const first = tracker._onDeclarationFocusOut({target: input});
  await Promise.resolve();
  input.value = "Última versión";
  tracker._onDeclarationInput({target: input});
  const next = tracker._onClickAction({}, {dataset: {action: "nextTurn"}});
  assert.equal(c.wodCurrent.id, "a");
  release();
  await Promise.all([first, next]);
  assert.equal(c.combatants.get("a").getFlag("WoD20", "declaration").text, "Última versión");
  assert.equal(c.wodCurrent.id, "b");
});

test("stale editors cannot save into another turn or round", async () => {
  const {c, tracker} = await make();
  const input = editorInput(tracker, "Texto viejo");
  await c.nextTurn();
  await tracker._onDeclarationFocusOut({target: input});
  assert.equal(c.combatants.get("a").getFlag("WoD20", "declaration"), null);
  await c.nextTurn();
  await c.nextRound();
  await c.nextTurn();
  await tracker._onDeclarationFocusOut({target: input});
  assert.equal(c.combatants.get("a").getFlag("WoD20", "declaration"), null);
});

test("a failed save keeps the draft and prevents advancing until a retry succeeds", async () => {
  const {c, tracker} = await make();
  const save = c.setDeclaration.bind(c);
  c.setDeclaration = async () => { throw new Error("Save failed"); };
  const input = editorInput(tracker, "Defender");
  tracker._onDeclarationInput({target: input});
  const target = {dataset: {action: "nextTurn"}};
  await tracker._onClickAction({}, target);
  assert.equal(c.wodCurrent.id, "a");
  assert.equal(tracker._wodDrafts.get(input.dataset.draftKey), "Defender");
  assert.equal(target.disabled, false);
  c.setDeclaration = save;
  await tracker._onClickAction({}, target);
  assert.equal(c.wodCurrent.id, "b");
  assert.equal(c.combatants.get("a").getFlag("WoD20", "declaration").text, "Defender");
});

test("tracker rerenders preserve typing whitespace and caret only for the same editor", async () => {
  const {tracker} = await make();
  const input = editorInput(tracker, "Atacar ");
  Object.assign(input, {selectionStart: 3, selectionEnd: 5, selectionDirection: "forward"});
  const replacement = editorInput(tracker, "Atacar");
  replacement.focus = () => { replacement.focused = true; };
  replacement.setSelectionRange = (...args) => { replacement.selection = args; };
  const prior = {querySelector: () => input};
  const next = {querySelector: () => replacement};
  const state = {};
  tracker._preSyncPartState("tracker", next, prior, state);
  tracker._syncPartState("tracker", next, prior, state);
  assert.equal(replacement.value, "Atacar ");
  assert.equal(replacement.focused, true);
  assert.deepEqual(replacement.selection, [3, 5, "forward"]);
  replacement.dataset.draftKey = "another-round";
  replacement.value = "";
  tracker._syncPartState("tracker", next, prior, state);
  assert.equal(replacement.value, "");
});

test("local Handlebars renders both templates and escapes player text", {skip: !process.env.WOD20_FOUNDRY_APP}, async () => {
  const require = createRequire(path.join(process.env.WOD20_FOUNDRY_APP, "package.json"));
  const handlebars = require("handlebars").create();
  handlebars.registerHelper("localize", key => key);
  const {c, tracker} = await make();
  await c.setDeclaration("a", '<script>alert("test")</script>', c.wodState.roundKey);
  const context = {};
  await tracker._prepareCombatContext(context, {});
  await tracker._prepareTrackerContext(context, {});
  for (const name of ["tracker", "footer"]) {
    const template = fs.readFileSync(new URL(`../templates/combat/${name}.hbs`, import.meta.url), "utf8");
    const html = handlebars.compile(template)(context);
    assert.ok(html.length > 100);
    assert.equal(html.includes("<script>"), false);
    if (name === "tracker") {
      assert.ok(html.includes("&lt;script&gt;"));
      assert.equal((html.match(/<textarea/g) ?? []).length, 1);
      assert.equal(html.includes("placeholder="), false);
      assert.equal(html.includes("saveDeclaration"), false);
      await c.setDeclaration("a", "", c.wodState.roundKey);
      await tracker._prepareTrackerContext(context, {});
      const emptyHtml = handlebars.compile(template)(context);
      assert.match(emptyHtml, /<textarea[^>]*><\/textarea>/);
    }
  }
});
