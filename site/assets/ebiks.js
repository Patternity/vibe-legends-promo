// Little Rusta and Cargo live on this page. They are Ebiks, https://ebiks.day/
import { MascotEngine, dive, headingEdge, pop, retreat } from './micromascot/index.js';

const WALK = 0.09; // pixels in a millisecond
const RUN = 0.24;
const SIZE = { width: 50, height: 46 };
const HEROES = { rusta: '#ffd12e', cargo: '#33d15c' };
const button = document.querySelector('#ebiks');
const loop = duration => ({ duration, iterations: Infinity });
const poses = {
  walk: { keyframes: [{ transform: 'rotate(-3deg)' }, { transform: 'translateY(-2px) rotate(3deg)' }, { transform: 'rotate(-3deg)' }], timing: loop(420) },
  run: { keyframes: [{ transform: 'rotate(4deg)' }, { transform: 'translateY(-4px) rotate(7deg)' }, { transform: 'rotate(4deg)' }], timing: loop(240) },
  wave: { keyframes: [{ transform: 'scale(1)' }, { transform: 'scale(1.06,.93)' }, { transform: 'scale(1)' }], timing: loop(420) },
};

// The same drawings as everywhere on the page, only with legs that move.
async function hero(name) {
  const answer = await fetch(new URL(`${name}.svg`, import.meta.url));
  if (!answer.ok) throw new Error(`${name}: ${answer.status}`);
  const svg = new DOMParser().parseFromString(await answer.text(), 'image/svg+xml').documentElement;
  const legs = svg.querySelector('g > g');
  const parts = [...legs.children];
  for (const half of [parts.slice(0, 3), parts.slice(3)]) {
    const leg = document.createElementNS(svg.namespaceURI, 'g');
    leg.setAttribute('class', 'leg');
    leg.append(...half);
    legs.append(leg);
  }
  return { ...SIZE, poses, render: () => document.importNode(svg, true) };
}

const side = () => Math.random() < 0.5 ? 'right' : 'left';
const ends = (area, size, facing) => facing === 'right' ? [-size.width, area.width] : [area.width, -size.width];

/** All the way along an edge, perhaps with a stop to look around. */
const along = (pace, name, rest) => ({
  habitats: ['horizontal-path', 'heading'],
  async run({ area, size, move, pose, wait }) {
    const y = area.height - size.height;
    const facing = side();
    const [from, to] = ends(area, size, facing);
    const stop = rest ? area.width * (0.2 + Math.random() * 0.6) - size.width / 2 : to;
    const go = async (a, b) => {
      pose(name);
      await move([{ x: a, y }, { x: b, y }], { duration: Math.abs(b - a) / pace, facing });
    };
    await go(from, stop);
    if (!rest) return;
    pose('wave');
    await wait(1100);
    await go(stop, to);
  },
});

/** Up from behind a film or a board, and down again. */
const peek = {
  habitats: ['edge'],
  async run({ area, size, move, pose, wait }) {
    const facing = side();
    const x = Math.random() * (area.width - size.width);
    const up = area.height - size.height * 0.78;
    await move([{ x, y: area.height }, { x, y: up }], { duration: 380, easing: 'ease-out', facing });
    pose('wave');
    await wait(1500);
    await move([{ x, y: up }, { x, y: area.height }], { duration: 300, easing: 'ease-in', facing });
  },
};

const edge = (anchor, size) => {
  const inset = Math.min(24, anchor.width * 0.1);
  return { left: anchor.left + inset, top: anchor.top - size.height, width: anchor.width - inset * 2, height: size.height };
};
// Only as far as the first line of a heading goes.
const line = heading => (anchor, size) => {
  const range = document.createRange();
  range.selectNodeContents(heading);
  const text = range.getClientRects()[0];
  return text && headingEdge({ left: text.left, top: anchor.top, width: text.width, height: anchor.height }, size);
};

async function build() {
  const names = Object.keys(HEROES);
  const heroes = await Promise.all(names.map(hero));
  const engine = new MascotEngine({ maxActiveEvents: 2, spawnInterval: [1800, 6000], pointerRadius: 26, scroll: 'follow' });
  names.forEach((name, i) => engine.registerMascot(name, heroes[i]));
  const color = ({ mascot }) => HEROES[mascot];
  engine.registerExit('retreat', retreat());
  engine.registerExit('dive', dive({ color }));
  engine.registerExit('pop', pop({ color }));
  engine.registerBehavior('stroll', { ...along(WALK, 'walk', true), weight: 2 });
  engine.registerBehavior('dash', along(RUN, 'run', false));
  engine.registerBehavior('peek', peek);
  const live = (selector, type, geometry, behaviors) => document.querySelectorAll(selector).forEach((element, i) =>
    engine.registerHabitat({ id: `${type}-${i}`, element, type, geometry: geometry(element), behaviors }));
  live('.band', 'horizontal-path', () => undefined, ['stroll', 'dash']);
  live('.band h2', 'heading', line, ['stroll']);
  live('.split .film, .roster', 'edge', () => edge, ['peek']);
  return engine;
}

if (button) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const engine = await build();
  let asleep = false;
  const show = () => {
    // Whoever asked for less motion never sees them, so there is nothing to stop.
    button.hidden = calm.matches;
    button.textContent = asleep ? button.dataset.wake : button.dataset.sleep;
  };
  button.addEventListener('click', () => {
    asleep = !asleep;
    if (asleep) engine.stop();
    else engine.start();
    show();
  });
  calm.addEventListener('change', show);
  show();
  engine.start();
}
