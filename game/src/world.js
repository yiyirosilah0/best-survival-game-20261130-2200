// Tidewick's rules and state, with no drawing and no browser in it: the castaway, the
// island's gatherable nodes, day and night, hunger and health, campfires and shelters,
// and the gloomhounds that hunt at night. step() advances one fixed step and returns
// what happened as bit flags, so the caller can react (and play sounds) without the
// world knowing about screens or sound. Nothing here allocates after createWorld returns.

import {
  BUILD,
  COUNTS,
  DAY_PHASES,
  DAY_SECONDS,
  NODE,
  PLAYER,
  VITALS,
  WIN_DAY,
  WOLF,
  WORLD,
  COST,
} from './config.js';
import { ACTION_BUILD_FIRE, ACTION_BUILD_SHELTER, ACTION_EAT, ACTION_GATHER } from './input.js';

export const KIND_TREE = 0;
export const KIND_ROCK = 1;
export const KIND_BUSH = 2;
export const KIND_DRIFTWOOD = 3;

export const EVENT_CHOP = 1;
export const EVENT_PICKUP = 2;
export const EVENT_EAT = 4;
export const EVENT_BUILD = 8;
export const EVENT_DENIED = 16;
export const EVENT_HURT = 32;
export const EVENT_GROWL = 64;
export const EVENT_DUSK = 128;
export const EVENT_DAWN = 256;
export const EVENT_WIN = 512;
export const EVENT_OVER = 1024;

const ISLAND = { cx: WORLD.width / 2, cy: WORLD.height / 2, rx: 1120, ry: 720 };

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function clampToIsland(x, y) {
  const nx = (x - ISLAND.cx) / ISLAND.rx;
  const ny = (y - ISLAND.cy) / ISLAND.ry;
  const d = Math.hypot(nx, ny);
  if (d <= 0.94) return { x, y };
  const scale = 0.94 / d;
  return { x: ISLAND.cx + nx * scale * ISLAND.rx, y: ISLAND.cy + ny * scale * ISLAND.ry };
}

export function lightLevel(state) {
  const t = state.time;
  if (t < DAY_PHASES.dawnEnd) return 0.35 + 0.65 * (t / DAY_PHASES.dawnEnd);
  if (t < DAY_PHASES.dayEnd) return 1;
  if (t < DAY_PHASES.duskEnd) return 1 - 0.75 * ((t - DAY_PHASES.dayEnd) / (DAY_PHASES.duskEnd - DAY_PHASES.dayEnd));
  return 0.25;
}

export function phaseName(state) {
  const t = state.time;
  if (t < DAY_PHASES.dawnEnd) return 'Dawn';
  if (t < DAY_PHASES.dayEnd) return 'Day';
  if (t < DAY_PHASES.duskEnd) return 'Dusk';
  return 'Night';
}

export function isNight(state) {
  return state.time >= DAY_PHASES.duskEnd;
}

