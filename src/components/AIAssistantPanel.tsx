import React, { useEffect, useRef, useState } from 'react';
import {
  Sparkles,
  Terminal,
  X,
  Send,
  Settings,
  Copy,
  Check,
  PlusCircle,
  Replace,
  Loader2,
  Trash2,
} from 'lucide-react';
import { AIProvider, AISettings, PageDoc } from '../types';
import { storage } from '../utils/storage';
import { InlineMarkdown } from './InlineMarkdown';

interface AIAssistantPanelProps {
  open: boolean;
  page: PageDoc | null;
  allPages?: PageDoc[];
  settings: AISettings;
  onClose: () => void;
  onOpenSettings: () => void;
  onAppendToPage: (markdown: string) => void;
  onReplacePageContent: (markdown: string) => void;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'error';
  provider?: AIProvider;
  modelUsed?: string;
  text: string;
}

const QUICK_PROMPTS: Array<{
  label: string;
  prompt: string;
  recommendedProvider?: AIProvider;
}> = [
  {
    label: '핵심 요약',
    prompt: '현재 페이지 내용을 핵심 위주로 3~5개 불릿 포인트로 깔끔하게 요약해 줘.',
  },
  {
    label: '문장 다듬기',
    prompt: '현재 페이지의 글을 더 자연스럽고 명확한 마크다운 문서로 다듬어 줘.',
  },
  {
    label: '할 일 추출',
    prompt: '현재 페이지에서 실행해야 할 액션 아이템을 뽑아 `- [ ] ` 체크리스트 형식으로 정리해 줘.',
  },
  {
    label: '이어 쓰기',
    prompt: '현재 페이지의 흐름과 톤을 이어서 다음 단락 초안을 작성해 줘.',
  },
  {
    label: '학술 문체 다듬기',
    prompt: '현재 페이지 내용을 논문/레포트에 적합한 객관적이고 논리적인 학술 문체로 다듬고, 보완할 근거가 있다면 제안해 줘.',
  },
  {
    label: '설교 대지·적용',
    prompt: '현재 본문/메모를 바탕으로 설교 핵심 메시지(Big Idea), 3대지 개요, 그리고 청중을 위한 실제적인 삶의 적용 포인트를 제안해 줘.',
  },
  {
    label: '코드 작성/리뷰',
    prompt: '현재 페이지의 기술 내용이나 코드를 검토하고 개선된 코드 예시를 마크다운 코드블록으로 제안해 줘.',
    recommendedProvider: 'codex',
  },
  {
    label: '영어로 번역',
    prompt: '현재 페이지 내용을 자연스러운 영어로 번역해 줘. 마크다운 구조는 유지해 줘.',
  },
];

