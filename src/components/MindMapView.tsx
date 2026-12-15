import React, { useMemo, useState } from 'react';
import { ZoomIn, ZoomOut, RotateCcw, ChevronRight, ChevronDown, ArrowLeft } from 'lucide-react';
import { PageDoc } from '../types';

interface MindMapNode {
  id: string;
  label: string;
  level: number;
  children: MindMapNode[];
}

const BRANCH_COLORS = [
  'border-blue-500/60 bg-blue-500/10 text-blue-700 dark:text-blue-300',
  'border-emerald-500/60 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  'border-amber-500/60 bg-amber-500/10 text-amber-700 dark:text-amber-300',
  'border-violet-500/60 bg-violet-500/10 text-violet-700 dark:text-violet-300',
  'border-rose-500/60 bg-rose-500/10 text-rose-700 dark:text-rose-300',
  'border-cyan-500/60 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300',
];

function parseMarkdownToMindMap(title: string, markdown: string): MindMapNode {
  const root: MindMapNode = {
    id: 'root',
    label: title || '제목 없음',
    level: 0,
    children: [],
  };
  const stack: MindMapNode[] = [root];
  const lines = (markdown || '').split('\n');
  let counter = 1;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('```') || trimmed === '---') continue;

    let level = -1;
    let label = '';

    const headingMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      level = headingMatch[1].length; // 1..3
      label = headingMatch[2].trim();
    } else {
      const listMatch = rawLine.match(/^(\s*)(?:[-*+]|\d+\.)\s+(?:\[[ xX]\]\s+)?(.+)$/);
      if (listMatch) {
        const indentSpaces = listMatch[1].replace(/\t/g, '  ').length;
        const indentDepth = Math.floor(indentSpaces / 2);
        // Attach list items beneath the current heading level
        const baseHeadingLevel =
          stack.reduce((max, n) => (n.level <= 3 ? Math.max(max, n.level) : max), 0) || 0;
        level = baseHeadingLevel + 1 + indentDepth;
        label = listMatch[2].trim();
      }
    }

    if (level === -1 || !label) continue;
    // Strip simple markdown syntax for cleaner node labels
    const cleanLabel = label
      .replace(/\*\*(.+?)\*\*/g, '$1')
      .replace(/==(.+?)==/g, '$1')
      .replace(/`(.+?)`/g, '$1')
      .slice(0, 90);

    const node: MindMapNode = {
      id: `mm_${counter++}`,
      label: cleanLabel,
      level,
      children: [],
    };

    while (stack.length > 1 && stack[stack.length - 1].level >= level) {
      stack.pop();
    }
    stack[stack.length - 1].children.push(node);
    stack.push(node);
  }

  return root;
}

interface MindMapViewProps {
  page: PageDoc;
  onExitMindMap: () => void;
}

