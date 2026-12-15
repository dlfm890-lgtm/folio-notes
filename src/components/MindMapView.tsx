import React, { useMemo, useRef, useState } from 'react';
import {
  ZoomIn,
  ZoomOut,
  RotateCcw,
  ArrowLeft,
  Sparkles,
  Loader2,
  PlusCircle,
  Check,
} from 'lucide-react';
import { AISettings, PageDoc } from '../types';
import { storage } from '../utils/storage';

interface MindNode {
  id: string;
  label: string;
  level: number;
  children: MindNode[];
}

interface LayoutNode {
  node: MindNode;
  x: number;
  y: number;
  width: number;
  height: number;
  colorIdx: number;
  collapsed: boolean;
  childCount: number;
}

interface LayoutEdge {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
}

const PALETTE = [
  { stroke: '#3b82f6', bg: 'rgba(59,130,246,0.12)', border: '#3b82f6', text: '#2563eb' },
  { stroke: '#10b981', bg: 'rgba(16,185,129,0.12)', border: '#10b981', text: '#059669' },
  { stroke: '#f59e0b', bg: 'rgba(245,158,11,0.12)', border: '#f59e0b', text: '#d97706' },
  { stroke: '#8b5cf6', bg: 'rgba(139,92,246,0.12)', border: '#8b5cf6', text: '#7c3aed' },
  { stroke: '#ec4899', bg: 'rgba(236,72,153,0.12)', border: '#ec4899', text: '#db2777' },
  { stroke: '#06b6d4', bg: 'rgba(6,182,212,0.12)', border: '#06b6d4', text: '#0891b2' },
];

function parseMarkdownToTree(title: string, markdown: string): MindNode {
  const root: MindNode = {
    id: 'root',
    label: (title || '제목 없음').slice(0, 42),
    level: 0,
    children: [],
  };
  const stack: MindNode[] = [root];
  const lines = (markdown || '').split('\n');
  let seq = 1;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('```') || trimmed === '---' || trimmed.startsWith('|')) continue;
    if (trimmed.startsWith('![') || trimmed.startsWith('> [!NOTE] 📎')) continue;

    let level = -1;
    let label = '';

    const hMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
    if (hMatch) {
      level = hMatch[1].length;
      label = hMatch[2].trim();
    } else {
      const lMatch = rawLine.match(/^(\s*)(?:[-*+]|\d+\.)\s+(?:\[[ xX]\]\s+)?(.+)$/);
      if (lMatch) {
        const spaces = lMatch[1].replace(/\t/g, '  ').length;
        const indent = Math.floor(spaces / 2);
        const baseHeading =
          stack.reduce((m, n) => (n.level <= 3 ? Math.max(m, n.level) : m), 0) || 0;
        level = baseHeading + 1 + indent;
        label = lMatch[2].trim();
      }
    }

    if (level === -1 || !label) continue;
    const clean = label
      .replace(/\*\*(.+?)\*\*/g, '$1')
      .replace(/==(.+?)==/g, '$1')
      .replace(/`(.+?)`/g, '$1')
      .replace(/\[\[(.+?)\]\]/g, '$1')
      .slice(0, 56);

    const node: MindNode = { id: `n_${seq++}`, label: clean, level, children: [] };
    while (stack.length > 1 && stack[stack.length - 1].level >= level) {
      stack.pop();
    }
    stack[stack.length - 1].children.push(node);
    stack.push(node);
  }

  return root;
}

