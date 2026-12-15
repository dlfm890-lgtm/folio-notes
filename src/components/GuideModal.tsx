import React, { useState } from 'react';
import {
  X,
  BookOpen,
  Sparkles,
  Mic,
  FolderTree,
  Cloud,
  Keyboard,
  ExternalLink,
  Settings,
} from 'lucide-react';
import { storage } from '../utils/storage';

interface GuideModalProps {
  open: boolean;
  onClose: () => void;
  onOpenAISettings: () => void;
  onOpenCloudSync: () => void;
  onOpenOnboarding?: () => void;
}

type GuideTab = 'start' | 'ai' | 'dictation' | 'folders' | 'cloud';

export const GuideModal: React.FC<GuideModalProps> = ({
  open,
  onClose,
  onOpenAISettings,
  onOpenCloudSync,
  onOpenOnboarding,
}) => {
  const [tab, setTab] = useState<GuideTab>('ai');

  if (!open) return null;

  const isWin = window.folio?.platform === 'win32';
  const mod = isWin ? 'Ctrl' : 'Cmd';
  const alt = isWin ? 'Alt' : 'Option';

  const tabs: Array<{ id: GuideTab; label: string; icon: React.ReactNode }> = [
    { id: 'ai', label: 'AI API 연동', icon: <Sparkles size={14} /> },
    { id: 'dictation', label: '음성 받아쓰기', icon: <Mic size={14} /> },
    { id: 'folders', label: '폴더 · 아웃라이너', icon: <FolderTree size={14} /> },
    { id: 'cloud', label: '클라우드 · 백업', icon: <Cloud size={14} /> },
    { id: 'start', label: '단축키 모음', icon: <Keyboard size={14} /> },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-[2px] p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[740px] h-[78vh] flex flex-col rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--border-subtle)] shrink-0">
          <div className="flex items-center gap-2 font-semibold text-[15px]">
            <BookOpen size={17} className="text-blue-500" />
            <span>Folio 사용 가이드</span>
            {onOpenOnboarding && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenOnboarding();
                }}
                className="ml-2 px-2.5 py-1 rounded-lg bg-violet-500/15 hover:bg-violet-500/25 text-violet-600 dark:text-violet-400 text-[11.5px] font-medium flex items-center gap-1"
              >
                <Sparkles size={12} />
                애니메이션 시작 가이드 보기
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md hover:bg-[var(--bg-hover)] text-[var(--text-muted)]"
          >
            <X size={16} />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-1 px-4 py-2 border-b border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/60 overflow-x-auto shrink-0">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12.5px] font-medium shrink-0 transition-colors ${
                tab === t.id
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
              }`}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5 text-[13.5px] leading-relaxed">
          {tab === 'ai' && (
            <>
              <div className="flex items-center justify-between p-3.5 rounded-xl bg-blue-500/10 border border-blue-500/20">
                <div>
                  <div className="font-semibold text-blue-600 dark:text-blue-400">
                    Folio는 별도 서버 없이 내 API 키 / 로컬 CLI로 직접 연결됩니다
                  </div>
                  <div className="text-[12.5px] text-[var(--text-muted)] mt-0.5">
                    Gemini · Codex · Claude 중 원하는 AI를 하나 이상 연결하면 요약·교정·코드 작성·받아쓰기를 바로 쓸 수 있습니다.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenAISettings();
                  }}
                  className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[12.5px] font-medium flex items-center gap-1.5 shrink-0 ml-3"
                >
                  <Settings size={13} />
                  AI 설정 열기
                </button>
              </div>

              {/* Gemini */}
              <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/40 space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold text-[14.5px]">1. Gemini API 연동 (추천 · 무료 티어 지원)</h3>
                  <button
                    type="button"
                    onClick={() => storage.openExternal('https://aistudio.google.com/apikey')}
                    className="text-[12px] text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1"
                  >
                    Google AI Studio 열기 <ExternalLink size={12} />
                  </button>
                </div>
                <ol className="list-decimal list-inside space-y-1 text-[13px] text-[var(--text-primary)]/90">
                  <li>위 링크에서 Google 계정으로 로그인한 뒤 <strong>Create API key</strong> 를 클릭합니다.</li>
                  <li>생성된 API 키를 복사합니다.</li>
                  <li>Folio 상단 <strong>⚙️ 설정 ({mod}+,) → Gemini API Key</strong> 칸에 붙여넣습니다.</li>
                  <li>기본 모델은 무료 티어에서 안정적인 <code>gemini-3.5-flash-lite</code> 를 권장하며, <strong>연결 테스트</strong> 후 저장합니다.</li>
                </ol>
                <div className="text-[12px] text-[var(--text-muted)]">
                  ※ Gemini 키 하나만 연결하면 <strong>AI 어시스턴트</strong>와 <strong>실시간 음성 받아쓰기 + AI 요약</strong>을 모두 쓸 수 있습니다.
                </div>
              </div>

              {/* Codex */}
              <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/40 space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold text-[14.5px]">2. Codex / OpenAI 연동</h3>
                  <button
                    type="button"
                    onClick={() => storage.openExternal('https://platform.openai.com/api-keys')}
                    className="text-[12px] text-emerald-600 dark:text-emerald-400 hover:underline flex items-center gap-1"
                  >
                    OpenAI API 키 발급 <ExternalLink size={12} />
                  </button>
                </div>
                <ul className="list-disc list-inside space-y-1 text-[13px]">
                  <li><strong>로컬 Codex CLI 모드 (추천)</strong>: PC에 <code>codex</code> CLI가 설치·로그인되어 있으면 API 키 없이 자동 감지되어 보관함 폴더를 직접 읽으며 작업합니다.</li>
                  <li><strong>OpenAI API 키 모드</strong>: CLI가 없는 경우 <code>sk-...</code> 키를 입력해 바로 호출할 수 있습니다.</li>
                </ul>
              </div>

              {/* Claude */}
              <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/40 space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold text-[14.5px]">3. Claude (Anthropic) 연동</h3>
                  <button
                    type="button"
                    onClick={() => storage.openExternal('https://console.anthropic.com/settings/keys')}
                    className="text-[12px] text-amber-600 dark:text-amber-400 hover:underline flex items-center gap-1"
                  >
                    Anthropic Console 열기 <ExternalLink size={12} />
                  </button>
                </div>
                <ul className="list-disc list-inside space-y-1 text-[13px]">
                  <li><strong>Anthropic API 키 모드</strong>: <code>sk-ant-...</code> 키를 입력하고 모델(예: Claude Sonnet 4)을 선택합니다.</li>
                  <li><strong>로컬 Claude Code CLI 모드</strong>: <code>claude</code> CLI가 설치되어 있으면 로컬 로그인을 그대로 사용합니다.</li>
                </ul>
              </div>
            </>
          )}

          {tab === 'dictation' && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/40 space-y-2">
                <h3 className="font-semibold text-[14.5px]">🎙 2-Pass 실시간 받아쓰기 사용법</h3>
                <ol className="list-decimal list-inside space-y-1.5 text-[13px]">
                  <li>상단 <strong>🎙 받아쓰기</strong> 버튼 또는 <code>{mod}+Shift+D</code> (에디터에서 <code>/받아쓰기</code>)로 녹음을 시작합니다.</li>
                  <li>말하는 동안 0.75초 무음 감지(VAD)마다 화면과 노트 커서 위치에 <strong>실시간 초안</strong>이 올라옵니다.</li>
                  <li><strong>완료</strong>를 누르면 끊김 없는 전체 오디오 파일로 <strong>정밀 재인식(2-Pass)</strong>을 수행해 정확도를 높입니다.</li>
                  <li>하단 옵션에서 <strong>🎙 음성 첨부</strong>(내장 오디오 플레이어)와 <strong>✨ 완료 시 AI 요약</strong>을 켜두면 녹음 파일·요약·전문이 한 번에 정리됩니다.</li>
                </ol>
              </div>

              <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/40 space-y-1.5">
                <h3 className="font-semibold text-[14px]">마이크 권한이 안 될 때</h3>
                <p className="text-[13px] text-[var(--text-muted)]">
                  {isWin
                    ? 'Windows 설정 → 개인 정보 및 보안 → 마이크에서 데스크톱 앱의 마이크 액세스를 허용해 주세요.'
                    : 'macOS 시스템 설정 → 개인정보 보호 및 보안 → 마이크에서 Folio 권한을 허용해 주세요.'}
                </p>
              </div>
            </div>
          )}

          {tab === 'folders' && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/40 space-y-2">
                <h3 className="font-semibold text-[14.5px]">📁 무한 계층 중첩 폴더 (실제 OS 디렉토리)</h3>
                <ul className="list-disc list-inside space-y-1 text-[13px]">
                  <li>사이드바 <strong>폴더 (계층 디렉토리)</strong> 우측 <strong>📁+</strong> 버튼으로 최상위 폴더(예: <code>개발 업무</code>)를 만듭니다.</li>
                  <li>생성된 폴더에 마우스를 올리고 <strong>📁+</strong> 를 누르면 그 안에 하위 폴더(예: <code>3D 설계</code>, <code>2D 설계</code>, <code>BOM</code>)를 무한 깊이로 만들 수 있습니다.</li>
                  <li>아무 페이지나 원하는 폴더 위로 <strong>드래그 앤 드롭</strong>하면 실제 <code>.md</code> 파일이 해당 폴더로 이동합니다.</li>
                  <li>폴더를 삭제해도 내부 노트는 사라지지 않고 <code>.trash/</code> 휴지통으로 안전하게 이동합니다.</li>
                </ul>
              </div>

              <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/40 space-y-2">
                <h3 className="font-semibold text-[14.5px]">🧩 아웃라이너 & 범용 YAML 속성</h3>
                <ul className="list-disc list-inside space-y-1 text-[13px]">
                  <li>목록(<code>- </code>, <code>1. </code>, <code>[] </code>)에서 <strong>Tab / Shift+Tab</strong> 으로 다단계 중첩 들여쓰기가 됩니다.</li>
                  <li><strong>{alt}+↑/↓</strong> 로 하위 트리를 통째로 이동하고, <strong>{mod}+.</strong> 으로 하위 항목을 접고 펼 수 있습니다.</li>
                  <li>하위 항목이 있는 불릿(<code>•</code>)을 클릭하면 해당 트리만 집중 편집하는 <strong>줌인(Zoom-in)</strong> 모드로 들어갑니다.</li>
                  <li>페이지 상단 <strong>YAML 속성</strong> 버튼으로 표준 Markdown · YAML Frontmatter · LLM-wiki 호환 메타데이터를 자유롭게 편집할 수 있습니다.</li>
                </ul>
              </div>
            </div>
          )}

          {tab === 'cloud' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
                <div>
                  <div className="font-semibold text-emerald-600 dark:text-emerald-400">
                    Google Drive · iCloud Drive · GitHub 백업 지원
                  </div>
                  <div className="text-[12.5px] text-[var(--text-muted)] mt-0.5">
                    Mac과 Windows에서 같은 Google Drive 폴더를 연결하면 노트가 자동으로 양방향 동기화됩니다.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenCloudSync();
                  }}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[12.5px] font-medium shrink-0 ml-3"
                >
                  클라우드 설정 열기
                </button>
              </div>

              <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/40 space-y-1.5 text-[13px]">
                <h3 className="font-semibold text-[14px]">자동 스냅샷 & 안전한 보관</h3>
                <p>모든 노트는 편집 시 <code>.history/</code> 폴더에 자동 스냅샷이 쌓입니다(페이지당 최근 20개). 상단 <strong>🕒 히스토리</strong> 버튼으로 언제든 이전 시점으로 복원할 수 있습니다.</p>
              </div>
            </div>
          )}

          {tab === 'start' && (
            <div className="rounded-xl border border-[var(--border-subtle)] overflow-hidden">
              <table className="w-full text-left border-collapse text-[13px]">
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {[
                    ['/', '블록 슬래시 명령어 (/제목, /할일, /표, /토글, /코드, /북마크, /받아쓰기, /ai)'],
                    ['[[', '다른 페이지 [[위키 링크]] 자동완성'],
                    [`${mod} + K`, '빠른 검색 및 명령 팔레트'],
                    [`${mod} + J`, 'AI 어시스턴트 패널 열기 (Gemini · Codex · Claude)'],
                    [`${mod} + Shift + D`, '실시간 음성 받아쓰기 시작'],
                    [`${mod} + Shift + T`, '오늘의 노트 열기'],
                    [`${alt} + Shift + N`, '어디서나 빠른 메모 (전역 단축키)'],
                    ['Tab / Shift + Tab', '아웃라이너 다단계 들여쓰기 / 내어쓰기'],
                    [`${alt} + ↑ / ↓`, '아웃라이너 하위 트리 통째로 이동'],
                    [`${mod} + .`, '아웃라이너 하위 항목 접기 / 펼치기'],
                    [`${mod} + P`, '현재 페이지 PDF로 내보내기'],
                    [`${mod} + ,`, 'AI 및 받아쓰기 설정 열기'],
                    [`${mod} + \\`, '사이드바 접기 / 펼치기'],
                    [`${mod} + Z / Shift + Z`, '블록 단위 실행 취소 / 다시 실행'],
                  ].map(([key, desc]) => (
                    <tr key={key} className="hover:bg-[var(--bg-hover)]/50">
                      <td className="py-2 px-3.5 font-mono text-[12px] font-semibold w-44 text-blue-600 dark:text-blue-400">
                        {key}
                      </td>
                      <td className="py-2 px-3.5">{desc}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