export const AIAssistantPanel: React.FC<AIAssistantPanelProps> = ({
  open,
  page,
  allPages = [],
  settings,
  onClose,
  onOpenSettings,
  onAppendToPage,
  onReplacePageContent,
}) => {
  const [provider, setProvider] = useState<AIProvider>('gemini');
  const [userPickedProvider, setUserPickedProvider] = useState(false);
  const [includePageContext, setIncludePageContext] = useState(true);
  const [searchWholeVault, setSearchWholeVault] = useState(false);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [busy, setBusy] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const listEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // Auto-select Codex CLI if Gemini key is not configured yet and Codex CLI is ready
  useEffect(() => {
    if (userPickedProvider) return;
    const hasGemini = Boolean(
      settings.geminiApiKey?.trim() || settings.detected?.hasEnvGeminiKey
    );
    const hasCodex = Boolean(
      settings.detected?.codexPath ||
        settings.openaiApiKey?.trim() ||
        settings.detected?.hasEnvOpenAIKey
    );
    if (!hasGemini && hasCodex) {
      setProvider('codex');
    } else if (hasGemini) {
      setProvider('gemini');
    }
  }, [settings, userPickedProvider]);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 60);
    }
  }, [open]);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, busy]);

  if (!open) return null;

  const sendPrompt = async (customPrompt?: string, overrideProvider?: AIProvider) => {
    const text = (customPrompt ?? input).trim();
    if (!text || busy) return;

    const activeProvider = overrideProvider || provider;
    if (overrideProvider) setProvider(overrideProvider);
    if (!customPrompt) setInput('');

    const userMsg: ChatMessage = {
      id: `m_${Date.now()}_u`,
      role: 'user',
      provider: activeProvider,
      text,
    };
    setMessages((prev) => [...prev, userMsg]);
    setBusy(true);

    try {
      let combinedContext: string | undefined =
        includePageContext && page ? page.content : undefined;
      let contextTitle: string | undefined =
        includePageContext && page ? page.title : undefined;

      if (searchWholeVault && allPages.length > 0) {
        const keywords = text
          .toLowerCase()
          .split(/[\s,?!./]+/)
          .filter((w) => w.length >= 2);
        const scored = allPages
          .filter((p) => !p.isTrashed)
          .map((p) => {
            const hay = `${p.title || ''} ${p.folder || ''} ${p.yamlMeta?.category || ''} ${p.content || ''}`.toLowerCase();
            let score = 0;
            for (const kw of keywords) {
              if (hay.includes(kw)) score += (p.title || '').toLowerCase().includes(kw) ? 4 : 1;
            }
            if (page && p.id === page.id) score += 2;
            return { page: p, score };
          })
          .sort((a, b) => b.score - a.score)
          .slice(0, 6);

        const vaultSnippets = scored
          .map(({ page: p }) => {
            const meta = [p.folder ? `폴더: /${p.folder}` : '', p.yamlMeta?.category ? `분류: ${p.yamlMeta.category}` : '']
              .filter(Boolean)
              .join(' · ');
            return `### [[${p.title || '제목 없음'}]]${meta ? ` (${meta})` : ''}\n${(p.content || '').slice(0, 1200)}`;
          })
          .join('\n\n---\n\n');

        combinedContext = `[보관함 전체 관련 노트 (${scored.length}건) — 출처 노트 제목을 [[제목]] 형식으로 언급해 주세요]\n\n${vaultSnippets}`;
        contextTitle = `전체 보관함 검색 (${allPages.filter((p) => !p.isTrashed).length}개 노트)`;
      }

      const result = await storage.runAI({
        provider: activeProvider,
        prompt: text,
        context: combinedContext,
        pageTitle: contextTitle,
      });

      setMessages((prev) => [
        ...prev,
        {
          id: `m_${Date.now()}_a`,
          role: 'assistant',
          provider: result.provider,
          modelUsed: result.modelUsed,
          text: result.text,
        },
      ]);
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        {
          id: `m_${Date.now()}_e`,
          role: 'error',
          provider: activeProvider,
          text: err?.message || 'AI 요청 중 오류가 발생했습니다.',
        },
      ]);
    } finally {
      setBusy(false);
    }
  };

  const statusText =
    provider === 'gemini'
      ? settings.geminiModel || 'gemini-3.5-flash-lite'
      : provider === 'claude'
      ? settings.claudeMode === 'cli'
        ? settings.detected?.claudePath
          ? '로컬 Claude CLI'
          : 'Claude CLI 미설치'
        : settings.claudeModel || 'Claude API'
      : settings.codexMode === 'cli'
      ? settings.detected?.codexPath
        ? '로컬 Codex CLI'
        : 'Codex CLI 미설치'
      : settings.codexModel || 'OpenAI API';

  return (
    <aside className="w-[390px] shrink-0 h-full flex flex-col border-l border-[var(--border-subtle)] bg-[var(--bg-sidebar)]">
      {/* Header */}
      <div className="h-11 px-3.5 flex items-center justify-between border-b border-[var(--border-subtle)] shrink-0">
        <div className="flex items-center gap-1.5 font-semibold text-[13.5px]">
          <Sparkles size={15} className="text-blue-500" />
          <span>AI 어시스턴트</span>
        </div>
        <div className="flex items-center gap-1">
          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => setMessages([])}
              className="p-1.5 rounded-md text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              title="대화 기록 비우기"
            >
              <Trash2 size={14} />
            </button>
          )}
          <button
            type="button"
            onClick={onOpenSettings}
            className="p-1.5 rounded-md text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            title="AI API 키 / 모델 설정"
          >
            <Settings size={14} />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            title="닫기"
          >
            <X size={15} />
          </button>
        </div>
      </div>

      {/* Provider Switcher: Gemini vs Codex vs Claude */}
      <div className="p-3 border-b border-[var(--border-subtle)] space-y-2.5">
        <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[var(--bg-primary)] border border-[var(--border-subtle)]">
          <button
            type="button"
            onClick={() => {
              setUserPickedProvider(true);
              setProvider('gemini');
            }}
            className={`flex items-center justify-center gap-1 py-1.5 rounded-lg text-[12px] font-semibold transition-all ${
              provider === 'gemini'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Sparkles size={12} />
            Gemini
          </button>
          <button
            type="button"
            onClick={() => {
              setUserPickedProvider(true);
              setProvider('codex');
            }}
            className={`flex items-center justify-center gap-1 py-1.5 rounded-lg text-[12px] font-semibold transition-all ${
              provider === 'codex'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Terminal size={12} />
            Codex
          </button>
          <button
            type="button"
            onClick={() => {
              setUserPickedProvider(true);
              setProvider('claude');
            }}
            className={`flex items-center justify-center gap-1 py-1.5 rounded-lg text-[12px] font-semibold transition-all ${
              provider === 'claude'
                ? 'bg-amber-600 text-white shadow-sm'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            <span>🟠</span>
            Claude
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-1 text-[11.5px] text-[var(--text-muted)] px-0.5">
          <div className="flex items-center gap-2.5">
            <label className="inline-flex items-center gap-1 cursor-pointer">
              <input
                type="checkbox"
                checked={includePageContext}
                onChange={(e) => setIncludePageContext(e.target.checked)}
                className="rounded accent-blue-500"
              />
              <span>현재 페이지</span>
            </label>
            <label className="inline-flex items-center gap-1 cursor-pointer text-violet-600 dark:text-violet-400 font-medium">
              <input
                type="checkbox"
                checked={searchWholeVault}
                onChange={(e) => setSearchWholeVault(e.target.checked)}
                className="rounded accent-violet-500"
              />
              <span>전체 보관함 검색</span>
            </label>
          </div>
          <button
            type="button"
            onClick={onOpenSettings}
            className="px-1.5 py-0.5 rounded bg-[var(--bg-active)] hover:text-[var(--text-primary)] truncate max-w-[130px]"
            title="클릭하여 모델/연동 설정 변경"
          >
            {statusText}
          </button>
        </div>
      </div>

      {/* Chat Body */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
        {messages.length === 0 ? (
          <div className="space-y-4 pt-2">
            <div className="text-[12.5px] text-[var(--text-muted)] leading-relaxed">
              현재 열려 있는 마크다운 문서를 바탕으로 <strong>Gemini</strong> 또는{' '}
              <strong>Codex</strong>에게 요약, 교정, 번역, 코드 작성을 요청하고 결과를 바로
              페이지에 삽입할 수 있습니다.
            </div>

            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                빠른 실행
              </div>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_PROMPTS.map((q) => (
                  <button
                    key={q.label}
                    type="button"
                    onClick={() => sendPrompt(q.prompt, q.recommendedProvider)}
                    className="px-2.5 py-1.5 rounded-lg text-[12px] bg-[var(--bg-primary)] border border-[var(--border-subtle)] hover:border-blue-500/50 hover:bg-[var(--bg-hover)] transition-colors"
                  >
                    {q.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`rounded-xl p-3 text-[13px] leading-relaxed ${
                msg.role === 'user'
                  ? 'bg-blue-600/12 border border-blue-500/20 ml-6'
                  : msg.role === 'error'
                  ? 'bg-rose-500/10 border border-rose-500/25 text-rose-600 dark:text-rose-300'
                  : 'bg-[var(--bg-primary)] border border-[var(--border-subtle)] mr-2'
              }`}
            >
              <div className="flex items-center justify-between mb-1.5 text-[11px] text-[var(--text-muted)]">
                <span className="font-semibold flex items-center gap-1">
                  {msg.role === 'user' ? (
                    '나'
                  ) : msg.provider === 'codex' ? (
                    <>
                      <Terminal size={11} className="text-emerald-500" />
                      Codex {msg.modelUsed ? `· ${msg.modelUsed}` : ''}
                    </>
                  ) : msg.provider === 'claude' ? (
                    <>
                      <span>🟠</span>
                      Claude {msg.modelUsed ? `· ${msg.modelUsed}` : ''}
                    </>
                  ) : (
                    <>
                      <Sparkles size={11} className="text-blue-500" />
                      Gemini {msg.modelUsed ? `· ${msg.modelUsed}` : ''}
                    </>
                  )}
                </span>
              </div>

              <div className="whitespace-pre-wrap break-words font-sans">
                {msg.role === 'assistant' ? (
                  <InlineMarkdown text={msg.text} />
                ) : (
                  msg.text
                )}
              </div>

              {msg.role === 'error' && (
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="mt-2 inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[var(--bg-primary)] border border-[var(--border-subtle)] text-[11.5px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                >
                  <Settings size={12} />
                  AI 설정 열기
                </button>
              )}

              {msg.role === 'assistant' && page && (
                <div className="mt-2.5 pt-2 border-t border-[var(--border-subtle)] flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onAppendToPage(msg.text)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11.5px] bg-blue-600/10 text-blue-600 dark:text-blue-400 hover:bg-blue-600/20 font-medium"
                  >
                    <PlusCircle size={12} />
                    페이지에 추가
                  </button>
                  <button
                    type="button"
                    onClick={() => onReplacePageContent(msg.text)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11.5px] bg-[var(--bg-sidebar)] hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  >
                    <Replace size={12} />
                    본문 교체
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      storage.copyText(msg.text);
                      setCopiedId(msg.id);
                      setTimeout(() => setCopiedId(null), 1500);
                    }}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11.5px] bg-[var(--bg-sidebar)] hover:bg-[var(--bg-hover)] text-[var(--text-muted)]"
                  >
                    {copiedId === msg.id ? (
                      <>
                        <Check size={12} className="text-emerald-500" />
                        복사됨
                      </>
                    ) : (
                      <>
                        <Copy size={12} />
                        복사
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          ))
        )}

        {busy && (
          <div className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-[var(--bg-primary)] border border-[var(--border-subtle)] text-[12.5px] text-[var(--text-muted)]">
            <Loader2 size={14} className="animate-spin text-blue-500" />
            <span>
              {provider === 'codex'
                ? 'Codex가 생각하고 있습니다...'
                : provider === 'claude'
                ? 'Claude가 답변을 작성 중입니다...'
                : 'Gemini가 응답을 작성 중입니다...'}
            </span>
          </div>
        )}
        <div ref={listEndRef} />
      </div>

      {/* Input Box */}
      <div className="p-3 border-t border-[var(--border-subtle)] bg-[var(--bg-primary)]/70">
        <div className="relative rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)] focus-within:border-blue-500 transition-colors">
          <textarea
            ref={inputRef}
            rows={2}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                sendPrompt();
              }
            }}
            placeholder={
              provider === 'codex'
                ? 'Codex에게 코드 작성, 분석, 문서 정리 요청... (Enter)'
                : provider === 'claude'
                ? 'Claude에게 글쓰기, 요약, 분석, 코딩 요청... (Enter)'
                : 'Gemini에게 질문, 요약, 글쓰기 요청... (Enter)'
            }
            className="w-full px-3 pt-2.5 pb-9 bg-transparent outline-none text-[13px] resize-none placeholder:text-[var(--text-muted)]/60"
          />
          <button
            type="button"
            disabled={busy || !input.trim()}
            onClick={() => sendPrompt()}
            className={`absolute right-2 bottom-2 p-1.5 rounded-lg text-white transition-colors disabled:opacity-35 ${
              provider === 'codex'
                ? 'bg-emerald-600 hover:bg-emerald-700'
                : provider === 'claude'
                ? 'bg-amber-600 hover:bg-amber-700'
                : 'bg-blue-600 hover:bg-blue-700'
            }`}
            title="전송 (Enter)"
          >
            <Send size={13} />
          </button>
        </div>
      </div>
    </aside>
  );
};
