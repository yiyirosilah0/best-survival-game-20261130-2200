// The screenshot scenes behind ?shot=title|play|night|end. Each one plays the real rules
// forward from a fresh world, steered by a simple autopilot (walk to the nearest node it
// still needs, gather, build, eat, stand by the fire at night), so the frame is what a
// short game really looks like and the same seed always gives the same frame.
import { PLAYER, STEP, DAY_SECONDS } from './config.js';
import { KIND_BUSH, KIND_DRIFTWOOD, KIND_ROCK, KIND_TREE, EVENT_OVER, EVENT_WIN } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';

const TITLE_SECONDS = 5;
const MAX_BUILD_STEPS = 60 * 90;
const NIGHT_WAIT_SECONDS = 12;
const WIN_WAIT_SECONDS = 6;

/** The nearest active node of one kind, or null. */
function nearestKind(state, kind) {
  let best = null;
  let bestDist = Infinity;
  for (const node of state.nodes) {
    if (!node.active || node.kind !== kind) continue;
    const d = Math.hypot(node.x - state.player.x, node.y - state.player.y);
    if (d < bestDist) {
      bestDist = d;
      best = node;
    }
  }
  return best;
}

function moveToward(state, x, y) {
  const dx = x - state.player.x;
  const dy = y - state.player.y;
  const d = Math.hypot(dx, dy);
  if (d < 8) return { x: 0, y: 0 };
  return { x: dx / d, y: dy / d };
}

/**
 * One autopilot beat: walk to what is still needed, gather it, build when the
 * resources are in, eat when hungry, and stand by the fire once night falls.
 * Returns { move, gatherHeld, actions } for one world step.
 */
function autopilot(world) {
  const state = world.state;
  const player = state.player;
  const inv = state.inv;
  let actions = 0;

  // Night: stand by the campfire (or the shelter) and wait out the hounds. The
  // nearest fire or shelter is found from the lists directly: nearestFire() only
  // reports one already close enough to heal by.
  if (state.time >= 62) {
    let anchor = null;
    let bestDist = Infinity;
    for (const fire of state.campfires) {
      const d = Math.hypot(fire.x - player.x, fire.y - player.y);
      if (d < bestDist) {
        bestDist = d;
        anchor = { x: fire.x + 70, y: fire.y + 50 };
      }
    }
    if (anchor === null) {
      for (const shelter of state.shelters) {
        const d = Math.hypot(shelter.x - player.x, shelter.y - player.y);
        if (d < bestDist) {
          bestDist = d;
          anchor = { x: shelter.x, y: shelter.y };
        }
      }
    }
    if (anchor) {
      const d = Math.hypot(anchor.x - player.x, anchor.y - player.y);
      if (d > 40) return { move: moveToward(state, anchor.x, anchor.y), gatherHeld: false, actions: 0 };
      return { move: { x: 0, y: 0 }, gatherHeld: false, actions: 0 };
    }
  }

  // Build as soon as the resources are in: fire first, then shelter.
  if (state.built.campfire === 0 && inv.wood >= 5 && inv.stone >= 3) actions |= 8; // ACTION_BUILD_FIRE
  else if (state.built.campfire === 1 && state.built.shelter === 0 && inv.wood >= 8 && inv.stone >= 4) actions |= 16; // ACTION_BUILD_SHELTER
  if (actions !== 0) return { move: { x: 0, y: 0 }, gatherHeld: false, actions };

  // Eat a berry when hungry.
  if (inv.berry > 0 && state.hunger < 70) actions |= 32; // ACTION_EAT

  // Gather what is still needed, in build order.
  let target = null;
  if (inv.wood < 13) target = nearestKind(state, KIND_TREE) ?? nearestKind(state, KIND_DRIFTWOOD);
  else if (inv.stone < 7) target = nearestKind(state, KIND_ROCK);
  else if (inv.berry < 2) target = nearestKind(state, KIND_BUSH);
  if (target === null) {
    // Stocked up: idle near the campfire, chopping the nearest tree for the shot.
    const fire = world.nearestFire();
    if (fire) {
      const tree = nearestKind(state, KIND_TREE);
      if (tree && Math.hypot(tree.x - player.x, tree.y - player.y) < PLAYER.gatherRange) {
        return { move: { x: 0, y: 0 }, gatherHeld: true, actions };
      }
      return { move: moveToward(state, fire.x + 60, fire.y + 40), gatherHeld: false, actions };
    }
    return { move: { x: 0, y: 0 }, gatherHeld: false, actions };
  }
  const d = Math.hypot(target.x - player.x, target.y - player.y);
  if (d < PLAYER.gatherRange - 12) return { move: { x: 0, y: 0 }, gatherHeld: true, actions };
  return { move: moveToward(state, target.x, target.y), gatherHeld: false, actions };
}

