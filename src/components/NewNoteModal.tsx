import React, { useEffect, useState } from 'react';
import { X, Plus, Trash2, Tag, Folder, Sparkles } from 'lucide-react';
import { fmtShortcut } from '../utils/platform';

export interface NoteCategoryPreset {
  id: string;
  name: string;
  icon: string;
  tag: string; // without '#'
  category: string;
  pageType: 'page' | 'database';
  defaultFolder?: string;
  template: string;
  isCustom?: boolean;
}

const CUSTOM_TYPES_STORAGE_KEY = 'folio_custom_note_types_v1';

export const BUILTIN_NOTE_TYPES: NoteCategoryPreset[] = [
  {
    id: 'blank',
    name: '일반 노트',
    icon: '📄',
    tag: '',
    category: '일반',
    pageType: 'page',
    template: '',
  },
  {
    id: 'meeting',
    name: '회의록',
    icon: '🗣️',
    tag: '회의',
    category: '회의록',
    pageType: 'page',
    template: `## 회의 정보\n- 일시: \n- 참석자: \n\n## 주요 안건\n- \n\n## 결정 사항 & Action Items\n- [ ] \n`,
  },
  {
    id: 'work',
    name: '업무 · 프로젝트',
    icon: '💼',
    tag: '업무',
    category: '업무',
    pageType: 'page',
    template: `## 목표\n- \n\n## 진행 체크리스트\n- [ ] \n\n## 참고 / 이슈\n- \n`,
  },
  {
    id: 'study',
    name: '독서 · 학습',
    icon: '📚',
    tag: '독서',
    category: '독서',
    pageType: 'page',
    template: `## 핵심 요약\n- \n\n## 인상 깊은 문장 / 메모\n> \n\n## 적용할 점\n- [ ] \n`,
  },
  {
    id: 'idea',
    name: '아이디어 · 기획',
    icon: '💡',
    tag: '아이디어',
    category: '아이디어',
    pageType: 'page',
    template: `## 핵심 컨셉\n- \n\n## 왜 필요한가?\n- \n\n## 다음 실험 / 실행\n- [ ] \n`,
  },
  {
    id: 'schedule',
    name: '일정 · 체크리스트',
    icon: '✅',
    tag: '일정',
    category: '일정',
    pageType: 'page',
    template: `## 오늘 / 이번 주 할 일\n- [ ] \n- [ ] \n\n## 메모\n- \n`,
  },
  {
    id: 'dev',
    name: '기술 · 코드 메모',
    icon: '💻',
    tag: '개발',
    category: '개발',
    pageType: 'page',
    template: `## 문제 / 주제\n- \n\n## 해결 코드\n\`\`\`typescript\n\n\`\`\`\n\n## 참고 링크\n- \n`,
  },
  {
    id: 'paper',
    name: '논문 리뷰',
    icon: '📑',
    tag: '논문',
    category: '논문',
    pageType: 'page',
    template: `## 서지 정보\n- 저자 / 연도: \n- 출처 / 저널: \n\n## 연구 질문 & 핵심 주장\n- ==핵심 논지==: \n\n## 방법론 & 근거\n- \n\n## 비평 · 내 연구에의 적용\n- [ ] 인용 문구 정리\n`,
  },
  {
    id: 'report',
    name: '레포트 초안',
    icon: '📝',
    tag: '레포트',
    category: '레포트',
    pageType: 'page',
    template: `# 서론 (문제 제기)\n- \n\n# 본론\n## 1. 주요 논의\n- \n\n## 2. 분석 및 근거\n- \n\n# 결론\n- \n\n---\n\n## 참고문헌\n- \n`,
  },
  {
    id: 'cornell',
    name: '코넬 공부 노트',
    icon: '🎓',
    tag: '공부',
    category: '공부',
    pageType: 'page',
    template: `## 핵심 키워드 · 질문 (Cues)\n- \n\n## 상세 필기 (Notes)\n- \n\n## 한 줄 요약 (Summary)\n> ==핵심 요약==: \n`,
  },
  {
    id: 'sermon',
    name: '설교 원고',
    icon: '🙏',
    tag: '설교',
    category: '설교',
    pageType: 'page',
    template: `> [!NOTE] 📖 성경 본문: \n\n## 핵심 메시지 (Big Idea)\n- ==오늘 전할 한 문장==: \n\n# 서론\n- \n\n# 본론\n## 1. 첫 번째 대지\n- \n\n## 2. 두 번째 대지\n- \n\n## 3. 세 번째 대지\n- \n\n# 결론 & 삶의 적용\n- \n\n## 마무리 기도\n> \n`,
  },
  {
    id: 'bible',
    name: '성경 주해 · 묵상',
    icon: '📖',
    tag: '성경',
    category: '성경연구',
    pageType: 'page',
    template: `> [!NOTE] 📖 본문: \n\n## 관찰 (문맥 · 반복어 · 원어 메모)\n- \n\n## 해석 (본문이 말하는 하나님과 복음)\n- ==핵심 통찰==: \n\n## 적용 & 기도\n- [ ] 오늘 실천할 한 가지\n`,
  },
  {
    id: 'database',
    name: '데이터베이스',
    icon: '🗂️',
    tag: 'DB',
    category: '데이터베이스',
    pageType: 'database',
    template: `표 · 칸반 보드 · 캘린더 · 갤러리 뷰로 항목을 관리하세요.`,
  },
];

