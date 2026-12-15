import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ZoomIn,
  ZoomOut,
  RotateCcw,
  ArrowLeft,
  Sparkles,
  Loader2,
  PlusCircle,
  Check,
  Maximize2,
  AlertCircle,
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

const MINDMAP_CACHE_PREFIX = 'folio_ai_mindmap_v2_';

const PALETTE = [
  { stroke: '#3b82f6', bg: 'rgba(59,130,246,0.11)', border: 'rgba(59,130,246,0.55)', text: '#2563eb' },
  { stroke: '#10b981', bg: 'rgba(16,185,129,0.11)', border: 'rgba(16,185,129,0.55)', text: '#059669' },
  { stroke: '#f59e0b', bg: 'rgba(245,158,11,0.12)', border: 'rgba(245,158,11,0.55)', text: '#d97706' },
  { stroke: '#8b5cf6', bg: 'rgba(139,92,246,0.11)', border: 'rgba(139,92,246,0.55)', text: '#7c3aed' },
  { stroke: '#ec4899', bg: 'rgba(236,72,153,0.11)', border: 'rgba(236,72,153,0.55)', text: '#db2777' },
  { stroke: '#06b6d4', bg: 'rgba(6,182,212,0.11)', border: 'rgba(6,182,212,0.55)', text: '#0891b2' },
];

function simpleHash(str: string): string {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

function normalizeJsonTree(raw: any, fallbackTitle: string): MindNode | null {
  if (!raw || typeof raw !== 'object') return null;
  let seq = 1;

  const walk = (item: any, level: number): MindNode | null => {
    if (typeof item === 'string') {
      const clean = item.trim();
      if (!clean) return null;
      return { id: `ai_${seq++}`, label: clean.slice(0, 44), level, children: [] };
    }
    if (!item || typeof item !== 'object') return null;
    const rawLabel = String(item.label || item.title || item.name || item.text || '').trim();
    if (!rawLabel && level > 0) return null;
    const kidsRaw = Array.isArray(item.children) ? item.children : [];
    const children =
      level < 3
        ? kidsRaw.map((c: any) => walk(c, level + 1)).filter((c: MindNode | null): c is MindNode => Boolean(c))
        : [];
    return {
      id: level === 0 ? 'root' : `ai_${seq++}`,
      label: (rawLabel || fallbackTitle || '제목 없음').slice(0, 44),
      level,
      children,
    };
  };

  const tree = walk(raw, 0);
  if (!tree || tree.children.length === 0) return null;
  return tree;
}

function parseAIResponseToTree(responseText: string, fallbackTitle: string): MindNode | null {
  const cleaned = String(responseText || '').trim();
  if (!cleaned) return null;

  // 1. Try direct or fenced JSON
  const fenceMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenceMatch ? fenceMatch[1].trim() : cleaned;
  const firstBrace = candidate.indexOf('{');
  const lastBrace = candidate.lastIndexOf('}');
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    try {
      const parsed = JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
      const tree = normalizeJsonTree(parsed, fallbackTitle);
      if (tree) return tree;
    } catch {
      // fall through to markdown outline parser
    }
  }

  // 2. Fallback: parse ## / - outline returned by AI
  const root: MindNode = {
    id: 'root',
    label: (fallbackTitle || '제목 없음').slice(0, 44),
    level: 0,
    children: [],
  };
  let curBranch: MindNode | null = null;
  let curSub: MindNode | null = null;
  let seq = 1;

  for (const rawLine of cleaned.split('\n')) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('```')) continue;
    const h2 = trimmed.match(/^#{1,3}\s+(.+)$/);
    if (h2) {
      curBranch = {
        id: `ai_${seq++}`,
        label: h2[1].replace(/\*\*/g, '').trim().slice(0, 44),
        level: 1,
        children: [],
      };
      root.children.push(curBranch);
      curSub = null;
      continue;
    }
    const bullet = rawLine.match(/^(\s*)(?:[-*+]|\d+\.)\s+(.+)$/);
    if (bullet) {
      const indent = bullet[1].replace(/\t/g, '  ').length;
      const text = bullet[2].replace(/\*\*/g, '').trim().slice(0, 44);
      if (!text) continue;
      if (!curBranch) {
        curBranch = { id: `ai_${seq++}`, label: text, level: 1, children: [] };
        root.children.push(curBranch);
        curSub = null;
      } else if (indent >= 2 && curSub) {
        curSub.children.push({ id: `ai_${seq++}`, label: text, level: 3, children: [] });
      } else {
        curSub = { id: `ai_${seq++}`, label: text, level: 2, children: [] };
        curBranch.children.push(curSub);
      }
    }
  }
  return root.children.length > 0 ? root : null;
}

