import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  Bot,
  Calendar,
  Copy,
  Check,
  Power,
  Download,
  Terminal,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { AgentBridgeStatus, PageDoc } from '../types';
import { storage } from '../utils/storage';

interface AgentBridgeModalProps {
  open: boolean;
  pages: PageDoc[];
  onClose: () => void;
  onToast: (msg: string) => void;
}

export const AgentBridgeModal: React.FC<AgentBridgeModalProps> = ({
  open,
  pages,
  onClose,
  onToast,
}) => {
  const [status, setStatus] = useState<AgentBridgeStatus | null>(null);
  const [toggling, setToggling] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    storage.getAgentBridgeStatus().then(setStatus).catch(() => {});
  }, [open]);

  const upcomingSchedules = useMemo(() => {
    return pages
      .filter((p) => !p.isTrashed && (p.props?.dueDate || p.yamlMeta?.dueDate))
      .map((p) => ({
        id: p.id,
        title: p.title || '제목 없음',
        dueDate: String(p.props?.dueDate || p.yamlMeta?.dueDate || '').slice(0, 10),
        status: p.props?.status || '',
        done: Boolean(p.props?.done) || p.props?.status === '완료',
      }))
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  }, [pages]);

  if (!open) return null;

  const copyText = async (key: string, text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      onToast(`${label} 복사되었습니다.`);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      onToast('클립보드 복사에 실패했습니다.');
    }
  };

  const handleToggleBridge = async () => {
    if (!status || toggling) return;
    setToggling(true);
    try {
      const next = await storage.setAgentBridgeEnabled(!status.enabled);
      setStatus(next);
      onToast(
        next.running
          ? `로컬 에이전트 브릿지 시작됨 (${next.baseUrl})`
          : '로컬 에이전트 브릿지가 중지되었습니다.'
      );
    } catch (err: any) {
      onToast(err?.message || '브릿지 전환에 실패했습니다.');
    } finally {
      setToggling(false);
    }
  };

  const handleExportICS = async () => {
    const saved = await storage.exportScheduleICS();
    if (saved) {
      onToast('캘린더 파일(.ics)로 내보냈습니다. Apple/Google 캘린더에서 바로 열 수 있습니다.');
    }
  };

  const mcpConfigJson = status
    ? JSON.stringify(
        {
          mcpServers: {
            folio: {
              command: 'node',
              args: [status.mcpScriptPath],
              env: {
                FOLIO_BRIDGE_URL: status.baseUrl,
                FOLIO_BRIDGE_TOKEN: status.token,
              },
            },
          },
        },
        null,
        2
      )
    : '';

  const icsFeedUrl = status
    ? `${status.baseUrl}/api/schedule.ics?token=${encodeURIComponent(status.token)}`
    : '';

  const curlExample = status
    ? `# 일정 조회\ncurl -H "Authorization: Bearer ${status.token}" "${status.baseUrl}/api/schedule"\n\n# 새 일정 추가\ncurl -X POST -H "Authorization: Bearer ${status.token}" -H "Content-Type: application/json" \\\n  -d '{"title":"주간 회의 준비","dueDate":"2026-12-20","priority":"높음"}' \\\n  "${status.baseUrl}/api/schedule"`
    : '';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-[2px] p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[740px] max-h-[84vh] flex flex-col rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--border-subtle)] shrink-0">
          <div className="flex items-center gap-2 font-semibold text-[15px]">
            <Bot size={17} className="text-violet-500" />
            <span>외부 AI 에이전트 · 일정 캘린더 연동</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md hover:bg-[var(--bg-hover)] text-[var(--text-muted)]"
          >
            <X size={16} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5 text-[13px] leading-relaxed">
          {/* 1. Local Agent Bridge Toggle */}
          <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/50 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 font-semibold text-[14px]">
                  <span>로컬 AI 에이전트 브릿지 (MCP · REST API)</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${
                      status?.running
                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                        : 'bg-[var(--bg-active)] text-[var(--text-muted)]'
                    }`}
                  >
                    {status?.running ? '실행 중' : '꺼짐'}
                  </span>
                </div>
                <p className="text-[12px] text-[var(--text-muted)] mt-1">
                  <strong>Codex · Claude · Muse · Antigravity · Cursor</strong> 등 외부 AI 에이전트가 Folio의 노트와 일정을 실시간으로 읽고 추가할 수 있도록 로컬 전용(<code>127.0.0.1</code>) API와 MCP 서버를 제공합니다.
                </p>
              </div>
              <button
                type="button"
                disabled={toggling || !status}
                onClick={handleToggleBridge}
                className={`px-3.5 py-2 rounded-lg text-[12.5px] font-medium flex items-center gap-1.5 shrink-0 transition-colors ${
                  status?.running
                    ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400 hover:bg-rose-500/25'
                    : 'bg-violet-600 hover:bg-violet-700 text-white'
                }`}
              >
                <Power size={14} />
                {status?.running ? '브릿지 중지' : '브릿지 켜기'}
              </button>
            </div>

            <div className="flex items-center gap-2 text-[11.5px] text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 px-3 py-1.5 rounded-lg">
              <ShieldCheck size={14} className="shrink-0" />
              <span>
                보안: 외부 네트워크에 노출되지 않는 <code>127.0.0.1</code> 전용이며, 모든 요청에 개인 Bearer 토큰 인증이 필요합니다.
              </span>
            </div>

            {status && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                <div className="p-2.5 rounded-lg bg-[var(--bg-primary)] border border-[var(--border-subtle)] flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[10.5px] text-[var(--text-muted)]">로컬 엔드포인트</div>
                    <code className="text-[12px] truncate block">{status.baseUrl}</code>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyText('url', status.baseUrl, '엔드포인트 주소가')}
                    className="p-1.5 rounded hover:bg-[var(--bg-hover)] text-[var(--text-muted)] shrink-0"
                    title="복사"
                  >
                    {copiedKey === 'url' ? <Check size={13} className="text-emerald-500" /> : <Copy size={13} />}
                  </button>
                </div>

                <div className="p-2.5 rounded-lg bg-[var(--bg-primary)] border border-[var(--border-subtle)] flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[10.5px] text-[var(--text-muted)]">인증 토큰 (Bearer)</div>
                    <code className="text-[12px] truncate block">{status.token || '생성 중...'}</code>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyText('token', status.token, '인증 토큰이')}
                    className="p-1.5 rounded hover:bg-[var(--bg-hover)] text-[var(--text-muted)] shrink-0"
                    title="복사"
                  >
                    {copiedKey === 'token' ? <Check size={13} className="text-emerald-500" /> : <Copy size={13} />}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* 2. Calendar (.ics) Integration */}
          <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/40 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 font-semibold text-[14px]">
                  <Calendar size={15} className="text-blue-500" />
                  <span>캘린더 일정 연동 (.ics · Apple / Google / Outlook)</span>
                </div>
                <p className="text-[12px] text-[var(--text-muted)] mt-0.5">
                  Folio 데이터베이스에 마감일(<code>dueDate</code>)이 있는 항목{' '}
                  <strong>{upcomingSchedules.length}건</strong>을 표준 iCalendar 형식으로 내보내거나 실시간 피드로 구독할 수 있습니다.
                </p>
              </div>
              <button
                type="button"
                onClick={handleExportICS}
                className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[12px] font-medium flex items-center gap-1.5 shrink-0"
              >
                <Download size={13} />
                .ics 내보내기
              </button>
            </div>

            {status?.running && (
              <div className="p-2.5 rounded-lg bg-[var(--bg-primary)] border border-[var(--border-subtle)] flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[10.5px] text-[var(--text-muted)]">
                    실시간 로컬 .ics 피드 URL (브릿지 실행 시)
                  </div>
                  <code className="text-[11.5px] truncate block">{icsFeedUrl}</code>
                </div>
                <button
                  type="button"
                  onClick={() => copyText('ics', icsFeedUrl, '실시간 .ics 피드 URL이')}
                  className="px-2 py-1 rounded hover:bg-[var(--bg-hover)] text-[11.5px] text-[var(--text-muted)] flex items-center gap-1 shrink-0"
                >
                  {copiedKey === 'ics' ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} />}
                  복사
                </button>
              </div>
            )}
          </div>

          {/* 3. MCP Config for Codex / Claude / Cursor / Antigravity / Muse */}
          <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/40 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-semibold text-[14px]">
                <Sparkles size={15} className="text-amber-500" />
                <span>MCP 서버 설정 (Codex · Claude · Cursor · Antigravity · Muse)</span>
              </div>
              <button
                type="button"
                onClick={() => copyText('mcp', mcpConfigJson, 'MCP 설정 JSON이')}
                className="px-2.5 py-1 rounded-md border border-[var(--border-subtle)] hover:bg-[var(--bg-hover)] text-[11.5px] flex items-center gap-1"
              >
                {copiedKey === 'mcp' ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} />}
                JSON 복사
              </button>
            </div>
            <p className="text-[12px] text-[var(--text-muted)]">
              외부 에이전트의 MCP 설정 파일에 아래 블록을 추가하면 <code>folio_list_pages</code>,{' '}
              <code>folio_read_page</code>, <code>folio_create_page</code>,{' '}
              <code>folio_get_schedule</code>, <code>folio_add_schedule</code> 5개 도구를 바로 사용할 수 있습니다.
            </p>
            <pre className="p-3 rounded-lg bg-neutral-950 text-neutral-100 text-[11.5px] overflow-x-auto leading-relaxed">
              {mcpConfigJson}
            </pre>
          </div>

          {/* 4. REST API / curl / Muse / Shortcuts */}
          <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/40 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-semibold text-[14px]">
                <Terminal size={15} className="text-emerald-500" />
                <span>HTTP REST API (Muse · 자동화 스크립트 · Apple 단축어)</span>
              </div>
              <button
                type="button"
                onClick={() => copyText('curl', curlExample, 'REST API 예시가')}
                className="px-2.5 py-1 rounded-md border border-[var(--border-subtle)] hover:bg-[var(--bg-hover)] text-[11.5px] flex items-center gap-1"
              >
                {copiedKey === 'curl' ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} />}
                예시 복사
              </button>
            </div>
            <pre className="p-3 rounded-lg bg-neutral-950 text-neutral-100 text-[11.5px] overflow-x-auto leading-relaxed">
              {curlExample}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
};
