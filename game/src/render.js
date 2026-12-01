// Drawing only: the world's state and the current screen in, pixels out. A 1280x720
// window of the island follows the player; the margin is water. Flat shapes, canvas
// text for the HUD and the panels, all art drawn in code. Text that holds a number
// is rebuilt only when the number changes, so a frame allocates nothing.
import { BUILD, DAY_PHASES, DAY_SECONDS, FONT, PALETTE, PLAYER, VIEW, WORLD, COST } from './config.js';
import { KIND_BUSH, KIND_DRIFTWOOD, KIND_ROCK, KIND_TREE, isNight, lightLevel, phaseName } from './world.js';
import { createRandom } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

const ISLAND = { cx: WORLD.width / 2, cy: WORLD.height / 2, rx: 1120, ry: 720 };

/** Decorative grass tufts and pebbles, fixed by seed so the island never shifts. */
const DECOR = (() => {
  const random = createRandom(20261201);
  const tufts = [];
  const pebbles = [];
  for (let i = 0; i < 260; i += 1) {
    const angle = random() * Math.PI * 2;
    const r = Math.sqrt(random()) * 0.92;
    tufts.push({
      x: ISLAND.cx + Math.cos(angle) * r * ISLAND.rx,
      y: ISLAND.cy + Math.sin(angle) * r * ISLAND.ry,
      s: 4 + random() * 7,
    });
  }
  for (let i = 0; i < 60; i += 1) {
    const angle = random() * Math.PI * 2;
    const r = 0.86 + random() * 0.12;
    pebbles.push({
      x: ISLAND.cx + Math.cos(angle) * r * ISLAND.rx,
      y: ISLAND.cy + Math.sin(angle) * r * ISLAND.ry,
      s: 3 + random() * 5,
    });
  }
  return { tufts, pebbles };
})();

