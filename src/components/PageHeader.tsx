import ScheduleDateFields from './ScheduleDateFields';
import React, { useState } from 'react';
import {
  Image,
  Smile,
  X,
  Upload,
  Calendar,
  Flag,
  Tag,
  CheckCircle2,
  Circle,
  ListPlus,
  Plus,
  Folder,
  Trash2,
} from 'lucide-react';
import { DatabaseSchema, ItemProps, PageDoc } from '../types';
import {
  COVER_PRESETS,
  DEFAULT_STATUSES,
  EMOJI_PRESETS,
  PRIORITY_STYLES,
  STATUS_COLOR_STYLES,
} from '../constants/presets';
import { resolveAssetUrl } from '../utils/markdown';
import { storage } from '../utils/storage';

interface PageHeaderProps {
  page: PageDoc;
  parentDatabase?: PageDoc | null;
  folders?: string[];
  compact?: boolean;
  onUpdatePage: (patch: Partial<PageDoc>) => void;
  onEnterTitle?: () => void;
  onTrash?: () => void;
}

export const PageHeader: React.FC<PageHeaderProps> = ({
  page,
  parentDatabase,
  folders = [],
  compact = false,
  onUpdatePage,
  onEnterTitle,
  onTrash,
}) => {
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [coverOpen, setCoverOpen] = useState(false);
  const [tagInput, setTagInput] = useState('');
  const [yamlOpen, setYamlOpen] = useState(false);
  const [newYamlKey, setNewYamlKey] = useState('');
  const [newYamlVal, setNewYamlVal] = useState('');

  const coverPreset = COVER_PRESETS.find((c) => c.id === page.cover);
  const isCustomCoverImage = page.cover && !coverPreset;

  const handleUploadCover = async () => {
    const picked = await storage.pickImage();
    if (picked) {
      onUpdatePage({ cover: picked.relativePath });
      setCoverOpen(false);
    }
  };

  const schema: DatabaseSchema | undefined = parentDatabase?.dbSchema;
  const statuses = schema?.statuses || DEFAULT_STATUSES;
  const props: ItemProps | undefined = page.props;

  const updateProps = (patch: Partial<ItemProps>) => {
    const current: ItemProps = props || {
      status: statuses[0]?.label || '할 일',
      priority: '보통',
      dueDate: '',
      tags: [],
      done: false,
    };
    onUpdatePage({ props: { ...current, ...patch } });
  };

  const handleAddTag = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if ((e.key === 'Enter' || e.key === ',') && !e.nativeEvent.isComposing && tagInput.trim()) {
      e.preventDefault();
      const cleaned = tagInput.trim().replace(/^#+/, '').replace(/,+$/, '').trim();
      if (!cleaned) return;
      const next = Array.from(new Set([...(props?.tags || []), cleaned]));
      updateProps({ tags: next });
      setTagInput('');
    }
  };

  return (
    <div className="relative">
      {/* Cover Image / Gradient */}
      {page.cover && (
        <div
          className={`group relative w-full ${compact ? 'h-32' : 'h-48'} overflow-hidden`}
          style={
            coverPreset
              ? { background: coverPreset.css }
              : undefined
          }
        >
          {isCustomCoverImage && (
            <img
              src={resolveAssetUrl(page.cover)}
              alt="Page cover"
              className="w-full h-full object-cover"
            />
          )}
          <div className="absolute right-4 bottom-3 opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCoverOpen((v) => !v)}
              className="px-2.5 py-1 rounded-md text-[12px] font-medium bg-black/55 hover:bg-black/75 text-white backdrop-blur-sm"
            >
              커버 변경
            </button>
            <button
              type="button"
              onClick={() => onUpdatePage({ cover: null })}
              className="px-2.5 py-1 rounded-md text-[12px] font-medium bg-black/55 hover:bg-black/75 text-white backdrop-blur-sm"
            >
              제거
            </button>
          </div>
        </div>
      )}

      {/* Cover Picker Popover */}
      {coverOpen && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setCoverOpen(false)} />
          <div className="absolute right-6 top-14 z-40 w-80 p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] shadow-2xl">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[12.5px] font-semibold">커버 선택</span>
              <button
                type="button"
                onClick={() => setCoverOpen(false)}
                className="p-1 rounded hover:bg-[var(--bg-hover)] text-[var(--text-muted)]"
              >
                <X size={14} />
              </button>
            </div>
            <div className="grid grid-cols-4 gap-2 mb-3">
              {COVER_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    onUpdatePage({ cover: preset.id });
                    setCoverOpen(false);
                  }}
                  style={{ background: preset.css }}
                  className={`h-11 rounded-lg transition-transform hover:scale-105 ${
                    page.cover === preset.id ? 'ring-2 ring-blue-500 ring-offset-2 dark:ring-offset-[#252525]' : ''
                  }`}
                  title={preset.label}
                />
              ))}
            </div>
            <button
              type="button"
              onClick={handleUploadCover}
              className="w-full py-1.5 px-3 rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--bg-hover)] text-[12.5px] flex items-center justify-center gap-1.5"
            >
              <Upload size={13} />
              내 Mac에서 이미지 업로드
            </button>
          </div>
        </>
      )}

      {/* Title & Icon Area */}
      <div
        className={`${
          compact
            ? 'pl-11 pr-6 pt-5'
            : page.fullWidth
            ? 'max-w-[1140px] mx-auto px-12 pt-8'
            : 'max-w-[780px] mx-auto px-12 pt-8'
        } min-w-0 overflow-x-hidden ${
          page.fontStyle === 'serif'
            ? 'folio-font-serif'
            : page.fontStyle === 'mono'
            ? 'folio-font-mono'
            : 'folio-font-sans'
        }`}
      >
        {/* Icon */}
        {page.icon && (
          <div className={`relative inline-block ${page.cover ? '-mt-16 mb-2' : 'mb-2'}`}>
            <button
              type="button"
              onClick={() => setEmojiOpen((v) => !v)}
              className="text-[54px] leading-none p-1.5 rounded-xl hover:bg-[var(--bg-hover)] transition-colors"
              title="아이콘 변경"
            >
              {page.icon}
            </button>
          </div>
        )}

        {/* Hover Controls (Add Icon / Add Cover) */}
        <div className="group/controls flex flex-wrap items-center gap-2 mb-2 min-h-[24px]">
          {!page.icon && (
            <button
              type="button"
              onClick={() => setEmojiOpen((v) => !v)}
              className="flex items-center gap-1 px-2 py-0.5 rounded text-[12px] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] transition-colors"
            >
              <Smile size={13} />
              아이콘 추가
            </button>
          )}
          {!page.cover && (
            <button
              type="button"
              onClick={() => setCoverOpen((v) => !v)}
              className="flex items-center gap-1 px-2 py-0.5 rounded text-[12px] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] transition-colors"
            >
              <Image size={13} />
              커버 추가
            </button>
          )}
          {!compact && (
            <button
              type="button"
              onClick={() => setYamlOpen((v) => !v)}
              className="flex items-center gap-1 px-2 py-0.5 rounded text-[12px] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] transition-colors"
            >
              <ListPlus size={13} />
              YAML 속성
            </button>
          )}
          {!compact && folders.length > 0 && (
            <label className="relative flex max-w-full min-w-0 items-center gap-1 px-2 py-0.5 rounded text-[12px] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] focus-within:ring-2 focus-within:ring-blue-500 cursor-pointer">
              <Folder size={12} className="shrink-0" />
              <span aria-hidden="true" className="min-w-0 [overflow-wrap:anywhere]">/{page.folder || ' (루트)'} ▾</span>
              <select
                value={page.folder || ''}
                onChange={(e) => onUpdatePage({ folder: e.target.value })}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                aria-label="저장 폴더 변경"
                title={`저장 폴더 변경 · /${page.folder || ' (루트)'}`}
              >
                <option value="" className="bg-[var(--bg-elevated)]">
                  / (루트)
                </option>
                {folders.map((f) => (
                  <option key={f} value={f} className="bg-[var(--bg-elevated)]">
                    /{f}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>

        {/* Emoji Picker Popover */}
        {emojiOpen && (
          <>
            <div className="fixed inset-0 z-30" onClick={() => setEmojiOpen(false)} />
            <div className="relative z-40 mb-3 w-72 p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] shadow-2xl">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[12px] font-semibold text-[var(--text-muted)]">아이콘 선택</span>
                {page.icon && (
                  <button
                    type="button"
                    onClick={() => {
                      onUpdatePage({ icon: null });
                      setEmojiOpen(false);
                    }}
                    className="text-[11.5px] text-rose-500 hover:underline"
                  >
                    제거
                  </button>
                )}
              </div>
              <div className="grid grid-cols-8 gap-1">
                {EMOJI_PRESETS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => {
                      onUpdatePage({ icon: emoji });
                      setEmojiOpen(false);
                    }}
                    className="w-8 h-8 flex items-center justify-center rounded-md text-[18px] hover:bg-[var(--bg-hover)] transition-transform hover:scale-110"
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}

        {/* Page Title Input (IME safe!) */}
        <div className="mb-3 flex items-start gap-2">
          <input
            type="text"
            value={page.title}
            onChange={(e) => onUpdatePage({ title: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing && onEnterTitle) {
                e.preventDefault();
                onEnterTitle();
              }
            }}
            placeholder="제목 없음"
            className={`min-w-0 flex-1 bg-transparent outline-none font-bold tracking-tight text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/40 ${
              compact ? 'text-[26px]' : 'text-[34px]'
            } leading-tight`}
          />
          {onTrash && !page.isTrashed && (
            <button type="button" onClick={onTrash}
              className="mt-0.5 flex shrink-0 items-center gap-1.5 rounded-md border border-[var(--border-subtle)] px-2 py-1.5 text-xs text-[var(--text-muted)] hover:bg-rose-500/10 hover:text-rose-500"
              aria-label="열린 노트 휴지통으로 이동" title="휴지통으로 이동">
              <Trash2 size={14} />
              {!compact && <span>휴지통</span>}
            </button>
          )}
        </div>

        {/* Universal Tag Bar for every normal note (always visible under title) */}
        {!parentDatabase && (
          <div className="mb-4 flex flex-wrap items-center gap-1.5 text-[12px]">
            <Tag size={13} className="text-[var(--text-muted)] shrink-0 mr-0.5" />
            {(props?.tags || []).map((tag) => (
              <span
                key={`nt-${tag}`}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-500/10 border border-blue-500/20 text-blue-600 dark:text-blue-300 font-medium"
              >
                #{tag}
                <button
                  type="button"
                  onClick={() =>
                    updateProps({
                      tags: (props?.tags || []).filter((t) => t !== tag),
                    })
                  }
                  className="hover:text-rose-500 transition-colors"
                  title="태그 삭제"
                >
                  <X size={11} />
                </button>
              </span>
            ))}
            <input
              type="text"
              value={tagInput}
              onChange={(e) => setTagInput(e.target.value)}
              onKeyDown={handleAddTag}
              placeholder="+ 태그 추가 (Enter)"
              className="px-2 py-0.5 rounded-full bg-transparent hover:bg-[var(--bg-hover)] focus:bg-[var(--bg-sidebar)] border border-transparent focus:border-blue-500/40 outline-none text-[12px] placeholder:text-[var(--text-muted)]/65 w-36 transition-colors"
            />
          </div>
        )}

        {/* Universal YAML Frontmatter Properties Panel (Obsidian / LLM-wiki compatible) */}
        {!compact && (yamlOpen || (page.yamlMeta && Object.keys(page.yamlMeta).length > 0)) && (
          <div className="mb-4 py-3 px-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/55 space-y-2 text-[12.5px]">
            <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              <span>YAML Properties (Frontmatter)</span>
              {yamlOpen && (
                <button
                  type="button"
                  onClick={() => setYamlOpen(false)}
                  className="hover:text-[var(--text-primary)]"
                >
                  접기
                </button>
              )}
            </div>

            {Object.entries(page.yamlMeta || {}).map(([k, v]) => (
              <div key={k} className="grid grid-cols-[120px_1fr_auto] items-center gap-2">
                <span className="font-mono text-[12px] text-[var(--text-muted)] truncate">{k}</span>
                <input
                  type="text"
                  value={v}
                  onChange={(e) =>
                    onUpdatePage({
                      yamlMeta: { ...(page.yamlMeta || {}), [k]: e.target.value },
                    })
                  }
                  className="px-2 py-0.5 rounded-md bg-[var(--bg-primary)] border border-[var(--border-subtle)] outline-none focus:border-blue-500 text-[12.5px]"
                />
                <button
                  type="button"
                  onClick={() => {
                    const next = { ...(page.yamlMeta || {}) };
                    delete next[k];
                    onUpdatePage({
                      yamlMeta: Object.keys(next).length > 0 ? next : undefined,
                    });
                  }}
                  className="p-1 rounded text-[var(--text-muted)] hover:text-rose-500"
                  title="속성 삭제"
                >
                  <X size={12} />
                </button>
              </div>
            ))}

            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <input
                type="text"
                value={newYamlKey}
                onChange={(e) => setNewYamlKey(e.target.value)}
                placeholder="키 (예: author, category)"
                className="w-32 min-w-0 flex-1 sm:flex-none px-2 py-1 rounded-md bg-[var(--bg-primary)] border border-[var(--border-subtle)] outline-none focus:border-blue-500 font-mono text-[12px]"
              />
              <input
                type="text"
                value={newYamlVal}
                onChange={(e) => setNewYamlVal(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.nativeEvent.isComposing && newYamlKey.trim()) {
                    e.preventDefault();
                    onUpdatePage({
                      yamlMeta: {
                        ...(page.yamlMeta || {}),
                        [newYamlKey.trim()]: newYamlVal.trim(),
                      },
                    });
                    setNewYamlKey('');
                    setNewYamlVal('');
                  }
                }}
                placeholder="값 입력 후 Enter..."
                className="flex-1 min-w-[110px] px-2 py-1 rounded-md bg-[var(--bg-primary)] border border-[var(--border-subtle)] outline-none focus:border-blue-500 text-[12px]"
              />
              <button
                type="button"
                disabled={!newYamlKey.trim()}
                onClick={() => {
                  if (!newYamlKey.trim()) return;
                  onUpdatePage({
                    yamlMeta: {
                      ...(page.yamlMeta || {}),
                      [newYamlKey.trim()]: newYamlVal.trim(),
                    },
                  });
                  setNewYamlKey('');
                  setNewYamlVal('');
                }}
                className="px-2.5 py-1 rounded-md bg-[var(--bg-active)] hover:bg-blue-600 hover:text-white text-[12px] flex items-center gap-1 disabled:opacity-40 shrink-0"
              >
                <Plus size={12} /> 추가
              </button>
            </div>
          </div>
        )}

        {/* Database Item Properties Panel (when page belongs to a database) */}
        {parentDatabase && (
          <div className="mb-5 py-3 px-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/60 space-y-2.5 text-[13px]">
            <div className="grid grid-cols-[100px_1fr] items-center gap-2">
              <span className="text-[var(--text-muted)] flex items-center gap-1.5">
                <Circle size={13} /> 상태
              </span>
              <div className="flex flex-wrap gap-1.5">
                {statuses.map((st) => {
                  const active = (props?.status || statuses[0].label) === st.label;
                  const style = STATUS_COLOR_STYLES[st.color] || STATUS_COLOR_STYLES.gray;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() =>
                        updateProps({
                          status: st.label,
                          done: st.label === '완료',
                        })
                      }
                      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[12px] font-medium transition-all ${
                        active
                          ? `${style.badge} ring-2 ring-blue-500/50`
                          : 'bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${style.dot}`} />
                      {st.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-[100px_1fr] items-center gap-2">
              <span className="text-[var(--text-muted)] flex items-center gap-1.5">
                <Flag size={13} /> 우선순위
              </span>
              <div className="flex items-center gap-1.5">
                {(['높음', '보통', '낮음'] as const).map((pri) => (
                  <button
                    key={pri}
                    type="button"
                    onClick={() => updateProps({ priority: pri })}
                    className={`px-2.5 py-0.5 rounded-md text-[12px] font-medium transition-all ${
                      (props?.priority || '보통') === pri
                        ? `${PRIORITY_STYLES[pri]} ring-2 ring-blue-500/40`
                        : 'bg-[var(--bg-hover)] text-[var(--text-muted)]'
                    }`}
                  >
                    {pri}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-[100px_1fr] items-center gap-2">
              <span className="text-[var(--text-muted)] flex items-center gap-1.5">
                <Calendar size={13} /> 일정
              </span>
              <div className="max-w-80"><ScheduleDateFields dates={props} onChange={updateProps} /></div>
            </div>

            <div className="grid grid-cols-[100px_1fr] items-center gap-2">
              <span className="text-[var(--text-muted)] flex items-center gap-1.5">
                <Tag size={13} /> 태그
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {(props?.tags || []).map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-500/10 text-blue-600 dark:text-blue-300 text-[12px]"
                  >
                    #{tag}
                    <button
                      type="button"
                      onClick={() =>
                        updateProps({
                          tags: (props?.tags || []).filter((t) => t !== tag),
                        })
                      }
                      className="hover:text-rose-500"
                    >
                      <X size={11} />
                    </button>
                  </span>
                ))}
                <input
                  type="text"
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  onKeyDown={handleAddTag}
                  placeholder="+ 태그 입력 후 Enter"
                  className="px-2 py-0.5 text-[12px] bg-transparent outline-none placeholder:text-[var(--text-muted)]/60 w-36"
                />
              </div>
            </div>

            <div className="grid grid-cols-[100px_1fr] items-center gap-2">
              <span className="text-[var(--text-muted)] flex items-center gap-1.5">
                <CheckCircle2 size={13} /> 완료 여부
              </span>
              <label className="inline-flex items-center gap-2 cursor-pointer w-fit">
                <input
                  type="checkbox"
                  checked={Boolean(props?.done)}
                  onChange={(e) =>
                    updateProps({
                      done: e.target.checked,
                      status: e.target.checked ? '완료' : props?.status === '완료' ? '할 일' : props?.status || '할 일',
                    })
                  }
                  className="rounded accent-blue-500 w-4 h-4"
                />
                <span className="text-[12.5px]">{props?.done ? '완료됨' : '진행 중'}</span>
              </label>
            </div>

            {(schema?.customFields || []).map((field) => (
              <div key={field.id} className="grid grid-cols-[100px_1fr] items-center gap-2">
                <span className="text-[var(--text-muted)] truncate">{field.name}</span>
                <input
                  type={field.type === 'number' ? 'number' : field.type === 'url' ? 'url' : 'text'}
                  value={props?.custom?.[field.id] || ''}
                  onChange={(e) =>
                    updateProps({
                      custom: { ...(props?.custom || {}), [field.id]: e.target.value },
                    })
                  }
                  placeholder={`${field.name} 입력...`}
                  className="px-2 py-0.5 rounded-md bg-[var(--bg-primary)] border border-[var(--border-subtle)] text-[12.5px] outline-none focus:border-blue-500 max-w-xs"
                />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
