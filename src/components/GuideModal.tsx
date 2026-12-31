import React, { useMemo, useState } from 'react';
import {
  X,
  BookOpen,
  Sparkles,
  Mic,
  Cloud,
  Keyboard,
  ExternalLink,
  Settings,
  LayoutGrid,
  FileText,
  FileUp,
  Search,
  CheckCircle2,
  Lightbulb,
  Bot,
  Play,
} from 'lucide-react';
import { storage } from '../utils/storage';

interface GuideModalProps {
  open: boolean;
  onClose: () => void;
  onOpenAISettings: () => void;
  onOpenCloudSync: () => void;
  onOpenOnboarding?: () => void;
}

type GuideTab = 'overview' | 'editor' | 'docs' | 'ai' | 'dictation' | 'cloud' | 'shortcuts';

interface GuideCard {
  tab: Exclude<GuideTab, 'shortcuts'>;
  emoji: string;
  title: string;
  summary: string;
  steps?: string[];
  tip?: string;
  badge?: string;
}

export const GuideModal: React.FC<GuideModalProps> = ({
  open,
  onClose,
  onOpenAISettings,
  onOpenCloudSync,
  onOpenOnboarding,
}) => {
  const [tab, setTab] = useState<GuideTab>('overview');
  const [query, setQuery] = useState('');

  const isWin = window.folio?.platform === 'win32';
  const mod = isWin ? 'Ctrl' : 'Cmd';
  const alt = isWin ? 'Alt' : 'Option';

  const cards: GuideCard[] = useMemo(
    () => [
      // OVERVIEW
      {
        tab: 'overview',
        emoji: '🏠',
        title: '홈 대시보드 & 갤러리 · 리스트 · 표 보기',
        badge: '메인 화면',
        summary: '앱을 켜면 일정·할 일·즐겨찾기와 함께 전체 노트를 원하는 레이아웃으로 바로 볼 수 있습니다.',
        steps: [
          '홈 하단 [내 노트 라이브러리]에서 ⊞ 갤러리 · ☰ 리스트 · ▦ 표 버튼으로 보기를 전환합니다.',
          '폴더 필터와 검색창으로 수백 개 노트 중 원하는 문서를 1초 만에 찾습니다.',
        ],
      },
      {
        tab: 'overview',
        emoji: '📁',
        title: '로컬 폴더 통합 트리 & 실제 폴더 변환',
        summary: '실제 PC 폴더(📁)와 페이지(📄)를 한 트리에서 드래그로 자유롭게 정리합니다.',
        steps: [
          '폴더는 맥 Finder / 윈도우 탐색기에 실제로 생성되어 백업·AI 활용에 최적화됩니다.',
          '하위 페이지가 있는 노트의 [...] 메뉴 → [📁 실제 폴더로 변환]으로 실제 폴더로 이사할 수 있습니다.',
        ],
      },
      {
        tab: 'overview',
        emoji: '#️⃣',
        title: '2단 태그 탐색기 & 상단 태그 바',
        summary: '모든 일반 노트 제목 바로 아래에 태그를 달고, 100개 이상의 태그도 교차 필터링합니다.',
        steps: [
          '노트 제목 아래 [+ 태그 추가]에 단어를 입력하고 Enter를 누르세요.',
          '사이드바 [# 태그 → 탐색기 →]에서 #설교 + #로마서처럼 여러 태그를 겹쳐 검색합니다.',
        ],
      },
      {
        tab: 'overview',
        emoji: '🪟',
        title: '드래그 분할 보기 (Split View)',
        summary: '자료와 필기를 나란히 띄우고 가운데 선을 드래그해 비율을 자유롭게 조절합니다.',
        steps: [
          `상단 분할 아이콘(${mod}+Shift+\\)을 눌러 좌우 창을 엽니다.`,
          '가운데 구분선을 드래그(25%~75%)하거나 더블클릭(50:50 초기화)합니다.',
          '창 제목 클릭으로 실시간 검색 전환, 사이드바에서 노트를 좌/우 창으로 직접 드래그도 가능합니다.',
        ],
      },
      {
        tab: 'overview',
        emoji: '🎨',
        title: '화면 설정과 테마',
        summary: '글자 크기와 창 크기, 테마, 모션 애니메이션을 내 눈에 딱 맞게 조절합니다.',
        steps: [
          `상단 돋보기나 왼쪽 아래 [화면]을 누르세요. ${mod}+Shift+U로 열 수 있습니다.`,
          '한 화면에서 앱 전체 배율, 본문 배율, 창 크기 프리셋을 설정할 수 있습니다.',
          `본문은 ${mod}와 + / − / 0, 앱 전체는 ${mod}와 ${mod === 'Ctrl' ? 'Alt' : 'Option'}를 함께 누르고 + / − / 0으로 조절합니다.`,
          '좌측 하단 🎨 팔레트에서 기본·계절·날씨 11종 테마 선택',
          '상단 [T] 메뉴에서 [부드러운 애니메이션]을 언제든 켜고 끌 수 있습니다.',
        ],
      },

      // EDITOR
      {
        tab: 'editor',
        emoji: '⚡',
        title: '슬래시(/) 명령어 & 아웃라이너',
        badge: '핵심 편집',
        summary: '빈 줄에 / 하나만 입력하면 제목·할 일·표·토글·콜아웃·이미지까지 즉시 삽입됩니다.',
        steps: [
          '목록에서 Tab / Shift+Tab으로 들여쓰기·내어쓰기',
          `${mod}+. 으로 하위 항목 접기/펼치기, 점(●) 클릭으로 해당 가지에 줌인`,
          '[[노트 제목]] 입력 시 다른 노트와 양방향 연결(백링크 자동 생성)',
        ],
      },
      {
        tab: 'editor',
        emoji: '🎓',
        title: '논문 · 공부 · 설교 전용 도구',
        summary: 'KaTeX 수식, 형광펜, 글자수 및 설교/발표 예상 낭독 시간, 큰 글씨 낭독 모드를 제공합니다.',
        steps: [
          '수식: $E = mc^2$ (인라인) 또는 $$수식$$ (블록 수식) 자동 렌더링',
          '형광펜: 텍스트 드래그 후 [형광] 클릭 또는 ==강조할 문장== 입력',
          '상단 [📖 낭독]에서 PulipTTS 또는 Supertonic 3로 본문을 듣거나, 구간을 이동하고 드래그해 선택한 글만 읽을 수 있습니다.',
        ],
      },
      {
        tab: 'editor',
        emoji: '🧠',
        title: 'AI-First 마인드맵 & 🗂️ 데이터베이스',
        summary: '긴 줄글을 AI가 방사형 마인드맵으로 자동 그려주고, 데이터베이스로 일정을 관리합니다.',
        steps: [
          '상단 [마인드맵]을 열어 중심형·가로형·세로형으로 보고 [노트에 목차 삽입]으로 정리하세요.',
          '핀치 또는 Ctrl/⌘ + 휠로 지도를 확대하고 드래그로 이동하세요. 주제를 누르면 가운데로 확대되며 옆의 − 또는 + 버튼으로 가지를 접거나 펼칩니다.',
          '사이드바 [+ 새 노트 ▾ → 새 데이터베이스]에서 캘린더를 열고 날짜의 [+]로 일정을 추가하세요.',
          '일정을 누르고 [시작일]과 [마감일]을 설정하세요. 캘린더 막대를 끌면 기간을 유지한 채 이동합니다.',
        ],
      },

      // DOCS
      {
        tab: 'docs',
        emoji: '📥',
        title: '한글(.hwpx) · 워드(.docx) · PDF 즉시 가져오기',
        badge: '문서 변환',
        summary: '외부 문서를 마크다운 노트로 즉시 변환하며 원본 파일은 _assets/에 안전하게 보관합니다.',
        steps: [
          '사이드바 [+ 새 노트 ▾ → 문서 가져오기]에서 .hwpx / .docx / .pdf 파일 선택',
          '한글·워드의 표·삽입 이미지뿐 아니라 각주(Footnotes) · 미주 · 검토 메모까지 자동 추출',
        ],
      },
      {
        tab: 'docs',
        emoji: '✨',
        title: '필요할 때만 실행하는 [AI 정밀 변환]',
        summary: '스캔 PDF나 글자가 깨진 한글/워드 문서를 AI가 원본 기준으로 정밀 복원합니다.',
        steps: [
          '가져온 노트 상단 바의 파란 [✨ AI 정밀 변환] 버튼을 클릭합니다.',
          'PDF는 Gemini Vision으로 원본 페이지를 직접 읽어 표·수식·한글 OCR을 복원합니다.',
        ],
        tip: 'Gemini 무료 API 키가 연결되어 있으면 스캔 PDF도 매우 높은 정확도로 변환됩니다.',
      },
      {
        tab: 'docs',
        emoji: '📕',
        title: '드래그 가능한 PDF 미리보기 블록',
        summary: 'PDF 미리보기를 일반 글자 블록처럼 노트 안 어디로든 옮기고 크기를 조절합니다.',
        steps: [
          'PDF 블록 왼쪽 [::] 핸들을 드래그하거나 [↑][↓] 버튼으로 문단 사이 원하는 위치로 이동',
          '블록 하단 손잡이 드래그로 높이 조절 · [자유 창] 버튼으로 화면 위 플로팅 이동 가능',
        ],
      },

      // AI
      {
        tab: 'ai',
        emoji: '🔑',
        title: '무료 Google Gemini API 키 1분 연동 (추천)',
        badge: '무료 티어',
        summary: '카드 등록 없이 Google 계정만으로 AI 요약·받아쓰기·마인드맵·PDF 정밀 변환을 모두 켤 수 있습니다.',
        steps: [
          'Google AI Studio(aistudio.google.com/apikey) 접속 후 Google 로그인',
          '오른쪽 위 파란 [Get API key] 또는 [Create API key] 클릭 → AIza... 키 복사',
          `좌측 하단 ⚙️ 아이콘(단축키 ${mod}+,) → [Gemini API Key] 칸에 붙여넣기 → [연결 테스트]로 "연결됨" 확인 후 [설정 저장]`,
        ],
      },
      {
        tab: 'ai',
        emoji: '🤖',
        title: 'Codex(OpenAI) · Claude & 외부 AI 에이전트(MCP)',
        summary: '기존에 쓰는 OpenAI/Claude 계정과 Antigravity·Cursor 등 외부 AI를 원클릭으로 연결합니다.',
        steps: [
          'API 키 입력 또는 PC에 설치된 codex / claude CLI 자동 감지 사용',
          `좌측 하단 🤖 아이콘(단축키 ${mod}+Shift+A) → [감지된 에이전트 전체 연결]로 18종 MCP 도구 즉시 연동`,
        ],
      },

      {
        tab: 'ai',
        emoji: '📅',
        title: '뮤즈로 Folio 일정 관리',
        summary: 'Muse Code는 로컬 MCP로 연결하고 Meta Muse 앱에서는 Folio 캘린더를 열어 사용할 수 있습니다.',
        steps: [
          '좌측 하단 [외부 AI 에이전트 연동] → [Muse Code] → [자동 연결]을 누른 뒤 새 Muse Code 세션의 /mcp에서 folio를 확인하세요.',
          'Meta Muse 데스크톱에서 컴퓨터 제어를 사용할 수 있다면 [뮤즈 연동 가이드]의 예시를 복사해 열린 Folio 캘린더를 조작하도록 요청하세요.',
          '이전에 연결한 에이전트는 다시 연결하고, 로컬 캘린더 구독은 새 읽기 전용 주소로 교체하세요.',
        ],
      },

      // DICTATION
      {
        tab: 'dictation',
        emoji: '🎙️',
        title: '실시간 음성 받아쓰기 & 자동 요약',
        badge: '베타',
        summary: '실시간 초안을 표시하고 완료 시 5분 단위로 다시 인식합니다. 음성 첨부와 AI 요약은 선택 사항입니다.',
        steps: [
          `상단 [받아쓰기 베타] 버튼을 눌러 녹음 시작 (단축키 ${mod}+Shift+D)`,
          '[완료]를 누르면 다시 인식합니다. ×를 누르면 AI 응답을 기다리지 않고 현재 초안과 선택한 음성 첨부를 저장합니다.',
        ],
        tip: `Gemini 화자 구분은 구간마다 번호가 달라질 수 있습니다. 15초 미리보기는 API 사용량이 추가됩니다.`,
      },

      // CLOUD
      {
        tab: 'cloud',
        emoji: '☁️',
        title: '맥 · 윈도우 클라우드 양방향 동기화',
        badge: '멀티 기기',
        summary: 'Google Drive · iCloud · OneDrive · GitHub으로 맥과 윈도우에서 같은 노트를 이어 씁니다.',
        steps: [
          '좌측 하단 ☁️ 아이콘에서 원하는 클라우드 드라이브와 공통 폴더명 지정',
          '다른 기기에서 수정한 노트는 사이드바 상단 [동기화] 버튼으로 즉시 불러오기',
        ],
      },
      {
        tab: 'cloud',
        emoji: '🕒',
        title: '자동 스냅샷 백업 & 버전 복원',
        summary: '실수로 지우거나 덮어써도 과거 저장 시점으로 언제든 안전하게 되돌릴 수 있습니다.',
        steps: [
          '상단 시계 아이콘(🕒)을 눌러 이전 버전 목록과 내용을 미리 확인',
          '원하는 시점의 [이 버전으로 복원] 클릭 시 즉시 복구',
        ],
      },
    ],
    [mod]
  );

  const shortcutList = useMemo(
    () => [
      { mac: '⌘ K', win: 'Ctrl + K', desc: '빠른 전체 검색 (제목 · 본문 · 태그)' },
      { mac: '⌘ N', win: 'Ctrl + N', desc: '빈 페이지 바로 만들기' },
      { mac: '⌘ ⇧ N', win: 'Ctrl + Shift + N', desc: '분류 · 태그 · 폴더별 새 노트 만들기' },
      { mac: '⌘ ⇧ T', win: 'Ctrl + Shift + T', desc: '오늘의 데일리 노트 바로 열기' },
      { mac: '⌥ ⇧ N', win: 'Alt + Shift + N', desc: '어디서나 빠른 메모 캡처 창 열기' },
      { mac: '⌘ \\', win: 'Ctrl + \\', desc: '사이드바 부드럽게 열기/닫기' },
      { mac: '⌘ ⇧ \\', win: 'Ctrl + Shift + \\', desc: '좌우 2분할 보기(Split View) 켜기/끄기' },
      { mac: '⌘ ⇧ F', win: 'Ctrl + Shift + F', desc: '집중 모드 (사이드바 · 상단바 숨기기)' },
      { mac: '⌘ [  /  ⌘ ]', win: 'Ctrl + [  /  ]', desc: '이전 페이지 / 다음 페이지 이동' },
      { mac: '⌘ F', win: 'Ctrl + F', desc: '현재 문서 내 단어 찾기 & 일괄 바꾸기' },
      { mac: '⌘ J', win: 'Ctrl + J', desc: 'AI 어시스턴트 열기/닫기 (Gemini · Codex · Claude)' },
      { mac: '⌘ ⇧ D', win: 'Ctrl + Shift + D', desc: '실시간 음성 받아쓰기 시작 (베타)' },
      { mac: '⌘ ⇧ A', win: 'Ctrl + Shift + A', desc: '외부 AI 에이전트(MCP) · 캘린더 연동' },
      { mac: '⌘ ,', win: 'Ctrl + ,', desc: 'AI API 키 및 받아쓰기 설정 열기' },
      { mac: '⌘ P', win: 'Ctrl + P', desc: '현재 노트 PDF 문서로 내보내기' },
      { mac: '⌘ ⇧ U', win: 'Ctrl + Shift + U', desc: '화면 설정 열기/닫기' },
      { mac: '⌘ + / - / 0', win: 'Ctrl + + / - / 0', desc: '본문 확대 / 축소 / 100%' },
      { mac: '⌘ ⌥ + / - / 0', win: 'Ctrl + Alt + + / - / 0', desc: '앱 전체 확대 / 축소 / 100%' },
      { mac: 'Tab / ⇧ Tab', win: 'Tab / Shift+Tab', desc: '아웃라이너 들여쓰기 / 내어쓰기' },
      { mac: '⌘ .', win: 'Ctrl + .', desc: '아웃라이너 하위 항목 접기/펼치기' },
      { mac: '/ (슬래시)', win: '/ (슬래시)', desc: '블록 명령 메뉴 열기' },
    ],
    []
  );

  if (!open) return null;

  const navItems: Array<{ id: GuideTab; label: string; desc: string; icon: React.ReactNode }> = [
    { id: 'overview', label: '전체 기능', desc: '홈 · 폴더 · 태그 · 분할', icon: <LayoutGrid size={15} /> },
    { id: 'editor', label: '에디터 · 마인드맵', desc: '슬래시 · 수식 · DB', icon: <FileText size={15} /> },
    { id: 'docs', label: 'PDF · 한글 · 워드', desc: '가져오기 · AI 정밀변환', icon: <FileUp size={15} /> },
    { id: 'ai', label: 'AI · 에이전트', desc: '무료 Gemini · MCP', icon: <Sparkles size={15} /> },
    { id: 'dictation', label: '음성 받아쓰기', desc: '실시간 전사 · 요약', icon: <Mic size={15} /> },
    { id: 'cloud', label: '클라우드 · 백업', desc: '맥/윈도우 동기화', icon: <Cloud size={15} /> },
    { id: 'shortcuts', label: '단축키 모음', desc: 'Mac · Windows', icon: <Keyboard size={15} /> },
  ];

  const q = query.trim().toLowerCase();
  const visibleCards = q
    ? cards.filter(
        (c) =>
          c.title.toLowerCase().includes(q) ||
          c.summary.toLowerCase().includes(q) ||
          (c.steps || []).some((s) => s.toLowerCase().includes(q))
      )
    : cards.filter((c) => c.tab === tab);

  const visibleShortcuts = q
    ? shortcutList.filter(
        (s) =>
          s.desc.toLowerCase().includes(q) ||
          s.mac.toLowerCase().includes(q) ||
          s.win.toLowerCase().includes(q)
      )
    : shortcutList;

  return (
    <div
      className="fixed inset-0 z-[9990] flex items-center justify-center bg-black/50 backdrop-blur-[3px] p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-folio-pop w-full max-w-[920px] h-[84vh] max-h-[780px] flex flex-col rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-2xl overflow-hidden"
      >
        {/* Top Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/60 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-blue-600/15 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
              <BookOpen size={17} />
            </div>
            <div className="min-w-0">
              <div className="font-bold text-[15px] leading-tight">Folio 사용 가이드</div>
              <div className="text-[11.5px] text-[var(--text-muted)]">
                Mac (⌘) · Windows (Ctrl) 모든 기능을 한눈에 찾아보세요
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onOpenOnboarding && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenOnboarding();
                }}
                className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 hover:from-violet-500 hover:to-blue-500 text-white text-[12px] font-semibold flex items-center gap-1.5 shadow-sm"
              >
                <Play size={12} className="fill-white" />
                애니메이션 시작 가이드
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-[var(--bg-hover)] text-[var(--text-muted)]"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* 2-Column Help Center Body */}
        <div className="flex-1 flex min-h-0 overflow-hidden">
          {/* Left Navigation Sidebar */}
          <aside className="w-56 sm:w-60 border-r border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/40 flex flex-col p-3 gap-2.5 shrink-0">
            <div className="flex items-center gap-1.5 px-2.5 py-2 rounded-xl bg-[var(--bg-primary)] border border-[var(--border-subtle)] focus-within:border-blue-500">
              <Search size={13} className="text-[var(--text-muted)] shrink-0" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="궁금한 기능 검색..."
                className="w-full bg-transparent outline-none text-[12.5px]"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  <X size={12} />
                </button>
              )}
            </div>

            <nav className="flex-1 overflow-y-auto space-y-1">
              {navItems.map((item) => {
                const active = !q && tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setQuery('');
                      setTab(item.id);
                    }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left transition-all ${
                      active
                        ? 'bg-blue-600 text-white shadow-sm'
                        : 'text-[var(--text-primary)]/85 hover:bg-[var(--bg-hover)]'
                    }`}
                  >
                    <span className="shrink-0">{item.icon}</span>
                    <div className="min-w-0">
                      <div className="text-[12.5px] font-semibold leading-tight">{item.label}</div>
                      <div
                        className={`text-[10.5px] truncate mt-0.5 ${
                          active ? 'text-white/80' : 'text-[var(--text-muted)]'
                        }`}
                      >
                        {item.desc}
                      </div>
                    </div>
                  </button>
                );
              })}
            </nav>

            {/* Quick Setup Shortcuts at bottom of nav */}
            <div className="pt-2 border-t border-[var(--border-subtle)] space-y-1.5">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAISettings();
                }}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-xl bg-blue-500/10 hover:bg-blue-500/20 text-blue-600 dark:text-blue-400 text-[12px] font-semibold"
              >
                <Settings size={13} />
                AI API 키 설정 열기
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenCloudSync();
                }}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-[12px] font-semibold"
              >
                <Cloud size={13} />
                클라우드 동기화 설정
              </button>
            </div>
          </aside>

          {/* Right Airy Reading Canvas */}
          <div className="flex-1 overflow-y-auto p-6 space-y-5">
            {q && (
              <div className="text-[12.5px] font-semibold text-[var(--text-muted)]">
                "{query}" 검색 결과 ({visibleCards.length + visibleShortcuts.length}건)
              </div>
            )}

            {/* Quick action banner on AI tab */}
            {!q && tab === 'ai' && (
              <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl bg-gradient-to-r from-blue-500/12 to-indigo-500/10 border border-blue-500/25">
                <div className="space-y-0.5">
                  <div className="font-bold text-[14px] text-blue-600 dark:text-blue-400">
                    무료 Google Gemini 키로 1분 만에 시작하기
                  </div>
                  <div className="text-[12px] text-[var(--text-muted)]">
                    키 하나만 넣으면 AI 요약 · 음성 받아쓰기 · 마인드맵 · PDF 정밀 변환이 모두 켜집니다.
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => storage.openExternal('https://aistudio.google.com/apikey')}
                    className="px-3 py-1.5 rounded-lg bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] text-[12px] font-semibold flex items-center gap-1"
                  >
                    AI Studio 열기 <ExternalLink size={12} />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenAISettings();
                    }}
                    className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[12px] font-semibold"
                  >
                    설정 열기
                  </button>
                </div>
              </div>
            )}

            {/* Scannable Visual Feature Cards */}
            {(q || tab !== 'shortcuts') && visibleCards.length > 0 && (
              <div className="space-y-4">
                {visibleCards.map((card) => (
                  <article
                    key={card.title}
                    className="p-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-primary)] shadow-sm space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-10 h-10 rounded-xl bg-[var(--bg-sidebar)] border border-[var(--border-subtle)] flex items-center justify-center text-[20px] shrink-0">
                          {card.emoji}
                        </span>
                        <div className="min-w-0">
                          <h3 className="font-bold text-[15px] leading-snug">{card.title}</h3>
                          <p className="text-[12.5px] text-[var(--text-muted)] mt-0.5 leading-relaxed">
                            {card.summary}
                          </p>
                        </div>
                      </div>
                      {card.badge && (
                        <span className="px-2.5 py-0.5 rounded-full bg-blue-500/12 text-blue-600 dark:text-blue-400 text-[11px] font-semibold shrink-0">
                          {card.badge}
                        </span>
                      )}
                    </div>

                    {card.steps && card.steps.length > 0 && (
                      <div className="space-y-2 pt-1">
                        {card.steps.map((st, idx) => (
                          <div
                            key={idx}
                            className="flex items-start gap-2.5 px-3 py-2 rounded-xl bg-[var(--bg-sidebar)]/65 text-[12.5px] leading-relaxed"
                          >
                            <span className="w-5 h-5 rounded-full bg-blue-600/15 text-blue-600 dark:text-blue-400 text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                              {idx + 1}
                            </span>
                            <span>{st}</span>
                          </div>
                        ))}
                      </div>
                    )}

                    {card.tip && (
                      <div className="flex items-start gap-2 px-3.5 py-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-[12px] text-amber-800 dark:text-amber-200">
                        <Lightbulb size={14} className="shrink-0 mt-0.5 text-amber-500" />
                        <span>{card.tip}</span>
                      </div>
                    )}
                  </article>
                ))}
              </div>
            )}

            {/* Shortcuts Table (Dual Mac + Windows columns!) */}
            {(tab === 'shortcuts' || (q && visibleShortcuts.length > 0)) && (
              <div className="space-y-3">
                {q && (
                  <h3 className="font-bold text-[14px] flex items-center gap-1.5 pt-2">
                    <Keyboard size={15} className="text-blue-500" />
                    관련 단축키
                  </h3>
                )}
                <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-primary)] overflow-hidden">
                  <table className="w-full text-left border-collapse text-[12.5px]">
                    <thead>
                      <tr className="bg-[var(--bg-sidebar)] border-b border-[var(--border-subtle)] text-[11.5px] text-[var(--text-muted)]">
                        <th className="py-2.5 px-4 font-semibold">기능</th>
                        <th className="py-2.5 px-3 font-semibold w-36 text-center">macOS</th>
                        <th className="py-2.5 px-3 font-semibold w-40 text-center">Windows</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-subtle)]">
                      {visibleShortcuts.map((s) => (
                        <tr key={s.desc} className="hover:bg-[var(--bg-hover)]/50">
                          <td className="py-2.5 px-4 font-medium">{s.desc}</td>
                          <td className="py-2.5 px-3 text-center">
                            <kbd className="px-2 py-0.5 rounded-md bg-[var(--bg-sidebar)] border border-[var(--border-subtle)] font-mono text-[11px]">
                              {s.mac}
                            </kbd>
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            <kbd className="px-2 py-0.5 rounded-md bg-[var(--bg-sidebar)] border border-[var(--border-subtle)] font-mono text-[11px]">
                              {s.win}
                            </kbd>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="text-[11.5px] text-[var(--text-muted)] flex items-center gap-1.5 px-1">
                  <CheckCircle2 size={13} className="text-emerald-500" />
                  <span>
                    현재 사용 중인 운영체제({isWin ? 'Windows' : 'macOS'}) 기준 기본 키는{' '}
                    <strong>{mod}</strong> / <strong>{alt}</strong> 입니다.
                  </span>
                </div>
              </div>
            )}

            {q && visibleCards.length === 0 && visibleShortcuts.length === 0 && (
              <div className="py-16 text-center text-[13px] text-[var(--text-muted)]">
                "{query}"에 해당하는 가이드 항목이 없습니다.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
