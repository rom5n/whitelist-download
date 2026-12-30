export interface Point { x: number; y: number }
export interface Drift extends Point {
  width: number;
  depth: number;
  heights: number[];
  kind: string;
}

export const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(n, max));

// Each sample stores the depth of snow along a real edge of the dashboard.
export function drift(kind: string, x: number, y: number, width: number): Drift {
  const depth = kind === 'floor' ? 19 : kind === 'card' ? 10 : 7;
  const phase = Math.random() * 10;
  const heights = Array.from({ length: Math.ceil(width / 3) + 1 }, (_, i) =>
    depth * (0.53 + 0.17 * Math.cos(i * 0.31 + phase) + 0.11 * Math.sin(i * 0.63) + Math.random() * 0.13));
  return { kind, x, y, width, heights, depth };
}

export function pile(d: Drift, x: number, amount: number, radius: number) {
  const spacing = d.width / (d.heights.length - 1);
  const start = Math.max(0, Math.ceil((x - radius - d.x) / spacing));
  const end = Math.min(d.heights.length - 1, Math.floor((x + radius - d.x) / spacing));
  for (let i = start; i <= end; i++) {
    const distance = (d.x + i * spacing - x) / radius;
    const before = d.heights[i];
    const limit = d.depth * (0.83 + 0.12 * Math.sin(i * 0.31) + 0.05 * Math.cos(i * 0.7));
    d.heights[i] = clamp(before + amount * (1 - distance * distance), 0, Math.max(before, limit));
  }
}

export const MAX_RADIUS = 23.8;
export const SNOWMAN_LIFETIME = 90_000;
const LOOSE_LIMIT = 6;
const SNOWMAN_LIMIT = 3;

// Measure removed snow in square CSS pixels, using the same profile that is drawn.
export function sweep(drifts: Drift[], { x, y }: Point, radius: number, capacity = Infinity) {
  let area = 0;
  for (const d of drifts) {
    const bottom = d.y + (d.kind === 'floor' ? 0 : 1.5);
    if (y + radius < bottom - d.depth || y - radius > bottom) continue;
    const last = d.heights.length - 1;
    const step = d.width / last;
    const start = Math.max(0, Math.ceil((x - radius - d.x) / step));
    const end = Math.min(last, Math.floor((x + radius - d.x) / step));
    for (let i = start; i <= end; i++) {
      const dx = d.x + i * step - x;
      const reach = Math.sqrt(Math.max(0, radius * radius - dx * dx));
      const depth = bottom - y;
      const overlap = Math.min(d.heights[i], depth + reach) - Math.max(0, depth - reach);
      if (overlap <= 0) continue;
      const width = (i === 0 || i === last) ? step / 2 : step;
      const take = Math.min(overlap, (capacity - area) / width, d.heights[i]);
      d.heights[i] -= take;
      area += take * width;
      if (area >= capacity) return area;
    }
  }
  return area;
}

export function collect(drifts: Drift[], point: Point, radius: number) {
  if (radius >= MAX_RADIUS) return MAX_RADIUS;
  const capacity = Math.PI * (MAX_RADIUS ** 2 - radius ** 2);
  const gathered = sweep(drifts, point, 10, capacity);
  return Math.min(MAX_RADIUS, Math.sqrt(radius ** 2 + gathered / Math.PI));
}

export interface PackedSnow {
  radius: number;
  created: number;
}

export interface Stack {
  x: number;
  balls: PackedSnow[];
  completed?: number;
}

export function topOf(stack: Stack, floor: number) {
  return stack.balls.reduce((y, ball) => y - 1.86 * ball.radius, floor);
}

export function targetFor(stacks: Stack[], x: number, radius: number) {
  let nearest: Stack | undefined;
  let distance = Infinity;
  for (const stack of stacks) {
    const dx = Math.abs(x - stack.x);
    if (stack.balls.length < 3 && dx < radius + stack.balls[0].radius && dx < distance) {
      nearest = stack;
      distance = dx;
    }
  }
  return nearest;
}

export function land(stacks: Stack[], x: number, ball: PackedSnow, width: number, now: number, target?: Stack) {
  if (target) {
    ball.radius = Math.min(ball.radius, target.balls.at(-1)!.radius * 0.81);
    target.balls.push(ball);
    if (target.balls.length === 3) target.completed = now;
  } else {
    const { radius } = ball;
    const positions = [x];
    for (const stack of stacks) {
      const gap = radius + stack.balls[0].radius + 1;
      positions.push(stack.x - gap, stack.x + gap);
    }
    positions.sort((a, b) => Math.abs(a - x) - Math.abs(b - x));
    const free = positions.find(pos => pos >= radius && pos <= width - radius &&
      stacks.every(s => Math.abs(s.x - pos) >= radius + s.balls[0].radius));
    if (free === undefined) return;
    stacks.push({ x: free, balls: [ball] });
  }
}

// A pair still counts as two loose balls. Moving a ball doesn't reset its age.
export function trimStacks(stacks: Stack[], now: number): Stack[] {
  if (!stacks.length) return [];
  const loose = stacks.filter(s => s.completed === undefined).flatMap(s => s.balls);
  if (loose.length > LOOSE_LIMIT) {
    const oldest = loose.sort((a, b) => a.created - b.created).slice(0, -LOOSE_LIMIT);
    for (const stack of stacks) stack.balls = stack.balls.filter(ball => !oldest.includes(ball));
  }
  const figures = stacks.filter(s => s.completed !== undefined).sort((a, b) => a.completed! - b.completed!);
  const collapsed = figures.filter((s, i) => i < figures.length - SNOWMAN_LIMIT || now - s.completed! >= SNOWMAN_LIFETIME);
  for (let i = stacks.length - 1; i >= 0; i--) {
    if (!stacks[i].balls.length || collapsed.includes(stacks[i])) stacks.splice(i, 1);
  }
  return collapsed;
}

// Use the calendar on the viewing device, including changes to its time zone.
export function isMidnight(now: Date) {
  return now.getHours() === 0 && now.getMinutes() === 0 && now.getSeconds() < 12;
}
