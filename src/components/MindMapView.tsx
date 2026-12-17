import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Network, ListTree, Workflow, Minus,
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

import { useMapCamera } from './useMapCamera';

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

type Direction = 'center' | 'right' | 'down';

function computeTreeLayout(root: MindNode, collapsed: Set<string>, direction: Direction) {
  const nodes: LayoutNode[] = [];
  const edges: LayoutEdge[] = [];
  const vertical = direction === 'down';
  const gap = vertical ? 22 : 16;
  const ctx = document.createElement('canvas').getContext('2d')!;
  const measure = (node: MindNode, color: number) => {
    const isRoot = node.level === 0;
    const font = isRoot ? 16 : node.level === 1 ? 14 : 13;
    ctx.font = `${node.level < 2 ? 650 : 500} ${font}px system-ui, sans-serif`;
    const extra = node.children.length ? 66 : 34;
    const width = Math.min(isRoot ? 254 : 208, Math.max(isRoot ? 156 : 104,
      Math.ceil(ctx.measureText(node.label).width) + extra));
    let lines = 1, used = 0;
    for (const ch of node.label) {
      const advance = ctx.measureText(ch).width;
      if (used + advance > width - extra) {
        lines++;
        used = 0;
      }
      used += advance;
    }
    const height = Math.max(isRoot ? 54 : 42, 20 + lines * (isRoot ? 23 : 21));
    const item: LayoutNode = {node, colorIdx: color, width, height, x: 0, y: 0,
      collapsed: collapsed.has(node.id), childCount: node.children.length};
    return item;
  };
  interface Branch { item: LayoutNode; children: Branch[]; span: number }
  const extent = (children: Branch[]) => children.reduce((n, b) => n + b.span + gap, 0) - gap;
  const build = (node: MindNode, color: number): Branch => {
    const item = measure(node, color);
    const children = item.collapsed ? [] : node.children.map((child, i) => build(child, node === root ? i : color));
    return {item, children, span: Math.max(vertical ? item.width : item.height, extent(children))};
  };
  const top = build(root, 0);
  top.item.x = -top.item.width / 2;
  top.item.y = -top.item.height / 2;
  nodes.push(top.item);
  const place = (parent: LayoutNode, children: Branch[], sign: number) => {
    const cx = parent.x + parent.width / 2;
    const cy = parent.y + parent.height / 2;
    let cursor = (vertical ? cx : cy) - extent(children) / 2;
    for (const branch of children) {
      const child = branch.item;
      const center = cursor + branch.span / 2;
      const x1 = vertical ? cx : cx + sign * parent.width / 2;
      const y1 = vertical ? parent.y + parent.height : cy;
      const x2 = vertical ? center : x1 + sign * 52;
      const y2 = vertical ? y1 + 50 : center;
      child.x = vertical ? center - child.width / 2 : x2 - (sign < 0 ? child.width : 0);
      child.y = vertical ? y2 : center - child.height / 2;
      nodes.push(child);
      edges.push({id: child.node.id, x1, y1, x2, y2, color: PALETTE[child.colorIdx % PALETTE.length].stroke});
      place(child, branch.children, sign);
      cursor += branch.span + gap;
    }
  };
  if (direction === 'center') {
    // Keep branches on the same side as siblings fold and expand.
    const sides: Branch[][] = [[], []];
    const weights = [0, 0];
    const leaves = (node: MindNode): number =>
      node.children.reduce((n, child) => n + leaves(child), 0) || 1;
    for (const branch of top.children) {
      const side = weights[0] <= weights[1] ? 0 : 1;
      sides[side].push(branch);
      weights[side] += leaves(branch.item.node);
    }
    place(top.item, sides[0], 1);
    place(top.item, sides[1], -1);
  } else place(top.item, top.children, 1);
  const left = Math.min(...nodes.map(n => n.x));
  const right = Math.max(...nodes.map(n => n.x + n.width));
  const up = Math.min(...nodes.map(n => n.y));
  const bottom = Math.max(...nodes.map(n => n.y + n.height));
  return {nodes, edges, width: right - left, height: bottom - up, x: (right + left) / 2, y: (bottom + up) / 2};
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
  const [direction, setDirection] = useState<Direction>('center');
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(new Set());
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [insertedToast, setInsertedToast] = useState(false);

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
    () => tree ? computeTreeLayout(tree, collapsedIds, direction) : null,
    [tree, collapsedIds, direction]
  );
  const camera = useMapCamera(layout);

  const toggleCollapse = (id: string) => {
    camera.pin(id);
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

  return (
    <div data-mind-map className="h-full min-h-0 flex flex-col bg-[var(--bg-primary)]">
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

        <div className="flex items-center rounded-lg border border-[var(--border-subtle)] p-0.5 bg-[var(--bg-primary)] text-xs">
          {([
            ['center', '중심형', Network],
            ['right', '가로형', ListTree],
            ['down', '세로형', Workflow],
          ] as const).map(([mode, label, Icon]) => (
            <button key={mode} type="button" aria-pressed={direction === mode}
              className="flex items-center gap-1.5 rounded-md px-2.5 py-1.5 hover:bg-[var(--bg-hover)] aria-pressed:bg-blue-500/15 aria-pressed:text-blue-700 dark:aria-pressed:text-blue-300"
              onClick={() => setDirection(mode)}>
              <Icon size={14} />{label}
            </button>
          ))}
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
        ref={camera.viewport}
        className="flex-1 min-h-0 overflow-clip relative select-none cursor-grab touch-none overscroll-none"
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
          <div ref={camera.scene} className="absolute left-0 top-0 origin-top-left will-change-transform">
            <svg width="1" height="1" className="absolute left-0 top-0 pointer-events-none overflow-visible">
              {layout.edges.map(e => {
                const dx = direction === 'down' ? 0 : (e.x2 - e.x1) / 2;
                const dy = direction === 'down' ? (e.y2 - e.y1) / 2 : 0;
                return <path key={e.id} className="map-link"
                  d={`M${e.x1} ${e.y1} C${e.x1 + dx} ${e.y1 + dy}, ${e.x2 - dx} ${e.y2 - dy}, ${e.x2} ${e.y2}`}
                  fill="none" stroke={e.color} strokeWidth={2.4} strokeOpacity={0.72} />;
              })}
            </svg>
            {layout.nodes.map(({ node, x, y, width, height, colorIdx, childCount, collapsed }) => {
              const pal = PALETTE[colorIdx % PALETTE.length];
              const root = node.level === 0;
              return (
                <div key={node.id} className={`map-node absolute left-0 top-0 flex items-center rounded-xl border shadow-sm hover:shadow-md ${
                  root ? 'bg-indigo-600 text-white font-bold text-[16px]' :
                  node.level === 1 ? 'font-semibold text-[14px]' : 'bg-[var(--bg-elevated)] text-[13px] font-medium'
                }`} style={{
                  transform: `translate(${x}px, ${y}px)`, width, height,
                  borderColor: root ? 'transparent' : pal.border,
                  backgroundColor: node.level === 1 ? `color-mix(in srgb, ${pal.stroke} 11%, var(--bg-elevated))` : undefined,
                }}>
                  <button type="button" className="flex-1 min-w-0 h-full px-3 rounded-xl break-all leading-[1.4] hover:bg-black/5"
                    onClick={() => camera.focus({ x: x + width / 2, y: y + height / 2 })}
                    title={node.label + ' · 가운데로 확대'}>{node.label}</button>
                  {childCount > 0 && (
                    <button type="button" aria-expanded={!collapsed}
                      aria-label={node.label + (collapsed ? ' 펼치기' : ' 접기')}
                      title={collapsed ? `하위 항목 ${childCount}개 펼치기` : '하위 항목 접기'}
                      className={`mr-2 grid h-6 min-w-6 place-items-center rounded-full text-xs font-semibold ${
                        root ? 'bg-white/20 hover:bg-white/30' : 'bg-[var(--bg-hover)] hover:bg-[var(--bg-active)]'}`}
                      onClick={() => toggleCollapse(node.id)}>
                      {collapsed ? '+' + childCount : <Minus size={14} />}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
      {layout && (
        <div className="shrink-0 flex items-center justify-between flex-wrap gap-1 px-3 py-2 border-t border-[var(--border-subtle)] text-xs">
          <span className="text-[var(--text-muted)]">핀치로 확대 · 드래그로 이동 · 주제 클릭으로 집중</span>
          <div className="flex items-center gap-1">
            <button title="모두 펼치고 화면 맞춤" className="p-2 rounded-lg hover:bg-[var(--bg-hover)]"
              onClick={() => collapsedIds.size ? setCollapsedIds(new Set()) : camera.fit()}><RotateCcw size={15} /></button>
            <button title="축소" className="p-2 rounded-lg hover:bg-[var(--bg-hover)]" onClick={() => camera.zoom(0.8)}><ZoomOut size={16} /></button>
            <button ref={camera.percent} title="100%로 보기" className="w-12 font-medium tabular-nums" onClick={camera.reset} />
            <button title="확대" className="p-2 rounded-lg hover:bg-[var(--bg-hover)]" onClick={() => camera.zoom(1.25)}><ZoomIn size={16} /></button>
            <button className="flex items-center gap-1.5 px-2 py-1.5 rounded-lg hover:bg-[var(--bg-hover)]" onClick={() => camera.fit()}>
              <Maximize2 size={14} />전체 보기
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
