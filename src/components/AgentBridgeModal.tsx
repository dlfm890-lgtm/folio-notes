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
  Zap,
  Unlink,
  Loader2,
  FileDown,
  Activity,
  ChevronDown,
  ChevronUp,
  MessageSquare,
} from 'lucide-react';
import { AgentBridgeStatus, ExternalAgentStatus, PageDoc } from '../types';
import { storage } from '../utils/storage';
import { fmtShortcut, isWindowsPlatform } from '../utils/platform';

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
  const [agents, setAgents] = useState<ExternalAgentStatus[]>([]);
  const [toggling, setToggling] = useState(false);
  const [busyAgentId, setBusyAgentId] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [testingBridge, setTestingBridge] = useState(false);
  const [bridgeTestResult, setBridgeTestResult] = useState<string | null>(null);
  const [showMcpCode, setShowMcpCode] = useState(false);
  const [showRestCode, setShowRestCode] = useState(false);

  useEffect(() => {
    if (!open) return;
    storage.getAgentBridgeStatus().then(setStatus).catch(() => {});
    storage.getExternalAgents().then(setAgents).catch(() => {});
  }, [open]);

  const handleConnectAgent = async (agentId: string) => {
    if (busyAgentId) return;
    setBusyAgentId(agentId);
    try {
      const res = await storage.connectExternalAgent(agentId);
      setStatus(res.bridgeStatus);
      setAgents(res.agents);
      onToast(`${res.connectedName}에 자동 연결 완료! 해당 앱을 재시작하면 바로 동작합니다.`);
    } catch (err: any) {
      onToast(err?.message || '자동 연결에 실패했습니다.');
    } finally {
      setBusyAgentId(null);
    }
  };

  const handleDisconnectAgent = async (agentId: string) => {
    if (busyAgentId) return;
    setBusyAgentId(agentId);
    try {
      const res = await storage.disconnectExternalAgent(agentId);
      setAgents(res.agents);
      onToast(`${res.disconnectedName} 연결이 해제되었습니다.`);
    } catch (err: any) {
      onToast(err?.message || '연결 해제에 실패했습니다.');
    } finally {
      setBusyAgentId(null);
    }
  };

  const handleConnectAll = async () => {
    if (busyAgentId) return;
    setBusyAgentId('all');
    try {
      const res = await storage.connectAllExternalAgents();
      setStatus(res.bridgeStatus);
      setAgents(res.agents);
      if (res.connectedNames.length > 0) {
        onToast(`${res.connectedNames.join(', ')} 자동 연결 완료! 앱 재시작 후 바로 사용 가능합니다.`);
      } else {
        onToast('감지된 외부 에이전트가 없습니다. 아래에서 개별 연결을 눌러 주세요.');
      }
    } catch (err: any) {
      onToast(err?.message || '전체 연결에 실패했습니다.');
    } finally {
      setBusyAgentId(null);
    }
  };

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
    const ok = await storage.copyText(text);
    if (ok) {
      setCopiedKey(key);
      onToast(`${label} 복사되었습니다.`);
      setTimeout(() => setCopiedKey(null), 1800);
    } else {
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

  const handleTestBridge = async () => {
    if (testingBridge) return;
    setTestingBridge(true);
    setBridgeTestResult(null);
    try {
      const res = await storage.testAgentBridge();
      setStatus(res.bridgeStatus);
      const summary = `연결 정상 (Folio v${res.version} · 노트 ${res.pageCount}개 · 일정 ${res.scheduleCount}건)`;
      setBridgeTestResult(summary);
      onToast(summary);
    } catch (err: any) {
      const msg = err?.message || '연결 테스트 실패';
      setBridgeTestResult(`실패: ${msg}`);
      onToast(msg);
    } finally {
      setTestingBridge(false);
    }
  };

  const handleExportMcpFile = async () => {
    const saved = await storage.exportMcpConfigFile();
    if (saved) {
      onToast('MCP 설정 파일(folio-mcp-config.json)을 저장했습니다.');
    }
  };

  const handleOpenShortcuts = async () => {
    const opened = await storage.openAppleShortcuts();
    if (opened) {
      onToast('Apple 단축어 앱을 열었습니다. "URL 내용 가져오기"에 엔드포인트와 토큰을 붙여넣으세요.');
    } else {
      await copyText('curl', curlExample, 'HTTP REST API 명령이');
    }
  };

  const agentPromptText = status
    ? `내 로컬 Folio 노트·일정 브릿지에 연결해서 작업해 줘.\n- Base URL: ${status.baseUrl}\n- Header: Authorization: Bearer ${status.token}\n- 일정 조회: GET ${status.baseUrl}/api/schedule\n- 일정 추가: POST ${status.baseUrl}/api/schedule (JSON: {"title","dueDate":"YYYY-MM-DD","priority":"높음|보통|낮음"})\n- 노트 조회/생성: GET/POST ${status.baseUrl}/api/pages`
    : '';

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
              command: status.nodePath || 'node',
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
      className="fixed inset-0 z-[9995] flex items-center justify-center bg-black/45 backdrop-blur-[2px] p-4"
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
            <kbd className="text-[11px] px-1.5 py-0.5 rounded bg-[var(--bg-active)] text-[var(--text-muted)] font-mono font-normal">
              {fmtShortcut('⌘⇧A')}
            </kbd>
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
          {/* 0. 1-Click Auto-Connect External AI Agents */}
          <div className="p-4 rounded-xl border border-violet-500/30 bg-violet-500/5 space-y-3">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div>
                <div className="font-semibold text-[14px] flex items-center gap-1.5">
                  <Zap size={15} className="text-violet-500" />
                  <span>원클릭 자동 연결 (복사·붙여넣기 불필요)</span>
                </div>
                <p className="text-[12px] text-[var(--text-muted)] mt-0.5">
                  버튼만 누르면 로컬 브릿지를 자동으로 켜고, 각 AI 에이전트의 MCP 설정 파일에 Folio를 바로 등록합니다.
                </p>
              </div>
              <button
                type="button"
                disabled={Boolean(busyAgentId)}
                onClick={handleConnectAll}
                className="px-3.5 py-2 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-[12px] font-semibold flex items-center gap-1.5 shrink-0 disabled:opacity-50"
              >
                {busyAgentId === 'all' ? (
                  <Loader2 size={13} className="animate-spin" />
                ) : (
                  <Zap size={13} />
                )}
                감지된 에이전트 전체 연결
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {agents.map((ag) => (
                <div
                  key={ag.id}
                  className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 ${
                    ag.connected
                      ? 'border-emerald-500/40 bg-emerald-500/5'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-primary)]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="font-medium text-[12.5px] flex items-center gap-1.5">
                      <span>{ag.name}</span>
                      {ag.connected ? (
                        <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-semibold">
                          연결됨
                        </span>
                      ) : ag.detected ? (
                        <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-blue-500/15 text-blue-600 dark:text-blue-400">
                          설치 감지
                        </span>
                      ) : (
                        <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[var(--bg-active)] text-[var(--text-muted)]">
                          미감지
                        </span>
                      )}
                    </div>
                    <div
                      className="text-[10.5px] font-mono text-[var(--text-muted)] truncate mt-0.5"
                      title={ag.configPath}
                    >
                      {ag.configPath}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={Boolean(busyAgentId)}
                      onClick={() => handleConnectAgent(ag.id)}
                      className={`px-2.5 py-1.5 rounded-lg text-[11.5px] font-medium ${
                        ag.connected
                          ? 'bg-[var(--bg-active)] hover:bg-[var(--bg-hover)] text-[var(--text-primary)]'
                          : 'bg-violet-600 hover:bg-violet-700 text-white'
                      }`}
                    >
                      {busyAgentId === ag.id ? (
                        <Loader2 size={12} className="animate-spin" />
                      ) : ag.connected ? (
                        '재연결'
                      ) : (
                        '자동 연결'
                      )}
                    </button>
                    {ag.connected && (
                      <button
                        type="button"
                        disabled={Boolean(busyAgentId)}
                        onClick={() => handleDisconnectAgent(ag.id)}
                        className="p-1.5 rounded-lg hover:bg-rose-500/15 text-[var(--text-muted)] hover:text-rose-500"
                        title="연결 해제"
                      >
                        <Unlink size={13} />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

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
          <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/40 space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2 font-semibold text-[14px]">
                <Sparkles size={15} className="text-amber-500" />
                <span>MCP 서버 설정 (Codex · Claude · Cursor · Antigravity · Muse)</span>
              </div>
              <button
                type="button"
                onClick={() => setShowMcpCode((v) => !v)}
                className="text-[11.5px] text-[var(--text-muted)] hover:text-[var(--text-primary)] flex items-center gap-1"
              >
                {showMcpCode ? '코드 접기' : 'JSON 보기'}
                {showMcpCode ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
              </button>
            </div>
            <p className="text-[12px] text-[var(--text-muted)]">
              외부 LLM이 Folio 전체를 제어할 수 있도록 <strong>18개 MCP 도구</strong>를 기본 제공합니다:
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px] bg-[var(--bg-primary)] border border-[var(--border-subtle)] rounded-lg p-2.5">
              <div><strong className="text-blue-500">노트·검색:</strong> list_pages, search_notes, read_page, create_page, update_page, append_to_page, delete_page</div>
              <div><strong className="text-emerald-500">폴더·태그·링크:</strong> list_folders, create_folder, list_tags, get_backlinks, list_databases</div>
              <div className="sm:col-span-2"><strong className="text-violet-500">일정·할일·데일리:</strong> get_daily_note, quick_capture, get_schedule, add_schedule, update_schedule, list_todos</div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={Boolean(busyAgentId)}
                onClick={handleConnectAll}
                className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[12px] font-medium flex items-center gap-1.5"
              >
                <Zap size={13} />
                감지된 MCP 자동 등록
              </button>
              <button
                type="button"
                onClick={() => copyText('mcp', mcpConfigJson, 'MCP 설정 JSON이')}
                className="px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-primary)] hover:bg-[var(--bg-hover)] text-[12px] font-medium flex items-center gap-1.5"
              >
                {copiedKey === 'mcp' ? <Check size={13} className="text-emerald-500" /> : <Copy size={13} />}
                MCP JSON 복사
              </button>
              <button
                type="button"
                onClick={handleExportMcpFile}
                className="px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-primary)] hover:bg-[var(--bg-hover)] text-[12px] font-medium flex items-center gap-1.5"
              >
                <FileDown size={13} />
                .json 파일로 저장
              </button>
            </div>
            {showMcpCode && (
              <pre className="p-3 rounded-lg bg-neutral-950 text-neutral-100 text-[11.5px] overflow-x-auto leading-relaxed">
                {mcpConfigJson}
              </pre>
            )}
          </div>

          {/* 4. REST API / curl / Muse / Shortcuts */}
          <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/40 space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2 font-semibold text-[14px]">
                <Terminal size={15} className="text-emerald-500" />
                <span>HTTP REST API (Muse · 자동화 스크립트 · Apple 단축어)</span>
              </div>
              <button
                type="button"
                onClick={() => setShowRestCode((v) => !v)}
                className="text-[11.5px] text-[var(--text-muted)] hover:text-[var(--text-primary)] flex items-center gap-1"
              >
                {showRestCode ? '코드 접기' : 'curl 보기'}
                {showRestCode ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={testingBridge}
                onClick={handleTestBridge}
                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[12px] font-medium flex items-center gap-1.5 disabled:opacity-50"
              >
                {testingBridge ? <Loader2 size={13} className="animate-spin" /> : <Activity size={13} />}
                API 연결 테스트
              </button>
              <button
                type="button"
                onClick={() => copyText('prompt', agentPromptText, 'Muse/AI 연동 프롬프트가')}
                className="px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-primary)] hover:bg-[var(--bg-hover)] text-[12px] font-medium flex items-center gap-1.5"
              >
                {copiedKey === 'prompt' ? <Check size={13} className="text-emerald-500" /> : <MessageSquare size={13} />}
                Muse · AI 프롬프트 복사
              </button>
              <button
                type="button"
                onClick={() => copyText('curl', curlExample, 'curl REST API 예시가')}
                className="px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-primary)] hover:bg-[var(--bg-hover)] text-[12px] font-medium flex items-center gap-1.5"
              >
                {copiedKey === 'curl' ? <Check size={13} className="text-emerald-500" /> : <Copy size={13} />}
                curl 명령 복사
              </button>
              {!isWindowsPlatform() && (
                <button
                  type="button"
                  onClick={handleOpenShortcuts}
                  className="px-3 py-1.5 rounded-lg border border-blue-500/40 text-blue-600 dark:text-blue-400 hover:bg-blue-500/10 text-[12px] font-medium flex items-center gap-1.5"
                >
                  🍎 Apple 단축어 열기
                </button>
              )}
            </div>
            {bridgeTestResult && (
              <div className="text-[12px] px-3 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-emerald-700 dark:text-emerald-300">
                {bridgeTestResult}
              </div>
            )}
            {showRestCode && (
              <pre className="p-3 rounded-lg bg-neutral-950 text-neutral-100 text-[11.5px] overflow-x-auto leading-relaxed">
                {curlExample}
              </pre>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