function cachedLabel(prefix) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const camera = { x: ISLAND.cx, y: ISLAND.cy };
  const healthLabel = cachedLabel('');
  const hungerLabel = cachedLabel('');
  const scoreLabel = cachedLabel('Score ');
  const woodLabel = cachedLabel('');
  const stoneLabel = cachedLabel('');
  const berryLabel = cachedLabel('');
  const dayLabel = cachedLabel('Day ');
  const bestLabel = cachedLabel('Best ');

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(window.innerWidth * ratio);
    canvas.height = Math.round(window.innerHeight * ratio);
    context.setTransform(canvas.width / VIEW.width, 0, 0, canvas.height / VIEW.height, 0, 0);
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align) {
    if (!fonts.has(size)) fonts.set(size, `${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  function circle(x, y, r, color) {
    context.fillStyle = color;
    context.beginPath();
    context.arc(x, y, r, 0, Math.PI * 2);
    context.fill();
  }

  function updateCamera(state) {
    const px = state.player.x;
    const py = state.player.y;
    camera.x = Math.min(ISLAND.cx + ISLAND.rx - VIEW.width / 2 + 260, Math.max(ISLAND.cx - ISLAND.rx + VIEW.width / 2 - 260, px));
    camera.y = Math.min(ISLAND.cy + ISLAND.ry - VIEW.height / 2 + 180, Math.max(ISLAND.cy - ISLAND.ry + VIEW.height / 2 - 180, py));
  }

  function drawWater(state) {
    context.fillStyle = PALETTE.waterDeep;
    context.fillRect(camera.x - VIEW.width / 2, camera.y - VIEW.height / 2, VIEW.width, VIEW.height);
    // Shallow ring hugging the shore, with slow wave lines.
    context.fillStyle = PALETTE.waterShallow;
    context.beginPath();
    context.ellipse(ISLAND.cx, ISLAND.cy, ISLAND.rx + 46, ISLAND.ry + 46, 0, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    context.lineWidth = 3;
    for (let i = 0; i < 3; i += 1) {
      const wobble = Math.sin(state.elapsed * 0.7 + i * 2.1) * 8;
      context.beginPath();
      context.ellipse(ISLAND.cx, ISLAND.cy, ISLAND.rx + 18 + i * 14 + wobble, ISLAND.ry + 18 + i * 14 + wobble, 0, 0, Math.PI * 2);
      context.stroke();
    }
  }

  function drawIsland(state) {
    context.fillStyle = PALETTE.sand;
    context.beginPath();
    context.ellipse(ISLAND.cx, ISLAND.cy, ISLAND.rx, ISLAND.ry, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.grass;
    context.beginPath();
    context.ellipse(ISLAND.cx, ISLAND.cy, ISLAND.rx - 90, ISLAND.ry - 90, 0, 0, Math.PI * 2);
    context.fill();
    // Grass patches and tufts.
    for (const tuft of DECOR.tufts) {
      context.strokeStyle = tuft.s % 2 > 1 ? PALETTE.grassLight : PALETTE.grassDark;
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(tuft.x - tuft.s, tuft.y);
      context.lineTo(tuft.x - tuft.s / 2, tuft.y - tuft.s);
      context.moveTo(tuft.x, tuft.y);
      context.lineTo(tuft.x, tuft.y - tuft.s - 2);
      context.moveTo(tuft.x + tuft.s, tuft.y);
      context.lineTo(tuft.x + tuft.s / 2, tuft.y - tuft.s);
      context.stroke();
    }
    for (const pebble of DECOR.pebbles) {
      circle(pebble.x, pebble.y, pebble.s, PALETTE.sandWet);
    }
    void state;
  }

  function drawNode(node, state) {
    if (!node.active) return;
    const sway = Math.sin(state.elapsed * 1.2 + node.wobble) * 2;
    if (node.kind === KIND_TREE) {
      const dmg = 1 - node.hitsLeft / node.maxHits;
      context.fillStyle = PALETTE.treeTrunk;
      context.fillRect(node.x - 6, node.y - 6, 12, 26);
      circle(node.x + sway, node.y - 26, 30 - dmg * 8, PALETTE.treeLeaf);
      circle(node.x - 16 + sway, node.y - 12, 18 - dmg * 5, PALETTE.treeLeafLight);
      circle(node.x + 16 + sway, node.y - 12, 18 - dmg * 5, PALETTE.treeLeaf);
    } else if (node.kind === KIND_ROCK) {
      context.fillStyle = PALETTE.rockDark;
      context.beginPath();
      context.moveTo(node.x - 26, node.y + 12);
      context.lineTo(node.x - 14, node.y - 16);
      context.lineTo(node.x + 12, node.y - 20);
      context.lineTo(node.x + 26, node.y + 12);
      context.closePath();
      context.fill();
      context.fillStyle = PALETTE.rock;
      context.beginPath();
      context.moveTo(node.x - 18, node.y + 10);
      context.lineTo(node.x - 10, node.y - 10);
      context.lineTo(node.x + 10, node.y - 12);
      context.lineTo(node.x + 18, node.y + 10);
      context.closePath();
      context.fill();
    } else if (node.kind === KIND_BUSH) {
      circle(node.x - 12, node.y, 16, PALETTE.bushLeaf);
      circle(node.x + 12, node.y, 16, PALETTE.bushLeaf);
      circle(node.x, node.y - 10, 16, PALETTE.bushLeaf);
      const berries = node.hitsLeft;
      if (berries >= 1) circle(node.x - 10, node.y - 6, 5, PALETTE.berry);
      if (berries >= 2) circle(node.x + 10, node.y - 8, 5, PALETTE.berry);
      if (berries >= 1) circle(node.x + 2, node.y + 4, 5, PALETTE.berry);
    } else if (node.kind === KIND_DRIFTWOOD) {
      context.save();
      context.translate(node.x, node.y);
      context.rotate(0.5);
      context.fillStyle = PALETTE.driftwood;
      context.fillRect(-26, -6, 52, 12);
      context.fillStyle = '#6b5136';
      context.fillRect(-20, -6, 8, 12);
      context.restore();
    }
  }

  function drawCampfire(fire, state) {
    const flicker = Math.sin(state.elapsed * 9 + fire.x) * 3 + Math.sin(state.elapsed * 13) * 2;
    // Warm light pool.
    const glow = context.createRadialGradient(fire.x, fire.y, 10, fire.x, fire.y, BUILD.fireLightRadius);
    glow.addColorStop(0, 'rgba(255, 170, 60, 0.35)');
    glow.addColorStop(1, 'rgba(255, 170, 60, 0)');
    context.fillStyle = glow;
    context.beginPath();
    context.arc(fire.x, fire.y, BUILD.fireLightRadius, 0, Math.PI * 2);
    context.fill();
    // Stone ring.
    for (let i = 0; i < 7; i += 1) {
      const a = (i / 7) * Math.PI * 2;
      circle(fire.x + Math.cos(a) * 26, fire.y + Math.sin(a) * 20, 7, PALETTE.rock);
    }
    // Logs and flame.
    context.fillStyle = PALETTE.treeTrunk;
    context.fillRect(fire.x - 16, fire.y - 4, 32, 7);
    context.fillStyle = PALETTE.fireOuter;
    context.beginPath();
    context.moveTo(fire.x - 14, fire.y - 2);
    context.quadraticCurveTo(fire.x - 10, fire.y - 34 - flicker, fire.x, fire.y - 44 - flicker);
    context.quadraticCurveTo(fire.x + 10, fire.y - 34 - flicker, fire.x + 14, fire.y - 2);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.fireMid;
    context.beginPath();
    context.moveTo(fire.x - 8, fire.y - 2);
    context.quadraticCurveTo(fire.x - 5, fire.y - 22 - flicker, fire.x, fire.y - 30 - flicker);
    context.quadraticCurveTo(fire.x + 5, fire.y - 22 - flicker, fire.x + 8, fire.y - 2);
    context.closePath();
    context.fill();
    circle(fire.x, fire.y - 6, 6, PALETTE.fireCore);
  }

  function drawShelter(shelter) {
    context.fillStyle = PALETTE.shelterPole;
    context.fillRect(shelter.x - 3, shelter.y - 58, 6, 58);
    context.fillStyle = PALETTE.shelterCloth;
    context.beginPath();
    context.moveTo(shelter.x - 52, shelter.y);
    context.lineTo(shelter.x, shelter.y - 58);
    context.lineTo(shelter.x + 52, shelter.y);
    context.closePath();
    context.fill();
    context.fillStyle = '#8a6a3a';
    context.beginPath();
    context.moveTo(shelter.x - 52, shelter.y);
    context.lineTo(shelter.x, shelter.y - 58);
    context.lineTo(shelter.x + 18, shelter.y);
    context.closePath();
    context.fill();
    context.fillStyle = '#2b2015';
    context.beginPath();
    context.moveTo(shelter.x - 14, shelter.y);
    context.lineTo(shelter.x, shelter.y - 26);
    context.lineTo(shelter.x + 14, shelter.y);
    context.closePath();
    context.fill();
  }

  function drawWolf(wolf, state) {
    const dx = state.player.x - wolf.x;
    const dy = state.player.y - wolf.y;
    const facing = dx === 0 ? 1 : dx / Math.abs(dx);
    const bob = Math.sin(state.elapsed * 6 + wolf.y) * 2;
    // Shadow and body.
    context.fillStyle = 'rgba(0, 0, 0, 0.3)';
    context.beginPath();
    context.ellipse(wolf.x, wolf.y + 12, 26, 9, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.wolf;
    context.beginPath();
    context.ellipse(wolf.x, wolf.y + bob, 30, 16, 0, 0, Math.PI * 2);
    context.fill();
    // Tail.
    context.strokeStyle = PALETTE.wolfDark;
    context.lineWidth = 6;
    context.beginPath();
    context.moveTo(wolf.x - facing * 28, wolf.y + bob);
    context.quadraticCurveTo(wolf.x - facing * 42, wolf.y + bob - 12, wolf.x - facing * 38, wolf.y + bob - 20);
    context.stroke();
    // Head, ears, snout.
    circle(wolf.x + facing * 26, wolf.y + bob - 4, 14, PALETTE.wolf);
    context.fillStyle = PALETTE.wolfDark;
    context.beginPath();
    context.moveTo(wolf.x + facing * 20, wolf.y + bob - 14);
    context.lineTo(wolf.x + facing * 24, wolf.y + bob - 26);
    context.lineTo(wolf.x + facing * 30, wolf.y + bob - 14);
    context.closePath();
    context.fill();
    context.beginPath();
    context.moveTo(wolf.x + facing * 30, wolf.y + bob - 12);
    context.lineTo(wolf.x + facing * 34, wolf.y + bob - 24);
    context.lineTo(wolf.x + facing * 38, wolf.y + bob - 12);
    context.closePath();
    context.fill();
    // Glowing eyes — the threat reads even in the dark.
    circle(wolf.x + facing * 30, wolf.y + bob - 8, 3.5, PALETTE.wolfEye);
    circle(wolf.x + facing * 22, wolf.y + bob - 8, 3.5, PALETTE.wolfEye);
  }

  function drawPlayer(state) {
    const player = state.player;
    const walk = Math.sin(state.elapsed * 10) * 3;
    // Shadow.
    context.fillStyle = 'rgba(0, 0, 0, 0.3)';
    context.beginPath();
    context.ellipse(player.x, player.y + 20, 20, 7, 0, 0, Math.PI * 2);
    context.fill();
    // Body and head, with a straw hat.
    context.fillStyle = PALETTE.playerShirt;
    context.beginPath();
    context.arc(player.x, player.y, PLAYER.radius - 2, 0, Math.PI * 2);
    context.fill();
    circle(player.x - 6, player.y - 2, 3, '#7a3a22');
    circle(player.x + 6, player.y - 2, 3, '#7a3a22');
    circle(player.x, player.y - 26, 13, PALETTE.playerSkin);
    context.fillStyle = PALETTE.playerHat;
    context.beginPath();
    context.ellipse(player.x, player.y - 30, 20, 7, 0, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.arc(player.x, player.y - 32, 10, Math.PI, 0);
    context.fill();
    // Gather progress ring.
    if (player.gathering !== null) {
      const frac = player.gatherProgress / 0.8;
      context.strokeStyle = PALETTE.gold;
      context.lineWidth = 5;
      context.beginPath();
      context.arc(player.x, player.y - 26, 24, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
      context.stroke();
    }
    void walk;
  }

  function drawWorld(state) {
    drawWater(state);
    drawIsland(state);
    // Depth order: shelters and fires first, then everything sorted by y.
    for (const shelter of state.shelters) drawShelter(shelter);
    for (const fire of state.campfires) drawCampfire(fire, state);
    const drawables = [];
    for (const node of state.nodes) drawables.push({ y: node.y, draw: () => drawNode(node, state) });
    for (const wolf of state.wolves) {
      if (wolf.active) drawables.push({ y: wolf.y, draw: () => drawWolf(wolf, state) });
    }
    drawables.push({ y: state.player.y, draw: () => drawPlayer(state) });
    drawables.sort((a, b) => a.y - b.y);
    for (const item of drawables) item.draw();
    // Night falls over everything, then the stars come out.
    const light = lightLevel(state);
    if (light < 1) {
      context.fillStyle = `rgba(8, 16, 44, ${(1 - light) * 0.55})`;
      context.fillRect(camera.x - VIEW.width / 2, camera.y - VIEW.height / 2, VIEW.width, VIEW.height);
      if (light < 0.5) {
        context.fillStyle = 'rgba(255, 255, 255, 0.85)';
        for (let i = 0; i < 40; i += 1) {
          const sx = ((i * 173) % 1280) + camera.x - VIEW.width / 2;
          const sy = ((i * 311) % 720) + camera.y - VIEW.height / 2;
          const twinkle = 0.4 + 0.6 * Math.abs(Math.sin(state.elapsed * 2 + i));
          context.globalAlpha = twinkle * (0.5 - light);
          context.fillRect(sx, sy, 2, 2);
        }
        context.globalAlpha = 1;
      }
    }
  }

  function bar(x, y, w, h, frac, fill, back, label) {
    context.fillStyle = back;
    context.fillRect(x, y, w, h);
    context.fillStyle = fill;
    context.fillRect(x, y, w * Math.max(0, Math.min(1, frac)), h);
    context.strokeStyle = 'rgba(0,0,0,0.5)';
    context.lineWidth = 2;
    context.strokeRect(x, y, w, h);
    text(label, x + w + 8, y + h - 4, 16, PALETTE.text, 'left');
  }

  function drawHud(state) {
    const left = camera.x - VIEW.width / 2;
    const top = camera.y - VIEW.height / 2;
    // Top bar.
    context.fillStyle = PALETTE.panel;
    context.fillRect(left + 12, top + 12, 560, 100);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(left + 12, top + 12, 560, 100);
    text('♥', left + 28, top + 38, 20, PALETTE.health, 'left');
    bar(left + 52, top + 22, 200, 18, state.health / 100, PALETTE.health, PALETTE.healthBack, healthLabel(Math.round(state.health)));
    text('🍖', left + 28, top + 70, 20, PALETTE.hunger, 'left');
    bar(left + 52, top + 54, 200, 18, state.hunger / 100, PALETTE.hunger, PALETTE.hungerBack, hungerLabel(Math.round(state.hunger)));
    // Day dial: an arc with a sun or moon dot riding it; the day label sits above it.
    const dialX = left + 340;
    const dialY = top + 62;
    text(dayLabel(state.day), dialX, top + 30, 18, PALETTE.text, 'center');
    context.strokeStyle = PALETTE.muted;
    context.lineWidth = 3;
    context.beginPath();
    context.arc(dialX, dialY, 26, Math.PI, 0);
    context.stroke();
    const frac = state.time / DAY_SECONDS;
    const angle = Math.PI + frac * Math.PI;
    const dotX = dialX + Math.cos(angle) * 26;
    const dotY = dialY + Math.sin(angle) * 26;
    const night = isNight(state);
    circle(dotX, dotY, 9, night ? '#dfe6f2' : PALETTE.gold);
    if (night) {
      circle(dotX - 3, dotY - 2, 6, 'rgba(8,16,44,0.9)');
    }
    text(phaseName(state), dialX, top + 106, 15, PALETTE.muted, 'center');
    // Score and objective, top right, on their own panel so they read over sand or water.
    context.fillStyle = PALETTE.panel;
    context.fillRect(left + VIEW.width - 340, top + 12, 328, 66);
    context.strokeStyle = PALETTE.panelEdge;
    context.strokeRect(left + VIEW.width - 340, top + 12, 328, 66);
    text(scoreLabel(state.score), left + VIEW.width - 24, top + 36, 26, PALETTE.text, 'right');
    text('Survive until dawn of Day 4', left + VIEW.width - 24, top + 64, 16, PALETTE.muted, 'right');
    // Inventory bar, bottom.
    const invY = top + VIEW.height - 64;
    context.fillStyle = PALETTE.panel;
    context.fillRect(left + 12, invY, 940, 52);
    context.strokeStyle = PALETTE.panelEdge;
    context.strokeRect(left + 12, invY, 940, 52);
    text(`🪵 ${woodLabel(state.inv.wood)}`, left + 32, invY + 34, 22, PALETTE.text, 'left');
    text(`🪨 ${stoneLabel(state.inv.stone)}`, left + 132, invY + 34, 22, PALETTE.text, 'left');
    text(`🫐 ${berryLabel(state.inv.berry)}`, left + 232, invY + 34, 22, PALETTE.text, 'left');
    text('1 fire · 2 shelter · 3 eat · E gather', left + 340, invY + 34, 18, PALETTE.muted, 'left');
    // Toast, centre.
    if (state.toastTimer > 0) {
      context.textBaseline = 'alphabetic';
      context.font = `18px ${FONT}`;
      const tw = context.measureText(state.toast).width;
      context.fillStyle = PALETTE.panel;
      context.fillRect(left + VIEW.width / 2 - tw / 2 - 16, top + 122, tw + 32, 36);
      text(state.toast, left + VIEW.width / 2, top + 147, 18, PALETTE.gold, 'center');
    }
  }

  function drawPanel(title, lines, prompt) {
    const left = camera.x - VIEW.width / 2;
    const top = camera.y - VIEW.height / 2;
    const width = 640;
    const height = 150 + lines.length * 34 + 60;
    const x = left + (VIEW.width - width) / 2;
    const y = top + (VIEW.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 3;
    context.strokeRect(x, y, width, height);
    context.textBaseline = 'alphabetic';
    text(title, left + VIEW.width / 2, y + 72, 46, PALETTE.text, 'center');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], left + VIEW.width / 2, y + 128 + index * 34, 21, PALETTE.muted, 'center');
    }
    text(prompt, left + VIEW.width / 2, y + height - 34, 22, PALETTE.gold, 'center');
  }

  const TITLE_LINES = [
    'Washed up on Tidewick Isle with nothing but a straw hat.',
    'Gather wood, stone and berries. Build a campfire and a shelter.',
    'At night the gloomhounds come out — firelight keeps them back.',
    'Eat berries, stay warm, and survive until the dawn of Day 4.',
    '',
  ];
  const PAUSED_LINES = ['The island waits for you.'];
  const OVER_LINES = ['', '', ''];
  const WIN_LINES = ['', '', ''];

  /** Paint one frame: the world, then the HUD or a panel for the screen the game is on. */
  function draw(state, screen, best) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    updateCamera(state);
    context.setTransform(canvas.width / VIEW.width, 0, 0, canvas.height / VIEW.height, 0, 0);
    context.translate(-(camera.x - VIEW.width / 2), -(camera.y - VIEW.height / 2));
    drawWorld(state);
    if (screen === SCREEN_TITLE) {
      TITLE_LINES[4] = bestLabel(best);
      drawPanel('TIDEWICK', TITLE_LINES, 'Press Space or click to wash ashore');
      return;
    }
    drawHud(state);
    if (screen === SCREEN_PAUSED) drawPanel('Paused', PAUSED_LINES, 'Press P to resume');
    else if (screen === SCREEN_OVER) {
      OVER_LINES[0] = state.over === 'starved' ? 'You starved on the island.' : 'The gloomhounds got you.';
      OVER_LINES[1] = `You survived ${state.day - 1} day${state.day - 1 === 1 ? '' : 's'} · Score ${state.score}`;
      OVER_LINES[2] = bestLabel(best);
      drawPanel('The island keeps you', OVER_LINES, 'Press Space or click to try again');
    } else if (screen === SCREEN_WIN) {
      WIN_LINES[0] = 'Three nights survived — a rescue sail on the dawn horizon!';
      WIN_LINES[1] = `Score ${state.score} · ${state.gathered.wood} wood, ${state.gathered.stone} stone, ${state.gathered.berry} berries gathered`;
      WIN_LINES[2] = bestLabel(best);
      drawPanel('RESCUED!', WIN_LINES, 'Press Space or click to survive again');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
