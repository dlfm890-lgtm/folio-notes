import { BlockType, StatusColor, StatusOption, ThemeMode } from '../types';

export interface ThemePreset {
  id: ThemeMode;
  label: string;
  subtitle: string;
  icon: string;
  group: 'basic' | 'season' | 'weather';
  isDark: boolean;
  swatches: [string, string, string]; // bg, sidebar, accent
}

export const THEME_PRESETS: ThemePreset[] = [
  // 기본 (Essentials)
  { id: 'light', label: 'Paper', subtitle: '순백 라이트', icon: '○', group: 'basic', isDark: false, swatches: ['#ffffff', '#f7f7f5', '#2383e2'] },
  { id: 'dark', label: 'Charcoal', subtitle: '깊은 다크', icon: '●', group: 'basic', isDark: true, swatches: ['#191919', '#202020', '#529cca'] },
  { id: 'system', label: 'Auto', subtitle: '시스템 연동', icon: '◐', group: 'basic', isDark: false, swatches: ['#ffffff', '#202020', '#2383e2'] },
  // 계절 (Seasons)
  { id: 'spring', label: 'Rosé Dawn', subtitle: '봄 · 벚꽃빛', icon: '🌸', group: 'season', isDark: false, swatches: ['#fff9fb', '#fbeff4', '#e05d8d'] },
  { id: 'summer', label: 'Sea Breeze', subtitle: '여름 · 해풍 민트', icon: '🌿', group: 'season', isDark: false, swatches: ['#f5fbfc', '#e6f4f6', '#0d9488'] },
  { id: 'autumn', label: 'Amber Paper', subtitle: '가을 · 웜 양피지', icon: '🍁', group: 'season', isDark: false, swatches: ['#fcf8f2', '#f3e9dc', '#c86428'] },
  { id: 'winter', label: 'Nordic Frost', subtitle: '겨울 · 북극야', icon: '❄️', group: 'season', isDark: true, swatches: ['#121822', '#17202e', '#60a5fa'] },
  // 날씨 (Atmosphere)
  { id: 'sunny', label: 'Solar Latte', subtitle: '맑음 · 오전 햇살', icon: '☀️', group: 'weather', isDark: false, swatches: ['#fffdf6', '#f8f2e1', '#d97706'] },
  { id: 'cloudy', label: 'Silver Mist', subtitle: '흐림 · 안개 그레이', icon: '☁️', group: 'weather', isDark: false, swatches: ['#f3f4f6', '#e8eaee', '#4b5563'] },
  { id: 'rainy', label: 'Monsoon Slate', subtitle: '비 · 청회색 밤', icon: '🌧️', group: 'weather', isDark: true, swatches: ['#151b23', '#1b232e', '#38bdf8'] },
  { id: 'night', label: 'Velvet Mocha', subtitle: '심야 · 별빛 인디고', icon: '🌙', group: 'weather', isDark: true, swatches: ['#11111b', '#181826', '#a78bfa'] },
];

export const CLAUDE_MODELS = [
  { id: 'claude-sonnet-4-20250514', label: 'Claude Sonnet 4 (균형 · 추천)' },
  { id: 'claude-3-7-sonnet-latest', label: 'Claude 3.7 Sonnet' },
  { id: 'claude-3-5-haiku-latest', label: 'Claude 3.5 Haiku (초고속)' },
];

export interface CoverPreset {
  id: string;
  label: string;
  css: string;
}

export const COVER_PRESETS: CoverPreset[] = [
  {
    id: 'gradient-aurora',
    label: '오로라',
    css: 'linear-gradient(120deg, #89f7fe 0%, #66a6ff 55%, #a18cd1 100%)',
  },
  {
    id: 'gradient-sunset',
    label: '선셋',
    css: 'linear-gradient(120deg, #f6d365 0%, #fda085 52%, #f093fb 100%)',
  },
  {
    id: 'gradient-forest',
    label: '포레스트',
    css: 'linear-gradient(120deg, #134e5e 0%, #71b280 100%)',
  },
  {
    id: 'gradient-obsidian',
    label: '옵시디언',
    css: 'linear-gradient(120deg, #232526 0%, #414345 100%)',
  },
  {
    id: 'gradient-rose',
    label: '로즈 미스트',
    css: 'linear-gradient(120deg, #ff9a9e 0%, #fecfef 60%, #e0c3fc 100%)',
  },
  {
    id: 'gradient-ocean',
    label: '딥 오션',
    css: 'linear-gradient(120deg, #1e3c72 0%, #2a5298 60%, #4facfe 100%)',
  },
  {
    id: 'gradient-sand',
    label: '웜 샌드',
    css: 'linear-gradient(120deg, #e6dada 0%, #c9b8a8 100%)',
  },
  {
    id: 'gradient-lavender',
    label: '라벤더',
    css: 'linear-gradient(120deg, #a18cd1 0%, #fbc2eb 100%)',
  },
];

