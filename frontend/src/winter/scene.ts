import { clamp, drift, isMidnight, pile, type Drift, type Point } from './snow';
import { lights, palette, snowcap } from './paint';
import { snowballs } from './snowballs';
import { launch } from './fireworks';

interface Flake extends Point {
  radius: number;
  phase: number;
}

export function startWinter(canvas: HTMLCanvasElement, c: CanvasRenderingContext2D) {
  const events = new AbortController();
  const { signal } = events;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const drifts: Drift[] = [];
  const surfaces = new WeakMap<Element, Drift>();
  const flakes: Flake[] = [];
  let colors = palette();
  let width = 0;
  let height = 0;
  let qr: DOMRect | undefined;
  let measureUntil = 0;
  let lastFrame = 0;
  let time = 0;
  let frame = 0;
  let fireworks: ReturnType<typeof launch> | undefined;
  let launched = 0;
  let lastMidnight = '';

  function invalidate() {
    if (!frame && !document.hidden) frame = requestAnimationFrame(draw);
  }

  const drawBalls = snowballs(signal, drifts, invalidate);

  function measure() {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      c.setTransform(ratio, 0, 0, ratio, 0, 0);
      c.lineCap = 'round';
      c.lineJoin = 'round';
    }
    const count = clamp(Math.round(width * height / 6200), 55, 330);
    if (flakes.length > count) flakes.length = count;
    while (flakes.length < count) {
      flakes.push({
        x: Math.random() * width, y: Math.random() * height,
        radius: 0.65 + Math.random() ** 2 * 1.95, phase: Math.random() * Math.PI * 2,
      });
    }

    drifts.length = 0;
    qr = undefined;
    if (document.querySelector('[data-snow="off"]')) return;
    for (const el of document.querySelectorAll<HTMLElement>('[data-snow]')) {
      const kind = el.dataset.snow!;
      const box = el.getBoundingClientRect();
      if (!box.width || box.top > height || box.bottom < 0) continue;
      if (kind === 'qr') qr = box;
      if (kind !== 'panel') {
        // Ignore edges hidden behind sticky headers and clipped by scrolling parents.
        const hit = document.elementFromPoint(box.left + box.width / 2, box.top + 2);
        if (!hit || !el.contains(hit)) continue;
      }
      const inset = kind === 'qr' ? 34 : kind === 'panel' ? 17 : 9;
      const span = box.width - inset * 2;
      if (span < 12) continue;
      const edge = surfaces.get(el) ?? drift(kind, box.left + inset, box.top, span);
      edge.x = box.left + inset;
      edge.y = box.top;
      edge.width = span;
      surfaces.set(el, edge);
      drifts.push(edge);
    }
    const floor = surfaces.get(canvas);
    const ground = floor?.width === width ? floor : drift('floor', 0, height, width);
    ground.y = height;
    surfaces.set(canvas, ground);
    drifts.push(ground);
  }

  function layout() {
    measureUntil = performance.now() + 450;
    invalidate();
  }

  function celebrate() {
    launched = performance.now();
    fireworks = launch(width, height, colors);
    invalidate();
  }

  function checkTime() {
    // With continuous animation disabled, still expire completed figures.
    if (reduced.matches) invalidate();
    const now = new Date();
    if (isMidnight(now) && now.toDateString() !== lastMidnight && !document.hidden) {
      lastMidnight = now.toDateString();
      celebrate();
    }
  }

  function snowfall(dt: number) {
    c.fillStyle = colors.flake;
    for (const f of flakes) {
      const oldY = f.y;
      f.y += dt * (23 + f.radius * 19);
      f.x += dt * (9 * Math.sin(time * 0.47) + 17 * Math.cos(time + f.phase));
      if (f.x < 0) f.x += width;
      if (f.x > width) f.x %= width;
      let landed = false;
      for (const edge of drifts) {
        if (f.x < edge.x || f.x > edge.x + edge.width || oldY > edge.y || f.y < edge.y - edge.depth) continue;
        const i = Math.round((f.x - edge.x) / edge.width * (edge.heights.length - 1));
        const surface = edge.y - edge.heights[i];
        // Some flakes are closer to the viewer and pass in front of the upper edges.
        if (oldY < surface && f.y >= surface && (edge.kind === 'floor' || Math.random() < 0.48)) {
          pile(edge, f.x, f.radius * 1.8, 10 + f.radius * 4);
          landed = true;
          break;
        }
      }
      if (landed || f.y > height) {
        f.x = Math.random() * width;
        f.y = -4;
        continue;
      }
      c.globalAlpha = 0.18 + 0.19 * f.radius;
      c.beginPath();
      c.arc(f.x, f.y, f.radius, 0, 2 * Math.PI);
      c.fill();
    }
    c.globalAlpha = 1;
  }

  function draw(now: number) {
    frame = 0;
    if (document.hidden) return;
    if (now - lastFrame < 30) {
      invalidate();
      return;
    }
    const dt = Math.min((now - lastFrame) / 1000, 0.05);
    lastFrame = now;
    if (measureUntil) {
      measure();
      if (now >= measureUntil) measureUntil = 0;
    }
    c.clearRect(0, 0, width, height);
    if (!reduced.matches) {
      time += dt;
      snowfall(dt);
    }
    lights(c, colors, width, time);
    for (const edge of drifts) snowcap(c, colors, edge);
    const active = drawBalls(c, colors, width, height, dt, reduced.matches, now);
    if (fireworks && !fireworks(c, (now - launched) / 1000, reduced.matches)) fireworks = undefined;
    // Leave the entire scanner quiet zone clear even during a firework.
    if (qr) c.clearRect(qr.x + 10, qr.y + 10, qr.width - 20, qr.height - 20);
    if (measureUntil || !reduced.matches || active || fireworks) invalidate();
  }

  const changes = new MutationObserver(layout);
  changes.observe(document.getElementById('root')!, { childList: true, subtree: true });
  const theme = new MutationObserver(() => {
    colors = palette();
    layout();
  });
  theme.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  window.addEventListener('resize', layout, { signal });
  window.addEventListener('scroll', layout, { signal, capture: true, passive: true });
  window.addEventListener('wl-fireworks', celebrate, { signal });
  reduced.addEventListener('change', invalidate, { signal });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      cancelAnimationFrame(frame);
      frame = 0;
    } else {
      layout();
      checkTime();
    }
  }, { signal });
  measure();
  layout();
  checkTime();
  const clock = window.setInterval(checkTime, 1000);
  return () => {
    events.abort();
    changes.disconnect();
    theme.disconnect();
    window.clearInterval(clock);
    cancelAnimationFrame(frame);
  };
}