/** Run the autopilot until the camp is built (or the step cap), then return the state. */
function buildCamp(world) {
  for (let i = 0; i < MAX_BUILD_STEPS; i += 1) {
    const beat = autopilot(world);
    const events = world.step(STEP, beat.move, beat.gatherHeld, beat.actions);
    if (events & EVENT_OVER) break;
    if (world.state.built.campfire === 1 && world.state.built.shelter === 1 && world.state.inv.berry >= 1) break;
  }
}

/**
 * Set `world` to the named scene (title, play, night or end; any other name is title)
 * and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'night' && name !== 'end') {
    for (let i = 0; i < TITLE_SECONDS / STEP; i += 1) world.step(STEP, { x: 0, y: 0 }, false, 0);
    return { screen: SCREEN_TITLE, best: 0 };
  }

  buildCamp(world);
  if (name === 'play') {
    // Back to midday on day 1, camp built, caught mid-gather on the bush nearest
    // the campfire, so the fire and the shelter stay in frame and the gather
    // ring shows.
    world.setClock(1, 30);
    const fire = world.state.campfires[0];
    let target = null;
    let targetDist = Infinity;
    for (const node of world.state.nodes) {
      if (!node.active || (node.kind !== KIND_BUSH && node.kind !== KIND_TREE)) continue;
      const d = fire ? Math.hypot(node.x - fire.x, node.y - fire.y) : Math.hypot(node.x - world.state.player.x, node.y - world.state.player.y);
      // Bushes first: they grow near the camp; a tree only if no bush is close.
      const weighted = node.kind === KIND_BUSH ? d : d + 400;
      if (weighted < targetDist) {
        targetDist = weighted;
        target = node;
      }
    }
    if (target) {
      for (let i = 0; i < 10 / STEP; i += 1) {
        const d = Math.hypot(target.x - world.state.player.x, target.y - world.state.player.y);
        if (d < PLAYER.gatherRange - 12) break;
        world.step(STEP, moveToward(world.state, target.x, target.y), false, 0);
      }
      for (let i = 0; i < 0.5 / STEP; i += 1) world.step(STEP, { x: 0, y: 0 }, true, 0);
    }
    return { screen: SCREEN_PLAY, best: world.state.score };
  }

  if (name === 'night') {
    // Just into the first night, the hounds closing on the firelight.
    world.setClock(1, 63);
    for (let i = 0; i < NIGHT_WAIT_SECONDS / STEP; i += 1) {
      const beat = autopilot(world);
      world.step(STEP, beat.move, beat.gatherHeld, beat.actions);
    }
    return { screen: SCREEN_PLAY, best: world.state.score };
  }

  // End: night of day 3, then the dawn of day 4 brings the rescue.
  world.setClock(3, DAY_SECONDS - WIN_WAIT_SECONDS);
  for (let i = 0; i < (WIN_WAIT_SECONDS + 2) / STEP; i += 1) {
    const beat = autopilot(world);
    const events = world.step(STEP, beat.move, beat.gatherHeld, beat.actions);
    if (events & EVENT_WIN) break;
  }
  const won = world.state.over === 'win';
  return { screen: won ? SCREEN_WIN : SCREEN_OVER, best: world.state.score };
}
