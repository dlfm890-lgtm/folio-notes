import { useCallback, useLayoutEffect, useRef } from 'react';

type Point = { x: number; y: number };
type Camera = Point & { scale: number };
type Bounds = Point & { width: number; height: number;
  nodes: Array<Point & { node: { id: string } }>;
};

export function useMapCamera(layout: Bounds | null) {
  const viewport = useRef<HTMLDivElement>(null);
  const scene = useRef<HTMLDivElement>(null);
  const percent = useRef<HTMLButtonElement>(null);
  const current = useRef<Camera>({ x: 0, y: 0, scale: 1 });
  const animation = useRef(0);
  const autoFit = useRef(true);

  const move = useCallback((to: Camera, animate = false) => {
    cancelAnimationFrame(animation.current);
    const paint = (v: Camera) => {
      current.current = v;
      if (scene.current) scene.current.style.transform = `translate3d(${v.x}px,${v.y}px,0) scale(${v.scale})`;
      if (percent.current) percent.current.textContent = Math.max(1, Math.round(v.scale * 100)) + '%';
    };
    if (!animate || document.documentElement.dataset.reduceMotion === 'true' ||
        matchMedia('(prefers-reduced-motion: reduce)').matches) return paint(to);
    const start = performance.now();
    const from = current.current;
    const frame = (time: number) => {
      const t = 1 - Math.pow(1 - Math.min(1, Math.max(0, time - start) / 300), 3);
      paint({ x: from.x + t * (to.x - from.x), y: from.y + t * (to.y - from.y),
        scale: from.scale + t * (to.scale - from.scale) });
      if (t < 1) animation.current = requestAnimationFrame(frame);
    };
    animation.current = requestAnimationFrame(frame);
  }, []);

  const fit = useCallback((animate = true) => {
    const el = viewport.current;
    if (!layout || !el) return;
    const { clientWidth: w, clientHeight: h } = el;
    const scale = Math.min(1.25, Math.max(1, w - 60) / layout.width, Math.max(1, h - 60) / layout.height);
    autoFit.current = true;
    move({ scale, x: w / 2 - layout.x * scale, y: h / 2 - layout.y * scale }, animate);
  }, [layout, move]);

  const focus = (p: Point) => {
    const el = viewport.current!;
    const scale = Math.max(current.current.scale, 1.15);
    autoFit.current = false;
    move({ scale, x: el.clientWidth / 2 - p.x * scale, y: el.clientHeight / 2 - p.y * scale }, true);
  };

  const zoom = useCallback((factor: number, anchor?: Point, dx = 0, dy = 0) => {
    const el = viewport.current!;
    const v = current.current;
    const p = anchor ?? { x: el.clientWidth / 2, y: el.clientHeight / 2 };
    const scale = Math.min(4, Math.max(Math.min(0.08, v.scale), v.scale * factor));
    const ratio = scale / v.scale;
    autoFit.current = false;
    move({ scale, x: p.x + (v.x - p.x) * ratio + dx, y: p.y + (v.y - p.y) * ratio + dy }, !anchor);
  }, [move]);

  const pinned = useRef<{ id: string; position: Point } | null>(null);
  const pin = (id: string) => {
    const position = layout?.nodes.find(item => item.node.id === id);
    if (position && !autoFit.current) pinned.current = { id, position };
  };
  const initialized = useRef(false);
  useLayoutEffect(() => {
    if (!layout) return;
    const el = viewport.current!;
    const anchor = pinned.current;
    pinned.current = null;
    const target = anchor && layout.nodes.find(item => item.node.id === anchor.id);
    if (anchor && target) {
      const v = current.current;
      move({ ...v, x: v.x + (anchor.position.x - target.x) * v.scale,
        y: v.y + (anchor.position.y - target.y) * v.scale }, true);
    } else fit(initialized.current);
    initialized.current = true;
    let w = el.clientWidth, h = el.clientHeight;
    const observer = new ResizeObserver(() => {
      if (w === el.clientWidth && h === el.clientHeight) return;
      const v = current.current;
      if (autoFit.current) fit(false);
      else move({ ...v, x: v.x + (el.clientWidth - w) / 2, y: v.y + (el.clientHeight - h) / 2 });
      w = el.clientWidth;
      h = el.clientHeight;
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [layout, fit, move]);

  const ready = !!layout;
  useLayoutEffect(() => {
    const el = viewport.current!;
    const pointers = new Map<number, Point>();
    const local = (e: MouseEvent) => {
      const rect = el.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (!ready) return;
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? el.clientHeight : 1;
      if (e.ctrlKey || e.metaKey) zoom(Math.exp(-e.deltaY * unit * 0.009), local(e));
      else zoom(1, local(e), -e.deltaX * unit, -e.deltaY * unit);
    };
    const down = (e: PointerEvent) => {
      if (!ready || e.button !== 0 || pointers.size >= 2) return;
      if (e.pointerType !== 'touch' && (e.target as Element).closest('button')) return;
      pointers.set(e.pointerId, local(e));
      if (pointers.size === 2 || !(e.target as Element).closest('button')) {
        for (const id of pointers.keys()) el.setPointerCapture(id);
      }
    };
    const drag = (e: PointerEvent) => {
      const prev = pointers.get(e.pointerId);
      if (!prev) return;
      const p = local(e);
      const dx = p.x - prev.x, dy = p.y - prev.y;
      if (!el.hasPointerCapture(e.pointerId)) {
        if (Math.hypot(dx, dy) < 6) return;
        el.setPointerCapture(e.pointerId);
      }
      el.style.cursor = 'grabbing';
      pointers.set(e.pointerId, p);
      const other = [...pointers].find(([id]) => id !== e.pointerId)?.[1];
      if (!other) return zoom(1, prev, dx, dy);
      const distance = (q: Point) => Math.max(1, Math.hypot(q.x - other.x, q.y - other.y));
      zoom(distance(p) / distance(prev), { x: (prev.x + other.x) / 2, y: (prev.y + other.y) / 2 }, dx / 2, dy / 2);
    };
    const end = (e: PointerEvent) => {
      pointers.delete(e.pointerId);
      if (!pointers.size) el.style.cursor = '';
    };
    const controller = new AbortController();
    const { signal } = controller;
    el.addEventListener('wheel', wheel, { passive: false, signal });
    el.addEventListener('pointerdown', down, { signal });
    el.addEventListener('pointermove', drag, { signal });
    el.addEventListener('pointerup', end, { signal });
    el.addEventListener('pointercancel', end, { signal });
    el.addEventListener('lostpointercapture', e => {
      if (e.target === el) end(e);
    }, { signal });
    return () => {
      cancelAnimationFrame(animation.current);
      controller.abort();
    };
  }, [zoom, ready]);
  return { viewport, scene, percent, fit, focus, zoom, pin, reset: () => zoom(1 / current.current.scale) };
}
