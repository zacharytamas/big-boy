// Blend noise at several scales once, then move two layers at different speeds.
function smokeTexture() {
  const tile = document.createElement('canvas');
  tile.width = tile.height = 512;
  const ctx = tile.getContext('2d')!;
  const grain = ctx.createImageData(512, 512);
  for (let i = 0; i < grain.data.length; i += 4) {
    grain.data[i] = Math.random() * 255;
    grain.data[i + 3] = 255;
  }
  const source = document.createElement('canvas');
  source.width = source.height = 512;
  source.getContext('2d')!.putImageData(grain, 0, 0);
  for (let size = 8; size <= 512; size *= 2) {
    ctx.globalAlpha = 8 / size;
    ctx.drawImage(source, 0, 0, size, size, 0, 0, 512, 512);
  }
  return ctx.getImageData(0, 0, 512, 512).data;
}

export function animateBlast(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const scale = 640 / Math.max(innerWidth, innerHeight);
  const w = (canvas.width = Math.round(innerWidth * scale));
  const h = (canvas.height = Math.round(innerHeight * scale));
  const frame = ctx.createImageData(w, h);
  const noise = smokeTexture();
  // Mirror at the edges so expanding smoke never crosses a visible tile seam.
  const mirror = (n: number) => (n & 512 ? 511 - (n & 511) : n & 511);
  const sample = (x: number, y: number) =>
    noise[4 * (mirror(x) + mirror(y) * 512)] / 255;
  const sparks = Array.from({ length: 420 }, () => {
    const angle = Math.random() * Math.PI * 2;
    const speed = 110 + Math.random() * 800;
    return {
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 120,
      life: 0.3 + Math.random() * 3.5,
    };
  });
  const paint = (t: number) => {
    const c = ctx;
    const radius = 24 + 320 * (1 - Math.exp(-5 * t));
    const heat = 1.6 * Math.exp(-1.25 * t);
    const lift = 110 * Math.log1p(t);
    for (let y = 0, i = 0; y < h; y++) {
      const dy = y - h * 0.58 + lift * 0.55;
      for (let x = 0; x < w; x++) {
        const dx = x - w / 2;
        const u = (dx * 210) / radius + 245;
        const v = (dy * 210) / radius + 215;
        const a = sample(u, v + lift * 0.4);
        const b = sample(u * 1.8 + a * 55, v * 1.8 + lift);
        const density = a * 0.65 + b * 0.35;
        const distance = Math.sqrt(dx * dx + dy * dy) / radius;
        const fire = Math.max(
          0,
          heat + 1.85 * (density - 0.5) - distance * 0.85
        );
        const smoke = 8 + Math.max(0, density - 0.35) * 85;
        const glow = (y / h) ** 4 * (0.4 + density) * 90;
        frame.data[i++] = smoke + fire * 590 + glow;
        frame.data[i++] = smoke + fire * fire * 330 + glow * 0.28;
        frame.data[i++] = smoke + fire ** 4 * 130;
        frame.data[i++] = 255;
      }
    }
    c.putImageData(frame, 0, 0);
    c.globalCompositeOperation = 'lighter';
    for (const { vx, vy, life } of sparks) {
      if (t > life) continue;
      const travel = (1 - Math.exp(-2 * t)) * 0.5;
      const x = w / 2 + vx * travel,
        y = h * 0.58 + vy * travel + 35 * t * t;
      c.globalAlpha = 1 - t / life;
      c.strokeStyle = '#ff9a39';
      c.beginPath();
      c.moveTo(x, y);
      const trail = 0.032 * Math.exp(-2 * t);
      c.lineTo(x - vx * trail, y - vy * trail - 2 * t);
      c.stroke();
    }
    c.globalAlpha = 1;
  };
  const start = performance.now();
  let id = 0;
  function tick(now: number) {
    const t = reduced ? 2.4 : (now - start) / 1000;
    paint(t);
    if (!reduced && t < 5) id = requestAnimationFrame(tick);
  }
  tick(start);
  return () => cancelAnimationFrame(id);
}
