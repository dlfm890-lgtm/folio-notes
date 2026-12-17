import { useEffect, useRef, useState } from 'react';
import { resolveAssetUrl } from '../utils/markdown';

export default function PdfPreview({ path, title }: { path: string; title: string }) {
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(true);
  const canvas = useRef<HTMLCanvasElement>(null);
  const documentRef = useRef<Awaited<ReturnType<typeof import('unpdf').getDocumentProxy>>>(null);

  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      try {
        const response = await fetch(resolveAssetUrl(path), { signal: controller.signal });
        if (!response.ok) throw new Error('PDF read failed');
        const bytes = new Uint8Array(await response.arrayBuffer());
        const { getDocumentProxy, registerImageDecoders } = await import('unpdf');
        await registerImageDecoders();
        if (controller.signal.aborted) return;
        const pdf = await getDocumentProxy(bytes, { useSystemFonts: true });
        if (controller.signal.aborted) { await pdf.loadingTask.destroy(); return; }
        documentRef.current = pdf;
        setTotal(pdf.numPages);
      } catch {
        if (!controller.signal.aborted) setError(true);
      }
    };
    void load();
    return () => {
      controller.abort();
      void documentRef.current?.loadingTask.destroy().catch(() => {});
      documentRef.current = null;
    };
  }, [path]);

  useEffect(() => {
    const pdf = documentRef.current;
    if (!pdf || !total) return;
    let cancelled = false;
    let render: { cancel(): void } | undefined;
    setLoading(true);
    const draw = async () => {
      try {
        const pdfPage = await pdf.getPage(page);
        const target = canvas.current;
        if (!target || cancelled) return;
        const size = pdfPage.getViewport({ scale: 1 });
        const viewport = pdfPage.getViewport({ scale: Math.min(1400 / size.width, 2200 / size.height, 3) });
        target.width = Math.ceil(viewport.width);
        target.height = Math.ceil(viewport.height);
        const task = pdfPage.render({ canvas: target, viewport });
        render = task;
        await task.promise;
        pdfPage.cleanup();
      } catch { if (!cancelled) setError(true); }
      finally { if (!cancelled) setLoading(false); }
    };
    void draw();
    return () => { cancelled = true; render?.cancel(); };
  }, [page, total]);

  return <div className="flex h-full flex-col bg-[var(--bg-sidebar)]">
    {total > 0 && <nav aria-label={title + ' 페이지'} className="flex shrink-0 items-center justify-center gap-4 border-b border-[var(--border-subtle)] p-2 text-xs">
      <button disabled={page === 1} onClick={() => setPage(p => p - 1)}>이전 쪽</button>
      <span>{page} / {total}</span>
      <button disabled={page === total} onClick={() => setPage(p => p + 1)}>다음 쪽</button>
    </nav>}
    {error ? <p role="alert" className="p-4 text-sm">미리보기를 불러오지 못했습니다. 위의 외부 앱 버튼으로 원본을 열 수 있습니다.</p>
      : <div className="relative flex-1 overflow-auto">
        {loading && <p className="p-2 text-center text-xs">PDF 미리보기 불러오는 중…</p>}
        <canvas ref={canvas} aria-label={title} className="mx-auto block max-w-full" hidden={loading} />
      </div>}
  </div>;
}
