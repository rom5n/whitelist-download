// node --experimental-strip-types --test tests/winter.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { collect, drift, isMidnight, land, MAX_RADIUS, pile, SNOWMAN_LIFETIME, sweep, targetFor, topOf, trimStacks } from '../src/winter/snow.ts';

test('a brush clears only nearby snow and flakes can rebuild that patch', () => {
  const card = drift('card', 100, 200, 300);
  const floor = drift('floor', 0, 600, 800);
  const far = card.heights[47];
  const ground = [...floor.heights];
  assert.ok(sweep([card, floor], { x: 250, y: 197 }, 6) > 0);
  assert.equal(card.heights[50], 0);
  assert.equal(card.heights[47], far);
  assert.deepEqual(floor.heights, ground);
  for (let i = 0; i < 50; i++) pile(card, 250, 1, 15);
  assert.ok(card.heights[50] > 0 && card.heights[50] <= card.depth);
});

test('only removed snow increases the packed area, up to 70% of the old radius', () => {
  const ground = drift('floor', 0, 600, 900);
  ground.heights.fill(12);
  const area = () => ground.heights.reduce((sum, h) => sum + h * 3, 0);
  const before = area();
  let r = collect([ground], { x: 50, y: 100 }, 0);
  assert.equal(r, 0);
  for (let x = 30; x <= 300; x += 2) {
    r = collect([ground], { x, y: 595 }, r);
    assert.ok(Math.abs(before - area() - Math.PI * r ** 2) < 1e-6);
  }
  assert.equal(r, MAX_RADIUS);
  assert.ok(Math.abs(r / 34 - 0.7) < 1e-9);
  assert.equal(collect([ground], { x: 45, y: 595 }, 0), 0);
  assert.equal(collect([], { x: 80, y: 595 }, 6), 6);
});

function drop(stacks, x, now, radius = 20) {
  land(stacks, x, { radius, created: now }, 1000, now, targetFor(stacks, x, radius));
  return trimStacks(stacks, now);
}

test('three nearby drops make a tapered snowman and the fourth starts a separate stack', () => {
  const stacks = [];
  drop(stacks, 130, 1);
  drop(stacks, 280, 2);
  const base = stacks[0];
  for (const x of [126, 145]) {
    const target = targetFor(stacks, x, 20);
    assert.equal(target, base);
    const top = topOf(base, 500);
    drop(stacks, x, 3);
    assert.ok(topOf(base, 500) < top);
  }
  const [bottom, middle, head] = base.balls.map(b => b.radius);
  assert.ok(bottom > middle && middle > head);
  assert.equal(targetFor(stacks, 131, 22), undefined);
  drop(stacks, 131, 4);
  assert.ok(Math.abs(stacks[2].x - base.x) >= 40);
  assert.equal(stacks[1].balls.length, 1);
});

test('the seventh loose ball evicts the oldest, counting both balls in a pair', () => {
  const stacks = [];
  [60, 120, 60, 180, 240, 300, 360].forEach((x, i) => drop(stacks, x, i));
  assert.equal(stacks.flatMap(s => s.balls).length, 6);
  assert.equal(stacks[0].balls[0].created, 2);
});

test('completion order decides which figure crumbles and loose balls survive expiry', () => {
  const stacks = [];
  drop(stacks, 120, 0);
  for (const [i, x] of [60, 60, 60, 120, 120, 180, 180, 180, 240, 240].entries()) drop(stacks, x, i + 1);
  assert.deepEqual(drop(stacks, 240, 11).map(s => s.x), [60]);
  assert.equal(stacks.length, 3);
  for (let i = 0; i < 6; i++) drop(stacks, 400 + i * 60, 12 + i);
  assert.equal(stacks.length, 9);
  assert.deepEqual(trimStacks(stacks, SNOWMAN_LIFETIME + 4), []);
  assert.deepEqual(trimStacks(stacks, SNOWMAN_LIFETIME + 5).map(s => s.x), [120]);
  assert.equal(trimStacks(stacks, SNOWMAN_LIFETIME + 11).length, 2);
  assert.equal(stacks.length, 6);
});

test('midnight follows local time, including the year boundary', () => {
  assert.equal(isMidnight(new Date(2026, 11, 31, 23, 59, 59)), false);
  assert.equal(isMidnight(new Date(2027, 0, 1, 0, 0, 0)), true);
  assert.equal(isMidnight(new Date(2027, 0, 2, 0, 0, 2)), true);
  assert.equal(isMidnight(new Date(2027, 0, 2, 0, 0, 12)), false);
  assert.equal(isMidnight(new Date(2027, 0, 1, 12, 0, 0)), false);
});