export const MindMapView: React.FC<MindMapViewProps> = ({ page, onExitMindMap }) => {
  const [zoom, setZoom] = useState(1);
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(new Set());

  const tree = useMemo(
    () => parseMarkdownToMindMap(page.title, page.content),
    [page.title, page.content]
  );

  const toggleCollapse = (id: string) => {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const renderBranch = (node: MindMapNode, colorIdx: number): React.ReactNode => {
    const isCollapsed = collapsedIds.has(node.id);
    const hasKids = node.children.length > 0;
    const colorCls = BRANCH_COLORS[colorIdx % BRANCH_COLORS.length];

    return (
      <div key={node.id} className="flex items-center">
        {/* Connector from parent */}
        <div className="w-6 h-0.5 bg-[var(--border-subtle)] shrink-0" />

        {/* Node Pill */}
        <div
          onClick={() => hasKids && toggleCollapse(node.id)}
          className={`px-3 py-1.5 rounded-xl border text-[13px] font-medium max-w-[260px] shadow-sm flex items-center gap-1.5 transition-all ${colorCls} ${
            hasKids ? 'cursor-pointer hover:brightness-95' : ''
          }`}
        >
          <span className="truncate">{node.label}</span>
          {hasKids && (
            <span className="inline-flex items-center text-[11px] opacity-75 shrink-0">
              {isCollapsed ? (
                <>
                  <ChevronRight size={13} />
                  <span>{node.children.length}</span>
                </>
              ) : (
                <ChevronDown size={13} />
              )}
            </span>
          )}
        </div>

        {/* Children column */}
        {hasKids && !isCollapsed && (
          <div className="flex items-center">
            <div className="w-4 h-0.5 bg-[var(--border-subtle)] shrink-0" />
            <div className="flex flex-col gap-2.5 border-l-2 border-[var(--border-subtle)] py-1">
              {node.children.map((child) => renderBranch(child, colorIdx))}
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="h-full flex flex-col bg-[var(--bg-primary)]">
      {/* Toolbar */}
      <div className="flex items-center justify-between px-4 py-2 border-b border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/50 text-[12.5px] shrink-0">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onExitMindMap}
            className="px-2.5 py-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-primary)] hover:bg-[var(--bg-hover)] flex items-center gap-1 font-medium"
          >
            <ArrowLeft size={13} />
            에디터로 돌아가기
          </button>
          <span className="text-[var(--text-muted)]">
            제목(<code>#</code>~<code>###</code>)과 목록(<code>- </code>)이 자동으로 마인드맵 구조로 시각화됩니다. 노드를 클릭해 접기/펼치기.
          </span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.55, +(z - 0.1).toFixed(2)))}
            className="p-1.5 rounded hover:bg-[var(--bg-hover)] text-[var(--text-muted)]"
            title="축소"
          >
            <ZoomOut size={14} />
          </button>
          <span className="w-11 text-center text-[11.5px] tabular-nums">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(1.6, +(z + 0.1).toFixed(2)))}
            className="p-1.5 rounded hover:bg-[var(--bg-hover)] text-[var(--text-muted)]"
            title="확대"
          >
            <ZoomIn size={14} />
          </button>
          <button
            type="button"
            onClick={() => {
              setZoom(1);
              setCollapsedIds(new Set());
            }}
            className="p-1.5 rounded hover:bg-[var(--bg-hover)] text-[var(--text-muted)]"
            title="초기화"
          >
            <RotateCcw size={14} />
          </button>
        </div>
      </div>

      {/* Canvas */}
      <div className="flex-1 overflow-auto p-10">
        {tree.children.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center text-[var(--text-muted)] space-y-2">
            <div className="text-4xl">🧠</div>
            <div className="font-semibold text-[15px] text-[var(--text-primary)]">
              마인드맵으로 표시할 제목이나 목록이 아직 없습니다
            </div>
            <p className="text-[13px]">
              에디터에서 <code># 서론</code>, <code>## 본론</code>, <code>- 핵심 포인트</code> 처럼 제목과 목록을 작성하면 자동으로 마인드맵이 그려집니다.
            </p>
          </div>
        ) : (
          <div
            style={{ transform: `scale(${zoom})`, transformOrigin: 'top left' }}
            className="inline-flex items-center py-8 px-4 transition-transform"
          >
            {/* Central Root Node */}
            <div className="px-5 py-3 rounded-2xl bg-gradient-to-br from-blue-600 to-violet-600 text-white font-bold text-[15px] shadow-xl max-w-[240px] shrink-0">
              {page.icon ? `${page.icon} ` : ''}
              {tree.label}
            </div>

            {/* Horizontal Branches */}
            <div className="flex items-center">
              <div className="w-6 h-0.5 bg-[var(--border-subtle)] shrink-0" />
              <div className="flex flex-col gap-4 border-l-2 border-[var(--border-subtle)] py-2">
                {tree.children.map((branch, idx) => renderBranch(branch, idx))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
