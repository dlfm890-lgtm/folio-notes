import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

interface TipState {
  text: string;
  rect: DOMRect;
  preferTop: boolean;
}

/**
 * Viewport-clamped Apple-style frosted glass tooltip.
 * Reads [data-tip] and optional [data-tip-pos="top"] globally and
 * automatically clamps X/Y within the window bounds so tooltips NEVER clip.
 */
export const GlobalTooltip: React.FC = () => {
  const [tip, setTip] = useState<TipState | null>(null);
  const [pos, setPos] = useState<{ left: number; top: number; ready: boolean }>({
    left: -9999,
    top: -9999,
    ready: false,
  });
  const tipRef = useRef<HTMLDivElement | null>(null);
  const activeElRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const showFor = (el: HTMLElement) => {
      const text = el.getAttribute('data-tip');
      if (!text) return;
      activeElRef.current = el;
      const preferTop = el.getAttribute('data-tip-pos') === 'top';
      setTip({ text, rect: el.getBoundingClientRect(), preferTop });
    };

    const hide = () => {
      activeElRef.current = null;
      setTip(null);
      setPos({ left: -9999, top: -9999, ready: false });
    };

    const onMouseOver = (e: MouseEvent) => {
      const target = (e.target as HTMLElement | null)?.closest?.('[data-tip]') as HTMLElement | null;
      if (!target) {
        if (activeElRef.current) hide();
        return;
      }
      if (target !== activeElRef.current) {
        showFor(target);
      }
    };

    const onMouseOut = (e: MouseEvent) => {
      const leaving = activeElRef.current;
      if (!leaving) return;
      const related = e.relatedTarget as HTMLElement | null;
      if (related && leaving.contains(related)) return;
      const nextTip = related?.closest?.('[data-tip]') as HTMLElement | null;
      if (nextTip) {
        showFor(nextTip);
      } else {
        hide();
      }
    };

    document.addEventListener('mouseover', onMouseOver, true);
    document.addEventListener('mouseout', onMouseOut, true);
    document.addEventListener('mousedown', hide, true);
    window.addEventListener('scroll', hide, true);
    window.addEventListener('blur', hide);
    return () => {
      document.removeEventListener('mouseover', onMouseOver, true);
      document.removeEventListener('mouseout', onMouseOut, true);
      document.removeEventListener('mousedown', hide, true);
      window.removeEventListener('scroll', hide, true);
      window.removeEventListener('blur', hide);
    };
  }, []);

  useLayoutEffect(() => {
    if (!tip || !tipRef.current) return;
    const tipRect = tipRef.current.getBoundingClientRect();
    const pad = 10;
    const gap = 8;

    let left = tip.rect.left + tip.rect.width / 2 - tipRect.width / 2;
    left = Math.max(pad, Math.min(window.innerWidth - tipRect.width - pad, left));

    let top: number;
    if (tip.preferTop) {
      top = tip.rect.top - tipRect.height - gap;
      if (top < pad) top = tip.rect.bottom + gap;
    } else {
      top = tip.rect.bottom + gap;
      if (top + tipRect.height > window.innerHeight - pad) {
        top = tip.rect.top - tipRect.height - gap;
      }
    }

    setPos({ left: Math.round(left), top: Math.round(top), ready: true });
  }, [tip]);

  if (!tip) return null;

  return createPortal(
    <div
      ref={tipRef}
      style={{
        left: pos.left,
        top: pos.top,
        opacity: pos.ready ? 1 : 0,
        backgroundColor: 'rgba(18, 20, 26, 0.94)',
        color: '#f8fafc',
      }}
      className="folio-tooltip-glass fixed z-[99999] pointer-events-none px-2.5 py-1.5 rounded-lg text-[11.5px] font-medium leading-tight whitespace-nowrap backdrop-blur-md border border-white/15 shadow-[0_8px_24px_rgba(0,0,0,0.3)]"
    >
      {tip.text}
    </div>,
    document.body
  );
};
