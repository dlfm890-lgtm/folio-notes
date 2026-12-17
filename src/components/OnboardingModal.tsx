import React, { useEffect, useState } from 'react';
import {
  X,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  Mic,
  Bot,
  Cloud,
  CheckCircle2,
  Settings,
  Laptop,
  Monitor,
  ExternalLink,
  Columns2,
  Play,
  Pause,
  KeyRound,
  Copy,
  Check,
} from 'lucide-react';
import { fmtShortcut } from '../utils/platform';
import { storage } from '../utils/storage';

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
  const [demoTick, setDemoTick] = useState(0);
  const [paused, setPaused] = useState(false);

  // Calm, leisurely 3.2s looping animation ticker (pauseable!)
  useEffect(() => {
    if (!open || paused) return;
    const timer = setInterval(() => {
      setDemoTick((t) => (t + 1) % 20);
    }, 3200);
    return () => clearInterval(timer);
  }, [open, paused]);

  // Reset phase gently when switching steps
  useEffect(() => {
    setDemoTick(0);
  }, [step]);

  if (!open) return null;

  const isWin = window.folio?.platform === 'win32';
  const mod = isWin ? 'Ctrl' : 'Cmd';

  const splitDemoLeft = demoTick % 3 === 0 ? 50 : demoTick % 3 === 1 ? 35 : 65;
  const viewDemoMode = demoTick % 3; // 0: gallery, 1: list, 2: table
  const geminiPhase = demoTick % 5; // 0..4 slow walkthrough of Gemini API setup
  const agentPhase = demoTick % 3; // 0: detect, 1: click auto-connect, 2: connected

  const steps = [
    {
      short: '홈 & 폴더',
      badge: 'STEP 1 / 8 · 처음 만나기',
      title: '내 컴퓨터에 깔끔하게 정리되는 나만의 노트',
      subtitle: '어려운 회원가입이나 월 구독 없이, 켜자마자 바로 쓸 수 있어요.',
      howTo: [
        { num: '1', text: '왼쪽 위 파란 [+ 새 노트] 버튼을 누르면 분류·태그를 골라 바로 새 노트를 만듭니다.' },
        { num: '2', text: '📁 폴더는 내 PC에 실제로 생기는 서랍, 📄 페이지는 글을 적는 문서예요. 드래그로 자유롭게 옮겨보세요.' },
        { num: '3', text: '홈 대시보드 하단 [내 노트 라이브러리]에서 전체 노트를 갤러리 · 리스트 · 표 3가지로 바꿔 볼 수 있어요.' },
      ],
      visual: (
        <div className="relative w-full h-56 rounded-2xl bg-gradient-to-br from-blue-500/10 via-indigo-500/6 to-emerald-500/10 border border-[var(--border-subtle)] p-4 flex flex-col items-center justify-center gap-3 overflow-hidden">
          <div className="flex items-center gap-1 px-2 py-1 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-subtle)] shadow-sm text-[11px]">
            {['⊞ 갤러리', '☰ 리스트', '▦ 표'].map((label, idx) => (
              <span
                key={label}
                className={`px-2.5 py-0.5 rounded-full transition-all duration-700 ease-out ${
                  viewDemoMode === idx
                    ? 'bg-blue-600 text-white font-semibold shadow-sm'
                    : 'text-[var(--text-muted)]'
                }`}
              >
                {label}
              </span>
            ))}
          </div>

          <div className="w-full max-w-[440px] rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] shadow-lg p-3.5 transition-all duration-700">
            {viewDemoMode === 0 ? (
              <div className="grid grid-cols-3 gap-2.5 animate-folio-fade-up">
                {[
                  { icon: '⛪', title: '주일 설교', tag: '#설교', bg: 'from-blue-500/15 to-indigo-500/10' },
                  { icon: '📚', title: '논문 정리', tag: '#공부', bg: 'from-emerald-500/15 to-teal-500/10' },
                  { icon: '🍷', title: '취미 메모', tag: '#기록', bg: 'from-amber-500/15 to-rose-500/10' },
                ].map((c) => (
                  <div key={c.title} className="rounded-lg border border-[var(--border-subtle)] overflow-hidden">
                    <div className={`h-11 bg-gradient-to-br ${c.bg} flex items-center justify-center text-[19px]`}>
                      {c.icon}
                    </div>
                    <div className="p-1.5 text-[10.5px]">
                      <div className="font-semibold truncate">{c.title}</div>
                      <span className="text-[9.5px] text-blue-600 dark:text-blue-400">{c.tag}</span>
                    </div>
                  </div>
                ))}
              </div>
            ) : viewDemoMode === 1 ? (
              <div className="space-y-1.5 text-[11.5px] animate-folio-fade-up">
                {[
                  { icon: '📁', title: '설교 보관함', sub: '실제 폴더 · 12개' },
                  { icon: '⛪', title: '로마서 8장 강해.md', sub: '방금 전' },
                  { icon: '📚', title: '학위 논문 초안.md', sub: '오늘' },
                ].map((row) => (
                  <div
                    key={row.title}
                    className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-[var(--bg-sidebar)]"
                  >
                    <span className="flex items-center gap-1.5 font-medium">
                      <span>{row.icon}</span>
                      <span>{row.title}</span>
                    </span>
                    <span className="text-[10px] text-[var(--text-muted)]">{row.sub}</span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-[11px] animate-folio-fade-up">
                <div className="grid grid-cols-3 px-2 py-1 text-[10px] font-semibold text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
                  <span>제목</span>
                  <span>폴더</span>
                  <span className="text-right">태그</span>
                </div>
                {[
                  ['⛪ 주일 설교', '설교 보관함', '#설교'],
                  ['📚 논문 초안', '수업 자료', '#논문'],
                  ['🎵 악보 분석', '가곡 연구', '#성악'],
                ].map(([t, f, tg]) => (
                  <div key={t} className="grid grid-cols-3 px-2 py-1.5 border-b last:border-0 border-[var(--border-subtle)]/50">
                    <span className="font-medium truncate">{t}</span>
                    <span className="text-[var(--text-muted)] truncate">{f}</span>
                    <span className="text-right text-blue-600 dark:text-blue-400">{tg}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ),
    },
    {
      short: '글쓰기·태그',
      badge: 'STEP 2 / 8 · 쉬운 글쓰기 & 태그',
      title: '슬래시( / ) 하나만 치면 모든 꾸미기가 뚝딱!',
      subtitle: '어려운 마크다운 문법을 외우지 않아도 됩니다.',
      howTo: [
        { num: '1', text: '빈 줄에서 키보드 [ / ] 를 누르면 제목 · 할 일 · 표 · 이미지 · 수식($x$) 메뉴가 바로 열려요.' },
        { num: '2', text: '글자를 드래그하면 굵게 · 형광펜(==강조==) · 수식 · 링크 버튼이 마우스 위에 나타납니다.' },
        { num: '3', text: '제목 바로 아래 [+ 태그 추가]에 단어를 치고 Enter! 태그가 많아지면 왼쪽 [탐색기 →]에서 여러 태그를 겹쳐 검색하세요.' },
      ],
      visual: (
        <div className="relative w-full h-56 rounded-2xl bg-gradient-to-br from-amber-500/10 via-orange-500/6 to-rose-500/10 border border-[var(--border-subtle)] p-4 flex items-center justify-center overflow-hidden">
          <div className="w-full max-w-[430px] rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] shadow-lg p-4 space-y-3 text-[12px]">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="font-bold text-[14.5px]">주일 설교 준비</span>
              <span className="px-2 py-0.5 rounded-full bg-blue-500/15 text-blue-600 dark:text-blue-300 text-[10.5px] font-medium">
                #설교
              </span>
              <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 text-[10.5px] font-medium">
                #로마서
              </span>
            </div>
            <div className="flex items-center gap-1.5 text-[12px]">
              <span className="px-1.5 py-0.5 rounded bg-blue-600 text-white font-mono font-bold">/</span>
              <span className="text-[var(--text-muted)]">입력하면 원하는 블록을 클릭 한 번으로 삽입</span>
            </div>
            <div className="grid grid-cols-4 gap-2 text-[10.5px]">
              {[
                { icon: '☑️', label: '할 일', active: demoTick % 4 === 0 },
                { icon: '📊', label: '표 넣기', active: demoTick % 4 === 1 },
                { icon: '🖍️', label: '형광펜', active: demoTick % 4 === 2 },
                { icon: '∑', label: '수식 $x$', active: demoTick % 4 === 3 },
              ].map((item) => (
                <div
                  key={item.label}
                  className={`p-2 rounded-lg border text-center transition-all duration-700 ease-out ${
                    item.active
                      ? 'border-blue-500 bg-blue-500/15 scale-105 font-semibold shadow-sm'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-sidebar)]'
                  }`}
                >
                  <div className="text-[15px] mb-0.5">{item.icon}</div>
                  <div>{item.label}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      ),
    },
    {
      short: '분할 보기',
      badge: 'STEP 3 / 8 · 두 문서 나란히 보기',
      title: '왼쪽엔 자료, 오른쪽엔 필기! 드래그로 비율 조절',
      subtitle: '논문 읽으면서 요약하거나 설교 본문 보면서 원고를 쓸 때 최고예요.',
      howTo: [
        {
          num: '1',
          text: '노트 상단의 2분할 아이콘을 클릭하면 화면이 좌우로 부드럽게 나뉩니다.',
          shortcut: 'Mac ⌘⇧\\ · Win Ctrl+Shift+\\',
        },
        { num: '2', text: '가운데 구분선을 마우스로 잡고 좌우로 드래그하면 원하는 비율(25%~75%)로 조절돼요. 더블클릭하면 50:50으로 돌아옵니다.' },
        { num: '3', text: '각 창 제목을 클릭해 검색하거나, 왼쪽 사이드바에서 노트를 끌어다 놓으면 그 창에 바로 열려요.' },
      ],
      visual: (
        <div className="relative w-full h-56 rounded-2xl bg-gradient-to-br from-cyan-500/10 via-blue-500/6 to-indigo-500/10 border border-[var(--border-subtle)] p-4 flex items-center justify-center overflow-hidden">
          <div className="w-full max-w-[450px] h-40 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] shadow-lg flex overflow-hidden">
            <div
              style={{ width: `${splitDemoLeft}%` }}
              className="border-t-2 border-t-blue-500 p-3 transition-all duration-1000 ease-in-out flex flex-col gap-1.5 overflow-hidden"
            >
              <div className="flex items-center justify-between text-[11px] font-semibold">
                <span className="truncate">📕 참고 논문</span>
                <span className="text-blue-500 tabular-nums">{splitDemoLeft}%</span>
              </div>
              <div className="h-2 w-4/5 rounded bg-[var(--bg-active)]" />
              <div className="h-2 w-full rounded bg-[var(--bg-active)]/70" />
              <div className="h-2 w-3/4 rounded bg-[var(--bg-active)]/70" />
              <div className="h-10 w-full rounded-md bg-blue-500/10 border border-blue-500/20 mt-auto" />
            </div>

            <div className="w-2 bg-blue-500/15 border-x border-blue-500/40 flex items-center justify-center relative shrink-0">
              <div className="w-1 h-8 rounded-full bg-blue-500" />
            </div>

            <div className="flex-1 p-3 flex flex-col gap-1.5 overflow-hidden">
              <div className="flex items-center justify-between text-[11px] font-semibold">
                <span className="truncate">📝 내 필기 노트</span>
                <span className="text-[var(--text-muted)] tabular-nums">{100 - splitDemoLeft}%</span>
              </div>
              <div className="h-2 w-3/4 rounded bg-emerald-500/30" />
              <div className="h-2 w-full rounded bg-[var(--bg-active)]/70" />
              <div className="h-2 w-2/3 rounded bg-[var(--bg-active)]/70" />
              <div className="mt-auto text-[10.5px] text-blue-600 dark:text-blue-400 font-medium flex items-center gap-1">
                <Columns2 size={12} />
                <span>구분선 드래그 · 더블클릭 50:50</span>
              </div>
            </div>
          </div>
        </div>
      ),
    },
    {
      short: 'PDF·한글',
      badge: 'STEP 4 / 8 · 외부 문서 가져오기',
      title: '한글(.hwpx) · 워드(.docx) · PDF를 노트로 바로 변환!',
      subtitle: '각주·미주·표·이미지까지 챙기고, PDF는 블록처럼 자유롭게 옮겨요.',
      howTo: [
        { num: '1', text: '왼쪽 [+ 새 노트 ▾ → 문서 가져오기]를 눌러 .hwpx / .docx / .pdf 파일을 선택하면 즉시 노트가 생깁니다.' },
        { num: '2', text: 'PDF 미리보기는 일반 블록처럼 [::] 드래그나 [↑↓] 버튼으로 문단 사이 원하는 곳에 옮기고, [자유 창]으로 띄울 수도 있어요.' },
        { num: '3', text: '스캔 PDF나 글자가 깨진 문서는 노트 상단의 [✨ AI 정밀 변환] 버튼을 눌러 AI로 깔끔하게 복원하세요.' },
      ],
      visual: (
        <div className="relative w-full h-56 rounded-2xl bg-gradient-to-br from-indigo-500/10 via-violet-500/6 to-blue-500/10 border border-[var(--border-subtle)] p-4 flex flex-col items-center justify-center gap-3 overflow-hidden">
          <div className="flex items-center gap-2 text-[11px] font-semibold">
            {['📘 .hwpx 한글', '📝 .docx 워드', '📕 .pdf 논문'].map((f, i) => (
              <span
                key={f}
                className={`px-2.5 py-1 rounded-lg border transition-all duration-700 ease-out ${
                  demoTick % 3 === i
                    ? 'bg-indigo-600 text-white border-indigo-500 scale-105 shadow-md'
                    : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)]'
                }`}
              >
                {f}
              </span>
            ))}
          </div>
          <div className="w-full max-w-[420px] rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] shadow-lg p-3.5 space-y-2.5 text-[11.5px]">
            <div className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-indigo-500/10 border border-indigo-500/20">
              <span className="font-medium truncate">📕 논문_원본.pdf</span>
              <span className="px-2.5 py-0.5 rounded-md bg-gradient-to-r from-indigo-600 to-blue-600 text-white text-[10.5px] font-semibold flex items-center gap-1 shrink-0">
                <Sparkles size={10} /> AI 정밀 변환
              </span>
            </div>
            <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)] px-1">
              <span>✓ 각주 · 미주 · 표 자동 추출</span>
              <span>✓ PDF 블록 위아래 자유 이동</span>
            </div>
          </div>
        </div>
      ),
    },
    {
      short: '마인드맵·음성',
      badge: 'STEP 5 / 8 · AI 마인드맵 & 음성 받아쓰기',
      title: '말하면 실시간으로 적히고, 버튼 하나로 AI 마인드맵!',
      subtitle: '강의·설교·아이디어를 가장 편한 방식으로 정리해 보세요.',
      howTo: [
        { num: '1', text: '상단 [마인드맵] 버튼을 누르면 AI가 노트 전체를 읽어 3~6개 핵심 가지로 깔끔하게 시각화해 줍니다.' },
        {
          num: '2',
          text: '상단 [받아쓰기 베타]를 누르면 실시간 초안이 표시돼요. 음성 첨부와 AI 요약은 선택할 수 있어요.',
          shortcut: 'Mac ⌘⇧D · Win Ctrl+Shift+D',
        },
        { num: '3', text: '발표·설교할 때는 상단 [낭독] 버튼을 눌러 큰 글씨 전용 화면과 예상 낭독 시간을 활용해 보세요.' },
      ],
      visual: (
        <div className="relative w-full h-56 rounded-2xl bg-gradient-to-br from-rose-500/10 via-violet-500/6 to-emerald-500/10 border border-[var(--border-subtle)] p-4 flex items-center justify-center gap-5 overflow-hidden">
          <div className="flex items-center gap-2.5">
            <div className="px-3 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 text-white text-[11.5px] font-bold shadow-md">
              🧠 핵심 주제
            </div>
            <div className="flex flex-col gap-1.5 text-[10.5px]">
              {[
                { label: '서론 · 배경', color: 'border-blue-500 bg-blue-500/10' },
                { label: '본론 · 핵심 3가지', color: 'border-emerald-500 bg-emerald-500/10' },
                { label: '결론 · 적용', color: 'border-amber-500 bg-amber-500/10' },
              ].map((b, i) => (
                <div
                  key={b.label}
                  className={`px-2.5 py-1 rounded-lg border font-medium transition-all duration-700 ease-out ${b.color} ${
                    demoTick % 3 === i ? 'translate-x-1.5 shadow-sm' : ''
                  }`}
                >
                  {b.label}
                </div>
              ))}
            </div>
          </div>

          <div className="h-24 w-px bg-[var(--border-subtle)] hidden sm:block" />

          <div className="hidden sm:flex flex-col items-center gap-2">
            <div className="flex items-center gap-2 px-3 py-2 rounded-full bg-[var(--bg-elevated)] border border-rose-500/30 shadow-md">
              <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
              <Mic size={13} className="text-rose-500" />
              <div className="flex items-center gap-0.5 h-4">
                {[0, 0.25, 0.5, 0.35, 0.65, 0.15].map((d, idx) => (
                  <span
                    key={idx}
                    style={{ animationDelay: `${d}s`, animationDuration: '1.6s' }}
                    className="w-1 h-3.5 rounded-full bg-gradient-to-t from-rose-500 to-violet-500 animate-folio-wave"
                  />
                ))}
              </div>
            </div>
            <span className="text-[10.5px] text-[var(--text-muted)]">실시간 받아쓰기 + 요약</span>
          </div>
        </div>
      ),
    },
    {
      short: '무료 AI 세팅',
      badge: 'STEP 6 / 8 · 초보자용 무료 Gemini API 키 1분 세팅',
      title: '카드 등록 없이! 무료 Google 키 하나만 넣으면 AI가 켜져요',
      subtitle: '이 5단계만 그대로 따라 하시면 1분 만에 끝납니다. (평생 무료 티어 지원)',
      howTo: [
        { num: '1', text: '아래 [① Google AI Studio 열기] 버튼을 눌러 평소 쓰시는 구글 계정으로 로그인합니다.' },
        { num: '2', text: '웹 화면 오른쪽 위의 파란 [Get API key] 또는 [Create API key] 버튼을 클릭합니다. (처음이면 약관 동의 후 생성)' },
        { num: '3', text: '화면에 발급된 "AIza..." 로 시작하는 키 옆의 [복사(Copy)] 아이콘을 눌러 키를 복사합니다.' },
        {
          num: '4',
          text: '아래 [② Folio AI 설정 열기] 버튼을 누른 뒤(평소에는 좌측 하단 ⚙️ 아이콘 클릭), [Gemini API Key] 입력칸에 복사한 키를 붙여넣습니다.',
          shortcut: '설정: Mac ⌘, / Win Ctrl+, · 붙여넣기: Mac ⌘V / Win Ctrl+V',
        },
        { num: '5', text: '입력칸 옆 [연결 테스트]를 눌러 초록색 "연결됨" 표시를 확인한 뒤, 창 오른쪽 아래 [설정 저장]을 누르면 모든 AI 기능이 켜집니다!' },
      ],
      actions: (
        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => storage.openExternal('https://aistudio.google.com/apikey')}
            className="px-3.5 py-2 rounded-xl bg-[var(--bg-sidebar)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] text-[12px] font-semibold flex items-center gap-1.5 shadow-sm transition-colors"
          >
            <ExternalLink size={13} className="text-blue-500" />
            ① Google AI Studio 열기 (무료 키 발급)
          </button>
          <button
            type="button"
            onClick={() => onOpenAISettings()}
            className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-[12px] font-semibold flex items-center gap-1.5 shadow-sm transition-colors"
          >
            <Settings size={13} />
            ② Folio AI 설정 열기
          </button>
        </div>
      ),
      visual: (
        <div className="relative w-full h-56 rounded-2xl bg-gradient-to-br from-blue-500/10 via-indigo-500/8 to-emerald-500/10 border border-[var(--border-subtle)] p-4 flex flex-col items-center justify-center gap-3 overflow-hidden">
          {/* Slow 5-step interactive browser & settings simulation */}
          <div className="w-full max-w-[460px] rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] shadow-lg p-3.5 space-y-2.5">
            <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)] border-b border-[var(--border-subtle)] pb-2">
              <span className="font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                <KeyRound size={13} className="text-blue-500" />
                {geminiPhase <= 2 ? 'Google AI Studio (웹 브라우저)' : 'Folio ⚙️ AI 설정 창'}
              </span>
              <span className="px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-600 dark:text-blue-400 font-semibold">
                {geminiPhase + 1} / 5 단계 시연
              </span>
            </div>

            <div className="h-[72px] flex items-center justify-center transition-all duration-700">
              {geminiPhase === 0 && (
                <div className="flex items-center gap-3 animate-folio-fade-up text-[12px]">
                  <span className="text-[22px]">🌐</span>
                  <div>
                    <div className="font-bold">1. Google AI Studio 접속 & 구글 로그인</div>
                    <div className="text-[11px] text-[var(--text-muted)]">aistudio.google.com/apikey</div>
                  </div>
                </div>
              )}
              {geminiPhase === 1 && (
                <div className="flex flex-col items-center gap-1.5 animate-folio-fade-up">
                  <div className="px-4 py-2 rounded-lg bg-blue-600 text-white text-[12px] font-bold shadow-md">
                    + Create API key 클릭!
                  </div>
                  <span className="text-[11px] text-[var(--text-muted)]">2. 파란 버튼만 누르면 키가 바로 만들어져요</span>
                </div>
              )}
              {geminiPhase === 2 && (
                <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-[var(--bg-sidebar)] border border-blue-500/40 animate-folio-fade-up text-[12px]">
                  <code className="font-mono text-blue-600 dark:text-blue-400">AIzaSyD9xK2...8fQp</code>
                  <span className="px-2 py-0.5 rounded bg-blue-600 text-white text-[10.5px] font-semibold flex items-center gap-1">
                    <Copy size={10} /> 복사
                  </span>
                </div>
              )}
              {geminiPhase === 3 && (
                <div className="w-full space-y-1 animate-folio-fade-up">
                  <div className="text-[11px] font-semibold text-[var(--text-muted)]">4. Gemini API Key 칸에 붙여넣기 (Mac ⌘V · Win Ctrl+V)</div>
                  <div className="px-3 py-1.5 rounded-lg bg-[var(--bg-sidebar)] border-2 border-blue-500 font-mono text-[11.5px]">
                    AIzaSyD9xK2•••••••••••••••••
                  </div>
                </div>
              )}
              {geminiPhase === 4 && (
                <div className="flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-700 dark:text-emerald-300 animate-folio-fade-up">
                  <span className="w-6 h-6 rounded-full bg-emerald-500 text-white flex items-center justify-center">
                    <Check size={14} />
                  </span>
                  <div className="text-[12px]">
                    <div className="font-bold">5. "연결됨" 확인 후 [설정 저장] 클릭! 🎉</div>
                    <div className="text-[10.5px] opacity-80">AI 요약 · 받아쓰기 · 마인드맵 · PDF 정밀 변환 모두 활성화</div>
                  </div>
                </div>
              )}
            </div>

            {/* 5-dot calm step progress */}
            <div className="flex items-center justify-center gap-1.5">
              {[0, 1, 2, 3, 4].map((dot) => (
                <span
                  key={dot}
                  className={`h-1.5 rounded-full transition-all duration-700 ${
                    geminiPhase === dot ? 'w-5 bg-blue-600' : 'w-1.5 bg-[var(--border-subtle)]'
                  }`}
                />
              ))}
            </div>
          </div>
        </div>
      ),
    },
    {
      short: 'Codex·외부AI',
      badge: 'STEP 7 / 8 · Codex · Claude & 외부 에이전트 원클릭 연결',
      title: '이미 쓰는 유료 AI(ChatGPT · Claude · Cursor)도 그대로 연결!',
      subtitle: '선택 사항이에요. 필요하신 분만 버튼 한 번으로 연결하세요.',
      howTo: [
        { num: '1', text: 'OpenAI(Codex)나 Claude API 키가 있거나 PC에 CLI가 설치되어 있다면, 좌측 하단 ⚙️ AI 설정에서 바로 선택해 쓸 수 있어요.' },
        {
          num: '2',
          text: '아래 [외부 AI 에이전트 원클릭 연결 열기] 버튼(평소에는 좌측 하단 🤖 아이콘)을 누르고 [감지된 에이전트 전체 연결]을 클릭하세요.',
          shortcut: 'Mac ⌘⇧A · Win Ctrl+Shift+A',
        },
        { num: '3', text: 'Antigravity · Codex · Claude Desktop · Cursor가 내 기존 설정을 백업한 뒤 Folio 노트·일정 도구와 안전하게 연결됩니다.' },
      ],
      actions: (
        <div className="flex items-center justify-center pt-1">
          <button
            type="button"
            onClick={() => onOpenAgentBridge()}
            className="px-3.5 py-2 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-[12px] font-semibold flex items-center gap-1.5 shadow-sm transition-colors"
          >
            <Bot size={13} />
            외부 AI 에이전트 원클릭 연결 열기
          </button>
        </div>
      ),
      visual: (
        <div className="relative w-full h-56 rounded-2xl bg-gradient-to-br from-violet-500/10 via-purple-500/6 to-blue-500/10 border border-[var(--border-subtle)] p-4 flex flex-col items-center justify-center gap-3 overflow-hidden">
          <div className="w-full max-w-[430px] rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] shadow-lg p-3.5 space-y-2.5 text-[11.5px]">
            <div className="flex items-center justify-between">
              <span className="font-bold flex items-center gap-1.5">
                <Bot size={14} className="text-violet-500" />
                외부 AI 에이전트 원클릭 연결
              </span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-semibold transition-all duration-700 ${
                  agentPhase === 2
                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                    : 'bg-violet-500/15 text-violet-600 dark:text-violet-400'
                }`}
              >
                {agentPhase === 0 ? '앱 자동 감지' : agentPhase === 1 ? '원클릭 연결 중...' : '✓ 모두 연결됨'}
              </span>
            </div>
            <div className="grid grid-cols-4 gap-1.5 text-[10.5px]">
              {['Antigravity', 'Codex', 'Claude', 'Cursor'].map((name) => (
                <div
                  key={name}
                  className={`p-2 rounded-lg border text-center transition-all duration-700 ${
                    agentPhase === 2
                      ? 'border-emerald-500/50 bg-emerald-500/10 font-semibold'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-sidebar)]'
                  }`}
                >
                  <div>{name}</div>
                  <div className="text-[9.5px] text-emerald-600 dark:text-emerald-400 mt-0.5">
                    {agentPhase === 2 ? '✓ 연결됨' : '대기'}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      ),
    },
    {
      short: '동기화·꾸미기',
      badge: 'STEP 8 / 8 · 모든 준비가 끝났어요!',
      title: '맥·윈도우 어디서나 이어 쓰고, 내 취향대로 꾸며요',
      subtitle: '이 시작 가이드는 언제든 좌측 하단 📖 아이콘 → [애니메이션 시작 가이드]에서 다시 볼 수 있어요.',
      howTo: [
        { num: '1', text: '아래 [지금 클라우드 연결하기] 버튼(평소에는 좌측 하단 ☁️ 아이콘)에서 iCloud · Google Drive · OneDrive · 비공개 GitHub를 안전하게 연결할 수 있어요.' },
        { num: '2', text: '상단 돋보기나 왼쪽 아래 [화면]에서 창 크기, 앱 전체 배율, 본문 배율을 조절하세요. Mac은 ⌘ + Shift + U, Windows는 Ctrl + Shift + U로 열 수 있어요.' },
        { num: '3', text: '본문은 ⌘/Ctrl과 +, −, 0으로 확대·축소·초기화할 수 있어요. 앱 전체를 조절할 때는 Mac에서 Option, Windows에서 Alt를 더 누르세요.' },
      ],
      actions: (
        <div className="flex items-center justify-center pt-1">
          <button
            type="button"
            onClick={() => onOpenCloudSync()}
            className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[12px] font-semibold flex items-center gap-1.5 shadow-sm transition-colors"
          >
            <Cloud size={13} />
            지금 클라우드 연결하기
          </button>
        </div>
      ),
      visual: (
        <div className="relative w-full h-56 rounded-2xl bg-gradient-to-br from-emerald-500/10 via-teal-500/6 to-blue-500/10 border border-[var(--border-subtle)] p-4 flex flex-col items-center justify-center gap-3.5 overflow-hidden">
          <div className="flex items-center gap-3">
            <div className="px-3.5 py-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] shadow-sm flex items-center gap-1.5 text-[12px] font-medium">
              <Laptop size={15} className="text-blue-500" />
              <span>Mac</span>
            </div>
            <div className="w-12 h-1 rounded-full animate-folio-flow" />
            <div className="px-4 py-2 rounded-xl bg-emerald-600 text-white shadow-md flex items-center gap-1.5 text-[12px] font-semibold">
              <Cloud size={15} />
              <span>내 클라우드 · Git</span>
            </div>
            <div className="w-12 h-1 rounded-full animate-folio-flow" />
            <div className="px-3.5 py-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] shadow-sm flex items-center gap-1.5 text-[12px] font-medium">
              <Monitor size={15} className="text-indigo-500" />
              <span>Windows</span>
            </div>
          </div>
        </div>
      ),
    },
  ];

  const totalSteps = steps.length;
  const current = steps[step];

  return (
    <div
      className="fixed inset-0 z-[9990] flex items-center justify-center bg-black/50 backdrop-blur-[3px] p-4"
      onClick={() => onClose(dontShowAgain)}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-folio-pop w-full max-w-[700px] rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
      >
        {/* Top Bar + Clickable Step Pills */}
        <div className="px-5 py-3 border-b border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/60 space-y-2.5 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[13px] font-bold">
              <span className="w-6 h-6 rounded-lg bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center">
                <Play size={11} className="fill-white" />
              </span>
              <span>Folio 초보자 시작 가이드</span>
              <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-blue-500/12 text-blue-600 dark:text-blue-400">
                {step + 1} / {totalSteps}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPaused((p) => !p)}
                className="px-2 py-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-primary)] hover:bg-[var(--bg-hover)] text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)] flex items-center gap-1"
              >
                {paused ? <Play size={11} /> : <Pause size={11} />}
                <span>{paused ? '재생' : '일시정지'}</span>
              </button>
              <button
                type="button"
                onClick={() => onClose(dontShowAgain)}
                className="p-1 rounded-md hover:bg-[var(--bg-hover)] text-[var(--text-muted)]"
              >
                <X size={16} />
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
            {steps.map((s, i) => (
              <button
                key={s.short}
                type="button"
                onClick={() => setStep(i)}
                className={`px-2.5 py-1 rounded-full text-[11px] font-medium shrink-0 transition-all duration-300 ${
                  i === step
                    ? 'bg-blue-600 text-white shadow-sm'
                    : i < step
                    ? 'bg-blue-500/12 text-blue-600 dark:text-blue-400 hover:bg-blue-500/20'
                    : 'bg-[var(--bg-active)]/60 text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {i + 1}. {s.short}
              </button>
            ))}
          </div>
        </div>

        {/* Animated Body */}
        <div key={step} className="flex-1 overflow-y-auto px-6 py-5 space-y-4 animate-folio-fade-up">
          {current.visual}

          <div className="space-y-1">
            <div className="text-[11px] font-bold tracking-wider uppercase text-blue-600 dark:text-blue-400">
              {current.badge}
            </div>
            <h2 className="text-[18.5px] font-bold tracking-tight leading-snug">{current.title}</h2>
            <p className="text-[12.5px] text-[var(--text-muted)]">{current.subtitle}</p>
          </div>

          <div className="space-y-2 pt-0.5">
            {current.howTo.map((item: { num: string; text: string; shortcut?: string }) => (
              <div
                key={item.num}
                className="flex items-start gap-2.5 p-2.5 rounded-xl bg-[var(--bg-sidebar)]/70 border border-[var(--border-subtle)] text-[12.5px] leading-relaxed"
              >
                <span className="w-5 h-5 rounded-full bg-blue-600 text-white text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                  {item.num}
                </span>
                <div className="flex-1 space-y-1">
                  <div className="text-[var(--text-primary)]/90">{item.text}</div>
                  {item.shortcut && (
                    <div className="inline-flex items-center px-2 py-0.5 rounded-md bg-[var(--bg-primary)] border border-[var(--border-subtle)] text-[11px] font-mono text-[var(--text-muted)]">
                      단축키 · {item.shortcut}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>

          {'actions' in current && current.actions}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 px-6 py-3.5 border-t border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/50 shrink-0">
          <label className="flex items-center gap-2 text-[12px] text-[var(--text-muted)] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={dontShowAgain}
              onChange={(e) => setDontShowAgain(e.target.checked)}
              className="rounded accent-blue-600"
            />
            <span>다음 실행부터 자동으로 열지 않기</span>
          </label>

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
                className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[12.5px] font-semibold flex items-center gap-1 shadow-sm"
              >
                다음 단계
                <ChevronRight size={14} />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onClose(dontShowAgain)}
                className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[12.5px] font-semibold flex items-center gap-1.5 shadow-sm"
              >
                <CheckCircle2 size={14} />
                Folio 시작하기
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
