import type { Drift, Stack } from './snow';

type Pen = CanvasRenderingContext2D;

export function palette() {
  const style = getComputedStyle(document.documentElement);
  const color = (key: string) => style.getPropertyValue(`--snow-${key}`).trim();
  return {
    white: color('white'), ice: color('ice'), shadow: color('shadow'), frost: color('frost'),
    flake: color('flake'), coal: color('coal'), twig: color('twig'), carrot: color('carrot'),
    scarf: color('scarf'), wire: color('wire'),
    lights: ['berry', 'honey', 'mint', 'blue', 'lilac', 'honey'].map(color),
  };
}
export type Palette = ReturnType<typeof palette>;

function dot(c: Pen, x: number, y: number, radius: number, color: string | CanvasGradient) {
  c.fillStyle = color;
  c.beginPath();
  c.arc(x, y, radius, 0, Math.PI * 2);
  c.fill();
}

function line(c: Pen, color: string, width: number, x: number, y: number, ...points: number[]) {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.beginPath();
  c.moveTo(x, y);
  for (let i = 0; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
  c.stroke();
}

function glow(c: Pen, x: number, y: number, size: number, color: string) {
  const halo = c.createRadialGradient(x, y, 0, x, y, size);
  halo.addColorStop(0, color + '99');
  halo.addColorStop(1, color + '00');
  c.fillStyle = halo;
  c.fillRect(x - size, y - size, size * 2, size * 2);
}

export function lights(c: Pen, p: Palette, width: number, time: number) {
  const spans = Math.max(1, Math.round(width / 260));
  const span = width / spans;
  const count = Math.round(span / 37);
  c.save();
  for (let i = 0; i < spans; i++) {
    const start = span * i;
    c.beginPath();
    c.moveTo(start, -2);
    c.quadraticCurveTo(start + span / 2, 20, start + span, -2);
    c.lineWidth = 1.5;
    c.strokeStyle = p.wire;
    c.stroke();
    for (let j = 0; j < count; j++) {
      const t = (j + 0.5) / count;
      const n = i * count + j;
      const color = p.lights[n % p.lights.length];
      c.save();
      c.translate(start + span * t, 44 * t * (1 - t) - 2);
      c.rotate(0.35 * Math.sin(n * 7.7) + 0.09 * Math.sin(time + n));
      c.fillStyle = p.wire;
      c.fillRect(-2.2, -1, 4.4, 5);
      const pulse = Math.sin(time * 1.7 + n * 2.4);
      glow(c, 0, 8, 19 + 4 * pulse, color);
      c.scale(1, 1.42);
      dot(c, 0, 5.6, 3.8, color);
      c.globalAlpha = 0.72 + 0.2 * pulse;
      dot(c, -0.8, 5.9, 1.8, p.white);
      c.restore();
    }
  }
  c.restore();
}

// Branched ice crystals grow inward from the upper right corner of a card.
function frost(c: Pen, p: Palette) {
  c.save();
  c.globalAlpha = 0.64;
  for (const [angle, size] of [[0.08, 64], [0.55, 33], [1.32, 24]]) {
    c.save();
    c.rotate(-angle);
    line(c, p.frost, 1, 0, 0, -size, 0);
    for (let i = 6; i < size - 3; i += 5) {
      const length = Math.min(9, (size - i) * 0.55);
      line(c, p.frost, 1, -i, 0, -i - length, length);
      if (i > 12) line(c, p.frost, 0.8, -i, 0, -i - 4, -3);
    }
    c.restore();
  }
  c.restore();
}

export function snowcap(c: Pen, p: Palette, d: Drift) {
  c.save();
  c.translate(d.x, d.y);
  const step = d.width / (d.heights.length - 1);
  const floor = d.kind === 'floor';
  const base = floor ? 0 : 1.5;
  c.beginPath();
  c.moveTo(0, base);
  for (let i = 0; i < d.heights.length; i++) {
    const h = d.heights[i];
    const taper = floor ? 1 : Math.min(1, i / 2, (d.heights.length - i - 1) / 2);
    const y = base - h * taper;
    const next = d.heights[i + 1] ?? h;
    c.quadraticCurveTo(i * step, y, Math.min(d.width, (i + 0.5) * step), base - (h + next) / 2 * taper);
  }
  c.lineTo(d.width, base);
  c.closePath();
  const snow = c.createLinearGradient(0, -d.depth * 0.6, 0, base);
  snow.addColorStop(0, p.white);
  snow.addColorStop(0.72, p.ice);
  snow.addColorStop(1, p.shadow);
  c.fillStyle = snow;
  c.fill();
  if (d.kind === 'card' && d.width > 220) {
    c.translate(d.width - 3, 5);
    frost(c, p);
  }
  c.restore();
}

// Keep the bumps fixed to each ball, even as it grows or gets picked up.
export function snowball(c: Pen, p: Palette, x: number, y: number, r: number, seed: number) {
  const phase = seed % (Math.PI * 2);
  c.save();
  c.translate(x, y);
  c.scale(r, r);
  c.beginPath();
  for (let i = 0; i < 36; i++) {
    const a = i * Math.PI / 18;
    const edge = 0.96 + 0.05 * Math.sin(3 * a + phase) + 0.035 * Math.cos(7 * a - phase)
      + 0.025 * Math.sin(13 * a + phase);
    c.lineTo(1.04 * edge * Math.cos(a), edge * Math.sin(a));
  }
  c.closePath();
  c.fillStyle = p.white;
  c.fill();
  c.clip();
  c.fillStyle = p.ice;
  c.beginPath();
  c.moveTo(-1.1, 0.15);
  c.quadraticCurveTo(-0.45, 1.06, 0.52, 0.54);
  c.lineTo(1.1, 0.05);
  c.lineTo(1.1, 1.1);
  c.lineTo(-1.1, 1.1);
  c.fill();
  for (let i = 0; i < 17; i++) {
    const a = phase + 2.4 * i;
    const d = 0.3 + (i % 5) * 0.16;
    dot(c, d * Math.cos(a), d * Math.sin(a), i % 2 ? 0.035 : 0.052, i % 4 ? p.ice : p.shadow);
  }
  c.restore();
}

export function drawStack(c: Pen, p: Palette, stack: Stack, floor: number) {
  const [base, middle, head] = stack.balls;
  const lean = Math.sin(base.created) * base.radius * 0.12;
  const bodyX = stack.x + lean;
  const headX = bodyX - lean * 0.45;
  if (head) {
    const y = floor - base.radius * 1.86 - middle.radius;
    const r = middle.radius;
    c.save();
    c.translate(bodyX, y);
    c.scale(r, r);
    line(c, p.twig, 0.15, -0.5, 0, -1.42, -0.28, -1.94, -0.82);
    line(c, p.twig, 0.1, -1.54, -0.4, -2.04, -0.35);
    line(c, p.twig, 0.14, 0.6, 0, 1.48, -0.65, 1.85, -1.25);
    line(c, p.twig, 0.1, 1.6, -0.82, 2.08, -0.92);
    c.restore();
  }
  for (const ball of stack.balls) {
    const x = ball === base ? stack.x : ball === middle ? bodyX : headX;
    snowball(c, p, x, floor - ball.radius, ball.radius, ball.created);
    floor -= 1.86 * ball.radius;
  }
  if (!head) return;

  const neck = floor + head.radius * 1.86;
  dot(c, bodyX + 1, neck + middle.radius * 0.79, middle.radius * 0.11, p.coal);
  dot(c, bodyX - 0.6, neck + middle.radius * 1.33, middle.radius * 0.095, p.coal);
  c.save();
  c.translate(headX, floor + head.radius * 0.86);
  c.scale(head.radius / 16, head.radius / 16);
  c.rotate(0.13 * Math.sin(head.created));
  line(c, p.scarf, 4.5, -10, 12, -14, 21, -12, 27);
  line(c, p.scarf, 4.5, -12, 12, -6, 14, 5, 14, 12, 11);
  dot(c, -6.3, -4.1, 1.95, p.coal);
  dot(c, 5.2, -5.3, 1.7, p.coal);
  for (const [x, y] of [[-6, 5], [-3, 7], [0, 7.7], [4, 7], [6.8, 4.4]]) dot(c, x, y, 1.05, p.coal);
  c.fillStyle = p.carrot;
  c.beginPath();
  c.moveTo(-2, -2);
  c.lineTo(6, -1);
  c.lineTo(15, 2.5);
  c.lineTo(-1, 3);
  c.fill();
  c.restore();
}
