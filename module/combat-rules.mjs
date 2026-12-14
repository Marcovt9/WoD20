/** Pure combat rules; no Foundry or browser dependencies. */
export const PHASES = Object.freeze({
  INITIATIVE: "initiative", DECLARATION: "declaration", RESOLUTION: "resolution"
});

export function hasInitiative(value) {
  return typeof value === "number" && Number.isFinite(value);
}

export function initiativeModifier(combatant) {
  const value = Number(combatant.actor?.system?.derivedTraits?.initiativeMod?.final ?? 0);
  return Number.isFinite(value) ? value : 0;
}

export function compareInitiative(a, b) {
  const ai = hasInitiative(a.initiative) ? a.initiative : -Infinity;
  const bi = hasInitiative(b.initiative) ? b.initiative : -Infinity;
  return (bi - ai) || ((b.modifier ?? 0) - (a.modifier ?? 0));
}

/** A unique, persisted permutation breaks ties without changing the displayed score. */
export function createRoundOrder(participants, previousTieOrder = [], random = Math.random) {
  const fresh = participants.map(p => p.id).filter(id => !previousTieOrder.includes(id));
  for (let i = fresh.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [fresh[i], fresh[j]] = [fresh[j], fresh[i]];
  }
  const tieOrder = [...previousTieOrder, ...fresh];
  const rank = new Map(tieOrder.map((id, i) => [id, i]));
  const order = [...participants].sort((a, b) =>
    compareInitiative(a, b) || rank.get(a.id) - rank.get(b.id)
  ).map(p => p.id);
  return {order, tieOrder};
}

export function phaseOrder(state) {
  return state.phase === PHASES.DECLARATION ? [...state.order].reverse() : [...state.order];
}

/** Keep the cursor in the original order even if someone is removed or defeated. */
export function nextEligibleIndex(order, currentIndex, eligibleIds, direction = 1) {
  const eligible = new Set(eligibleIds);
  for (let i = currentIndex + direction; i >= 0 && i < order.length; i += direction) {
    if (eligible.has(order[i])) return i;
  }
  return -1;
}

/** Declaration never dispatches action-turn events. Rewinding is a correction. */
export function lifecycleEvents(previous, current) {
  const events = [];
  if (current.round < previous.round || current.round === 0) return events;
  const newRound = current.round > previous.round;
  const wasAction = previous.phase === PHASES.RESOLUTION && previous.combatantId;
  const isAction = current.phase === PHASES.RESOLUTION && current.combatantId;
  const forwardAction = isAction && (previous.phase !== PHASES.RESOLUTION
    || current.resolutionIndex > previous.resolutionIndex);
  if (wasAction && (newRound || forwardAction)) events.push({type: "endTurn", state: previous});
  if (newRound) {
    if (previous.round > 0) events.push({type: "endRound", state: previous});
    events.push({type: "startRound", state: current});
  }
  if (isAction && (newRound || forwardAction)) events.push({type: "startTurn", state: current});
  return events;
}