export const EMOJI_PRESETS = [
  '📝', '✨', '📄', '📚', '🗂️', '💡', '🎯', '🚀',
  '📌', '🔥', '🌿', '🌙', '☀️', '🌊', '🎨', '🎧',
  '💻', '⚙️', '🧠', '📅', '✅', '🏃', '✈️', '☕️',
  '🧪', '📊', '🧭', '🔖', '🏠', '🎵', '📷', '🌱',
];

export const CALLOUT_EMOJIS = ['💡', '📌', '⚠️', '✅', '🔥', '💬', '✨', '📝'];

export const DEFAULT_STATUSES: StatusOption[] = [
  { id: 'todo', label: '할 일', color: 'gray' },
  { id: 'in_progress', label: '진행 중', color: 'blue' },
  { id: 'review', label: '검토', color: 'amber' },
  { id: 'done', label: '완료', color: 'emerald' },
];

export const STATUS_COLOR_STYLES: Record<
  StatusColor,
  { badge: string; dot: string; colBg: string }
> = {
  gray: {
    badge: 'bg-neutral-200/80 text-neutral-700 dark:bg-neutral-700/80 dark:text-neutral-200',
    dot: 'bg-neutral-400',
    colBg: 'bg-neutral-100/70 dark:bg-neutral-800/40',
  },
  blue: {
    badge: 'bg-blue-100 text-blue-700 dark:bg-blue-900/50 dark:text-blue-300',
    dot: 'bg-blue-500',
    colBg: 'bg-blue-50/50 dark:bg-blue-950/20',
  },
  amber: {
    badge: 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300',
    dot: 'bg-amber-500',
    colBg: 'bg-amber-50/50 dark:bg-amber-950/20',
  },
  emerald: {
    badge: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300',
    dot: 'bg-emerald-500',
    colBg: 'bg-emerald-50/50 dark:bg-emerald-950/20',
  },
  rose: {
    badge: 'bg-rose-100 text-rose-700 dark:bg-rose-900/50 dark:text-rose-300',
    dot: 'bg-rose-500',
    colBg: 'bg-rose-50/50 dark:bg-rose-950/20',
  },
  purple: {
    badge: 'bg-purple-100 text-purple-700 dark:bg-purple-900/50 dark:text-purple-300',
    dot: 'bg-purple-500',
    colBg: 'bg-purple-50/50 dark:bg-purple-950/20',
  },
};

export const PRIORITY_STYLES: Record<'높음' | '보통' | '낮음', string> = {
  높음: 'bg-rose-100 text-rose-700 dark:bg-rose-900/45 dark:text-rose-300',
  보통: 'bg-amber-100 text-amber-700 dark:bg-amber-900/45 dark:text-amber-300',
  낮음: 'bg-neutral-200/80 text-neutral-600 dark:bg-neutral-700/70 dark:text-neutral-300',
};

export interface SlashCommandItem {
  type: BlockType | 'subpage' | 'dictation' | 'ai' | 'template_kpt' | 'template_book';
  label: string;
  description: string;
  keywords: string[];
  badge: string;
}

export const PAGE_TEMPLATES = [
  {
    id: 'daily',
    label: '데일리 노트',
    icon: '☀️',
    content: `## 오늘의 핵심 목표 (Top 3)

- [ ] 
- [ ] 
- [ ] 

## 메모 & 생각

- 

## 하루 마무리 (잘한 점 / 아쉬운 점)

> 
`,
  },
  {
    id: 'kpt',
    label: 'KPT 회고',
    icon: '🔄',
    content: `## Keep (계속 유지할 점)

- 

## Problem (개선이 필요한 점)

- 

## Try (다음에 시도할 점)

- [ ] 
`,
  },
  {
    id: 'book',
    label: '독서 / 학습 노트',
    icon: '📚',
    content: `> [!NOTE] 📖 책 / 강의 정보: 저자, 읽은 날짜, 한 줄 평

## 핵심 요약

- 

## 인상 깊은 문장

> 

## 내 삶에 적용할 점

- [ ] 
`,
  },
  {
    id: 'weekly',
    label: '주간 플래너',
    icon: '🗓️',
    content: `## 이번 주 집중 목표

- [ ] 

## 요일별 계획

| 요일 | 핵심 일정 | 상태 |
| --- | --- | --- |
| 월 |  |  |
| 화 |  |  |
| 수 |  |  |
| 목 |  |  |
| 금 |  |  |
`,
  },
];