function computeTreeLayout(
  root: MindNode,
  collapsedIds: Set<string>
): { nodes: LayoutNode[]; edges: LayoutEdge[]; width: number; height: number } {
  const NODE_H = 42;
  const V_GAP = 16;
  const H_GAP = 64;

  const measureWidth = (label: string, isRoot: boolean) => {
    const len = Array.from(label).reduce((acc, ch) => acc + (ch.charCodeAt(0) > 127 ? 13 : 8), 0);
    return Math.min(270, Math.max(isRoot ? 150 : 110, len + (isRoot ? 46 : 38)));
  };

  const subtreeHeight = (node: MindNode): number => {
    if (collapsedIds.has(node.id) || node.children.length === 0) return NODE_H;
    const kidsSum = node.children.reduce((sum, c) => sum + subtreeHeight(c), 0);
    return Math.max(NODE_H, kidsSum + V_GAP * (node.children.length - 1));
  };

  const nodes: LayoutNode[] = [];
  const edges: LayoutEdge[] = [];
  let maxX = 400;
  let maxY = 300;

  const place = (
    node: MindNode,
    x: number,
    yStart: number,
    colorIdx: number,
    parentRight?: { x: number; y: number }
  ) => {
    const isRoot = node.level === 0;
    const w = measureWidth(node.label, isRoot);
    const totalH = subtreeHeight(node);
    const yCenter = yStart + totalH / 2;
    const isCollapsed = collapsedIds.has(node.id);

    nodes.push({
      node,
      x,
      y: yCenter - NODE_H / 2,
      width: w,
      height: NODE_H,
      colorIdx,
      collapsed: isCollapsed,
      childCount: node.children.length,
    });

    maxX = Math.max(maxX, x + w + 80);
    maxY = Math.max(maxY, yStart + totalH + 60);

    if (parentRight) {
      edges.push({
        id: `e_${node.id}`,
        x1: parentRight.x,
        y1: parentRight.y,
        x2: x,
        y2: yCenter,
        color: PALETTE[colorIdx % PALETTE.length].stroke,
      });
    }

    if (!isCollapsed && node.children.length > 0) {
      let curY = yStart;
      node.children.forEach((child, idx) => {
        const childColor = isRoot ? idx : colorIdx;
        const ch = subtreeHeight(child);
        place(child, x + w + H_GAP, curY, childColor, { x: x + w, y: yCenter });
        curY += ch + V_GAP;
      });
    }
  };

  place(root, 48, 48, 0);
  return { nodes, edges, width: maxX, height: maxY };
}

interface MindMapViewProps {
  page: PageDoc;
  aiSettings: AISettings;
  onExitMindMap: () => void;
  onAppendOutlineToPage: (markdown: string) => void;
}