function treeToOutlineMarkdown(root: MindNode): string {
  const lines: string[] = [];
  for (const branch of root.children) {
    lines.push(`## ${branch.label}`);
    for (const sub of branch.children) {
      lines.push(`- ${sub.label}`);
      for (const leaf of sub.children) {
        lines.push(`  - ${leaf.label}`);
      }
    }
    lines.push('');
  }
  return lines.join('\n').trim();
}

function computeTreeLayout(
  root: MindNode,
  collapsedIds: Set<string>
): { nodes: LayoutNode[]; edges: LayoutEdge[]; width: number; height: number } {
  const V_GAP = 14;
  const H_GAP = 72;

  const measureBox = (label: string, isRoot: boolean) => {
    const units = Array.from(label).reduce((acc, ch) => acc + (ch.charCodeAt(0) > 127 ? 13 : 7.8), 0);
    const maxW = isRoot ? 240 : 220;
    const minW = isRoot ? 150 : 108;
    const rawW = units + (isRoot ? 44 : 36);
    if (rawW <= maxW) {
      return { w: Math.max(minW, Math.ceil(rawW)), h: isRoot ? 48 : 40 };
    }
    // Wrap gracefully into 2 lines instead of ugly truncation
    return { w: maxW, h: isRoot ? 64 : 56 };
  };

  const subtreeHeight = (node: MindNode): number => {
    const { h } = measureBox(node.label, node.level === 0);
    if (collapsedIds.has(node.id) || node.children.length === 0) return h;
    const kidsSum = node.children.reduce((sum, c) => sum + subtreeHeight(c), 0);
    return Math.max(h, kidsSum + V_GAP * (node.children.length - 1));
  };

  const nodes: LayoutNode[] = [];
  const edges: LayoutEdge[] = [];
  let maxX = 420;
  let maxY = 300;

  const place = (
    node: MindNode,
    x: number,
    yStart: number,
    colorIdx: number,
    parentRight?: { x: number; y: number }
  ) => {
    const isRoot = node.level === 0;
    const { w, h } = measureBox(node.label, isRoot);
    const totalH = subtreeHeight(node);
    const yCenter = yStart + totalH / 2;
    const isCollapsed = collapsedIds.has(node.id);

    nodes.push({
      node,
      x,
      y: yCenter - h / 2,
      width: w,
      height: h,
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
      const kidsTotal =
        node.children.reduce((s, c) => s + subtreeHeight(c), 0) +
        V_GAP * (node.children.length - 1);
      let cursorY = yCenter - kidsTotal / 2;
      node.children.forEach((child, idx) => {
        const cColor = isRoot ? idx % PALETTE.length : colorIdx;
        const cH = subtreeHeight(child);
        place(child, x + w + H_GAP, cursorY, cColor, { x: x + w, y: yCenter });
        cursorY += cH + V_GAP;
      });
    }
  };

  place(root, 48, 40, 0);
  return { nodes, edges, width: maxX, height: maxY };
}

interface MindMapViewProps {
  page: PageDoc;
  aiSettings?: AISettings;
  onExitMindMap: () => void;
  onAppendOutlineToPage?: (markdown: string) => void;
}

export const MindMapView: React.FC<MindMapViewProps> = ({
  page,
  aiSettings,
  onExitMindMap,
  onAppendOutlineToPage,
}) => {
  const [tree, setTree] = useState<MindNode | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 24, y: 24 });
  const [isPanning, setIsPanning] = useState(false);
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(new Set());
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [insertedToast, setInsertedToast] = useState(false);

  const canvasRef = useRef<HTMLDivElement | null>(null);
  const panStartRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);
  const lastGeneratedKeyRef = useRef<string>('');

  const contentHash = useMemo(
    () => simpleHash(`${page.title || ''}::${page.content || ''}`),
    [page.title, page.content]
  );

  const pickProvider = useCallback((): 'gemini' | 'codex' | 'claude' => {
    if (aiSettings?.geminiApiKey || aiSettings?.detected?.hasEnvGeminiKey) return 'gemini';
    if (aiSettings?.openaiApiKey || aiSettings?.detected?.codexPath || aiSettings?.detected?.hasEnvOpenAIKey) {
      return 'codex';
    }
    if (aiSettings?.claudeApiKey || aiSettings?.detected?.claudePath || aiSettings?.detected?.hasEnvClaudeKey) {
      return 'claude';
    }
    return 'gemini';
  }, [aiSettings]);

  const generateWithAI = useCallback(
    async (force = false) => {
      const cacheKey = `${MINDMAP_CACHE_PREFIX}${page.id}`;
      if (!force) {
        try {
          const cachedRaw = localStorage.getItem(cacheKey);
          if (cachedRaw) {
            const parsed = JSON.parse(cachedRaw);
            if (parsed?.hash === contentHash && parsed?.tree) {
              setTree(parsed.tree);
              setAiError(null);
              return;
            }
          }
        } catch {
          // ignore cache error
        }
      }

      const rawText = (page.content || '').trim();
      if (!rawText && !(page.title || '').trim()) {
        setAiError('노트에 내용을 조금이라도 작성한 뒤 마인드맵을 생성해 주세요.');
        return;
      }

      setAiLoading(true);
      setAiError(null);
      try {
        const provider = pickProvider();
        const prompt = [
          '아래 노트의 핵심 내용을 분석하여 시각적으로 깔끔한 방사형 마인드맵 트리 JSON을 만들어 주세요.',
          '',
          '필수 규칙:',
          '1. 반드시 순수 JSON 객체만 출력하세요. 설명이나 여는 말/닫는 말 금지.',
          '2. 형식: {"title": "중심 주제", "children": [{"label": "대주제 1", "children": [{"label": "핵심 키워드", "children": [{"label": "세부 포인트"}]}]}]}',
          '3. 1차 가지(children)는 반드시 3~6개로 명확히 분기하세요. 절대 한 줄로 이어 붙이지 마세요.',
          '4. 각 노드의 label은 긴 문장 대신 6~20자 이내의 핵심 키워드·짧은 구절로 압축하세요.',
          '5. 최대 깊이는 3단계(중심 → 대주제 → 핵심 → 세부)로 균형 있게 구성하세요.',
          '6. 노트와 같은 언어(한국어 중심)로 작성하세요.',
        ].join('\n');

        const res = await storage.runAI({
          provider,
          prompt,
          context: rawText.slice(0, 12000),
          pageTitle: page.title || '제목 없음',
        });

        const parsedTree = parseAIResponseToTree(res.text || '', page.title || '제목 없음');
        if (!parsedTree) {
          throw new Error('AI 응답에서 마인드맵 구조를 해석하지 못했습니다. 다시 시도해 주세요.');
        }

        setTree(parsedTree);
        setCollapsedIds(new Set());
        try {
          localStorage.setItem(cacheKey, JSON.stringify({ hash: contentHash, tree: parsedTree }));
        } catch {
          // ignore storage quota errors
        }
      } catch (err: any) {
        setAiError(
          err?.message || 'AI 마인드맵 생성에 실패했습니다. AI 설정에서 API 키를 확인해 주세요.'
        );
      } finally {
        setAiLoading(false);
      }
    },
    [page.id, page.title, page.content, contentHash, pickProvider]
  );

  // Automatically generate (or load cached) AI Mind Map on mount / page switch
  useEffect(() => {
    const key = `${page.id}:${contentHash}`;
    if (lastGeneratedKeyRef.current === key) return;
    lastGeneratedKeyRef.current = key;
    generateWithAI(false);
  }, [page.id, contentHash, generateWithAI]);

  const layout = useMemo(
    () => (tree ? computeTreeLayout(tree, collapsedIds) : null),
    [tree, collapsedIds]
  );

  const fitToView = useCallback(() => {
    const el = canvasRef.current;
    if (!el || !layout) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const scaleX = (rect.width - 48) / layout.width;
    const scaleY = (rect.height - 48) / layout.height;
    const nextZoom = Math.min(1.05, Math.max(0.45, Math.min(scaleX, scaleY)));
    const nextPanX = Math.max(20, (rect.width - layout.width * nextZoom) / 2);
    const nextPanY = Math.max(20, (rect.height - layout.height * nextZoom) / 2);
    setZoom(Number(nextZoom.toFixed(2)));
    setPan({ x: Math.round(nextPanX), y: Math.round(nextPanY) });
  }, [layout]);

  // Auto-fit nicely whenever a new tree is rendered
  useEffect(() => {
    if (!layout) return;
    const t = setTimeout(fitToView, 40);
    return () => clearTimeout(t);
  }, [tree, fitToView]);

  const toggleCollapse = (id: string) => {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleInsertToNote = () => {
    if (!tree || !onAppendOutlineToPage) return;
    const outline = treeToOutlineMarkdown(tree);
    if (!outline) return;
    onAppendOutlineToPage(`\n\n---\n\n## 🧠 AI 마인드맵 구조\n\n${outline}`);
    setInsertedToast(true);
    setTimeout(() => setInsertedToast(false), 2200);
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest('button')) return;
    setIsPanning(true);
    panStartRef.current = { x: e.clientX, y: e.clientY, panX: pan.x, panY: pan.y };
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isPanning || !panStartRef.current) return;
    setPan({
      x: panStartRef.current.panX + (e.clientX - panStartRef.current.x),
      y: panStartRef.current.panY + (e.clientY - panStartRef.current.y),
    });
  };

  const handleMouseUp = () => {
    setIsPanning(false);
    panStartRef.current = null;
  };

  const handleWheel = (e: React.WheelEvent) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      const delta = e.deltaY > 0 ? -0.08 : 0.08;
      setZoom((z) => Math.min(1.8, Math.max(0.4, +(z + delta).toFixed(2))));
    }
  };

  return (
    <div className="h-full flex flex-col bg-[var(--bg-primary)]">
      {/* Toolbar */}
      <div className="flex items-center justify-between gap-2 px-4 py-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/60 shrink-0 flex-wrap">
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={onExitMindMap}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--bg-hover)] text-[12.5px] font-medium"
          >
            <ArrowLeft size={14} />
            에디터로
          </button>

          <button
            type="button"
            disabled={aiLoading}
            onClick={() => generateWithAI(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 text-white text-[12.5px] font-medium shadow-sm disabled:opacity-60 transition-all"
            title="AI가 노트 본문을 분석해 핵심 마인드맵을 새로 생성합니다"
          >
            {aiLoading ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
            {aiLoading ? 'AI 마인드맵 생성 중...' : 'AI 다시 생성'}
          </button>

          {tree && onAppendOutlineToPage && (
            <button
              type="button"
              onClick={handleInsertToNote}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-[12px] font-medium"
            >
              {insertedToast ? <Check size={13} /> : <PlusCircle size={13} />}
              {insertedToast ? '노트에 삽입됨!' : '노트에 목차 삽입'}
            </button>
          )}
        </div>

        <div className="flex items-center gap-1 text-[12px]">
          <span className="text-[11px] text-[var(--text-muted)] mr-1.5 hidden md:inline">
            드래그 이동 · 휠 확대/축소 · 노드 클릭 접기
          </span>
          <button
            type="button"
            onClick={fitToView}
            className="flex items-center gap-1 px-2 py-1 rounded hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            title="화면에 딱 맞게 보기"
          >
            <Maximize2 size={13} />
            <span className="text-[11.5px]">맞춤</span>
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.4, +(z - 0.12).toFixed(2)))}
            className="p-1.5 rounded hover:bg-[var(--bg-hover)]"
            title="축소"
          >
            <ZoomOut size={14} />
          </button>
          <span className="w-11 text-center font-medium tabular-nums">{Math.round(zoom * 100)}%</span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(1.8, +(z + 0.12).toFixed(2)))}
            className="p-1.5 rounded hover:bg-[var(--bg-hover)]"
            title="확대"
          >
            <ZoomIn size={14} />
          </button>
          <button
            type="button"
            onClick={() => {
              setCollapsedIds(new Set());
              setTimeout(fitToView, 20);
            }}
            className="p-1.5 rounded hover:bg-[var(--bg-hover)]"
            title="모두 펼치고 화면 맞춤"
          >
            <RotateCcw size={13} />
          </button>
        </div>
      </div>

      {aiError && (
        <div className="px-4 py-2.5 bg-rose-500/10 border-b border-rose-500/25 text-rose-600 dark:text-rose-400 text-[12.5px] flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5">
            <AlertCircle size={14} className="shrink-0" />
            {aiError}
          </span>
          <button
            type="button"
            onClick={() => generateWithAI(true)}
            className="px-2.5 py-1 rounded-md bg-rose-500/15 hover:bg-rose-500/25 font-medium shrink-0"
          >
            다시 시도
          </button>
        </div>
      )}

      {/* Interactive Dot-Grid Canvas */}
      <div
        ref={canvasRef}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onWheel={handleWheel}
        className={`flex-1 overflow-hidden relative select-none ${
          isPanning ? 'cursor-grabbing' : 'cursor-grab'
        }`}
        style={{
          backgroundImage: 'radial-gradient(var(--border-subtle) 1.2px, transparent 1.2px)',
          backgroundSize: '22px 22px',
        }}
      >
        {aiLoading && !tree ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-6">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-indigo-500/15 to-blue-500/15 border border-indigo-500/30 flex items-center justify-center mb-4">
              <Loader2 size={26} className="text-indigo-500 animate-spin" />
            </div>
            <h3 className="text-[15.5px] font-semibold mb-1">
              AI가 마인드맵을 구성하고 있습니다
            </h3>
            <p className="text-[13px] text-[var(--text-muted)] max-w-sm">
              "{page.title || '제목 없음'}" 노트의 핵심 논지와 하위 항목을 깔끔한 가지 구조로 정리하는 중입니다...
            </p>
          </div>
        ) : !layout ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-6">
            <div className="text-4xl mb-3">🧠</div>
            <h3 className="text-[15px] font-semibold mb-1.5">AI 마인드맵을 생성해 보세요</h3>
            <p className="text-[13px] text-[var(--text-muted)] mb-4 max-w-sm">
              AI가 노트 전체를 분석해 중심 주제와 핵심 가지들을 깔끔한 방사형 마인드맵으로 시각화해 드립니다.
            </p>
            <button
              type="button"
              onClick={() => generateWithAI(true)}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 text-white text-[13px] font-medium shadow-md"
            >
              <Sparkles size={15} />
              AI 마인드맵 생성하기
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
            {/* Smooth Cubic Bézier SVG Connectors */}
            <svg
              width={layout.width}
              height={layout.height}
              className="absolute inset-0 pointer-events-none overflow-visible"
            >
              {layout.edges.map((e) => {
                const dx = Math.max(36, (e.x2 - e.x1) * 0.52);
                const d = `M ${e.x1} ${e.y1} C ${e.x1 + dx} ${e.y1}, ${e.x2 - dx} ${e.y2}, ${e.x2} ${e.y2}`;
                return (
                  <path
                    key={e.id}
                    d={d}
                    fill="none"
                    stroke={e.color}
                    strokeWidth={2.2}
                    strokeOpacity={0.68}
                    strokeLinecap="round"
                  />
                );
              })}
            </svg>

            {/* Mind Map Nodes */}
            {layout.nodes.map((item) => {
              const isRoot = item.node.level === 0;
              const isBranch = item.node.level === 1;
              const pal = PALETTE[item.colorIdx % PALETTE.length];
              return (
                <button
                  key={item.node.id}
                  type="button"
                  onClick={() => item.childCount > 0 && toggleCollapse(item.node.id)}
                  style={{
                    left: item.x,
                    top: item.y,
                    width: item.width,
                    height: item.height,
                    ...(isRoot
                      ? {}
                      : isBranch
                      ? {
                          backgroundColor: pal.bg,
                          borderColor: pal.border,
                        }
                      : {
                          borderColor: pal.border,
                        }),
                  }}
                  className={`absolute flex items-center justify-between gap-2 px-3.5 rounded-xl border text-left transition-all ${
                    isRoot
                      ? 'bg-gradient-to-r from-indigo-600 to-blue-600 border-indigo-400 text-white font-bold text-[13.5px] shadow-lg shadow-indigo-500/20'
                      : isBranch
                      ? 'font-semibold text-[12.5px] text-[var(--text-primary)] shadow-sm hover:shadow-md backdrop-blur-sm'
                      : 'bg-[var(--bg-elevated)] text-[12px] text-[var(--text-primary)] shadow-sm hover:shadow-md'
                  } ${item.childCount > 0 ? 'cursor-pointer' : 'cursor-default'}`}
                  title={item.node.label}
                >
                  <span className="line-clamp-2 leading-snug flex-1">{item.node.label}</span>
                  {item.childCount > 0 && (
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded-full shrink-0 font-semibold ${
                        isRoot
                          ? 'bg-white/20 text-white'
                          : 'bg-[var(--bg-primary)]/90 text-[var(--text-muted)]'
                      }`}
                    >
                      {item.collapsed ? `+${item.childCount}` : '−'}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