export const GEMINI_MODELS = [
  { id: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen (균형 · 추천)' },
  { id: 'gemini-4-neon', label: 'Gemini 4 Neon (고성능 · 빠름)' },
  { id: 'gemini-4-argon', label: 'Gemini 4 Argon (코딩 · 추론)' },
  { id: 'gemini-4-carbon', label: 'Gemini 4 Carbon (최상위 추론)' },
  { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite (초고속)' },
];

export const SLASH_COMMANDS: SlashCommandItem[] = [
  {
    type: 'paragraph',
    label: '텍스트',
    description: '일반 본문 텍스트로 작성',
    keywords: ['text', 'paragraph', '텍스트', '본문', '문단', 'p'],
    badge: 'Aa',
  },
  {
    type: 'h1',
    label: '제목 1',
    description: '큰 섹션 제목 (#)',
    keywords: ['h1', 'heading1', '제목1', '대제목', '제목'],
    badge: 'H1',
  },
  {
    type: 'h2',
    label: '제목 2',
    description: '중간 섹션 제목 (##)',
    keywords: ['h2', 'heading2', '제목2', '중제목', '제목'],
    badge: 'H2',
  },
  {
    type: 'h3',
    label: '제목 3',
    description: '작은 섹션 제목 (###)',
    keywords: ['h3', 'heading3', '제목3', '소제목', '제목'],
    badge: 'H3',
  },
  {
    type: 'todo',
    label: '할 일 목록',
    description: '체크박스로 완료 여부 추적 (- [ ])',
    keywords: ['todo', 'task', 'check', '할일', '체크', '체크리스트'],
    badge: '☑',
  },
  {
    type: 'bullet',
    label: '글머리 기호 목록',
    description: '간단한 글머리 목록 (-)',
    keywords: ['bullet', 'list', 'ul', '목록', '글머리', '리스트'],
    badge: '•',
  },
  {
    type: 'numbered',
    label: '번호 매기기 목록',
    description: '순서가 있는 번호 목록 (1.)',
    keywords: ['number', 'ordered', 'ol', '번호', '숫자', '순서'],
    badge: '1.',
  },
  {
    type: 'toggle',
    label: '토글 목록',
    description: '펼치고 접을 수 있는 토글 블록',
    keywords: ['toggle', 'details', 'collapse', '토글', '접기', '펼치기'],
    badge: '▶',
  },
  {
    type: 'callout',
    label: '콜아웃',
    description: '중요한 메모를 강조하는 박스',
    keywords: ['callout', 'note', 'info', '콜아웃', '강조', '메모', '박스'],
    badge: '💡',
  },
  {
    type: 'quote',
    label: '인용문',
    description: '문장이나 출처를 인용 (>)',
    keywords: ['quote', 'blockquote', '인용', '인용문'],
    badge: '❝',
  },
  {
    type: 'code',
    label: '코드 블록',
    description: '코드 스니펫 작성 (```)',
    keywords: ['code', 'snippet', '코드', '코드블록', '프로그래밍'],
    badge: '</>',
  },
  {
    type: 'table',
    label: '표 (테이블)',
    description: '행과 열을 편집할 수 있는 마크다운 표',
    keywords: ['table', 'grid', '표', '테이블'],
    badge: '▦',
  },
  {
    type: 'bookmark',
    label: '웹 북마크',
    description: 'URL 링크를 깔끔한 북마크 카드로 저장',
    keywords: ['bookmark', 'link', 'url', '북마크', '링크'],
    badge: '🔖',
  },
  {
    type: 'image',
    label: '이미지',
    description: '로컬 이미지 첨부 (_assets 폴더 저장)',
    keywords: ['image', 'img', 'photo', 'pic', '이미지', '사진', '그림'],
    badge: '🖼',
  },
  {
    type: 'divider',
    label: '구분선',
    description: '블록 사이를 깔끔하게 나누는 선 (---)',
    keywords: ['divider', 'hr', 'line', '구분선', '선'],
    badge: '—',
  },
  {
    type: 'template_kpt',
    label: '템플릿: KPT 회고',
    description: 'Keep / Problem / Try 회고 양식 삽입',
    keywords: ['template', 'kpt', 'retro', '템플릿', '회고'],
    badge: '🔄',
  },
  {
    type: 'template_book',
    label: '템플릿: 독서 노트',
    description: '핵심 요약 · 문장 · 적용점 양식 삽입',
    keywords: ['template', 'book', 'reading', '템플릿', '독서', '책'],
    badge: '📚',
  },
  {
    type: 'subpage',
    label: '하위 페이지 만들기',
    description: '현재 페이지 아래에 새 페이지 추가',
    keywords: ['page', 'subpage', '페이지', '하위페이지', '새페이지'],
    badge: '📄',
  },
  {
    type: 'dictation',
    label: '음성 받아쓰기 (베타)',
    description: '마이크로 말한 내용을 마크다운으로 바로 입력',
    keywords: ['voice', 'mic', 'dictation', 'stt', '음성', '받아쓰기', '마이크', '녹음'],
    badge: '🎙',
  },
  {
    type: 'ai',
    label: 'AI에게 요청 (Gemini / Codex / Claude)',
    description: 'AI 어시스턴트 패널 열기',
    keywords: ['ai', 'gemini', 'codex', '제미나이', '코덱스', '요약', '작성'],
    badge: '✨',
  },
];

export const CODE_LANGUAGES = [
  'plaintext',
  'typescript',
  'javascript',
  'python',
  'bash',
  'json',
  'html',
  'css',
  'sql',
  'markdown',
  'swift',
  'go',
  'rust',
];
