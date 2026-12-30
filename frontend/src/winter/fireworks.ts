import type { Palette } from './paint';

export function launch(width: number, height: number, p: Palette) {
  const scale = Math.min(1, width / 650, height / 560);
  const bursts = Array.from({ length: 15 }, (_, i) => {
    const x = width * (0.17 + (i * 0.417 + 0.33) % 0.66);
    const y = height * (0.18 + Math.random() * 0.42);
    const color = p.lights[i % p.lights.length];
    const sparks = Array.from({ length: 76 }, (_, n) => {
      const angle = n * 2.4;
      const speed = scale * (85 + Math.random() * 145);
      return {
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0.85 + Math.random() * 0.95,
      };
    });
    return { x, y, color, sparks, delay: i * 0.48 - Math.max(0, i - 10) * 0.31 };
  });

  return (c: CanvasRenderingContext2D, elapsed: number, reduced: boolean) => {
    if (elapsed > (reduced ? 2 : 8)) return false;
    c.save();
    for (const { x, y, color, sparks, delay } of bursts) {
      const t = (reduced ? 1.95 : elapsed) - delay - 0.65;
      if (t < -0.65 || t > 1.8) continue;
      if (t < 0) {
        if (reduced) continue;
        const tip = y + (height - y) * (t / 0.65) ** 2;
        const trail = c.createLinearGradient(x, tip, x, tip + 85);
        trail.addColorStop(0, p.white);
        trail.addColorStop(1, color + '00');
        c.globalAlpha = 1;
        c.fillStyle = trail;
        c.fillRect(x - 1, tip, 2, 85);
        continue;
      }
      for (const [i, spark] of sparks.entries()) {
        if (t >= spark.life) continue;
        const { vx, vy } = spark;
        c.globalAlpha = Math.min(1, (spark.life - t) * 1.6);
        c.strokeStyle = i % 6 === 0 ? p.white : color;
        c.lineWidth = i % 3 === 0 ? 2.6 : 1.5;
        c.beginPath();
        for (const age of [Math.max(0, t - 0.14), t]) {
          const travel = 1 - Math.exp(-age * 1.25);
          c.lineTo(x + vx * travel, y + vy * travel + 69 * scale * age * age);
        }
        c.stroke();
      }
    }
    c.restore();
    return true;
  };
}