export const MindMapView: React.FC<MindMapViewProps> = ({
  page,
  aiSettings,
  onExitMindMap,
  onAppendOutlineToPage,
}) => {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(new Set());
  const [aiMarkdown, setAiMarkdown] = useState<string | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [inserted, setInserted] = useState(false);
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(
    null
  );

  const sourceMarkdown = aiMarkdown ?? page.content;

  const tree = useMemo(
    () => parseMarkdownToTree(page.title, sourceMarkdown),
    [page.title, sourceMarkdown]
  );

  const layout = useMemo(
    () => computeTreeLayout(tree, collapsedIds),
    [tree, collapsedIds]
  );

  const toggleCollapse = (id: string) => {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleGenerateWithAI = async () => {
    if (aiBusy) return;
    setAiBusy(true);
    setAiError(null);
    setInserted(false);
    try {
      const provider = aiSettings.geminiApiKey
        ? 'gemini'
        : aiSettings.claudeApiKey
        ? 'claude'
        : 'codex';
      const prompt = `아래 노트 내용을 한눈에 보는 마인드맵 구조로 정리해 줘.
규칙:
1. 설명이나 인사말 없이 오직 마크다운 제목(##, ###)과 글머리 목록(- , 2칸 들여쓰기   - )만 출력해.
2. 대주제(##)는 3~5개, 각 대주제 아래 핵심 포인트(- ) 2~4개, 필요하면 세부 항목(  - )을 짧고 간결하게(각 25자 이내) 작성해.
3. 설교 원고라면 서론·대지·적용 구조로, 논문/레포트라면 문제제기·핵심논지·근거·결론 구조로 정리해.`;

      const res = await storage.runAI({
        provider,
        prompt,
        context: page.content || page.title,
        pageTitle: page.title,
      });
      setAiMarkdown(res.text);
      setCollapsedIds(new Set());
      setPan({ x: 0, y: 0 });
      setZoom(1);
    } catch (err: any) {
      setAiError(err?.message || 'AI 마인드맵 생성에 실패했습니다. AI 설정(⚙️)을 확인해 주세요.');
    } finally {
      setAiBusy(false);
    }
  };

  return (
    <div className="h-full flex flex-col bg-[var(--bg-primary)] select-none">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 border-b border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/60 text-[12.5px] shrink-0">
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={onExitMindMap}
            className="px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-primary)] hover:bg-[var(--bg-hover)] flex items-center gap-1 font-medium"
          >
            <ArrowLeft size={13} />
            에디터로
          </button>

          <button
            type="button"
            disabled={aiBusy}
            onClick={handleGenerateWithAI}
            className="px-3 py-1.5 rounded-lg bg-gradient-to-r from-violet-600 to-blue-600 hover:brightness-110 text-white font-semibold flex items-center gap-1.5 shadow-sm disabled:opacity-50"
            data-tip="현재 문서 전체를 AI가 분석해 깔끔한 마인드맵으로 자동 구조화합니다"
          >
            {aiBusy ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />}
            {aiBusy ? 'AI가 구조화하는 중...' : 'AI로 마인드맵 자동 생성'}
          </button>

          {aiMarkdown && (
            <>
              <button
                type="button"
                onClick={() => {
                  onAppendOutlineToPage(`\n## 🧠 AI 마인드맵 개요\n\n${aiMarkdown}`);
                  setInserted(true);
                }}
                className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-medium flex items-center gap-1"
              >
                {inserted ? <Check size={13} /> : <PlusCircle size={13} />}
                {inserted ? '노트에 삽입됨' : '이 구조를 노트에 삽입'}
              </button>
              <button
                type="button"
                onClick={() => setAiMarkdown(null)}
                className="px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--bg-hover)] text-[11.5px] text-[var(--text-muted)]"
              >
                원본 기준 보기
              </button>
            </>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <span className="text-[11px] text-[var(--text-muted)] mr-2 hidden md:inline">
            드래그 이동 · 휠 확대/축소 · 노드 클릭 접기
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.45, +(z - 0.1).toFixed(2)))}
            className="p-1.5 rounded hover:bg-[var(--bg-hover)] text-[var(--text-muted)]"
            data-tip="축소"
          >
            <ZoomOut size={14} />
          </button>
          <span className="w-11 text-center text-[11.5px] tabular-nums">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(1.8, +(z + 0.1).toFixed(2)))}
            className="p-1.5 rounded hover:bg-[var(--bg-hover)] text-[var(--text-muted)]"
            data-tip="확대"
          >
            <ZoomIn size={14} />
          </button>
          <button
            type="button"
            onClick={() => {
              setZoom(1);
              setPan({ x: 0, y: 0 });
              setCollapsedIds(new Set());
            }}
            className="p-1.5 rounded hover:bg-[var(--bg-hover)] text-[var(--text-muted)]"
            data-tip="위치 · 크기 초기화"
          >
            <RotateCcw size={14} />
          </button>
        </div>
      </div>

      {aiError && (
        <div className="px-4 py-2 bg-rose-500/10 border-b border-rose-500/25 text-rose-600 dark:text-rose-400 text-[12.5px]">
          {aiError}
        </div>
      )}

      {/* Interactive Pan/Zoom SVG Canvas */}
      <div
        className="flex-1 overflow-hidden relative cursor-grab active:cursor-grabbing"
        style={{
          backgroundImage:
            'radial-gradient(circle, rgba(128,128,128,0.18) 1px, transparent 1px)',
          backgroundSize: '22px 22px',
        }}
        onWheel={(e) => {
          if (e.ctrlKey || e.metaKey) {
            e.preventDefault();
            const delta = e.deltaY > 0 ? -0.08 : 0.08;
            setZoom((z) => Math.min(1.8, Math.max(0.45, +(z + delta).toFixed(2))));
          } else {
            setPan((p) => ({ x: p.x - e.deltaX, y: p.y - e.deltaY }));
          }
        }}
        onMouseDown={(e) => {
          dragRef.current = {
            startX: e.clientX,
            startY: e.clientY,
            origX: pan.x,
            origY: pan.y,
          };
        }}
        onMouseMove={(e) => {
          if (!dragRef.current) return;
          setPan({
            x: dragRef.current.origX + (e.clientX - dragRef.current.startX),
            y: dragRef.current.origY + (e.clientY - dragRef.current.startY),
          });
        }}
        onMouseUp={() => {
          dragRef.current = null;
        }}
        onMouseLeave={() => {
          dragRef.current = null;
        }}
      >
        {tree.children.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-6 space-y-3">
            <div className="text-5xl">🧠</div>
            <div className="font-semibold text-[16px]">
              아직 마인드맵 가지가 없습니다
            </div>
            <p className="text-[13px] text-[var(--text-muted)] max-w-md">
              문서에 제목(<code>#</code>, <code>##</code>)이나 목록(<code>- </code>)이 없어도, 위{' '}
              <strong>✨ AI로 마인드맵 자동 생성</strong> 버튼을 누르면 본문을 분석해 즉시 깔끔한 마인드맵을 그려드립니다.
            </p>
            <button
              type="button"
              disabled={aiBusy}
              onClick={handleGenerateWithAI}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 text-white text-[13px] font-semibold flex items-center gap-1.5 shadow-lg"
            >
              {aiBusy ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
              지금 AI로 마인드맵 만들기
            </button>
          </div>
        ) : (
          <div
            style={{
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
              transformOrigin: '0 0',
              width: layout.width,
              height: layout.height,
            }}
            className="relative"
          >
            {/* Smooth Curved Cubic Bézier Connectors */}
            <svg
              width={layout.width}
              height={layout.height}
              className="absolute inset-0 pointer-events-none"
            >
              {layout.edges.map((edge) => {
                const midX = (edge.x1 + edge.x2) / 2;
                const d = `M ${edge.x1} ${edge.y1} C ${midX} ${edge.y1}, ${midX} ${edge.y2}, ${edge.x2} ${edge.y2}`;
                return (
                  <path
                    key={edge.id}
                    d={d}
                    fill="none"
                    stroke={edge.color}
                    strokeWidth={2.2}
                    strokeOpacity={0.65}
                    strokeLinecap="round"
                  />
                );
              })}
            </svg>

            {/* Positioned Nodes */}
            {layout.nodes.map((item) => {
              const isRoot = item.node.level === 0;
              const pal = PALETTE[item.colorIdx % PALETTE.length];
              return (
                <div
                  key={item.node.id}
                  onMouseDown={(e) => e.stopPropagation()}
                  onClick={() => item.childCount > 0 && toggleCollapse(item.node.id)}
                  style={{
                    left: item.x,
                    top: item.y,
                    width: item.width,
                    height: item.height,
                    ...(isRoot
                      ? {}
                      : {
                          borderColor: pal.border,
                          backgroundColor: pal.bg,
                        }),
                  }}
                  className={`absolute rounded-xl px-3 flex items-center justify-between gap-2 transition-shadow ${
                    isRoot
                      ? 'bg-gradient-to-br from-blue-600 to-violet-600 text-white font-bold shadow-xl text-[14px]'
                      : 'border-[1.5px] bg-[var(--bg-elevated)] backdrop-blur-sm shadow-sm text-[12.5px] font-medium hover:shadow-md'
                  } ${item.childCount > 0 ? 'cursor-pointer' : ''}`}
                  title={item.node.label}
                >
                  <span className="truncate">
                    {isRoot && page.icon ? `${page.icon} ` : ''}
                    {item.node.label}
                  </span>
                  {item.childCount > 0 && (
                    <span
                      className={`text-[10.5px] px-1.5 py-0.5 rounded-full shrink-0 font-semibold ${
                        isRoot
                          ? 'bg-white/20 text-white'
                          : 'bg-[var(--bg-primary)] text-[var(--text-muted)]'
                      }`}
                    >
                      {item.collapsed ? `+${item.childCount}` : '−'}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
