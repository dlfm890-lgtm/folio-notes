import { useCallback, useEffect, useRef, useState } from 'react';

const KEY = 'folio_content_zoom_v1';
const clamp = (value: number) => Math.min(2, Math.max(0.7, value));
type Anchor = { viewport: HTMLElement; target: Element; y: number; fraction: number };

export function useContentZoom(reduceMotion: boolean) {
  const [scale, setScale] = useState(() => {
    try {
      const value = Number(localStorage.getItem(KEY) ?? 1);
      return Number.isFinite(value) ? clamp(value) : 1;
    } catch { return 1; }
  });
  const current = useRef(scale);
  const goal = useRef(scale);
  const anchor = useRef<Anchor | null>(null);
  const frame = useRef(0);
  const previous = useRef(0);

  const selectScale = useCallback((value: number, point?: Anchor, immediate = false) => {
    goal.current = clamp(value);
    anchor.current = point ?? null;
    const instant = immediate || reduceMotion || matchMedia('(prefers-reduced-motion: reduce)').matches;
    const draw = (time: number) => {
      const delta = goal.current - current.current;
      const dt = previous.current ? Math.max(1, time - previous.current) : 16;
      previous.current = time;
      const done = instant || Math.abs(delta) < 0.001;
      current.current = done ? goal.current : current.current + delta * (1 - Math.exp(-dt / 38));
      document.documentElement.style.setProperty('--folio-content-zoom', String(current.current));
      const point = anchor.current;
      if (point?.target.isConnected) {
        const box = point.target.getBoundingClientRect();
        const factor = point.viewport.getBoundingClientRect().height / point.viewport.clientHeight || 1;
        point.viewport.scrollTop += (box.top + box.height * point.fraction - point.y) / factor;
      }
      if (!done) frame.current = requestAnimationFrame(draw);
      else {
        frame.current = 0;
        previous.current = 0;
        setScale(current.current);
        try { localStorage.setItem(KEY, String(current.current)); } catch { /* Storage unavailable */ }
      }
    };
    if (immediate && frame.current) {
      cancelAnimationFrame(frame.current);
      frame.current = 0;
    }
    if (!frame.current) frame.current = requestAnimationFrame(draw);
  }, [reduceMotion]);

  useEffect(() => {
    document.documentElement.style.setProperty('--folio-content-zoom', String(current.current));
    return () => cancelAnimationFrame(frame.current);
  }, []);

  useEffect(() => {
    const wheel = (event: WheelEvent) => {
      if (event.defaultPrevented || !(event.ctrlKey || event.metaKey)) return;
      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest('[data-mind-map]')) return;
      event.preventDefault();
      const viewport = target?.closest<HTMLElement>('[data-document-viewport]');
      const doc = viewport?.querySelector('.folio-document-zoom');
      if (!viewport || !doc) return;
      const block = target?.closest('[data-editor-block]') ?? doc;
      const rect = block.getBoundingClientRect();
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? viewport.clientHeight : 1;
      selectScale(goal.current * Math.exp(-event.deltaY * unit * 0.0025), {
        viewport, target: block, y: event.clientY,
        fraction: rect.height ? (event.clientY - rect.top) / rect.height : 0,
      });
    };
    window.addEventListener('wheel', wheel, { passive: false });
    return () => window.removeEventListener('wheel', wheel);
  }, [selectScale]);

  const adjustScale = useCallback((step: number) => selectScale(goal.current + step), [selectScale]);
  return { scale, selectScale, adjustScale };
}