function loadCustomNoteTypes(): NoteCategoryPreset[] {
  try {
    const raw = localStorage.getItem(CUSTOM_TYPES_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore
  }
  return [];
}

function saveCustomNoteTypes(list: NoteCategoryPreset[]) {
  try {
    localStorage.setItem(CUSTOM_TYPES_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // ignore
  }
}

export interface CreateCategorizedNotePayload {
  title: string;
  icon: string;
  type: 'page' | 'database';
  folder: string;
  category: string;
  tags: string[];
  content: string;
}

interface NewNoteModalProps {
  open: boolean;
  folders: string[];
  initialTag?: string;
  initialFolder?: string;
  onClose: () => void;
  onCreate: (payload: CreateCategorizedNotePayload) => void;
}

export const NewNoteModal: React.FC<NewNoteModalProps> = ({
  open,
  folders,
  initialTag = '',
  initialFolder = '',
  onClose,
  onCreate,
}) => {
  const [customTypes, setCustomTypes] = useState<NoteCategoryPreset[]>(() => loadCustomNoteTypes());
  const [selectedId, setSelectedId] = useState<string>('blank');
  const [title, setTitle] = useState('');
  const [extraTags, setExtraTags] = useState('');
  const [folder, setFolder] = useState('');
  const [addingCustom, setAddingCustom] = useState(false);

  // New custom type builder fields
  const [customIcon, setCustomIcon] = useState('📐');
  const [customName, setCustomName] = useState('');
  const [customTag, setCustomTag] = useState('');
  const [customFolder, setCustomFolder] = useState('');

  useEffect(() => {
    if (!open) return;
    setTitle('');
    setExtraTags(initialTag ? `#${initialTag.replace(/^#/, '')}` : '');
    setFolder(initialFolder || '');
    setAddingCustom(false);
    if (initialTag) {
      const all = [...BUILTIN_NOTE_TYPES, ...customTypes];
      const matched = all.find(
        (t) => t.tag.toLowerCase() === initialTag.replace(/^#/, '').toLowerCase()
      );
      setSelectedId(matched ? matched.id : 'blank');
    } else {
      setSelectedId('blank');
    }
  }, [open, initialTag, initialFolder, customTypes]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const allTypes = [...BUILTIN_NOTE_TYPES, ...customTypes];
  const selected = allTypes.find((t) => t.id === selectedId) || BUILTIN_NOTE_TYPES[0];

  const handleSelectType = (preset: NoteCategoryPreset) => {
    setSelectedId(preset.id);
    if (preset.defaultFolder && !folder) {
      setFolder(preset.defaultFolder);
    }
  };

  const handleAddCustomType = () => {
    const name = customName.trim();
    if (!name) return;
    const cleanTag = customTag.replace(/^#/, '').trim() || name.replace(/\s+/g, '_');
    const newPreset: NoteCategoryPreset = {
      id: `custom_${Date.now().toString(36)}`,
      name,
      icon: customIcon.trim() || '📌',
      tag: cleanTag,
      category: name,
      pageType: 'page',
      defaultFolder: customFolder || undefined,
      template: `## ${name}\n- \n\n## 체크리스트\n- [ ] \n`,
      isCustom: true,
    };
    const next = [...customTypes, newPreset];
    setCustomTypes(next);
    saveCustomNoteTypes(next);
    setSelectedId(newPreset.id);
    if (newPreset.defaultFolder) setFolder(newPreset.defaultFolder);
    setCustomName('');
    setCustomTag('');
    setCustomFolder('');
    setAddingCustom(false);
  };

  const handleDeleteCustomType = (id: string) => {
    const next = customTypes.filter((c) => c.id !== id);
    setCustomTypes(next);
    saveCustomNoteTypes(next);
    if (selectedId === id) setSelectedId('blank');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const tagSet = new Set<string>();
    if (selected.tag) tagSet.add(selected.tag);
    extraTags
      .split(/[\s,]+/)
      .map((s) => s.replace(/^#/, '').trim())
      .filter(Boolean)
      .forEach((t) => tagSet.add(t));

    const tags = Array.from(tagSet);
    const tagHeader = tags.length > 0 ? `${tags.map((t) => `#${t}`).join(' ')}\n\n` : '';
    const finalContent =
      selected.pageType === 'database'
        ? selected.template
        : `${tagHeader}${selected.template}`.trimEnd() + (tagHeader || selected.template ? '\n' : '');

    onCreate({
      title: title.trim() || (selected.id === 'blank' ? '' : `새 ${selected.name}`),
      icon: selected.icon,
      type: selected.pageType,
      folder: folder || selected.defaultFolder || '',
      category: selected.category,
      tags,
      content: finalContent,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[95] flex items-center justify-center bg-black/45 backdrop-blur-[2px] p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[620px] max-h-[86vh] flex flex-col rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] shadow-2xl overflow-hidden animate-folio-fade-up"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--border-subtle)]">
          <div className="flex items-center gap-2 font-semibold text-[15px]">
            <Sparkles size={16} className="text-blue-500" />
            <span>분류별 새 노트 만들기</span>
            <kbd className="text-[11px] px-1.5 py-0.5 rounded bg-[var(--bg-active)] text-[var(--text-muted)] font-mono font-normal">
              {fmtShortcut('⌘⇧N')}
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

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-4 text-[13px]">
          {/* Note Type Grid */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-semibold text-[var(--text-muted)]">
                노트 종류 선택 (기본 태그 · 템플릿 자동 적용)
              </span>
              <button
                type="button"
                onClick={() => setAddingCustom((v) => !v)}
                className="text-[11.5px] px-2 py-1 rounded-md bg-blue-500/10 text-blue-600 dark:text-blue-400 hover:bg-blue-500/20 font-medium flex items-center gap-1"
              >
                <Plus size={12} />
                새 종류 추가
              </button>
            </div>

            {addingCustom && (
              <div className="p-3 rounded-xl border border-blue-500/35 bg-blue-500/5 space-y-2.5">
                <div className="text-[12px] font-semibold text-blue-600 dark:text-blue-400">
                  나만의 노트 종류 만들기
                </div>
                <div className="grid grid-cols-12 gap-2">
                  <input
                    type="text"
                    value={customIcon}
                    onChange={(e) => setCustomIcon(e.target.value)}
                    placeholder="아이콘"
                    className="col-span-2 px-2 py-1.5 rounded-lg bg-[var(--bg-primary)] border border-[var(--border-subtle)] text-center text-[14px]"
                  />
                  <input
                    type="text"
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    placeholder="종류 이름 (예: 설계변경통보서)"
                    className="col-span-5 px-2.5 py-1.5 rounded-lg bg-[var(--bg-primary)] border border-[var(--border-subtle)] text-[12px]"
                  />
                  <input
                    type="text"
                    value={customTag}
                    onChange={(e) => setCustomTag(e.target.value)}
                    placeholder="기본 태그 (예: 설계)"
                    className="col-span-5 px-2.5 py-1.5 rounded-lg bg-[var(--bg-primary)] border border-[var(--border-subtle)] text-[12px]"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={customFolder}
                    onChange={(e) => setCustomFolder(e.target.value)}
                    className="flex-1 px-2.5 py-1.5 rounded-lg bg-[var(--bg-primary)] border border-[var(--border-subtle)] text-[12px]"
                  >
                    <option value="">기본 폴더 없음 (보관함 루트)</option>
                    {folders.map((f) => (
                      <option key={f} value={f}>
                        /{f}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleAddCustomType}
                    className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[12px] font-medium"
                  >
                    종류 저장
                  </button>
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {allTypes.map((preset) => {
                const active = selectedId === preset.id;
                return (
                  <div
                    key={preset.id}
                    onClick={() => handleSelectType(preset)}
                    className={`group relative p-2.5 rounded-xl border cursor-pointer transition-all ${
                      active
                        ? 'border-blue-500 bg-blue-500/10 shadow-sm'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/50 hover:bg-[var(--bg-hover)]'
                    }`}
                  >
                    <div className="text-[20px] leading-none mb-1.5">{preset.icon}</div>
                    <div className="font-semibold text-[12px] truncate">{preset.name}</div>
                    <div className="text-[10.5px] text-[var(--text-muted)] truncate mt-0.5">
                      {preset.tag ? `#${preset.tag}` : '태그 없음'}
                    </div>
                    {preset.isCustom && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteCustomType(preset.id);
                        }}
                        className="absolute top-1.5 right-1.5 opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-rose-500/15 text-rose-500"
                        title="커스텀 종류 삭제"
                      >
                        <Trash2 size={11} />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Title, Extra Tags, Folder */}
          <div className="space-y-2.5 pt-2 border-t border-[var(--border-subtle)]">
            <div>
              <label className="text-[11.5px] font-medium text-[var(--text-muted)] block mb-1">
                노트 제목
              </label>
              <input
                type="text"
                autoFocus
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={`예: ${selected.id === 'blank' ? '새 메모 제목' : `2026-12-16 ${selected.name}`}`}
                className="w-full px-3 py-2 rounded-lg bg-[var(--bg-sidebar)] border border-[var(--border-subtle)] outline-none focus:border-blue-500 text-[13px]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="text-[11.5px] font-medium text-[var(--text-muted)] flex items-center gap-1 mb-1">
                  <Tag size={11} />
                  태그 (쉼표 또는 띄어쓰기 구분)
                </label>
                <input
                  type="text"
                  value={extraTags}
                  onChange={(e) => setExtraTags(e.target.value)}
                  placeholder={selected.tag ? `기본 #${selected.tag} + 추가 태그` : '예: #중요 #프로젝트'}
                  className="w-full px-3 py-1.5 rounded-lg bg-[var(--bg-sidebar)] border border-[var(--border-subtle)] outline-none focus:border-blue-500 text-[12.5px]"
                />
              </div>
              <div>
                <label className="text-[11.5px] font-medium text-[var(--text-muted)] flex items-center gap-1 mb-1">
                  <Folder size={11} />
                  저장 폴더
                </label>
                <select
                  value={folder}
                  onChange={(e) => setFolder(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg bg-[var(--bg-sidebar)] border border-[var(--border-subtle)] outline-none focus:border-blue-500 text-[12.5px]"
                >
                  <option value="">보관함 루트 (/)</option>
                  {folders.map((f) => (
                    <option key={f} value={f}>
                      /{f}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--bg-hover)] text-[12.5px]"
            >
              취소
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[12.5px] font-semibold flex items-center gap-1.5"
            >
              <span>{selected.icon}</span>
              <span>{selected.name} 만들기</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
