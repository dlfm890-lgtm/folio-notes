import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  FileText,
  Database,
  Plus,
  Moon,
  Sun,
  Upload,
  FolderSync,
  CornerDownLeft,
  Mic,
  Sparkles,
  Settings,
} from 'lucide-react';
import { PageDoc } from '../types';
import { fmtShortcut } from '../utils/platform';

interface CommandPaletteProps {
  open: boolean;
  pages: PageDoc[];
  isDark: boolean;
  onClose: () => void;
  onSelectPage: (id: string) => void;
  onCreatePage: (type: 'page' | 'database') => void;
  onToggleTheme: () => void;
  onImportMarkdown: () => void;
  onChooseVault: () => void;
  onStartDictation: () => void;
  onOpenAI: () => void;
  onOpenSettings: () => void;
}

interface PaletteItem {
  id: string;
  kind: 'page' | 'action';
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  run: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  pages,
  isDark,
  onClose,
  onSelectPage,
  onCreatePage,
  onToggleTheme,
  onImportMarkdown,
  onChooseVault,
  onStartDictation,
  onOpenAI,
  onOpenSettings,
}) => {
  const [query, setQuery] = useState('');
  const [selectedIdx, setSelectedIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIdx(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const items = useMemo<PaletteItem[]>(() => {
    const q = query.trim().toLowerCase();
    const activePages = pages.filter((p) => !p.isTrashed);

    const matchedPages: PaletteItem[] = [];
    for (const p of activePages) {
      const title = p.title || '제목 없음';
      const tags = (p.props?.tags || []).join(' ');
      const body = p.content || '';

      if (!q) {
        matchedPages.push({
          id: p.id,
          kind: 'page',
          title,
          subtitle: p.type === 'database' ? '데이터베이스' : (body.replace(/[#>*`\-]/g, '').trim().slice(0, 65) || '빈 페이지'),
          icon: p.icon ? (
            <span className="text-[16px]">{p.icon}</span>
          ) : p.type === 'database' ? (
            <Database size={15} className="text-[var(--text-muted)]" />
          ) : (
            <FileText size={15} className="text-[var(--text-muted)]" />
          ),
          run: () => {
            onSelectPage(p.id);
            onClose();
          },
        });
      } else {
        const titleHit = title.toLowerCase().includes(q);
        const tagHit = tags.toLowerCase().includes(q);
        const bodyIdx = body.toLowerCase().indexOf(q);
        if (titleHit || tagHit || bodyIdx >= 0) {
          let snippet = p.fileName || '';
          if (bodyIdx >= 0) {
            const start = Math.max(0, bodyIdx - 24);
            const end = Math.min(body.length, bodyIdx + q.length + 46);
            snippet = (start > 0 ? '…' : '') + body.slice(start, end).replace(/\n/g, ' ') + (end < body.length ? '…' : '');
          } else if (tagHit) {
            snippet = `태그: ${(p.props?.tags || []).map((t) => `#${t}`).join(' ')}`;
          }
          matchedPages.push({
            id: p.id,
            kind: 'page',
            title,
            subtitle: snippet,
            icon: p.icon ? (
              <span className="text-[16px]">{p.icon}</span>
            ) : (
              <FileText size={15} className="text-[var(--text-muted)]" />
            ),
            run: () => {
              onSelectPage(p.id);
              onClose();
            },
          });
        }
      }
    }

    const allActions: PaletteItem[] = [
      {
        id: 'act_dictation',
        kind: 'action',
        title: '음성 받아쓰기 시작 (베타)',
        subtitle: `마이크로 말한 내용을 현재 페이지에 삽입 (${fmtShortcut('Cmd+Shift+D')})`,
        icon: <Mic size={15} className="text-rose-500" />,
        run: () => {
          onStartDictation();
          onClose();
        },
      },
      {
        id: 'act_ai',
        kind: 'action',
        title: 'AI 어시스턴트 열기 (Gemini / Codex / Claude)',
        subtitle: `요약, 교정, 코드 작성, 번역 요청 (${fmtShortcut('Cmd+J')})`,
        icon: <Sparkles size={15} className="text-blue-500" />,
        run: () => {
          onOpenAI();
          onClose();
        },
      },
      {
        id: 'act_settings',
        kind: 'action',
        title: 'AI 및 받아쓰기 설정',
        subtitle: `Gemini API 키, Codex CLI, 음성 인식 엔진 설정 (${fmtShortcut('Cmd+,')})`,
        icon: <Settings size={15} />,
        run: () => {
          onOpenSettings();
          onClose();
        },
      },
      {
        id: 'act_new_page',
        kind: 'action',
        title: '새 페이지 만들기',
        subtitle: '빈 마크다운 페이지 생성',
        icon: <Plus size={15} />,
        run: () => {
          onCreatePage('page');
          onClose();
        },
      },
      {
        id: 'act_new_db',
        kind: 'action',
        title: '새 데이터베이스 만들기',
        subtitle: '표 · 칸반 보드 · 캘린더 뷰 지원',
        icon: <Database size={15} />,
        run: () => {
          onCreatePage('database');
          onClose();
        },
      },
      {
        id: 'act_theme',
        kind: 'action',
        title: isDark ? '라이트 모드로 전환' : '다크 모드로 전환',
        subtitle: `화면 테마 변경 (${fmtShortcut('Cmd+Shift+L')})`,
        icon: isDark ? <Sun size={15} /> : <Moon size={15} />,
        run: () => {
          onToggleTheme();
          onClose();
        },
      },
      {
        id: 'act_import',
        kind: 'action',
        title: '마크다운(.md) 파일 불러오기',
        subtitle: '내 Mac의 .md 파일을 보관함으로 가져오기',
        icon: <Upload size={15} />,
        run: () => {
          onImportMarkdown();
          onClose();
        },
      },
      {
        id: 'act_vault',
        kind: 'action',
        title: '보관함(Vault) 폴더 변경',
        subtitle: '다른 로컬 마크다운 폴더 열기',
        icon: <FolderSync size={15} />,
        run: () => {
          onChooseVault();
          onClose();
        },
      },
    ];
    const actions = allActions.filter(
      (a) =>
        !q ||
        a.title.toLowerCase().includes(q) ||
        a.subtitle.toLowerCase().includes(q)
    );

    return [...matchedPages.slice(0, 12), ...actions];
  }, [pages, query, isDark, onSelectPage, onClose, onCreatePage, onToggleTheme, onImportMarkdown, onChooseVault, onStartDictation, onOpenAI, onOpenSettings]);

  useEffect(() => {
    setSelectedIdx(0);
  }, [query]);

  if (!open) return null;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIdx((i) => (i + 1) % Math.max(1, items.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIdx((i) => (i - 1 + Math.max(1, items.length)) % Math.max(1, items.length));
    } else if (e.key === 'Enter' && items[selectedIdx]) {
      e.preventDefault();
      items[selectedIdx].run();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[14vh] bg-black/40 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
        className="w-full max-w-[580px] mx-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] shadow-2xl overflow-hidden"
      >
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-[var(--border-subtle)]">
          <Search size={17} className="text-[var(--text-muted)] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="페이지 제목, 본문 내용, 태그 또는 명령 검색..."
            className="flex-1 bg-transparent outline-none text-[15px] placeholder:text-[var(--text-muted)]"
          />
          <kbd className="text-[11px] px-1.5 py-0.5 rounded bg-[var(--bg-active)] text-[var(--text-muted)] font-mono">
            ESC
          </kbd>
        </div>

        <div className="max-h-[380px] overflow-y-auto p-2 space-y-0.5">
          {items.length === 0 ? (
            <div className="py-10 text-center text-[13.5px] text-[var(--text-muted)]">
              검색 결과가 없습니다.
            </div>
          ) : (
            items.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onMouseEnter={() => setSelectedIdx(idx)}
                onClick={item.run}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-left transition-colors ${
                  idx === selectedIdx
                    ? 'bg-[var(--bg-active)]'
                    : 'hover:bg-[var(--bg-hover)]'
                }`}
              >
                <div className="w-7 h-7 rounded-md bg-[var(--bg-sidebar)] border border-[var(--border-subtle)] flex items-center justify-center shrink-0">
                  {item.icon}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-[13.5px] font-medium truncate">{item.title}</div>
                  <div className="text-[12px] text-[var(--text-muted)] truncate">
                    {item.subtitle}
                  </div>
                </div>
                {idx === selectedIdx && (
                  <CornerDownLeft size={13} className="text-[var(--text-muted)] shrink-0" />
                )}
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