export function createWorld(random) {
  const player = { x: ISLAND.cx, y: ISLAND.cy + 60, facing: 1, gatherProgress: 0, gathering: null };
  const nodes = [];
  const campfires = [];
  const shelters = [];
  const wolves = [];
  for (let i = 0; i < 6; i += 1) wolves.push({ active: false, x: 0, y: 0, biteTimer: 0, growled: false, flee: false });

  const state = {
    player,
    nodes,
    campfires,
    shelters,
    wolves,
    day: 1,
    time: 4,
    health: VITALS.healthMax,
    hunger: VITALS.hungerMax,
    inv: { wood: 0, stone: 0, berry: 0 },
    score: 0,
    gathered: { wood: 0, stone: 0, berry: 0 },
    built: { campfire: 0, shelter: 0 },
    wolvesBeaten: 0,
    over: null,
    toast: '',
    toastTimer: 0,
    elapsed: 0,
    nightSpawned: false,
  };

  function scatter(count, kind, minR, maxR) {
    for (let i = 0; i < count; i += 1) {
      let x = 0;
      let y = 0;
      for (let tries = 0; tries < 40; tries += 1) {
        const angle = random() * Math.PI * 2;
        const r = minR + random() * (maxR - minR);
        x = ISLAND.cx + Math.cos(angle) * r * ISLAND.rx * 0.9;
        y = ISLAND.cy + Math.sin(angle) * r * ISLAND.ry * 0.9;
        if (dist(x, y, player.x, player.y) > 180) break;
      }
      const spec = kind === KIND_TREE ? NODE.tree : kind === KIND_ROCK ? NODE.rock : kind === KIND_BUSH ? NODE.bush : NODE.driftwood;
      nodes.push({
        kind,
        x,
        y,
        hitsLeft: spec.hits,
        maxHits: spec.hits,
        respawn: 0,
        active: true,
        wobble: random() * Math.PI * 2,
      });
    }
  }

  function reset() {
    player.x = ISLAND.cx;
    player.y = ISLAND.cy + 60;
    player.facing = 1;
    player.gatherProgress = 0;
    player.gathering = null;
    nodes.length = 0;
    campfires.length = 0;
    shelters.length = 0;
    for (const wolf of wolves) wolf.active = false;
    scatter(COUNTS.trees, KIND_TREE, 0.15, 0.85);
    scatter(COUNTS.rocks, KIND_ROCK, 0.2, 0.85);
    scatter(COUNTS.bushes, KIND_BUSH, 0.15, 0.8);
    scatter(COUNTS.driftwood, KIND_DRIFTWOOD, 0.8, 0.93);
    state.day = 1;
    state.time = 4;
    state.health = VITALS.healthMax;
    state.hunger = VITALS.hungerMax;
    state.inv = { wood: 0, stone: 0, berry: 0 };
    state.score = 0;
    state.gathered = { wood: 0, stone: 0, berry: 0 };
    state.built = { campfire: 0, shelter: 0 };
    state.wolvesBeaten = 0;
    state.over = null;
    state.toast = '';
    state.toastTimer = 0;
    state.elapsed = 0;
    state.nightSpawned = false;
  }

  function setToast(message) {
    state.toast = message;
    state.toastTimer = 2.6;
  }

  function nearestNode() {
    let best = null;
    let bestDist = PLAYER.gatherRange;
    for (const node of nodes) {
      if (!node.active) continue;
      const d = dist(player.x, player.y, node.x, node.y);
      if (d < bestDist) {
        bestDist = d;
        best = node;
      }
    }
    return best;
  }

  function nearestFire() {
    let best = null;
    let bestDist = BUILD.fireRadius + 40;
    for (const fire of campfires) {
      const d = dist(player.x, player.y, fire.x, fire.y);
      if (d < bestDist) {
        bestDist = d;
        best = fire;
      }
    }
    return best;
  }

  function nearestShelter() {
    let best = null;
    let bestDist = BUILD.shelterRadius + 30;
    for (const shelter of shelters) {
      const d = dist(player.x, player.y, shelter.x, shelter.y);
      if (d < bestDist) {
        bestDist = d;
        best = shelter;
      }
    }
    return best;
  }

  function spawnWolves() {
    const count = Math.min(5, 1 + state.day);
    let spawned = 0;
    for (const wolf of wolves) {
      if (spawned >= count) break;
      if (wolf.active) continue;
      const angle = random() * Math.PI * 2;
      wolf.x = ISLAND.cx + Math.cos(angle) * ISLAND.rx * 0.88;
      wolf.y = ISLAND.cy + Math.sin(angle) * ISLAND.ry * 0.88;
      wolf.biteTimer = 0;
      wolf.growled = false;
      wolf.flee = false;
      wolf.active = true;
      spawned += 1;
    }
    return spawned;
  }

  function applyGather(node) {
    const spec = node.kind === KIND_TREE ? NODE.tree : node.kind === KIND_ROCK ? NODE.rock : node.kind === KIND_BUSH ? NODE.bush : NODE.driftwood;
    let events = 0;
    if (node.kind === KIND_TREE || node.kind === KIND_DRIFTWOOD) {
      state.inv.wood += spec.yieldWood;
      state.gathered.wood += spec.yieldWood;
      state.score += spec.yieldWood;
    } else if (node.kind === KIND_ROCK) {
      state.inv.stone += spec.yieldStone;
      state.gathered.stone += spec.yieldStone;
      state.score += spec.yieldStone * 2;
    } else {
      state.inv.berry += spec.yieldBerry;
      state.gathered.berry += spec.yieldBerry;
      state.score += spec.yieldBerry * 2;
    }
    node.hitsLeft -= 1;
    if (node.hitsLeft <= 0) {
      node.active = false;
      node.respawn = spec.respawnSeconds;
    }
    events |= node.kind === KIND_TREE || node.kind === KIND_DRIFTWOOD ? EVENT_CHOP : EVENT_PICKUP;
    return events;
  }

  function tryBuild(kind) {
    const cost = kind === 'campfire' ? COST.campfire : COST.shelter;
    if (state.inv.wood < cost.wood || state.inv.stone < cost.stone) {
      setToast(`Need ${cost.wood} wood, ${cost.stone} stone for a ${kind}`);
      return EVENT_DENIED;
    }
    const list = kind === 'campfire' ? campfires : shelters;
    for (const built of list) {
      if (dist(player.x, player.y, built.x, built.y) < 220) {
        setToast(`Too close to another ${kind}`);
        return EVENT_DENIED;
      }
    }
    state.inv.wood -= cost.wood;
    state.inv.stone -= cost.stone;
    list.push({ x: player.x + 44 * player.facing, y: player.y + 30 });
    state.built[kind] += 1;
    state.score += 25;
    setToast(kind === 'campfire' ? 'Campfire lit — its light keeps the hounds back' : 'Shelter raised — rest inside to heal');
    return EVENT_BUILD;
  }

  /**
   * One fixed step. `move` is {x, y} each -1, 0 or 1. `gatherHeld` is true while the
   * gather key is held. `actions` are one-shot ACTION_* flags taken this frame.
   */
  function step(dt, move, gatherHeld, actions) {
    let events = 0;
    if (state.over !== null) return events;
    state.elapsed += dt;
    if (state.toastTimer > 0) state.toastTimer = Math.max(0, state.toastTimer - dt);

    // --- the clock: dawn, day, dusk, night, then the next day ---
    const wasNight = isNight(state);
    state.time += dt;
    if (state.time >= DAY_SECONDS) {
      state.time -= DAY_SECONDS;
      state.day += 1;
      state.nightSpawned = false;
      state.score += 100;
      events |= EVENT_DAWN;
      if (state.day >= WIN_DAY) {
        state.over = 'win';
        return events | EVENT_WIN;
      }
    }
    if (!wasNight && isNight(state) && !state.nightSpawned) {
      state.nightSpawned = true;
      const spawned = spawnWolves();
      if (spawned > 0) {
        events |= EVENT_DUSK | EVENT_GROWL;
        setToast(`${spawned} gloomhound${spawned > 1 ? 's' : ''} prowl the dark — stay by the fire!`);
      }
    }
    if (wasNight && !isNight(state)) {
      for (const wolf of wolves) wolf.flee = true;
    }

    // --- hunger, starvation, and healing by fire and shelter ---
    state.hunger = Math.max(0, state.hunger - VITALS.hungerDrainPerSecond * dt);
    if (state.hunger <= 0) {
      state.health -= VITALS.starveDamagePerSecond * dt;
      if (Math.floor(state.elapsed * 2) !== Math.floor((state.elapsed - dt) * 2)) setToast('Starving! Eat berries (3)');
    }
    const fire = nearestFire();
    const shelter = nearestShelter();
    if (fire) state.health = Math.min(VITALS.healthMax, state.health + VITALS.fireHealPerSecond * dt);
    if (shelter) state.health = Math.min(VITALS.healthMax, state.health + VITALS.shelterHealPerSecond * dt);

    // --- movement, kept on the island ---
    const len = Math.hypot(move.x, move.y);
    if (len > 0) {
      const nx = move.x / len;
      const ny = move.y / len;
      const next = clampToIsland(player.x + nx * PLAYER.speed * dt, player.y + ny * PLAYER.speed * dt);
      player.x = next.x;
      player.y = next.y;
      if (nx !== 0) player.facing = nx > 0 ? 1 : -1;
    }

    // --- gathering: hold E near a node, each hit takes a moment ---
    const node = nearestNode();
    if (gatherHeld && node !== null) {
      if (player.gathering !== node) {
        player.gathering = node;
        player.gatherProgress = 0;
      }
      player.gatherProgress += dt;
      if (player.gatherProgress >= PLAYER.gatherSeconds) {
        player.gatherProgress = 0;
        player.gathering = null;
        events |= applyGather(node);
      }
    } else {
      player.gathering = null;
      player.gatherProgress = 0;
    }

    // --- one-shot actions: build, eat ---
    if (actions & ACTION_BUILD_FIRE) events |= tryBuild('campfire');
    if (actions & ACTION_BUILD_SHELTER) events |= tryBuild('shelter');
    if (actions & ACTION_EAT) {
      if (state.inv.berry > 0) {
        state.inv.berry -= 1;
        state.hunger = Math.min(VITALS.hungerMax, state.hunger + VITALS.berryHunger);
        state.health = Math.min(VITALS.healthMax, state.health + VITALS.berryHealth);
        events |= EVENT_EAT;
      } else {
        setToast('No berries — gather some from the red bushes');
        events |= EVENT_DENIED;
      }
    }

    // --- nodes grow back ---
    for (const n of nodes) {
      if (!n.active && n.respawn > 0) {
        n.respawn -= dt;
        if (n.respawn <= 0) {
          n.active = true;
          n.hitsLeft = n.maxHits;
        }
      }
    }

    // --- gloomhounds: chase, circle the firelight, bite, flee at dawn ---
    for (const wolf of wolves) {
      if (!wolf.active) continue;
      if (wolf.biteTimer > 0) wolf.biteTimer -= dt;
      const dPlayer = dist(wolf.x, wolf.y, player.x, player.y);
      if (wolf.flee) {
        const away = Math.hypot(wolf.x - player.x, wolf.y - player.y) || 1;
        wolf.x += ((wolf.x - player.x) / away) * WOLF.speed * 1.4 * dt;
        wolf.y += ((wolf.y - player.y) / away) * WOLF.speed * 1.4 * dt;
        if (dPlayer > 900) {
          wolf.active = false;
          state.wolvesBeaten += 1;
        }
        continue;
      }
      let tx = player.x;
      let ty = player.y;
      // A lit campfire holds them at its edge.
      for (const f of campfires) {
        const dFire = dist(wolf.x, wolf.y, f.x, f.y);
        if (dFire < WOLF.fireKeepOut) {
          const away = Math.hypot(wolf.x - f.x, wolf.y - f.y) || 1;
          tx = f.x + ((wolf.x - f.x) / away) * WOLF.fireKeepOut;
          ty = f.y + ((wolf.y - f.y) / away) * WOLF.fireKeepOut;
          break;
        }
      }
      // A shelter hides the player: they wait outside it.
      if (shelter) {
        const dShelter = dist(wolf.x, wolf.y, shelter.x, shelter.y);
        if (dShelter < WOLF.shelterKeepOut) {
          const away = Math.hypot(wolf.x - shelter.x, wolf.y - shelter.y) || 1;
          tx = shelter.x + ((wolf.x - shelter.x) / away) * WOLF.shelterKeepOut;
          ty = shelter.y + ((wolf.y - shelter.y) / away) * WOLF.shelterKeepOut;
        }
      }
      const dTarget = dist(wolf.x, wolf.y, tx, ty);
      if (dTarget > 4) {
        const stepLen = Math.min(WOLF.speed * dt, dTarget);
        wolf.x += ((tx - wolf.x) / dTarget) * stepLen;
        wolf.y += ((ty - wolf.y) / dTarget) * stepLen;
      }
      if (!wolf.growled && dPlayer < 320) {
        wolf.growled = true;
        events |= EVENT_GROWL;
      }
      if (dPlayer < PLAYER.radius + WOLF.radius + 6 && wolf.biteTimer <= 0) {
        wolf.biteTimer = WOLF.biteCooldown;
        state.health -= WOLF.biteDamage;
        events |= EVENT_HURT;
        setToast('A gloomhound bit you!');
      }
    }

    // --- death ---
    if (state.health <= 0) {
      state.health = 0;
      state.over = state.hunger <= 0 ? 'starved' : 'slain';
      return events | EVENT_OVER;
    }
    return events;
  }

  /** Staging helper for the screenshot scenes: jump the clock to a day and time. */
  function setClock(day, time) {
    state.day = day;
    state.time = time;
    state.nightSpawned = isNight(state);
    if (state.nightSpawned) spawnWolves();
  }

  reset();
  return { state, reset, step, setClock, nearestNode, nearestFire, nearestShelter, lightLevel: () => lightLevel(state), phaseName: () => phaseName(state) };
}
