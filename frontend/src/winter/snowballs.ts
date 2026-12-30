import { clamp, collect, land, pile, sweep, targetFor, topOf, trimStacks, type Drift, type PackedSnow, type Point, type Stack } from './snow';
import { drawStack, snowball, type Palette } from './paint';

interface Ball extends Point, PackedSnow {
  speed: number;
}

interface Grab {
  pointer: number;
  ball: Ball;
  fresh: boolean;
}

interface Crumb extends Point {
  vx: number;
  vy: number;
  radius: number;
}

export function snowballs(signal: AbortSignal, drifts: Drift[], invalidate: () => void) {
  const stacks: Stack[] = [];
  const falling: Ball[] = [];
  const crumbs: Crumb[] = [];
  let grab: Grab | undefined;
  let previous: Point | undefined;

  function release() {
    if (!grab) return;
    if (!grab.fresh || grab.ball.radius >= 4) falling.push(grab.ball);
    grab = undefined;
    invalidate();
  }

  window.addEventListener('pointerdown', e => {
    if (e.button !== 0 || !e.isPrimary || grab || e.defaultPrevented) return;
    const element = e.target;
    if (!(element instanceof Element) || element.closest(
      'a, button, input, textarea, select, label, [contenteditable], [role="combobox"], [role="listbox"], [data-snow="qr"]',
    )) return;
    const { clientX: x, clientY: y } = e;
    const floor = window.innerHeight - 2;
    const stack = stacks.find(s => Math.abs(x - s.x) <= s.balls[0].radius + 2 && y >= topOf(s, floor) - 2);
    if (!stack && y < floor - 24 && (e.pointerType === 'touch' || element.closest('p, h1, h2, span, pre, code, dl, li'))) return;
    if (x >= document.documentElement.clientWidth - 10) return;

    previous = { x, y };
    const picked = stack?.balls.pop();
    if (stack) {
      stack.completed = undefined;
      if (!stack.balls.length) stacks.splice(stacks.indexOf(stack), 1);
    }
    grab = {
      pointer: e.pointerId, fresh: !picked,
      ball: {
        x, y, speed: 0,
        radius: picked?.radius ?? collect(drifts, previous, 0),
        created: picked?.created ?? performance.now(),
      },
    };
    invalidate();
  }, { signal });

  window.addEventListener('selectstart', e => {
    if (grab?.ball.radius) e.preventDefault();
  }, { signal });

  window.addEventListener('pointermove', e => {
    if (!e.isPrimary || (grab && grab.pointer !== e.pointerId)) return;
    const point = { x: e.clientX, y: e.clientY };
    if (grab && !(e.buttons & 1)) release();
    const from = previous ?? point;
    const dx = point.x - from.x;
    const dy = point.y - from.y;
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 4));
    for (let i = 1; i <= steps; i++) {
      const cursor = { x: from.x + dx * i / steps, y: from.y + dy * i / steps };
      if (grab?.fresh) grab.ball.radius = collect(drifts, cursor, grab.ball.radius);
      else if (!grab) sweep(drifts, cursor, 6);
    }
    if (grab) {
      grab.ball.x = point.x;
      grab.ball.y = point.y;
    }
    previous = point;
    invalidate();
  }, { signal, passive: true });

  window.addEventListener('pointerout', e => {
    if (!e.relatedTarget) previous = undefined;
  }, { signal });
  for (const type of ['pointerup', 'pointercancel'] as const) {
    window.addEventListener(type, e => {
      if (grab?.pointer === e.pointerId) release();
    }, { signal });
  }
  window.addEventListener('blur', release, { signal });

  function crumble(stack: Stack, floor: number) {
    for (const { radius } of stack.balls) {
      const pieces = Math.max(6, Math.ceil(radius ** 2 / 10));
      for (let i = 0; i < pieces; i++) {
        const angle = Math.random() * 2 * Math.PI;
        const offset = radius * Math.sqrt(Math.random());
        crumbs.push({
          x: stack.x + offset * Math.cos(angle),
          y: floor - radius + offset * Math.sin(angle),
          vx: (Math.random() - 0.5) * 240, vy: -Math.random() * 115,
          radius: radius / Math.sqrt(pieces),
        });
      }
      floor -= 1.86 * radius;
    }
  }

  return (c: CanvasRenderingContext2D, p: Palette, width: number, height: number, dt: number, reduced: boolean, now: number) => {
    const floor = height - 2;
    for (const stack of stacks) {
      const r = stack.balls[0].radius;
      stack.x = clamp(stack.x, r, width - r);
    }
    for (let i = falling.length - 1; i >= 0; i--) {
      const ball = falling[i];
      ball.x = clamp(ball.x, ball.radius, width - ball.radius);
      const target = targetFor(stacks, ball.x, ball.radius);
      const bottom = target ? topOf(target, floor) : floor;
      ball.speed += 1600 * dt;
      ball.y += ball.speed * dt;
      if (reduced || ball.y + ball.radius >= bottom) {
        land(stacks, ball.x, ball, width, now, target);
        falling.splice(i, 1);
      } else {
        snowball(c, p, ball.x, ball.y, ball.radius, ball.created);
      }
    }

    for (const stack of trimStacks(stacks, now)) crumble(stack, floor);
    for (const stack of stacks) drawStack(c, p, stack, floor);

    const ground = drifts.find(d => d.kind === 'floor');
    c.fillStyle = p.white;
    for (let i = crumbs.length - 1; i >= 0; i--) {
      const piece = crumbs[i];
      piece.vy += 740 * dt;
      piece.y += piece.vy * dt;
      piece.x += piece.vx * dt;
      if (reduced || piece.y >= floor) {
        if (ground) pile(ground, piece.x, Math.PI * piece.radius ** 2 / 12, 9);
        crumbs.splice(i, 1);
      } else {
        c.beginPath();
        c.arc(piece.x, piece.y, piece.radius, 0, Math.PI * 2);
        c.fill();
      }
    }

    if (grab && grab.ball.radius > 0) {
      const ball = grab.ball;
      const target = targetFor(stacks, ball.x, ball.radius);
      if (target) {
        c.globalAlpha = 0.4;
        const radius = Math.min(ball.radius, target.balls.at(-1)!.radius * 0.81);
        snowball(c, p, target.x, topOf(target, floor) - radius, radius, ball.created);
        c.globalAlpha = 1;
      }
      snowball(c, p, ball.x, clamp(ball.y, ball.radius, floor - ball.radius), ball.radius, ball.created);
    }
    return falling.length > 0 || crumbs.length > 0;
  };
}
