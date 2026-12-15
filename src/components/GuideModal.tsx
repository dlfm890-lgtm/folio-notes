import React, { useState } from 'react';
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

export const GuideModal: React.FC<GuideModalProps> = ({
  open,
  onClose,
  onOpenAISettings,
  onOpenCloudSync,
  onOpenOnboarding,
}) => {
  const [tab, setTab] = useState<GuideTab>('overview');
  const [shortcutFilter, setShortcutFilter] = useState('');

  if (!open) return null;

  const isWin = window.folio?.platform === 'win32';
  const mod = isWin ? 'Ctrl' : 'Cmd';
  const alt = isWin ? 'Alt' : 'Option';

  const tabs: Array<{ id: GuideTab; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: '전체 기능', icon: <LayoutGrid size={13} /> },
    { id: 'editor', label: '에디터 · 마인드맵', icon: <FileText size={13} /> },
    { id: 'docs', label: 'PDF · 한글 · 워드', icon: <FileUp size={13} /> },
    { id: 'ai', label: 'AI · 에이전트', icon: <Sparkles size={13} /> },
    { id: 'dictation', label: '음성 받아쓰기', icon: <Mic size={13} /> },
    { id: 'cloud', label: '클라우드 · 백업', icon: <Cloud size={13} /> },
    { id: 'shortcuts', label: '단축키 모음', icon: <Keyboard size={13} /> },
  ];

  const shortcutList = [
    { key: `${mod} + K`, desc: '빠른 전체 검색 (제목 · 본문 · 태그)' },
    { key: `${mod} + N`, desc: '빈 페이지 바로 만들기' },
    { key: `${mod} + Shift + N`, desc: '분류 · 태그 · 폴더별 새 노트 만들기' },
    { key: `${mod} + Shift + T`, desc: '오늘의 데일리 노트 바로 열기' },
    { key: `${alt} + Shift + N`, desc: '어디서나 빠른 메모 캡처 창 열기' },
    { key: `${mod} + \\`, desc: '사이드바 부드럽게 열기/닫기' },
    { key: `${mod} + Shift + \\`, desc: '좌우 2분할 보기(Split View) 켜기/끄기' },
    { key: `${mod} + Shift + F`, desc: '집중 모드 (사이드바 · 상단바 숨기기)' },
    { key: `${mod} + [  /  ${mod} + ]`, desc: '이전 페이지 / 다음 페이지 이동' },
    { key: `${mod} + F`, desc: '현재 문서 내 단어 찾기 & 일괄 바꾸기' },
    { key: `${mod} + J`, desc: 'AI 어시스턴트 패널 열기/닫기' },
    { key: `${mod} + Shift + D`, desc: '실시간 음성 받아쓰기 시작/중지' },
    { key: `${mod} + Shift + A`, desc: '외부 AI 에이전트(MCP) · 캘린더 연동' },
    { key: `${mod} + ,`, desc: 'AI API 키 및 받아쓰기 설정 열기' },
    { key: `${mod} + P`, desc: '현재 노트 PDF 문서로 내보내기' },
    { key: `${mod} + +  /  -  /  0`, desc: '화면 배율 확대 / 축소 / 100% 초기화 (마우스 휠도 가능)' },
    { key: `Tab  /  Shift + Tab`, desc: '아웃라이너 목록 들여쓰기 / 내어쓰기' },
    { key: `${mod} + .`, desc: '현재 아웃라이너 하위 항목 접기/펼치기' },
    { key: `/ (슬래시)`, desc: '블록 명령 메뉴 열기 (제목 · 표 · 수식 · 콜아웃 · 이미지 등)' },
  ];

  const filteredShortcuts = shortcutFilter.trim()
    ? shortcutList.filter(
        (s) =>
          s.desc.toLowerCase().includes(shortcutFilter.trim().toLowerCase()) ||
          s.key.toLowerCase().includes(shortcutFilter.trim().toLowerCase())
      )
    : shortcutList;

  return (
    <div
      className="fixed inset-0 z-[9990] flex items-center justify-center bg-black/45 backdrop-blur-[2px] p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-folio-pop w-full max-w-[820px] h-[82vh] max-h-[760px] flex flex-col rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--border-subtle)] shrink-0">
          <div className="flex items-center gap-2 font-semibold text-[15px] flex-wrap">
            <BookOpen size={17} className="text-blue-500" />
            <span>Folio 완전 사용 가이드</span>
            {onOpenOnboarding && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenOnboarding();
                }}
                className="ml-1 px-2.5 py-1 rounded-lg bg-violet-500/15 hover:bg-violet-500/25 text-violet-600 dark:text-violet-400 text-[11.5px] font-medium flex items-center gap-1"
              >
                <Sparkles size={12} />
                애니메이션 시작 가이드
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
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[12px] font-medium shrink-0 transition-colors ${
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
        <div className="flex-1 overflow-y-auto p-6 space-y-4 text-[13px] leading-relaxed">
          {/* 1. OVERVIEW */}
          {tab === 'overview' && (
            <>
              <div className="p-4 rounded-xl bg-blue-500/10 border border-blue-500/20">
                <div className="font-bold text-[14.5px] text-blue-600 dark:text-blue-400 mb-1">
                  Folio는 내 컴퓨터에 표준 마크다운(.md)으로 저장되는 개인 지식 워크스페이스입니다
                </div>
                <p className="text-[12.5px] text-[var(--text-muted)]">
                  별도 계정이나 구독 없이 모든 노트가 내 폴더에 <code>.md</code> + YAML 메타데이터로 저장되며, AI·음성 받아쓰기·문서 변환·클라우드 동기화까지 한 번에 사용할 수 있습니다.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/40 space-y-1.5">
                  <h3 className="font-bold text-[13.5px]">🏠 홈 대시보드 · 갤러리/리스트/표 뷰</h3>
                  <ul className="list-disc list-inside space-y-1 text-[12.5px] text-[var(--text-primary)]/90">
                    <li>앱 실행 시 홈 대시보드가 기본으로 열립니다.</li>
                    <li><strong>예정·마감 일정</strong>, <strong>미완료 할 일</strong>, <strong>즐겨찾기</strong>를 한눈에 봅니다.</li>
                    <li>하단 <strong>내 노트 라이브러리</strong>에서 전체 노트 또는 특정 폴더를 <strong>갤러리 · 리스트 · 표</strong> 3가지 형태로 전환해 탐색할 수 있습니다.</li>
                  </ul>
                </div>

                <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/40 space-y-1.5">
                  <h3 className="font-bold text-[13.5px]">📁 옵시디언 스타일 `내 노트` 트리</h3>
                  <ul className="list-disc list-inside space-y-1 text-[12.5px] text-[var(--text-primary)]/90">
                    <li><strong>📁 폴더</strong>는 실제 맥/윈도우 탐색기에 생기는 디렉토리, <strong>📄 페이지</strong>는 글과 하위 페이지를 품는 문서입니다.</li>
                    <li>드래그로 폴더 순서 변경·중첩 폴더 이동·최상위 꺼내기가 모두 가능합니다.</li>
                    <li>하위 페이지가 있는 노트의 <code>...</code> 메뉴에서 <strong>📁 실제 폴더로 변환</strong>을 누르면 실제 디스크 폴더로 깔끔하게 변환됩니다.</li>
                  </ul>
                </div>

                <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/40 space-y-1.5">
                  <h3 className="font-bold text-[13.5px]">#️⃣ 2단 태그 탐색기 & 상단 태그 바</h3>
                  <ul className="list-disc list-inside space-y-1 text-[12.5px] text-[var(--text-primary)]/90">
                    <li>모든 일반 노트 제목 바로 아래에서 <code>+ 태그 추가 (Enter)</code>로 태그를 붙일 수 있습니다.</li>
                    <li>사이드바 <code># 태그</code> 또는 <strong>탐색기 →</strong>를 누르면 2단 태그 탐색기가 열립니다.</li>
                    <li><strong>다중 태그 교차 필터</strong>(예: <code>#설교</code> + <code>#로마서</code>)와 결과 내 검색·정렬을 지원합니다.</li>
                  </ul>
                </div>

                <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/40 space-y-1.5">
                  <h3 className="font-bold text-[13.5px]">🪟 드래그 분할 보기(Split View)</h3>
                  <ul className="list-disc list-inside space-y-1 text-[12.5px] text-[var(--text-primary)]/90">
                    <li>상단 분할 아이콘(<code>{mod}+Shift+\</code>)으로 두 노트를 나란히 봅니다.</li>
                    <li>가운데 구분선을 <strong>드래그해 25%~75% 비율 조절</strong>, <strong>더블클릭으로 50:50 초기화</strong>.</li>
                    <li>각 창 제목 클릭 시 <strong>실시간 검색 전환</strong>, 사이드바에서 노트를 <strong>좌/우 창으로 직접 드래그</strong>해 열 수도 있습니다.</li>
                  </ul>
                </div>

                <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/40 space-y-1.5 md:col-span-2">
                  <h3 className="font-bold text-[13.5px]">🎨 화면 배율 · 11종 테마 · 애니메이션 옵션</h3>
                  <ul className="list-disc list-inside space-y-1 text-[12.5px] text-[var(--text-primary)]/90">
                    <li><strong>화면 배율(80%~140%)</strong>: 사이드바 하단 <code>A- 100% A+</code>, 상단 <code>T</code> 슬라이더, <code>{mod} + 마우스 휠</code>, <code>{mod} + / - / 0</code>으로 잘림 없이 조절됩니다.</li>
                    <li><strong>테마</strong>: 좌측 하단 팔레트 아이콘에서 기본(Paper/Charcoal/Auto) · 계절 4종 · 날씨 4종 테마를 고를 수 있습니다.</li>
                    <li><strong>부드러운 애니메이션 ON/OFF</strong>: 상단 <code>T</code> 메뉴에서 모션 애니메이션을 언제든 켜고 끌 수 있습니다.</li>
                  </ul>
                </div>
              </div>
            </>
          )}

          {/* 2. EDITOR & MINDMAP */}
          {tab === 'editor' && (
            <>
              <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/40 space-y-2">
                <h3 className="font-bold text-[14px]">📝 블록 에디터 & 아웃라이너</h3>
                <ul className="list-disc list-inside space-y-1 text-[12.5px]">
                  <li>빈 줄에 <code>/</code>를 입력하면 제목, 글머리/번호 목록, 체크리스트, 토글, 콜아웃, 코드 블록, 표, 구분선, 이미지 블록을 바로 넣을 수 있습니다.</li>
                  <li>목록에서 <code>Tab</code> / <code>Shift+Tab</code>으로 무한 들여쓰기, <code>{mod}+.</code>으로 하위 항목 접기/펼치기, 점(●) 클릭으로 해당 가지로 <strong>줌인(Zoom-in)</strong>할 수 있습니다.</li>
                  <li>블록 왼쪽 <code>::</code> 핸들을 드래그해 순서를 바꾸거나, <code>Shift+클릭</code>으로 여러 블록을 한 번에 선택해 복사·삭제할 수 있습니다.</li>
                  <li><code>[[노트 제목]]</code>을 입력하면 다른 노트와 양방향 연결되며 하단에 <strong>백링크</strong>가 자동 생성됩니다.</li>
                </ul>
              </div>

              <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/40 space-y-2">
                <h3 className="font-bold text-[14px]">🎓 논문 · 공부 · 설교 전용 기능</h3>
                <ul className="list-disc list-inside space-y-1 text-[12.5px]">
                  <li><strong>수식(KaTeX)</strong>: 본문에 <code>$E = mc^2$</code> (인라인) 또는 <code>$$수식$$</code> (블록 수식)을 입력하면 깔끔하게 렌더링됩니다.</li>
                  <li><strong>형광펜 강조</strong>: 텍스트를 드래그해 <code>형광</code> 버튼을 누르거나 <code>==핵심 문장==</code>으로 감싸 강조합니다.</li>
                  <li><strong>글자수 & 설교/발표 예상 낭독 시간</strong>: 노트 하단에서 공백 포함/제외 글자수, 단어수, 분당 약 330자 기준 예상 낭독 시간을 실시간 확인합니다.</li>
                  <li><strong>낭독 모드 (Reader Mode)</strong>: 상단 <code>낭독</code> 버튼으로 큰 글씨·넓은 줄간격의 설교/발표 전용 화면을 띄울 수 있습니다.</li>
                </ul>
              </div>

              <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/40 space-y-2">
                <h3 className="font-bold text-[14px]">🧠 AI-First 마인드맵 & 🗂️ 데이터베이스</h3>
                <ul className="list-disc list-inside space-y-1 text-[12.5px]">
                  <li><strong>AI 마인드맵</strong>: 상단 <code>마인드맵</code> 버튼을 누르면 AI가 노트 전체를 분석해 3~6개 대주제 가지로 자동 시각화합니다. <code>노트에 목차 삽입</code>으로 본문에 바로 반영할 수 있습니다.</li>
                  <li><strong>데이터베이스</strong>: 사이드바 <code>+ 새 노트 ▾ → 새 데이터베이스</code>로 표 · 칸반 보드 · 캘린더 · 갤러리 4종 뷰를 전환하며 일정과 프로젝트를 관리합니다.</li>
                </ul>
              </div>
            </>
          )}

          {/* 3. EXTERNAL DOCUMENTS */}
          {tab === 'docs' && (
            <>
              <div className="p-4 rounded-xl bg-indigo-500/10 border border-indigo-500/20">
                <div className="font-bold text-[14px] text-indigo-600 dark:text-indigo-400 mb-1">
                  한글(.hwpx) · 워드(.docx) · PDF 논문(.pdf)을 마크다운 노트로 바로 가져오기
                </div>
                <p className="text-[12.5px] text-[var(--text-muted)]">
                  사이드바 <code>+ 새 노트 ▾ → 문서 가져오기</code> 또는 홈 대시보드 <code>문서 가져오기</code> 버튼으로 여러 파일을 한 번에 불러올 수 있습니다.
                </p>
              </div>

              <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/40 space-y-2">
                <h3 className="font-bold text-[14px]">1. 빠른 즉시 가져오기 + 원본 자동 보관</h3>
                <ul className="list-disc list-inside space-y-1 text-[12.5px]">
                  <li>불러온 원본 파일은 보관함 <code>_assets/</code> 폴더에 안전하게 복사됩니다.</li>
                  <li><strong>한글(.hwpx) · 워드(.docx)</strong>: 본문·표(마크다운 표)·삽입 이미지뿐 아니라 <strong>각주(Footnotes) · 미주(Endnotes) · 검토 메모(Comments)</strong>까지 본문 참조 번호(<code>[^1]</code>)와 함께 추출합니다.</li>
                </ul>
              </div>

              <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/40 space-y-2">
                <h3 className="font-bold text-[14px]">2. ✨ AI 정밀 변환 (필요할 때만 버튼 클릭)</h3>
                <ul className="list-disc list-inside space-y-1 text-[12.5px]">
                  <li>문서를 불러온 뒤 노트 상단 바의 <strong>✨ AI 정밀 변환</strong> 버튼을 누르면 AI가 원본을 다시 정밀 분석합니다.</li>
                  <li><strong>PDF</strong>: Gemini API 키가 연결된 경우 <strong>PDF 원본을 Gemini Vision으로 직접 읽어</strong> 스캔 문서·복잡한 논문 표·수식까지 높은 정확도로 복원합니다.</li>
                  <li><strong>한글/워드</strong>: 깨진 띄어쓰기, 문장 중간 줄바꿈, 제목 계층과 표 구조를 원문 누락 없이 깔끔히 정돈합니다.</li>
                </ul>
              </div>

              <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/40 space-y-2">
                <h3 className="font-bold text-[14px]">3. 📕 드래그 가능한 PDF 미리보기 블록</h3>
                <ul className="list-disc list-inside space-y-1 text-[12.5px]">
                  <li>PDF를 불러오면 실제 PDF 페이지가 <strong>일반 블록</strong>으로 노트 상단에 삽입됩니다.</li>
                  <li>왼쪽 <code>::</code> 핸들을 드래그하거나 <code>↑</code>/<code>↓</code> 버튼으로 문단 사이 원하는 위치 어디로든 옮길 수 있습니다.</li>
                  <li>블록 하단 손잡이를 드래그해 높이를 조절하거나, <strong>자유 창</strong> 버튼을 눌러 화면 위에서 자유롭게 이동·크기 조절하며 필기할 수 있습니다.</li>
                </ul>
              </div>
            </>
          )}

          {/* 4. AI & AGENTS */}
          {tab === 'ai' && (
            <>
              <div className="flex items-center justify-between p-3.5 rounded-xl bg-blue-500/10 border border-blue-500/20">
                <div>
                  <div className="font-semibold text-blue-600 dark:text-blue-400">
                    Folio는 별도 서버 없이 내 API 키 / 로컬 CLI로 직접 연결됩니다
                  </div>
                  <div className="text-[12px] text-[var(--text-muted)] mt-0.5">
                    Gemini · Codex · Claude 중 하나 이상 연결하면 요약·질문·Ask My Vault·마인드맵·AI 정밀 문서 변환을 모두 쓸 수 있습니다.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenAISettings();
                  }}
                  className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[12px] font-medium flex items-center gap-1.5 shrink-0 ml-3"
                >
                  <Settings size={13} />
                  AI 설정 열기
                </button>
              </div>

              <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/40 space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold text-[14px]">1. Gemini API 연동 (추천 · 무료 티어 지원)</h3>
                  <button
                    type="button"
                    onClick={() => storage.openExternal('https://aistudio.google.com/apikey')}
                    className="text-[12px] text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1"
                  >
                    Google AI Studio 열기 <ExternalLink size={12} />
                  </button>
                </div>
                <ol className="list-decimal list-inside space-y-1 text-[12.5px]">
                  <li>Google AI Studio에서 <strong>Create API key</strong>를 눌러 키를 복사합니다.</li>
                  <li>Folio 상단 <strong>⚙️ 설정 ({mod}+,) → Gemini API Key</strong>에 붙여넣고 <strong>연결 테스트</strong> 후 저장합니다.</li>
                  <li>Gemini 키 하나로 AI 패널 · Ask My Vault · 음성 받아쓰기 · AI 마인드맵 · PDF Vision 정밀 변환을 모두 쓸 수 있습니다.</li>
                </ol>
              </div>

              <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/40 space-y-2">
                <h3 className="font-semibold text-[14px]">2. Codex (OpenAI) · Claude 연동</h3>
                <ul className="list-disc list-inside space-y-1 text-[12.5px]">
                  <li><strong>API 모드</strong>: OpenAI 또는 Anthropic API 키를 입력해 바로 연결합니다.</li>
                  <li><strong>로컬 CLI 모드</strong>: PC에 설치된 <code>codex</code> 또는 <code>claude</code> CLI를 자동 감지해 구독 계정으로 바로 실행합니다.</li>
                </ul>
              </div>

              <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/40 space-y-2">
                <h3 className="font-semibold text-[14px]">3. 외부 AI 에이전트(MCP) · 캘린더(.ics) 원클릭 연동</h3>
                <p className="text-[12.5px] text-[var(--text-primary)]/90">
                  좌측 하단 <strong>🤖 아이콘 ({mod}+Shift+A)</strong>에서 <strong>Antigravity · Codex · Claude Desktop · Cursor · Muse</strong>를 버튼 한 번으로 자동 연결할 수 있습니다. 연결되면 외부 AI가 18종 MCP 도구로 내 Folio 노트를 검색·작성·일정 관리할 수 있습니다.
                </p>
              </div>
            </>
          )}

          {/* 5. DICTATION */}
          {tab === 'dictation' && (
            <>
              <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/40 space-y-2">
                <h3 className="font-bold text-[14px]">🎙️ 실시간 음성 받아쓰기 & AI 요약</h3>
                <ol className="list-decimal list-inside space-y-1.5 text-[12.5px]">
                  <li>상단 <strong>받아쓰기 ({mod}+Shift+D)</strong> 버튼을 눌러 녹음 바를 엽니다.</li>
                  <li>말하는 내용이 실시간으로 현재 커서 위치에 텍스트로 입력됩니다.</li>
                  <li>녹음을 마치면 <strong>원본 음성 파일(.webm/.wav)</strong>이 노트 안에 오디오 플레이어 블록으로 함께 저장됩니다.</li>
                  <li><strong>AI 요약/정리</strong>를 켜두면 녹음 직후 핵심 내용과 할 일을 마크다운으로 자동 정리해 줍니다.</li>
                </ol>
              </div>
              <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/40 space-y-1.5">
                <h3 className="font-bold text-[13.5px]">💡 인식률을 높이는 팁</h3>
                <p className="text-[12.5px] text-[var(--text-muted)]">
                  설정(<code>{mod}+,</code>)에서 음성 엔진을 <strong>Gemini (추천)</strong> 또는 <strong>OpenAI Whisper</strong>로 선택하면 브라우저 기본 인식보다 한국어·신학/학술 용어 정확도가 크게 올라갑니다.
                </p>
              </div>
            </>
          )}

          {/* 6. CLOUD & BACKUP */}
          {tab === 'cloud' && (
            <>
              <div className="flex items-center justify-between p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
                <div>
                  <div className="font-semibold text-emerald-700 dark:text-emerald-300">
                    Google Drive · iCloud · OneDrive · GitHub 양방향 동기화
                  </div>
                  <div className="text-[12px] text-[var(--text-muted)] mt-0.5">
                    맥과 윈도우 PC에서 동일한 보관함 폴더명을 지정하면 모든 노트가 자동 동기화됩니다.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenCloudSync();
                  }}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[12px] font-medium shrink-0 ml-3"
                >
                  클라우드 설정 열기
                </button>
              </div>

              <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/40 space-y-2">
                <h3 className="font-bold text-[14px]">☁️ 맥 · 윈도우 동기화 & 스냅샷 백업</h3>
                <ul className="list-disc list-inside space-y-1 text-[12.5px]">
                  <li><strong>클라우드 드라이브 연결</strong>: Google Drive, iCloud Drive, OneDrive 또는 원하는 사용자 지정 폴더를 보관함으로 연결합니다.</li>
                  <li><strong>빠른 불러오기</strong>: 사이드바 상단 <code>동기화</code> 버튼을 누르면 다른 기기에서 수정한 최신 노트를 즉시 불러옵니다.</li>
                  <li><strong>버전 히스토리 (스냅샷)</strong>: 상단 시계 아이콘(🕒)을 누르면 과거 저장 시점으로 언제든 안전하게 복원할 수 있습니다.</li>
                </ul>
              </div>
            </>
          )}

          {/* 7. SHORTCUTS */}
          {tab === 'shortcuts' && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[var(--bg-sidebar)] border border-[var(--border-subtle)] focus-within:border-blue-500">
                <Search size={14} className="text-[var(--text-muted)]" />
                <input
                  type="text"
                  value={shortcutFilter}
                  onChange={(e) => setShortcutFilter(e.target.value)}
                  placeholder="단축키 또는 기능 검색 (예: 분할, 검색, AI, 받아쓰기)..."
                  className="w-full bg-transparent outline-none text-[12.5px]"
                />
              </div>

              <div className="rounded-xl border border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)] overflow-hidden">
                {filteredShortcuts.map((s) => (
                  <div
                    key={s.key}
                    className="flex items-center justify-between gap-3 px-4 py-2.5 bg-[var(--bg-primary)] hover:bg-[var(--bg-hover)]/50 text-[12.5px]"
                  >
                    <span>{s.desc}</span>
                    <kbd className="px-2 py-0.5 rounded-md bg-[var(--bg-sidebar)] border border-[var(--border-subtle)] font-mono text-[11.5px] font-medium shrink-0">
                      {s.key}
                    </kbd>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
