import React, { useState } from 'react';
import {
  X,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  FolderTree,
  Mic,
  Bot,
  Cloud,
  CheckCircle2,
  Settings,
  Zap,
  FileText,
  Folder,
  Laptop,
  Monitor,
} from 'lucide-react';
import { fmtShortcut } from '../utils/platform';

interface OnboardingModalProps {
  open: boolean;
  onClose: (dontShowAgain: boolean) => void;
  onOpenAISettings: () => void;
  onOpenAgentBridge: () => void;
  onOpenCloudSync: () => void;
}

export const OnboardingModal: React.FC<OnboardingModalProps> = ({
  open,
  onClose,
  onOpenAISettings,
  onOpenAgentBridge,
  onOpenCloudSync,
}) => {
  const [step, setStep] = useState(0);
  const [dontShowAgain, setDontShowAgain] = useState(true);

  if (!open) return null;

  const totalSteps = 5;

  const steps = [
    {
      badge: 'STEP 1 · 로컬 마크다운 & 무한 폴더',
      title: '내 컴퓨터에 100% 소유하는 마크다운 워크스페이스',
      desc: '모든 노트가 표준 Markdown(.md) + YAML Frontmatter로 실제 폴더에 저장됩니다. 폴더 안에 하위 폴더를 무한히 만들고, 드래그 앤 드롭으로 정리해 보세요.',
      tips: [
        '사이드바 폴더 우측 📁+ 버튼으로 무한 계층 하위 폴더 생성',
        '페이지 상단 YAML 속성 버튼으로 커스텀 메타데이터 편집',
        'Finder/탐색기에서 .md 파일을 외부 편집해도 실시간 반영',
      ],
      visual: (
        <div className="relative w-full h-44 rounded-2xl bg-gradient-to-br from-blue-500/12 via-indigo-500/8 to-emerald-500/12 border border-[var(--border-subtle)] p-4 flex items-center justify-center overflow-hidden">
          <div className="w-full max-w-[360px] rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] shadow-lg p-3 space-y-1.5 text-[12px] animate-folio-fade-up">
            <div className="flex items-center gap-2 font-semibold text-blue-600 dark:text-blue-400">
              <Folder size={14} className="fill-blue-500/20" />
              <span>개발 업무</span>
              <span className="ml-auto text-[10px] px-1.5 py-0.5 rounded bg-blue-500/10">실제 OS 폴더</span>
            </div>
            <div className="pl-4 space-y-1 border-l-2 border-blue-500/25 ml-1.5">
              <div className="flex items-center gap-1.5 animate-folio-fade-up" style={{ animationDelay: '0.1s' }}>
                <Folder size={13} className="text-amber-500" />
                <span>3D 설계</span>
                <span className="text-[10.5px] text-[var(--text-muted)]">· 도면_검토.md</span>
              </div>
              <div className="flex items-center gap-1.5 animate-folio-fade-up" style={{ animationDelay: '0.22s' }}>
                <Folder size={13} className="text-emerald-500" />
                <span>설계변경통보서</span>
                <span className="text-[10.5px] text-[var(--text-muted)]">· BOM.md</span>
              </div>
              <div className="flex items-center gap-1.5 animate-folio-fade-up" style={{ animationDelay: '0.34s' }}>
                <FileText size={13} className="text-violet-500" />
                <span className="font-medium">프로젝트_일정.md</span>
                <span className="ml-auto text-[10px] text-emerald-600 dark:text-emerald-400">✓ 자동 저장</span>
              </div>
            </div>
          </div>
        </div>
      ),
    },
    {
      badge: 'STEP 2 · 블록 에디터 & 아웃라이너',
      title: '슬래시(/) 명령어와 아웃라이너로 빠르게 정리하세요',
      desc: '빈 줄에서 / 를 입력하면 제목·할 일·표·토글·코드·북마크·음성 받아쓰기까지 즉시 삽입됩니다. 목록에서 Tab / Shift+Tab으로 다단계 아웃라이너 편집도 가능합니다.',
      tips: [
        `빠른 검색: ${fmtShortcut('⌘K')} · 오늘의 노트: ${fmtShortcut('⌘⇧T')} · 빠른 메모: ${fmtShortcut('⌥⇧N')}`,
        `아웃라이너: Tab 들여쓰기 · ${fmtShortcut('Option+↑/↓')} 트리 이동 · ${fmtShortcut('Cmd+.')} 접기`,
        '상단 T 버튼으로 기본 · 명조 · 고정폭 글꼴과 전체 너비 전환',
      ],
      visual: (
        <div className="relative w-full h-44 rounded-2xl bg-gradient-to-br from-amber-500/12 via-orange-500/8 to-rose-500/12 border border-[var(--border-subtle)] p-4 flex items-center justify-center overflow-hidden">
          <div className="w-full max-w-[380px] rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] shadow-lg p-3.5 space-y-2 text-[12px] animate-folio-fade-up">
            <div className="flex items-center gap-2">
              <span className="px-1.5 py-0.5 rounded bg-blue-500/15 text-blue-600 dark:text-blue-400 font-mono font-semibold">/</span>
              <span className="text-[var(--text-muted)]">슬래시 명령어 메뉴</span>
            </div>
            <div className="grid grid-cols-3 gap-1.5 text-[11px]">
              {[
                { icon: '☑️', label: '할 일 목록' },
                { icon: '📊', label: '인라인 표' },
                { icon: '🎙', label: '받아쓰기' },
              ].map((item, idx) => (
                <div
                  key={item.label}
                  className="p-2 rounded-lg bg-[var(--bg-sidebar)] border border-[var(--border-subtle)] flex items-center gap-1.5 animate-folio-fade-up"
                  style={{ animationDelay: `${idx * 0.12}s` }}
                >
                  <span>{item.icon}</span>
                  <span className="font-medium truncate">{item.label}</span>
                </div>
              ))}
            </div>
            <div className="flex items-center gap-2 text-[11.5px] text-emerald-600 dark:text-emerald-400 pt-0.5">
              <CheckCircle2 size={13} />
              <span>한글 조합 끊김 없는 블록 에디터 + 표/칸반/캘린더 뷰</span>
            </div>
          </div>
        </div>
      ),
    },
    {
      badge: 'STEP 3 · 2-Pass 실시간 음성 받아쓰기',
      title: '말하면 실시간으로 적히고, 끝나면 AI가 요약합니다',
      desc: `상단 🎙 받아쓰기(${fmtShortcut('Cmd+Shift+D')})를 누르면 말하는 동안 실시간 초안이 올라오고, 완료 시 전체 녹음으로 정밀 재인식(2-Pass) + 원본 오디오 첨부 + AI 요약까지 자동 정리됩니다.`,
      tips: [
        'Gemini 무료 API 키 하나만 연결하면 받아쓰기·요약·AI 어시스턴트 모두 사용 가능',
        '녹음된 .wav 파일은 _assets/ 폴더에 저장되어 노트 안에서 바로 재생 가능',
        '회의록, 강의 메모, 아이디어 스케치를 손대지 않고 기록해 보세요',
      ],
      visual: (
        <div className="relative w-full h-44 rounded-2xl bg-gradient-to-br from-rose-500/12 via-pink-500/8 to-violet-500/12 border border-[var(--border-subtle)] p-4 flex flex-col items-center justify-center gap-3 overflow-hidden">
          <div className="flex items-center gap-3 px-4 py-2.5 rounded-full bg-[var(--bg-elevated)] border border-rose-500/30 shadow-lg animate-folio-float">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-ping" />
            <Mic size={15} className="text-rose-500" />
            <div className="flex items-center gap-1 h-5">
              {[0, 0.12, 0.24, 0.36, 0.18, 0.3, 0.08, 0.22].map((delay, i) => (
                <span
                  key={i}
                  style={{ animationDelay: `${delay}s` }}
                  className="w-1 h-4 rounded-full bg-gradient-to-t from-rose-500 to-violet-500 animate-folio-wave"
                />
              ))}
            </div>
            <span className="text-[11.5px] font-medium">실시간 전사 → 2-Pass 보정</span>
          </div>
          <div className="px-3.5 py-2 rounded-xl bg-[var(--bg-elevated)]/90 border border-[var(--border-subtle)] text-[11.5px] text-[var(--text-muted)] shadow-sm">
            ✨ 완료 시 <strong>원본 음성 플레이어 + 핵심 AI 요약</strong> 자동 삽입
          </div>
        </div>
      ),
    },
    {
      badge: 'STEP 4 · AI 어시스턴트 & 외부 에이전트 원클릭 연결',
      title: 'Gemini · Codex · Claude · Antigravity와 바로 연결',
      desc: `내장 AI(${fmtShortcut('Cmd+J')})로 문서 요약·교정·번역을 하고, ${fmtShortcut('Cmd+Shift+A')} 원클릭 버튼 한 번으로 외부 AI 에이전트가 Folio의 노트와 일정을 직접 읽고 추가할 수 있습니다.`,
      tips: [
        '외부 에이전트 원클릭 연결: Antigravity · Codex · Claude Desktop · Cursor 지원',
        '캘린더(.ics) 내보내기로 Apple / Google / Outlook 캘린더에 마감일 연동',
        '아래 버튼으로 지금 바로 API 키 설정이나 에이전트 원클릭 연결을 진행할 수 있습니다',
      ],
      visual: (
        <div className="relative w-full h-44 rounded-2xl bg-gradient-to-br from-violet-500/12 via-blue-500/8 to-cyan-500/12 border border-[var(--border-subtle)] p-4 flex flex-col items-center justify-center gap-3 overflow-hidden">
          <div className="flex items-center gap-2.5">
            <div className="px-3 py-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] shadow text-[11.5px] font-semibold flex items-center gap-1.5">
              <Sparkles size={13} className="text-blue-500" />
              Folio
            </div>
            <div className="w-16 h-1.5 rounded-full animate-folio-flow" />
            <div className="px-3 py-2 rounded-xl bg-[var(--bg-elevated)] border border-violet-500/35 shadow text-[11.5px] font-semibold flex items-center gap-1.5 animate-folio-float">
              <Bot size={13} className="text-violet-500" />
              Antigravity · Codex · Claude
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onClose(dontShowAgain);
                onOpenAISettings();
              }}
              className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11.5px] font-medium flex items-center gap-1 shadow-sm"
            >
              <Settings size={12} />
              AI API 키 설정하기
            </button>
            <button
              type="button"
              onClick={() => {
                onClose(dontShowAgain);
                onOpenAgentBridge();
              }}
              className="px-3 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-[11.5px] font-medium flex items-center gap-1 shadow-sm"
            >
              <Zap size={12} />
              에이전트 원클릭 연결
            </button>
          </div>
        </div>
      ),
    },
    {
      badge: 'STEP 5 · Mac ↔ Windows 클라우드 동기화 & 자동 업데이트',
      title: '어느 컴퓨터에서나 같은 노트를 이어서 작성하세요',
      desc: 'iCloud Drive · Google Drive · OneDrive · GitHub 중 원하는 클라우드에 연결하면 Mac과 Windows가 자동으로 동기화됩니다. 새 버전이 나오면 자동으로 업데이트 알림이 뜹니다.',
      tips: [
        '공통 폴더명(기본 FolioVault) 통일 또는 원하는 클라우드 폴더 직접 지정 가능',
        '다른 컴퓨터에서 연결 시 기존 노트를 덮어쓰지 않고 안전하게 불러오기',
        '사이드바 하단 📖 사용 가이드에서 언제든 이 가이드를 다시 볼 수 있습니다',
      ],
      visual: (
        <div className="relative w-full h-44 rounded-2xl bg-gradient-to-br from-emerald-500/12 via-teal-500/8 to-sky-500/12 border border-[var(--border-subtle)] p-4 flex flex-col items-center justify-center gap-3 overflow-hidden">
          <div className="flex items-center gap-2.5">
            <div className="px-3 py-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] shadow text-[11.5px] font-medium flex items-center gap-1.5">
              <Laptop size={14} className="text-blue-500" />
              Mac
            </div>
            <div className="w-10 h-1 rounded-full animate-folio-flow" />
            <div className="px-3 py-2 rounded-xl bg-emerald-600 text-white shadow text-[11.5px] font-semibold flex items-center gap-1.5 animate-folio-float">
              <Cloud size={14} />
              iCloud · Drive · GitHub
            </div>
            <div className="w-10 h-1 rounded-full animate-folio-flow" />
            <div className="px-3 py-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] shadow text-[11.5px] font-medium flex items-center gap-1.5">
              <Monitor size={14} className="text-sky-500" />
              Windows
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              onClose(dontShowAgain);
              onOpenCloudSync();
            }}
            className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[12px] font-medium flex items-center gap-1.5 shadow-sm"
          >
            <Cloud size={13} />
            지금 클라우드 연결하기
          </button>
        </div>
      ),
    },
  ];

  const current = steps[step];

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-[3px] p-4"
      onClick={() => onClose(dontShowAgain)}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[660px] rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] shadow-2xl overflow-hidden animate-folio-fade-up"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--border-subtle)]">
          <div className="flex items-center gap-2">
            <span className="w-7 h-7 rounded-lg bg-gradient-to-br from-blue-600 to-violet-600 text-white flex items-center justify-center text-[14px] shadow-sm">
              ✨
            </span>
            <div>
              <div className="font-semibold text-[14.5px] leading-tight">Folio 시작 가이드</div>
              <div className="text-[11px] text-[var(--text-muted)]">{current.badge}</div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onClose(dontShowAgain)}
            className="p-1.5 rounded-lg hover:bg-[var(--bg-hover)] text-[var(--text-muted)]"
            title="닫기"
          >
            <X size={16} />
          </button>
        </div>

        {/* Animated Slide Content */}
        <div key={step} className="p-6 space-y-4 animate-folio-fade-up">
          {current.visual}

          <div className="space-y-1.5">
            <h2 className="text-[18px] font-bold tracking-tight">{current.title}</h2>
            <p className="text-[13px] text-[var(--text-muted)] leading-relaxed">{current.desc}</p>
          </div>

          <ul className="space-y-1.5 bg-[var(--bg-sidebar)]/60 border border-[var(--border-subtle)] rounded-xl p-3.5 text-[12.5px]">
            {current.tips.map((tip) => (
              <li key={tip} className="flex items-start gap-2">
                <CheckCircle2 size={14} className="text-blue-500 mt-0.5 shrink-0" />
                <span>{tip}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/50 flex items-center justify-between gap-3 flex-wrap">
          <label className="flex items-center gap-2 text-[12px] text-[var(--text-muted)] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={dontShowAgain}
              onChange={(e) => setDontShowAgain(e.target.checked)}
              className="rounded accent-blue-600 w-3.5 h-3.5"
            />
            <span>다음 실행부터 자동으로 열지 않기</span>
          </label>

          {/* Progress Dots */}
          <div className="flex items-center gap-1.5">
            {steps.map((_, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setStep(idx)}
                className={`h-2 rounded-full transition-all ${
                  idx === step ? 'w-6 bg-blue-600' : 'w-2 bg-[var(--border-subtle)] hover:bg-[var(--text-muted)]'
                }`}
                aria-label={`Step ${idx + 1}`}
              />
            ))}
          </div>

          <div className="flex items-center gap-2">
            {step > 0 && (
              <button
                type="button"
                onClick={() => setStep((s) => Math.max(0, s - 1))}
                className="px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--bg-hover)] text-[12.5px] font-medium flex items-center gap-1"
              >
                <ChevronLeft size={14} />
                이전
              </button>
            )}
            {step < totalSteps - 1 ? (
              <button
                type="button"
                onClick={() => setStep((s) => Math.min(totalSteps - 1, s + 1))}
                className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[12.5px] font-semibold flex items-center gap-1"
              >
                다음
                <ChevronRight size={14} />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onClose(dontShowAgain)}
                className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[12.5px] font-semibold flex items-center gap-1"
              >
                <FolderTree size={14} />
                Folio 시작하기
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
