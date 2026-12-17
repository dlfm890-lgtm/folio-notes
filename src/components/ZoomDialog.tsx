import { useEffect, useRef, useState } from 'react';
import { Minus, Plus, X } from 'lucide-react';
import { storage } from '../utils/storage';
import { isWindowsPlatform } from '../utils/platform';

interface ZoomDialogProps {
  open: boolean;
  appZoom: number;
  contentZoom: number;
  onAppZoom: (scale: number) => void;
  onContentZoom: (scale: number, immediate?: boolean) => void;
  onClose: () => void;
}

const presets = [80, 90, 100, 110, 125, 140];
const windowPresets = [
  { id: 'compact', label: '작게' },
  { id: 'default', label: '보통' },
  { id: 'wide', label: '넓게' },
  { id: 'maximize', label: '최대화 / 복원' },
] as const;

export function ZoomDialog({ open, appZoom, contentZoom, onAppZoom, onContentZoom, onClose }: ZoomDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const dragging = useRef(false);
  const [windowError, setWindowError] = useState(false);
  const [draft, setDraft] = useState<number | null>(null);
  const appPercent = Math.round(appZoom * 100);
  const modifier = isWindowsPlatform() ? 'Ctrl' : '⌘';
  const appModifier = isWindowsPlatform() ? 'Ctrl + Alt' : '⌘ + ⌥';
  const contentPercent = Math.round(contentZoom * 100);

  useEffect(() => {
    const element = dialog.current;
    if (open && element && !element.open) element.showModal();
    if (!open) {
      if (element?.open) element.close();
      dragging.current = false;
      setDraft(null);
      setWindowError(false);
    }
  }, [open]);

  const applyPreset = (percent: number) => onAppZoom(Math.min(140, Math.max(80, percent)) / 100);

  return (
    <dialog ref={dialog}
      className="folio-zoom-dialog m-auto max-w-none overflow-y-auto rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-0 text-[var(--text-primary)] shadow-2xl"
      aria-labelledby="folio-zoom-title" onClose={onClose}
      onClick={event => {
        if (event.target !== event.currentTarget) return;
        const rect = event.currentTarget.getBoundingClientRect();
        if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) onClose();
      }}>
      <div className="px-5 py-4">
        <div className="mb-4 flex items-center justify-between">
          <h2 id="folio-zoom-title" className="text-base font-semibold">화면 설정</h2>
          <button type="button" onClick={onClose} aria-label="화면 설정 닫기"
            className="grid h-8 w-8 place-items-center rounded-md hover:bg-[var(--bg-hover)]"><X size={18} /></button>
        </div>

        <section className="space-y-3" aria-labelledby="folio-app-zoom">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 id="folio-app-zoom" className="text-sm font-semibold">앱 전체</h3>
              <p className="text-xs text-[var(--text-muted)]">{appModifier} + / − / 0</p>
            </div>
            <output htmlFor="folio-app-zoom-slider" className="shrink-0 tabular-nums text-sm font-semibold">{draft ?? appPercent}%</output>
          </div>
          <div className="flex items-center gap-3">
            <button type="button" onClick={() => applyPreset(appPercent - 5)} disabled={appPercent <= 80} aria-label="앱 전체 축소"
              className="grid h-8 w-8 shrink-0 place-items-center rounded-md border border-[var(--border-subtle)] hover:bg-[var(--bg-hover)] disabled:opacity-35"><Minus size={15} /></button>
            <input id="folio-app-zoom-slider" type="range" min={80} max={140} step={1} aria-label="앱 전체 배율"
              value={draft ?? appPercent}
              onPointerDown={event => {
                dragging.current = true;
                event.currentTarget.setPointerCapture(event.pointerId);
              }}
              onChange={event => {
                const percent = Number(event.currentTarget.value);
                if (dragging.current) setDraft(percent);
                else applyPreset(percent);
              }}
              onPointerUp={event => {
                if (!dragging.current) return;
                dragging.current = false;
                applyPreset(Number(event.currentTarget.value));
                setDraft(null);
              }}
              onPointerCancel={() => { dragging.current = false; setDraft(null); }}
              className="min-w-0 flex-1 accent-blue-600" />
            <button type="button" onClick={() => applyPreset(appPercent + 5)} disabled={appPercent >= 140} aria-label="앱 전체 확대"
              className="grid h-8 w-8 shrink-0 place-items-center rounded-md border border-[var(--border-subtle)] hover:bg-[var(--bg-hover)] disabled:opacity-35"><Plus size={15} /></button>
          </div>
          <div className="grid grid-cols-6 gap-1.5">
            {presets.map(percent => <button type="button" key={percent} aria-pressed={appPercent === percent}
              className="rounded-md border border-[var(--border-subtle)] px-1 py-1.5 text-xs tabular-nums hover:bg-[var(--bg-hover)] aria-pressed:border-blue-500/50 aria-pressed:bg-blue-500/15"
              onClick={() => applyPreset(percent)}>{percent}%</button>)}
          </div>
        </section>

        <section className="mt-4 space-y-2 border-t border-[var(--border-subtle)] pt-4" aria-labelledby="folio-note-zoom">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 id="folio-note-zoom" className="text-sm font-semibold">본문만</h3>
              <p className="text-xs text-[var(--text-muted)]">{modifier} + / − / 0 · 본문 위 핀치</p>
            </div>
            <button type="button" onClick={() => onContentZoom(1)} title="본문 배율 100%로 초기화"
              className="shrink-0 rounded-md px-2 py-1 text-sm font-semibold tabular-nums hover:bg-[var(--bg-hover)]">{contentPercent}%</button>
          </div>
          <input type="range" min={70} max={200} step={1} aria-label="본문 배율"
            value={contentPercent} onChange={event => onContentZoom(Number(event.currentTarget.value) / 100, true)}
            className="w-full accent-blue-600" />
        </section>
        {storage.isElectron() && (
          <section className="mt-4 space-y-2 border-t border-[var(--border-subtle)] pt-4" aria-labelledby="folio-window-size">
            <h3 id="folio-window-size" className="text-sm font-semibold">창 크기</h3>
            <div className="grid grid-cols-[1fr_1fr_1fr_1.5fr] gap-1.5">
              {windowPresets.map(({ id, label }) => (
                <button type="button" key={id}
                  className="rounded-md border border-[var(--border-subtle)] px-1 py-1.5 text-xs hover:bg-[var(--bg-hover)]"
                  onClick={async () => {
                    try { setWindowError(!await storage.setWindowPreset(id)); }
                    catch { setWindowError(true); }
                  }}>{label}</button>
              ))}
            </div>
            {windowError && <p role="status" className="text-xs text-rose-500">창 크기를 변경하지 못했습니다.</p>}
          </section>
        )}
      </div>
    </dialog>
  );
}
