import GanttView from './GanttView';
import { koreanHoliday } from '../utils/koreanHolidays';
import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Table2,
  Columns3,
  Calendar as CalendarIcon,
  LayoutGrid,
  Plus,
  Search,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  X,
  Trash2,
  ArrowUpDown,
  FileText,
  SlidersHorizontal,
} from 'lucide-react';
import {
  CustomFieldDef,
  CustomFieldType,
  DatabaseViewType,
  ItemProps,
  PageDoc,
  StatusColor,
  StatusOption,
} from '../types';
import {
  COVER_PRESETS,
  DEFAULT_STATUSES,
  PRIORITY_STYLES,
  STATUS_COLOR_STYLES,
} from '../constants/presets';
import { resolveAssetUrl } from '../utils/markdown';
import { PageHeader } from './PageHeader';
import { BlockEditor } from './BlockEditor';

interface DatabaseViewProps {
  database: PageDoc;
  items: PageDoc[];
  onUpdateDatabase: (patch: Partial<PageDoc>) => void;
  onCreateItem: (initialProps?: Partial<ItemProps>) => Promise<PageDoc>;
  onUpdateItem: (itemId: string, patch: Partial<PageDoc>) => void;
  onTrashItem: (item: PageDoc) => void;
  onOpenFullPage: (itemId: string) => void;
}

const WEEKDAYS_KO = ['일', '월', '화', '수', '목', '금', '토'];
const COLOR_CYCLE: StatusColor[] = ['gray', 'blue', 'amber', 'emerald', 'purple', 'rose'];

