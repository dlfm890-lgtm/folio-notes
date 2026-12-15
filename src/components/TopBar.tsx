import React, { useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  PanelLeft,
  Star,
  Code2,
  Download,
  FolderOpen,
  Trash2,
  Check,
  ChevronRight,
  Mic,
  Sparkles,
  Settings,
  Type,
  History,
  FileDown,
  ArrowLeft,
  ArrowRight,
  Columns2,
  Maximize2,
  Search,
  Network,
  BookOpen,
} from 'lucide-react';
import { PageDoc, PageFontStyle } from '../types';
import { fmtShortcut, isWindowsPlatform } from '../utils/platform';
import { storage } from '../utils/storage';

interface TopBarProps {
  sidebarOpen: boolean;
  onToggleSidebar: () => void;
  canGoBack: boolean;
  canGoForward: boolean;
  onGoBack: () => void;
  onGoForward: () => void;
  splitOpen: boolean;
  onToggleSplit: () => void;
  focusMode: boolean;
  onToggleFocusMode: () => void;
  onOpenFind: () => void;
  mindMapOpen: boolean;
  onToggleMindMap: () => void;
  onOpenReaderMode: () => void;
  uiFontScale: number;
  onChangeUiFontScale: (scale: number) => void;
  page: PageDoc | null;
  breadcrumbs: PageDoc[];
  onSelectPage: (id: string) => void;
  saveStatus: 'saved' | 'saving';
  showRawMarkdown: boolean;
  onToggleRawMarkdown: () => void;
  dictationOpen: boolean;
  onToggleDictation: () => void;
  aiOpen: boolean;
  onToggleAI: () => void;
  onOpenSettings: () => void;
  onOpenHistory: () => void;
  onExportPDF: () => void;
  onUpdatePageStyle: (patch: { fontStyle?: PageFontStyle; fullWidth?: boolean }) => void;
  onToggleFavorite: () => void;
  onExportMarkdown: () => void;
  onOpenInFinder: () => void;
  onTrashPage: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  sidebarOpen,
  onToggleSidebar,
  canGoBack,
  canGoForward,
  onGoBack,
  onGoForward,
  splitOpen,
  onToggleSplit,
  focusMode,
  onToggleFocusMode,
  onOpenFind,
  mindMapOpen,
  onToggleMindMap,
  onOpenReaderMode,
  uiFontScale,
  onChangeUiFontScale,
  page,
  breadcrumbs,
  onSelectPage,
  saveStatus,
  showRawMarkdown,
  onToggleRawMarkdown,
  dictationOpen,
  onToggleDictation,
  aiOpen,
  onToggleAI,
  onOpenSettings,
  onOpenHistory,
  onExportPDF,
  onUpdatePageStyle,
  onToggleFavorite,
  onExportMarkdown,
  onOpenInFinder,
  onTrashPage,
}) => {
  const [styleOpen, setStyleOpen] = useState(false);
  const [stylePos, setStylePos] = useState<{ top: number; right: number }>({ top: 48, right: 16 });
  const styleBtnRef = useRef<HTMLButtonElement | null>(null);

  const toggleStyleMenu = () => {
    if (!styleOpen && styleBtnRef.current) {
      const rect = styleBtnRef.current.getBoundingClientRect();
      setStylePos({
        top: rect.bottom + 6,
        right: Math.max(12, window.innerWidth - rect.right),
      });
    }
    setStyleOpen((v) => !v);
  };

  const headings = useMemo(() => {
    if (!page?.content) return [];
    const out: { level: number; text: string }[] = [];
    for (const line of page.content.split('\n')) {
      const m = line.match(/^(#{1,3})\s+(.+)$/);
      if (m) out.push({ level: m[1].length, text: m[2].trim() });
    }
    return out;
  }, [page?.content]);
  return (
    <header
      className={`app-drag relative z-30 h-11 shrink-0 flex items-center justify-between px-3 border-b border-[var(--border-subtle)] bg-[var(--bg-primary)]/90 backdrop-blur-sm select-none ${
        sidebarOpen || window.folio?.platform === 'win32' ? '' : 'pl-[78px]'
      }`}
    >
      {/* Left: Sidebar toggle + Breadcrumbs */}
      <div className="app-no-drag flex items-center gap-1 min-w-0">
        <button
          type="button"
          onClick={onToggleSidebar}
          className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] shrink-0"
          title={`사이드바 토글 (${fmtShortcut('Cmd+\\')})`}
        >
          <PanelLeft size={15} />
        </button>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            disabled={!canGoBack}
            onClick={onGoBack}
            className="p-1 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-30"
            title={`뒤로 가기 (${fmtShortcut('Cmd+[')})`}
          >
            <ArrowLeft size={14} />
          </button>
          <button
            type="button"
            disabled={!canGoForward}
            onClick={onGoForward}
            className="p-1 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-30"
            title={`앞으로 가기 (${fmtShortcut('Cmd+]')})`}
          >
            <ArrowRight size={14} />
          </button>
        </div>

        {breadcrumbs.length > 0 && (
          <nav className="flex items-center gap-0.5 text-[13px] min-w-0 overflow-hidden ml-1">
            {breadcrumbs.map((crumb, idx) => {
              const isLast = idx === breadcrumbs.length - 1;
              return (
                <React.Fragment key={crumb.id}>
                  {idx > 0 && (
                    <ChevronRight size={13} className="text-[var(--text-muted)] shrink-0" />
                  )}
                  <button
                    type="button"
                    onClick={() => onSelectPage(crumb.id)}
                    className={`flex items-center gap-1 px-1.5 py-0.5 rounded hover:bg-[var(--bg-hover)] truncate max-w-[180px] ${
                      isLast
                        ? 'text-[var(--text-primary)] font-medium'
                        : 'text-[var(--text-muted)]'
                    }`}
                  >
                    {crumb.icon && <span className="text-[13px]">{crumb.icon}</span>}
                    <span className="truncate">{crumb.title || '제목 없음'}</span>
                  </button>
                </React.Fragment>
              );
            })}
          </nav>
        )}
      </div>

      {/* Right: Save indicator + Actions */}
      {page && (
        <div className="app-no-drag flex items-center gap-1 shrink-0">
          <span className="text-[11.5px] text-[var(--text-muted)] mr-1.5 flex items-center gap-1">
            {saveStatus === 'saving' ? (
              '저장 중...'
            ) : (
              <>
                <Check size={12} className="text-emerald-500" />
                <span>{page.fileName || '저장됨'}</span>
              </>
            )}
          </span>

          <button
            type="button"
            onClick={onToggleDictation}
            className={`flex items-center gap-1 px-2 py-1 rounded-md text-[12px] transition-colors ${
              dictationOpen
                ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400 font-medium'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
            }`}
            title={`음성 받아쓰기 (${fmtShortcut('Cmd+Shift+D')})`}
          >
            <Mic size={14} />
            <span className="hidden md:inline">받아쓰기</span>
          </button>

          <button
            type="button"
            onClick={onToggleAI}
            className={`flex items-center gap-1 px-2 py-1 rounded-md text-[12px] transition-colors ${
              aiOpen
                ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400 font-medium'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
            }`}
            title={`Gemini · Codex AI 어시스턴트 (${fmtShortcut('Cmd+J')})`}
          >
            <Sparkles size={14} />
            <span className="hidden md:inline">AI</span>
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            title={`AI 및 받아쓰기 설정 (${fmtShortcut('Cmd+,')})`}
          >
            <Settings size={14} />
          </button>

          <div className="w-px h-4 bg-[var(--border-subtle)] mx-0.5" />

          <button
            type="button"
            onClick={onOpenFind}
            className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            title={`문서 내 찾기/바꾸기 (${fmtShortcut('Cmd+F')})`}
          >
            <Search size={14} />
          </button>

          <button
            type="button"
            onClick={onToggleSplit}
            className={`p-1.5 rounded-md transition-colors ${
              splitOpen
                ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
            }`}
            title={`좌우 2분할 보기 (${fmtShortcut('Cmd+Shift+\\')})`}
          >
            <Columns2 size={14} />
          </button>

          <button
            type="button"
            onClick={onToggleFocusMode}
            className={`p-1.5 rounded-md transition-colors ${
              focusMode
                ? 'bg-violet-500/15 text-violet-600 dark:text-violet-400'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
            }`}
            title={`집중 모드 (${fmtShortcut('Cmd+Shift+F')})`}
          >
            <Maximize2 size={14} />
          </button>

          <button
            type="button"
            onClick={onToggleMindMap}
            className={`flex items-center gap-1 px-2 py-1 rounded-md text-[12px] transition-colors ${
              mindMapOpen
                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-medium'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
            }`}
            title="마인드맵 보기 (제목·목록 자동 시각화)"
          >
            <Network size={14} />
            <span className="hidden xl:inline">마인드맵</span>
          </button>

          <button
            type="button"
            onClick={onOpenReaderMode}
            className="flex items-center gap-1 px-2 py-1 rounded-md text-[12px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
            title="설교 · 발표 큰 글씨 낭독 모드"
          >
            <BookOpen size={14} />
            <span className="hidden xl:inline">낭독</span>
          </button>

          <button
            type="button"
            onClick={onToggleRawMarkdown}
            className={`flex items-center gap-1 px-2 py-1 rounded-md text-[12px] transition-colors ${
              showRawMarkdown
                ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400 font-medium'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
            }`}
            title="마크다운(.md) 원본 보기/편집"
          >
            <Code2 size={14} />
            <span className="hidden lg:inline">.md 원본</span>
          </button>

          <div className="relative">
            <button
              ref={styleBtnRef}
              type="button"
              onClick={toggleStyleMenu}
              className={`p-1.5 rounded-md transition-colors ${
                styleOpen
                  ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
              }`}
              title="페이지 스타일 · 목차"
            >
              <Type size={15} />
            </button>

            {styleOpen &&
              createPortal(
                <>
                  <div
                    className="fixed inset-0 z-[9990]"
                    onClick={() => setStyleOpen(false)}
                  />
                  <div
                    style={{ top: stylePos.top, right: stylePos.right }}
                    className="fixed z-[9999] w-64 p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-2xl space-y-3 text-[12.5px]"
                  >
                    <div>
                      <div className="text-[11px] font-semibold text-[var(--text-muted)] mb-1.5">
                        글꼴 스타일
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(
                          [
                            { id: 'sans', label: '기본', cls: 'folio-font-sans' },
                            { id: 'serif', label: '명조', cls: 'folio-font-serif' },
                            { id: 'mono', label: '고정폭', cls: 'folio-font-mono' },
                          ] as const
                        ).map((f) => (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => {
                              onUpdatePageStyle({ fontStyle: f.id });
                            }}
                            className={`py-2 rounded-lg border text-center transition-colors ${f.cls} ${
                              (page.fontStyle || 'sans') === f.id
                                ? 'border-blue-500 bg-blue-500/15 text-blue-600 dark:text-blue-400 font-semibold'
                                : 'border-[var(--border-subtle)] hover:bg-[var(--bg-hover)]'
                            }`}
                          >
                            <div className="text-[15px] leading-tight">가Ag</div>
                            <div className="text-[11px] mt-0.5">{f.label}</div>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="pt-2 border-t border-[var(--border-subtle)] space-y-1.5">
                      <div className="text-[11px] font-semibold text-[var(--text-muted)]">
                        글자 크기 ({Math.round(uiFontScale * 100)}%)
                      </div>
                      <div className="grid grid-cols-4 gap-1">
                        {[
                          { label: '작게', val: 0.9 },
                          { label: '보통', val: 1 },
                          { label: '크게', val: 1.12 },
                          { label: '특대', val: 1.24 },
                        ].map((opt) => (
                          <button
                            key={opt.label}
                            type="button"
                            onClick={() => onChangeUiFontScale(opt.val)}
                            className={`py-1 rounded-md border text-[11.5px] transition-colors ${
                              Math.abs(uiFontScale - opt.val) < 0.02
                                ? 'border-blue-500 bg-blue-500/15 text-blue-600 dark:text-blue-400 font-semibold'
                                : 'border-[var(--border-subtle)] hover:bg-[var(--bg-hover)]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="pt-2 border-t border-[var(--border-subtle)] space-y-1.5">
                      <div className="text-[11px] font-semibold text-[var(--text-muted)]">
                        창 크기 프리셋
                      </div>
                      <div className="grid grid-cols-4 gap-1">
                        {(
                          [
                            { label: '작게', id: 'compact' },
                            { label: '보통', id: 'default' },
                            { label: '넓게', id: 'wide' },
                            { label: '최대화', id: 'maximize' },
                          ] as const
                        ).map((w) => (
                          <button
                            key={w.id}
                            type="button"
                            onClick={() => storage.setWindowPreset(w.id)}
                            className="py-1 rounded-md border border-[var(--border-subtle)] hover:bg-[var(--bg-hover)] text-[11px]"
                          >
                            {w.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <label className="flex items-center justify-between cursor-pointer pt-2 border-t border-[var(--border-subtle)]">
                      <span>전체 너비로 보기</span>
                      <input
                        type="checkbox"
                        checked={Boolean(page.fullWidth)}
                        onChange={(e) => onUpdatePageStyle({ fullWidth: e.target.checked })}
                        className="rounded accent-blue-500 w-4 h-4"
                      />
                    </label>

                    {headings.length > 0 && (
                      <div className="pt-2 border-t border-[var(--border-subtle)]">
                        <div className="text-[11px] font-semibold text-[var(--text-muted)] mb-1">
                          문서 목차
                        </div>
                        <div className="max-h-40 overflow-y-auto space-y-1">
                          {headings.map((h, i) => (
                            <div
                              key={i}
                              style={{ paddingLeft: `${(h.level - 1) * 10}px` }}
                              className="text-[12px] truncate text-[var(--text-primary)]/85"
                            >
                              {h.text}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </>,
                document.body
              )}
          </div>

          <button
            type="button"
            onClick={onToggleFavorite}
            className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            title={page.isFavorite ? '즐겨찾기 해제' : '즐겨찾기에 추가'}
          >
            <Star
              size={15}
              className={page.isFavorite ? 'text-amber-400 fill-amber-400' : ''}
            />
          </button>

          <button
            type="button"
            onClick={onOpenHistory}
            className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            title="버전 히스토리 (스냅샷 복원)"
          >
            <History size={15} />
          </button>

          <button
            type="button"
            onClick={onExportPDF}
            className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            title={`PDF로 내보내기 (${fmtShortcut('Cmd+P')})`}
          >
            <FileDown size={15} />
          </button>

          <button
            type="button"
            onClick={onExportMarkdown}
            className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            title="마크다운(.md)으로 내보내기"
          >
            <Download size={15} />
          </button>

          <button
            type="button"
            onClick={onOpenInFinder}
            className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            title={isWindowsPlatform() ? '탐색기에서 파일 보기' : 'Finder에서 파일 보기'}
          >
            <FolderOpen size={15} />
          </button>

          <button
            type="button"
            onClick={onTrashPage}
            className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-rose-500 hover:bg-rose-500/10"
            title="휴지통으로 이동"
          >
            <Trash2 size={15} />
          </button>
        </div>
      )}
    </header>
  );
};
