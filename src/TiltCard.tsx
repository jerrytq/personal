import { useEffect, useRef, type ReactNode } from 'react';

const MAX_TILT = 7; // degrees

/** Card that leans toward the mouse, with a soft sheen under the cursor. */
export default function TiltCard({ children }: { children: ReactNode }) {
  const sceneRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Listen on the scene, which never rotates, so the edges don't jitter
    const scene = sceneRef.current!;
    const card = cardRef.current!;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const now = { x: 0.5, y: 0.5, on: 0 };
    const goal = { x: 0.5, y: 0.5, on: 0 };
    let frame = 0;

    const tick = () => {
      now.x += (goal.x - now.x) * 0.12;
      now.y += (goal.y - now.y) * 0.12;
      now.on += (goal.on - now.on) * 0.12;
      card.style.setProperty('--rx', `${(0.5 - now.y) * 2 * MAX_TILT}deg`);
      card.style.setProperty('--ry', `${(now.x - 0.5) * 2 * MAX_TILT}deg`);
      card.style.setProperty('--mx', `${now.x * 100}%`);
      card.style.setProperty('--my', `${now.y * 100}%`);
      card.style.setProperty('--sheen', `${now.on}`);

      const settled =
        Math.abs(goal.x - now.x) +
          Math.abs(goal.y - now.y) +
          Math.abs(goal.on - now.on) <
        0.001;
      frame = settled ? 0 : requestAnimationFrame(tick);
    };

    const aim = (x: number, y: number, on: number) => {
      goal.x = x;
      goal.y = y;
      goal.on = on;
      if (!frame) frame = requestAnimationFrame(tick);
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || reduced.matches) return;
      const box = scene.getBoundingClientRect();
      aim(
        (e.clientX - box.left) / box.width,
        (e.clientY - box.top) / box.height,
        1,
      );
    };
    const onLeave = () => aim(0.5, 0.5, 0);

    scene.addEventListener('pointermove', onMove);
    scene.addEventListener('pointerleave', onLeave);
    return () => {
      cancelAnimationFrame(frame);
      scene.removeEventListener('pointermove', onMove);
      scene.removeEventListener('pointerleave', onLeave);
    };
  }, []);

  return (
    <div ref={sceneRef} className="scene">
      <div ref={cardRef} className="card">
        {children}
      </div>
    </div>
  );
}
