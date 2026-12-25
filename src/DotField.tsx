import { useEffect, useRef } from 'react';

const SPACING = 28;
const DOT_RADIUS = 1.2;
const POINTER_RADIUS = 170;
const RIPPLE_SPEED = 650; // px per second
const RIPPLE_WIDTH = 90;
const RIPPLE_LIFE = 1.8; // seconds

// Same blue -> violet -> pink as the card border
const STOPS = [
  [59, 130, 246],
  [139, 92, 246],
  [236, 72, 153],
];

function colorAt(t: number) {
  const scaled = Math.min(Math.max(t, 0), 0.9999) * (STOPS.length - 1);
  const i = Math.floor(scaled);
  const mix = scaled - i;
  return STOPS[i]
    .map((c, k) => Math.round(c + (STOPS[i + 1][k] - c) * mix))
    .join(',');
}

type Ripple = { x: number; y: number; start: number };

/** Dot grid that bends around the pointer and ripples on click. */
export default function DotField() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext('2d')!;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');

    let width = 0;
    let height = 0;
    let dotColor = '';
    let frame = 0;
    let ripples: Ripple[] = [];
    const pointer = { x: 0, y: 0, tx: 0, ty: 0, strength: 0, target: 0 };

    const draw = (now: number) => {
      ctx.clearRect(0, 0, width, height);
      const lit: [number, number, number, number][] = [];
      const offsetX = (width % SPACING) / 2;
      const offsetY = (height % SPACING) / 2;

      ctx.fillStyle = dotColor;
      ctx.beginPath();
      for (let gx = offsetX; gx <= width; gx += SPACING) {
        for (let gy = offsetY; gy <= height; gy += SPACING) {
          let x = gx;
          let y = gy;
          let glow = 0;

          if (pointer.strength > 0.01) {
            const dx = gx - pointer.x;
            const dy = gy - pointer.y;
            const dist = Math.hypot(dx, dy) || 1;
            if (dist < POINTER_RADIUS) {
              const force = (1 - dist / POINTER_RADIUS) ** 2 * pointer.strength;
              x += (dx / dist) * force * 26;
              y += (dy / dist) * force * 26;
              glow += force * 1.4;
            }
          }

          for (const r of ripples) {
            const age = (now - r.start) / 1000;
            if (age < 0) continue;
            const dx = gx - r.x;
            const dy = gy - r.y;
            const dist = Math.hypot(dx, dy) || 1;
            const fromRing = Math.abs(dist - age * RIPPLE_SPEED);
            if (fromRing < RIPPLE_WIDTH) {
              const force =
                (1 - fromRing / RIPPLE_WIDTH) ** 2 * (1 - age / RIPPLE_LIFE);
              x += (dx / dist) * force * 14;
              y += (dy / dist) * force * 14;
              glow += force;
            }
          }

          if (glow > 0.02) {
            lit.push([x, y, Math.min(glow, 1), gx / width]);
          } else {
            ctx.moveTo(x + DOT_RADIUS, y);
            ctx.arc(x, y, DOT_RADIUS, 0, Math.PI * 2);
          }
        }
      }
      ctx.fill();

      for (const [x, y, glow, t] of lit) {
        ctx.fillStyle = `rgba(${colorAt(t)},${0.35 + glow * 0.65})`;
        ctx.beginPath();
        ctx.arc(x, y, DOT_RADIUS + glow * 2, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    const tick = (now: number) => {
      pointer.x += (pointer.tx - pointer.x) * 0.18;
      pointer.y += (pointer.ty - pointer.y) * 0.18;
      pointer.strength += (pointer.target - pointer.strength) * 0.1;
      ripples = ripples.filter((r) => now - r.start < RIPPLE_LIFE * 1000);
      draw(now);

      const settled =
        ripples.length === 0 &&
        Math.abs(pointer.target - pointer.strength) < 0.005 &&
        Math.hypot(pointer.tx - pointer.x, pointer.ty - pointer.y) < 0.1;
      // Go idle when nothing is moving so the page costs nothing at rest
      frame = settled ? 0 : requestAnimationFrame(tick);
    };

    const wake = () => {
      if (!frame) frame = requestAnimationFrame(tick);
    };

    const readTheme = () => {
      dotColor = getComputedStyle(canvas).getPropertyValue('--dot').trim();
      draw(performance.now());
    };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      draw(performance.now());
    };

    const onMove = (e: PointerEvent) => {
      if (reduced.matches) return;
      if (pointer.strength < 0.01) {
        pointer.x = e.clientX;
        pointer.y = e.clientY;
      }
      pointer.tx = e.clientX;
      pointer.ty = e.clientY;
      pointer.target = 1;
      wake();
    };

    const onLeave = () => {
      pointer.target = 0;
      wake();
    };

    const onUp = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') onLeave();
    };

    const onDown = (e: PointerEvent) => {
      if (reduced.matches) return;
      ripples.push({ x: e.clientX, y: e.clientY, start: performance.now() });
      wake();
    };

    resize();
    readTheme();
    if (!reduced.matches) {
      // One hello ripple from behind the card
      ripples.push({
        x: width / 2,
        y: height / 2,
        start: performance.now() + 350,
      });
      wake();
    }

    const themeObserver = new MutationObserver(readTheme);
    themeObserver.observe(document.documentElement, {
      attributeFilter: ['data-theme'],
    });
    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onLeave);
    document.documentElement.addEventListener('pointerleave', onLeave);

    return () => {
      cancelAnimationFrame(frame);
      themeObserver.disconnect();
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onLeave);
      document.documentElement.removeEventListener('pointerleave', onLeave);
    };
  }, []);

  return <canvas ref={canvasRef} className="dot-field" aria-hidden />;
}