export const DatabaseView: React.FC<DatabaseViewProps> = ({
  database,
  items,
  onUpdateDatabase,
  onCreateItem,
  onUpdateItem,
  onTrashItem,
  onOpenFullPage,
}) => {
  const schema = database.dbSchema || {
    activeView: 'board' as DatabaseViewType,
    statuses: DEFAULT_STATUSES,
  };
  const statuses: StatusOption[] =
    schema.statuses && schema.statuses.length > 0 ? schema.statuses : DEFAULT_STATUSES;
  const activeView: DatabaseViewType = schema.activeView || 'board';

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<'order' | 'dueDate' | 'priority'>('order');
  const [peekItemId, setPeekItemId] = useState<string | null>(null);
  const [dragCardId, setDragCardId] = useState<string | null>(null);
  const [dragOverCol, setDragOverCol] = useState<string | null>(null);
  const [newColName, setNewColName] = useState('');
  const [addingCol, setAddingCol] = useState(false);
  const [fieldMenuOpen, setFieldMenuOpen] = useState(false);
  const [newFieldName, setNewFieldName] = useState('');
  const [newFieldType, setNewFieldType] = useState<CustomFieldType>('text');
  const [editingTagsItemId, setEditingTagsItemId] = useState<string | null>(null);
  const [inlineTagInput, setInlineTagInput] = useState('');

  const customFields: CustomFieldDef[] = schema.customFields || [];

  // Calendar state
  const today = new Date();
  const [calYear, setCalYear] = useState(today.getFullYear());
  const [calMonth, setCalMonth] = useState(today.getMonth()); // 0-indexed
  const [dragOverDate, setDragOverDate] = useState<string | null>(null);

  const peekItem = useMemo(
    () => items.find((it) => it.id === peekItemId) || null,
    [items, peekItemId]
  );

  const setView = (view: DatabaseViewType) => {
    onUpdateDatabase({
      dbSchema: { ...schema, statuses, activeView: view },
    });
  };

  const getProps = (item: PageDoc): ItemProps => ({
    status: item.props?.status || statuses[0]?.label || '할 일',
    priority: item.props?.priority || '보통',
    startDate: item.props?.startDate,
    custom: item.props?.custom,
    dueDate: item.props?.dueDate || '',
    tags: item.props?.tags || [],
    done: Boolean(item.props?.done),
  });

  const updateItemProps = (item: PageDoc, patch: Partial<ItemProps>) => {
    onUpdateItem(item.id, {
      props: { ...getProps(item), ...patch },
    });
  };

  const statusColorOf = (label: string): StatusColor => {
    return statuses.find((s) => s.label === label)?.color || 'gray';
  };

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = items.filter((it) => {
      const p = getProps(it);
      if (statusFilter !== 'ALL' && p.status !== statusFilter) return false;
      if (!q) return true;
      return (
        (it.title || '').toLowerCase().includes(q) ||
        p.tags.some((t) => t.toLowerCase().includes(q)) ||
        p.status.toLowerCase().includes(q)
      );
    });

    const priRank = { 높음: 0, 보통: 1, 낮음: 2 };
    return [...list].sort((a, b) => {
      if (sortBy === 'dueDate') {
        const da = a.props?.dueDate || '9999-99-99';
        const db = b.props?.dueDate || '9999-99-99';
        return da.localeCompare(db);
      }
      if (sortBy === 'priority') {
        const pa = priRank[a.props?.priority || '보통'];
        const pb = priRank[b.props?.priority || '보통'];
        return pa - pb;
      }
      return (a.order ?? 0) - (b.order ?? 0);
    });
  }, [items, searchQuery, statusFilter, sortBy, statuses]);

  const handleAddStatusColumn = () => {
    const label = newColName.trim();
    if (!label) return;
    if (statuses.some((s) => s.label === label)) {
      setAddingCol(false);
      setNewColName('');
      return;
    }
    const nextColor = COLOR_CYCLE[statuses.length % COLOR_CYCLE.length];
    const nextStatuses: StatusOption[] = [
      ...statuses,
      { id: `st_${Date.now().toString(36)}`, label, color: nextColor },
    ];
    onUpdateDatabase({
      dbSchema: { ...schema, activeView, statuses: nextStatuses },
    });
    setNewColName('');
    setAddingCol(false);
  };

  const handleAddCustomField = () => {
    const name = newFieldName.trim();
    if (!name) return;
    const nextField: CustomFieldDef = {
      id: `cf_${Date.now().toString(36)}`,
      name,
      type: newFieldType,
    };
    onUpdateDatabase({
      dbSchema: {
        ...schema,
        statuses,
        activeView,
        customFields: [...customFields, nextField],
      },
    });
    setNewFieldName('');
  };

  const handleRemoveCustomField = (fieldId: string) => {
    onUpdateDatabase({
      dbSchema: {
        ...schema,
        statuses,
        activeView,
        customFields: customFields.filter((f) => f.id !== fieldId),
      },
    });
  };

  const handleQuickCreate = async (initialProps?: Partial<ItemProps>) => {
    const created = await onCreateItem(initialProps);
    setPeekItemId(created.id);
  };

  // Calendar grid days
  const calendarDays = useMemo(() => {
    const firstOfMonth = new Date(calYear, calMonth, 1);
    const startDayOfWeek = firstOfMonth.getDay();
    const startDate = new Date(calYear, calMonth, 1 - startDayOfWeek);
    const cells: { dateStr: string; day: number; inMonth: boolean; isToday: boolean }[] = [];
    const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

    for (let i = 0; i < 42; i++) {
      const d = new Date(startDate);
      d.setDate(startDate.getDate() + i);
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const dayNum = String(d.getDate()).padStart(2, '0');
      const dateStr = `${y}-${m}-${dayNum}`;
      cells.push({
        dateStr,
        day: d.getDate(),
        inMonth: d.getMonth() === calMonth,
        isToday: dateStr === todayStr,
      });
    }
    return cells;
  }, [calYear, calMonth]);

  return (
    <div className="max-w-[1160px] mx-auto px-10 pb-24">
      {/* Database description */}
      <input
        type="text"
        value={database.content}
        onChange={(e) => onUpdateDatabase({ content: e.target.value })}
        placeholder="데이터베이스 설명을 입력하세요..."
        className="w-full mb-5 bg-transparent outline-none text-[14px] text-[var(--text-muted)] placeholder:text-[var(--text-muted)]/45"
      />

      {/* Toolbar: View Switcher + Filter + Sort + New Item */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 mb-4 border-b border-[var(--border-subtle)]">
        {/* View Tabs */}
        <div className="flex items-center gap-1 p-1 rounded-lg bg-[var(--bg-sidebar)] border border-[var(--border-subtle)]">
          {(
            [
              { id: 'table', label: '표', icon: Table2 },
              { id: 'board', label: '칸반 보드', icon: Columns3 },
              { id: 'calendar', label: '캘린더', icon: CalendarIcon },
              { id: 'gantt', label: '간트 차트', icon: CalendarIcon },
              { id: 'gallery', label: '갤러리', icon: LayoutGrid },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setView(id)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[13px] font-medium transition-all ${
                activeView === id
                  ? 'bg-[var(--bg-primary)] text-[var(--text-primary)] shadow-sm'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Icon size={14} />
              {label}
            </button>
          ))}
        </div>

        {/* Right Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search
              size={13}
              className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="항목 검색..."
              className="pl-7 pr-2.5 py-1.5 w-40 rounded-lg text-[12.5px] bg-[var(--bg-sidebar)] border border-[var(--border-subtle)] outline-none focus:border-blue-500"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg text-[12.5px] bg-[var(--bg-sidebar)] border border-[var(--border-subtle)] outline-none cursor-pointer"
          >
            <option value="ALL">모든 상태</option>
            {statuses.map((st) => (
              <option key={st.id} value={st.label}>
                {st.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() =>
              setSortBy((prev) =>
                prev === 'order' ? 'dueDate' : prev === 'dueDate' ? 'priority' : 'order'
              )
            }
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[12.5px] bg-[var(--bg-sidebar)] border border-[var(--border-subtle)] hover:bg-[var(--bg-hover)]"
            title="정렬 기준 변경"
          >
            <ArrowUpDown size={13} />
            {sortBy === 'order' ? '기본순' : sortBy === 'dueDate' ? '마감일순' : '우선순위순'}
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setFieldMenuOpen((v) => !v)}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[12.5px] bg-[var(--bg-sidebar)] border border-[var(--border-subtle)] hover:bg-[var(--bg-hover)]"
              title="사용자 정의 속성 관리"
            >
              <SlidersHorizontal size={13} />
              속성 ({customFields.length})
            </button>

            {fieldMenuOpen && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setFieldMenuOpen(false)} />
                <div className="absolute right-0 top-10 z-40 w-72 p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] shadow-2xl space-y-3 text-[12.5px]">
                  <div className="font-semibold">사용자 정의 속성</div>
                  {customFields.length > 0 && (
                    <div className="space-y-1 max-h-36 overflow-y-auto">
                      {customFields.map((f) => (
                        <div
                          key={f.id}
                          className="flex items-center justify-between px-2 py-1 rounded bg-[var(--bg-sidebar)]"
                        >
                          <span>
                            {f.name}{' '}
                            <span className="text-[11px] text-[var(--text-muted)]">({f.type})</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemoveCustomField(f.id)}
                            className="text-[var(--text-muted)] hover:text-rose-500"
                          >
                            <X size={13} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="space-y-1.5 pt-2 border-t border-[var(--border-subtle)]">
                    <input
                      type="text"
                      value={newFieldName}
                      onChange={(e) => setNewFieldName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.nativeEvent.isComposing) handleAddCustomField();
                      }}
                      placeholder="새 속성 이름 (예: 평점, 금액, 링크)"
                      className="w-full px-2.5 py-1.5 rounded-md bg-[var(--bg-sidebar)] border border-[var(--border-subtle)] outline-none focus:border-blue-500"
                    />
                    <div className="flex items-center gap-1.5">
                      <select
                        value={newFieldType}
                        onChange={(e) => setNewFieldType(e.target.value as CustomFieldType)}
                        className="flex-1 px-2 py-1.5 rounded-md bg-[var(--bg-sidebar)] border border-[var(--border-subtle)] outline-none"
                      >
                        <option value="text">텍스트</option>
                        <option value="number">숫자</option>
                        <option value="url">URL</option>
                      </select>
                      <button
                        type="button"
                        onClick={handleAddCustomField}
                        className="px-3 py-1.5 rounded-md bg-blue-600 text-white font-medium"
                      >
                        추가
                      </button>
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => handleQuickCreate()}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[13px] font-medium bg-blue-600 hover:bg-blue-700 text-white shadow-sm transition-colors"
          >
            <Plus size={14} />
            새 항목
          </button>
        </div>
      </div>

      {/* ================= 1. TABLE VIEW ================= */}
      {activeView === 'table' && (
        <div className="rounded-xl border border-[var(--border-subtle)] overflow-x-auto bg-[var(--bg-primary)]">
          <table className="w-full text-left border-collapse text-[13.5px]">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/70 text-[12px] text-[var(--text-muted)]">
                <th className="py-2.5 px-3 w-10 text-center">완료</th>
                <th className="py-2.5 px-3 min-w-[240px]">이름</th>
                <th className="py-2.5 px-3 w-36">상태</th>
                <th className="py-2.5 px-3 w-28">우선순위</th>
                <th className="py-2.5 px-3 w-40">마감일</th>
                <th className="py-2.5 px-3 min-w-[160px]">태그</th>
                {customFields.map((f) => (
                  <th key={f.id} className="py-2.5 px-3 min-w-[130px]">
                    {f.name}
                  </th>
                ))}
                <th className="py-2.5 px-3 w-12"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {filteredItems.map((item) => {
                const p = getProps(item);
                const stColor = STATUS_COLOR_STYLES[statusColorOf(p.status)];
                return (
                  <tr
                    key={item.id}
                    className="group hover:bg-[var(--bg-hover)]/70 transition-colors"
                  >
                    <td className="py-2 px-3 text-center">
                      <input
                        type="checkbox"
                        checked={p.done}
                        onChange={(e) =>
                          updateItemProps(item, {
                            done: e.target.checked,
                            status: e.target.checked
                              ? '완료'
                              : p.status === '완료'
                              ? statuses[0].label
                              : p.status,
                          })
                        }
                        className="w-4 h-4 rounded accent-blue-500 cursor-pointer"
                      />
                    </td>

                    <td className="py-2 px-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 flex-1 min-w-0">
                          <span className="text-[15px] shrink-0">{item.icon || '📄'}</span>
                          <input
                            type="text"
                            value={item.title}
                            onChange={(e) => onUpdateItem(item.id, { title: e.target.value })}
                            placeholder="제목 없음"
                            className={`w-full bg-transparent outline-none font-medium ${
                              p.done ? 'line-through text-[var(--text-muted)]' : ''
                            }`}
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => setPeekItemId(item.id)}
                          className="opacity-0 group-hover:opacity-100 px-2 py-0.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-primary)] text-[11.5px] text-[var(--text-muted)] hover:text-[var(--text-primary)] shrink-0 transition-opacity"
                        >
                          열기
                        </button>
                      </div>
                    </td>

                    <td className="py-2 px-3">
                      <select
                        value={p.status}
                        onChange={(e) =>
                          updateItemProps(item, {
                            status: e.target.value,
                            done: e.target.value === '완료',
                          })
                        }
                        className={`px-2.5 py-0.5 rounded-full text-[12px] font-medium outline-none cursor-pointer ${stColor.badge}`}
                      >
                        {statuses.map((st) => (
                          <option
                            key={st.id}
                            value={st.label}
                            className="bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                          >
                            {st.label}
                          </option>
                        ))}
                      </select>
                    </td>

                    <td className="py-2 px-3">
                      <select
                        value={p.priority}
                        onChange={(e) =>
                          updateItemProps(item, {
                            priority: e.target.value as ItemProps['priority'],
                          })
                        }
                        className={`px-2 py-0.5 rounded-md text-[12px] font-medium outline-none cursor-pointer ${PRIORITY_STYLES[p.priority]}`}
                      >
                        <option value="높음" className="bg-[var(--bg-elevated)] text-[var(--text-primary)]">
                          높음
                        </option>
                        <option value="보통" className="bg-[var(--bg-elevated)] text-[var(--text-primary)]">
                          보통
                        </option>
                        <option value="낮음" className="bg-[var(--bg-elevated)] text-[var(--text-primary)]">
                          낮음
                        </option>
                      </select>
                    </td>

                    <td className="py-2 px-3">
                      <input
                        type="date"
                        value={p.dueDate}
                        onChange={(e) => updateItemProps(item, { dueDate: e.target.value })}
                        className="bg-transparent text-[12.5px] text-[var(--text-muted)] outline-none hover:text-[var(--text-primary)] cursor-pointer"
                      />
                    </td>

                    <td
                      className="py-2 px-3 cursor-pointer"
                      onClick={() => {
                        setEditingTagsItemId(item.id);
                        setInlineTagInput('');
                      }}
                    >
                      <div className="flex flex-wrap items-center gap-1">
                        {p.tags.map((tag) => (
                          <span
                            key={tag}
                            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[11.5px] bg-blue-500/10 text-blue-600 dark:text-blue-300"
                          >
                            #{tag}
                            {editingTagsItemId === item.id && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  updateItemProps(item, {
                                    tags: p.tags.filter((t) => t !== tag),
                                  });
                                }}
                                className="hover:text-rose-500"
                              >
                                <X size={10} />
                              </button>
                            )}
                          </span>
                        ))}
                        {editingTagsItemId === item.id ? (
                          <input
                            type="text"
                            autoFocus
                            value={inlineTagInput}
                            onClick={(e) => e.stopPropagation()}
                            onChange={(e) => setInlineTagInput(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                                e.preventDefault();
                                const val = inlineTagInput.trim();
                                if (val) {
                                  updateItemProps(item, {
                                    tags: Array.from(new Set([...p.tags, val])),
                                  });
                                  setInlineTagInput('');
                                } else {
                                  setEditingTagsItemId(null);
                                }
                              } else if (e.key === 'Escape') {
                                setEditingTagsItemId(null);
                              }
                            }}
                            onBlur={() => setEditingTagsItemId(null)}
                            placeholder="+ 태그"
                            className="w-20 px-1 text-[11.5px] bg-transparent outline-none border-b border-blue-500"
                          />
                        ) : (
                          p.tags.length === 0 && (
                            <span className="text-[11.5px] text-[var(--text-muted)]/50 opacity-0 group-hover:opacity-100">
                              + 태그
                            </span>
                          )
                        )}
                      </div>
                    </td>

                    {customFields.map((f) => (
                      <td key={f.id} className="py-2 px-3">
                        <input
                          type={f.type === 'number' ? 'number' : f.type === 'url' ? 'url' : 'text'}
                          value={p.custom?.[f.id] || ''}
                          onChange={(e) =>
                            updateItemProps(item, {
                              custom: { ...(p.custom || {}), [f.id]: e.target.value },
                            })
                          }
                          placeholder="-"
                          className="w-full bg-transparent outline-none text-[12.5px] focus:text-[var(--text-primary)]"
                        />
                      </td>
                    ))}

                    <td className="py-2 px-2 text-right">
                      <button
                        type="button"
                        onClick={() => onTrashItem(item)}
                        className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-rose-500/15 text-[var(--text-muted)] hover:text-rose-500 transition-opacity"
                        title="휴지통으로 이동"
                      >
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          <button
            type="button"
            onClick={() => handleQuickCreate()}
            className="w-full py-2.5 px-4 text-left text-[13px] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] flex items-center gap-1.5 border-t border-[var(--border-subtle)]"
          >
            <Plus size={14} />새 페이지 항목 추가
          </button>
        </div>
      )}

      {/* ================= 2. KANBAN BOARD VIEW ================= */}
      {activeView === 'board' && (
        <div className="flex items-start gap-4 overflow-x-auto pb-6">
          {statuses.map((st) => {
            const colItems = filteredItems.filter((it) => getProps(it).status === st.label);
            const style = STATUS_COLOR_STYLES[st.color] || STATUS_COLOR_STYLES.gray;
            const isOver = dragOverCol === st.label;

            return (
              <div
                key={st.id}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverCol(st.label);
                }}
                onDragLeave={() => {
                  if (dragOverCol === st.label) setDragOverCol(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const cardId = dragCardId || e.dataTransfer.getData('text/plain');
                  const target = items.find((it) => it.id === cardId);
                  if (target) {
                    updateItemProps(target, {
                      status: st.label,
                      done: st.label === '완료',
                    });
                  }
                  setDragCardId(null);
                  setDragOverCol(null);
                }}
                className={`w-[272px] shrink-0 rounded-xl p-2.5 border transition-colors ${
                  style.colBg
                } ${
                  isOver
                    ? 'border-blue-500 ring-2 ring-blue-500/25'
                    : 'border-[var(--border-subtle)]'
                }`}
              >
                {/* Column Header */}
                <div className="flex items-center justify-between px-1 pb-2.5">
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[12px] font-semibold ${style.badge}`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${style.dot}`} />
                      {st.label}
                    </span>
                    <span className="text-[12px] text-[var(--text-muted)] font-medium">
                      {colItems.length}
                    </span>
                  </div>
                  <div className="flex items-center gap-0.5">
                    {statuses.length > 1 && colItems.length === 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          const next = statuses.filter((s) => s.id !== st.id);
                          onUpdateDatabase({
                            dbSchema: { ...schema, activeView, statuses: next },
                          });
                        }}
                        className="p-1 rounded hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-rose-500"
                        title="빈 상태 그룹 삭제"
                      >
                        <X size={13} />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        handleQuickCreate({
                          status: st.label,
                          done: st.label === '완료',
                        })
                      }
                      className="p-1 rounded hover:bg-[var(--bg-hover)] text-[var(--text-muted)]"
                      title={`${st.label}에 새 카드 추가`}
                    >
                      <Plus size={14} />
                    </button>
                  </div>
                </div>

                {/* Cards */}
                <div className="space-y-2 min-h-[40px]">
                  {colItems.map((item) => {
                    const p = getProps(item);
                    return (
                      <div
                        key={item.id}
                        draggable
                        onDragStart={(e) => {
                          setDragCardId(item.id);
                          e.dataTransfer.setData('text/plain', item.id);
                          e.dataTransfer.effectAllowed = 'move';
                        }}
                        onDragEnd={() => {
                          setDragCardId(null);
                          setDragOverCol(null);
                        }}
                        onClick={() => setPeekItemId(item.id)}
                        className="group p-3 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] shadow-sm hover:shadow-md hover:border-blue-500/40 cursor-pointer transition-all"
                      >
                        <div className="flex items-start justify-between gap-2 mb-2">
                          <div className="flex items-start gap-1.5 min-w-0">
                            <span className="text-[15px] leading-snug shrink-0">
                              {item.icon || <FileText size={14} className="mt-1 text-[var(--text-muted)]" />}
                            </span>
                            <span
                              className={`text-[13.5px] font-medium leading-snug break-words ${
                                p.done ? 'line-through text-[var(--text-muted)]' : ''
                              }`}
                            >
                              {item.title || '제목 없음'}
                            </span>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[11px] font-medium ${PRIORITY_STYLES[p.priority]}`}
                          >
                            {p.priority}
                          </span>
                          {p.dueDate && (
                            <span className="px-1.5 py-0.5 rounded text-[11px] bg-[var(--bg-sidebar)] text-[var(--text-muted)]">
                              📅 {p.dueDate.slice(5)}
                            </span>
                          )}
                          {p.tags.map((tag) => (
                            <span
                              key={tag}
                              className="px-1.5 py-0.5 rounded text-[11px] bg-blue-500/10 text-blue-600 dark:text-blue-300"
                            >
                              #{tag}
                            </span>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Add Card Footer */}
                <button
                  type="button"
                  onClick={() =>
                    handleQuickCreate({
                      status: st.label,
                      done: st.label === '완료',
                    })
                  }
                  className="mt-2 w-full py-1.5 px-2 rounded-lg text-left text-[12.5px] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] flex items-center gap-1.5"
                >
                  <Plus size={13} />새 카드
                </button>
              </div>
            );
          })}

          {/* Add New Status Column */}
          <div className="w-56 shrink-0">
            {addingCol ? (
              <div className="p-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-sidebar)] space-y-2">
                <input
                  type="text"
                  autoFocus
                  value={newColName}
                  onChange={(e) => setNewColName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.nativeEvent.isComposing) handleAddStatusColumn();
                    if (e.key === 'Escape') setAddingCol(false);
                  }}
                  placeholder="새 상태 이름..."
                  className="w-full px-2.5 py-1.5 rounded-md text-[13px] bg-[var(--bg-primary)] border border-[var(--border-subtle)] outline-none focus:border-blue-500"
                />
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleAddStatusColumn}
                    className="px-2.5 py-1 rounded-md text-[12px] font-medium bg-blue-600 text-white"
                  >
                    추가
                  </button>
                  <button
                    type="button"
                    onClick={() => setAddingCol(false)}
                    className="px-2.5 py-1 rounded-md text-[12px] text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
                  >
                    취소
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setAddingCol(true)}
                className="w-full py-2.5 px-3 rounded-xl border border-dashed border-[var(--border-subtle)] text-[13px] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] flex items-center gap-1.5"
              >
                <Plus size={14} />
                상태 그룹 추가
              </button>
            )}
          </div>
        </div>
      )}

      {/* ================= 3. CALENDAR VIEW ================= */}
      {activeView === 'calendar' && (
        <div className="rounded-xl border border-[var(--border-subtle)] overflow-hidden bg-[var(--bg-primary)]">
          {/* Month Header */}
          <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/60">
            <div className="text-[16px] font-semibold">
              {calYear}년 {calMonth + 1}월
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setCalYear(today.getFullYear());
                  setCalMonth(today.getMonth());
                }}
                className="px-2.5 py-1 rounded-md text-[12.5px] border border-[var(--border-subtle)] hover:bg-[var(--bg-hover)]"
              >
                오늘
              </button>
              <button
                type="button"
                onClick={() => {
                  if (calMonth === 0) {
                    setCalYear((y) => y - 1);
                    setCalMonth(11);
                  } else {
                    setCalMonth((m) => m - 1);
                  }
                }}
                className="p-1.5 rounded-md hover:bg-[var(--bg-hover)]"
              >
                <ChevronLeft size={15} />
              </button>
              <button
                type="button"
                onClick={() => {
                  if (calMonth === 11) {
                    setCalYear((y) => y + 1);
                    setCalMonth(0);
                  } else {
                    setCalMonth((m) => m + 1);
                  }
                }}
                className="p-1.5 rounded-md hover:bg-[var(--bg-hover)]"
              >
                <ChevronRight size={15} />
              </button>
            </div>
          </div>

          {/* Weekday Headers */}
          <div className="grid grid-cols-7 border-b border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/30">
            {WEEKDAYS_KO.map((day, i) => (
              <div
                key={day}
                className={`py-2 text-center text-[12px] font-medium ${
                  i === 0
                    ? 'text-rose-500'
                    : i === 6
                    ? 'text-blue-500'
                    : 'text-[var(--text-muted)]'
                }`}
              >
                {day}
              </div>
            ))}
          </div>

          {/* Calendar Cells */}
          <div className="grid grid-cols-7 divide-x divide-y divide-[var(--border-subtle)]">
            {calendarDays.map((cell) => {
              const dayItems = filteredItems.filter(
                (it) => it.props?.dueDate === cell.dateStr
              );
              const holiday = koreanHoliday(cell.dateStr);
              const isOver = dragOverDate === cell.dateStr;

              return (
                <div
                  key={cell.dateStr}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOverDate(cell.dateStr);
                  }}
                  onDragLeave={() => {
                    if (dragOverDate === cell.dateStr) setDragOverDate(null);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    const cardId = dragCardId || e.dataTransfer.getData('text/plain');
                    const target = items.find((it) => it.id === cardId);
                    if (target) {
                      updateItemProps(target, { dueDate: cell.dateStr });
                    }
                    setDragCardId(null);
                    setDragOverDate(null);
                  }}
                  className={`group min-h-[112px] p-1.5 transition-colors ${
                    !cell.inMonth ? 'bg-[var(--bg-sidebar)]/35 opacity-55' : ''
                  } ${isOver ? 'bg-blue-500/10 ring-2 ring-inset ring-blue-500/50' : ''}`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span
                      className={`text-[12px] w-6 h-6 flex items-center justify-center rounded-full font-medium ${
                        cell.isToday
                          ? 'bg-rose-500 text-white'
                          : 'text-[var(--text-muted)]'
                      }`}
                    >
                      {cell.day}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleQuickCreate({ dueDate: cell.dateStr })}
                      className="opacity-0 group-hover:opacity-100 p-0.5 rounded hover:bg-[var(--bg-active)] text-[var(--text-muted)]"
                      title={`${cell.dateStr}에 항목 추가`}
                    >
                      <Plus size={13} />
                    </button>
                  </div>
                  {holiday && <p className="mb-1 break-words text-[11px] font-medium text-rose-600 dark:text-rose-400">{holiday}</p>}

                  <div className="space-y-1">
                    {dayItems.map((item) => {
                      const p = getProps(item);
                      const stStyle = STATUS_COLOR_STYLES[statusColorOf(p.status)];
                      return (
                        <div
                          key={item.id}
                          draggable
                          onDragStart={(e) => {
                            setDragCardId(item.id);
                            e.dataTransfer.setData('text/plain', item.id);
                          }}
                          onDragEnd={() => {
                            setDragCardId(null);
                            setDragOverDate(null);
                          }}
                          onClick={() => setPeekItemId(item.id)}
                          className={`px-1.5 py-1 rounded text-[11.5px] font-medium truncate cursor-pointer flex items-center gap-1 hover:brightness-95 ${stStyle.badge}`}
                          title={item.title}
                        >
                          <span className="shrink-0">{item.icon || '📄'}</span>
                          <span className={`truncate ${p.done ? 'line-through opacity-70' : ''}`}>
                            {item.title || '제목 없음'}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ================= 4. GALLERY VIEW ================= */}
      {activeView === 'gantt' && <GanttView items={filteredItems} onDates={updateItemProps} onOpen={setPeekItemId} />}

      {activeView === 'gallery' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredItems.map((item) => {
            const p = getProps(item);
            const stStyle = STATUS_COLOR_STYLES[statusColorOf(p.status)];
            const coverPreset = COVER_PRESETS.find((c) => c.id === item.cover);
            const snippet = (item.content || '')
              .replace(/[#>*`\[\]\-]/g, '')
              .trim()
              .slice(0, 110);

            return (
              <div
                key={item.id}
                onClick={() => setPeekItemId(item.id)}
                className="group rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] overflow-hidden shadow-sm hover:shadow-md hover:border-blue-500/40 cursor-pointer transition-all flex flex-col"
              >
                <div
                  className="h-24 w-full bg-[var(--bg-sidebar)] flex items-center justify-center overflow-hidden"
                  style={coverPreset ? { background: coverPreset.css } : undefined}
                >
                  {item.cover && !coverPreset ? (
                    <img
                      src={resolveAssetUrl(item.cover)}
                      alt={item.title}
                      className="w-full h-full object-cover"
                    />
                  ) : !coverPreset ? (
                    <span className="text-3xl opacity-80">{item.icon || '📄'}</span>
                  ) : null}
                </div>

                <div className="p-3.5 flex-1 flex flex-col justify-between gap-2.5">
                  <div>
                    <div className="flex items-center gap-1.5 font-semibold text-[14px] mb-1">
                      <span>{item.icon || '📄'}</span>
                      <span className={`truncate ${p.done ? 'line-through text-[var(--text-muted)]' : ''}`}>
                        {item.title || '제목 없음'}
                      </span>
                    </div>
                    <p className="text-[12px] text-[var(--text-muted)] line-clamp-2 min-h-[2.4em]">
                      {snippet || '내용 없음'}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[var(--border-subtle)]/60">
                    <span className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${stStyle.badge}`}>
                      {p.status}
                    </span>
                    <span className={`px-1.5 py-0.5 rounded text-[11px] font-medium ${PRIORITY_STYLES[p.priority]}`}>
                      {p.priority}
                    </span>
                    {p.dueDate && (
                      <span className="text-[11px] text-[var(--text-muted)]">📅 {p.dueDate.slice(5)}</span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}

          <button
            type="button"
            onClick={() => handleQuickCreate()}
            className="min-h-[200px] rounded-xl border border-dashed border-[var(--border-subtle)] hover:bg-[var(--bg-hover)] flex flex-col items-center justify-center gap-2 text-[13px] text-[var(--text-muted)]"
          >
            <Plus size={20} />
            <span>새 카드 추가</span>
          </button>
        </div>
      )}

      {/* ================= SIDE PEEK DRAWER (Portaled to body so always full-height) ================= */}
      {peekItem &&
        createPortal(
          <>
            <div
              className="fixed inset-0 z-[9970] bg-black/25 backdrop-blur-[1px]"
              onClick={() => setPeekItemId(null)}
            />
            <div className="animate-folio-slide-right fixed right-0 top-0 bottom-0 z-[9980] w-full max-w-[620px] bg-[var(--bg-primary)] text-[var(--text-primary)] border-l border-[var(--border-subtle)] shadow-2xl flex flex-col">
              <div className="h-11 px-4 flex items-center justify-between border-b border-[var(--border-subtle)] shrink-0">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      onOpenFullPage(peekItem.id);
                      setPeekItemId(null);
                    }}
                    className="flex items-center gap-1 px-2 py-1 rounded-md text-[12px] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                  >
                    <Maximize2 size={13} />
                    전체 페이지로 열기
                  </button>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      onTrashItem(peekItem);
                      setPeekItemId(null);
                    }}
                    className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-rose-500 hover:bg-rose-500/10"
                    title="휴지통으로 이동"
                  >
                    <Trash2 size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setPeekItemId(null)}
                    className="p-1.5 rounded-md text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
                    title="닫기"
                  >
                    <X size={15} />
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto overflow-x-hidden">
                <PageHeader
                  page={peekItem}
                  parentDatabase={database}
                  compact
                  onUpdatePage={(patch) => onUpdateItem(peekItem.id, patch)}
                />
                <BlockEditor
                  pageId={peekItem.id}
                  markdown={peekItem.content}
                  compact
                  onChangeMarkdown={(content) => onUpdateItem(peekItem.id, { content })}
                />
              </div>
            </div>
          </>,
          document.body
        )}
    </div>
  );
};
