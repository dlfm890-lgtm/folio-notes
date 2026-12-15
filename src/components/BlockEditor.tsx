import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Plus,
  GripVertical,
  ChevronRight,
  ChevronDown,
  Copy,
  Check,
  Trash2,
  ImagePlus,
  ArrowUp,
  ArrowDown,
  FileText,
  Bold,
  Italic,
  Strikethrough,
  Code,
  Link2,
} from 'lucide-react';
import { Block, BlockType, PageDoc } from '../types';
import {
  blocksToMarkdown,
  createBlock,
  markdownToBlocks,
  resolveAssetUrl,
} from '../utils/markdown';
import {
  CALLOUT_EMOJIS,
  CODE_LANGUAGES,
  PAGE_TEMPLATES,
  SLASH_COMMANDS,
  SlashCommandItem,
} from '../constants/presets';
import { storage } from '../utils/storage';
import { fmtShortcut } from '../utils/platform';
import { InlineMarkdown } from './InlineMarkdown';

interface BlockEditorProps {
  pageId: string;
  markdown: string;
  allPages?: PageDoc[];
  childPages?: PageDoc[];
  backlinks?: PageDoc[];
  fontStyle?: 'sans' | 'serif' | 'mono';
  fullWidth?: boolean;
  compact?: boolean;
  focusTrigger?: number;
  onChangeMarkdown: (nextMarkdown: string) => void;
  onCreateSubpage?: () => void;
  onSelectPage?: (id: string) => void;
  onOpenWikiLink?: (title: string) => void;
  onStartDictation?: () => void;
  onOpenAI?: () => void;
  onFocusBlockChange?: (blockIndex: number | null) => void;
}

interface SlashMenuState {
  blockId: string;
  query: string;
  selectedIdx: number;
}

interface FormatToolbarState {
  blockId: string;
  start: number;
  end: number;
  top: number;
  left: number;
}

const AutoTextarea: React.FC<
  React.TextareaHTMLAttributes<HTMLTextAreaElement> & {
    innerRef?: (el: HTMLTextAreaElement | null) => void;
  }
> = ({ innerRef, value, className, style, ...rest }) => {
  const localRef = useRef<HTMLTextAreaElement | null>(null);

  useLayoutEffect(() => {
    const el = localRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);

  return (
    <textarea
      ref={(el) => {
        localRef.current = el;
        innerRef?.(el);
      }}
      rows={1}
      value={value}
      className={className}
      style={{ overflow: 'hidden', resize: 'none', ...style }}
      {...rest}
    />
  );
};

const HighlightedCode: React.FC<{ code: string }> = ({ code }) => {
  const tokenRegex =
    /(\/\/.*$|#.*$|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\b(?:const|let|var|function|return|import|export|from|if|else|for|while|async|await|type|interface|class|def|try|catch|true|false|null|undefined)\b|\b\d+(?:\.\d+)?\b)/gm;

  const lines = (code || '').split('\n');
  return (
    <>
      {lines.map((line, lIdx) => {
        const parts: React.ReactNode[] = [];
        let last = 0;
        let m: RegExpExecArray | null;
        tokenRegex.lastIndex = 0;
        let k = 0;
        while ((m = tokenRegex.exec(line)) !== null) {
          if (m.index > last) parts.push(line.slice(last, m.index));
          const tok = m[0];
          let cls = 'text-purple-600 dark:text-purple-400 font-medium';
          if (tok.startsWith('//') || tok.startsWith('#')) {
            cls = 'text-[var(--text-muted)] italic';
          } else if (tok.startsWith('"') || tok.startsWith("'") || tok.startsWith('`')) {
            cls = 'text-emerald-600 dark:text-emerald-400';
          } else if (/^\d/.test(tok)) {
            cls = 'text-amber-600 dark:text-amber-400';
          }
          parts.push(
            <span key={k++} className={cls}>
              {tok}
            </span>
          );
          last = tokenRegex.lastIndex;
        }
        if (last < line.length) parts.push(line.slice(last));
        return (
          <div key={lIdx} className="min-h-[1.45em]">
            {parts.length > 0 ? parts : ' '}
          </div>
        );
      })}
    </>
  );
};

export const BlockEditor: React.FC<BlockEditorProps> = ({
  pageId,
  markdown,
  allPages = [],
  childPages = [],
  backlinks = [],
  fontStyle = 'sans',
  fullWidth = false,
  compact = false,
  focusTrigger = 0,
  onChangeMarkdown,
  onCreateSubpage,
  onSelectPage,
  onOpenWikiLink,
  onStartDictation,
  onOpenAI,
  onFocusBlockChange,
}) => {
  const [blocks, setBlocks] = useState<Block[]>(() => markdownToBlocks(markdown));
  const lastSerializedRef = useRef<string>(markdown);
  const lastPageIdRef = useRef<string>(pageId);

  const [focusedBlockId, setFocusedBlockId] = useState<string | null>(null);
  const [slashMenu, setSlashMenu] = useState<SlashMenuState | null>(null);
  const [wikiMenu, setWikiMenu] = useState<SlashMenuState | null>(null);
  const [blockMenuId, setBlockMenuId] = useState<string | null>(null);
  const [calloutPickerId, setCalloutPickerId] = useState<string | null>(null);
  const [copiedCodeId, setCopiedCodeId] = useState<string | null>(null);
  const [draggedBlockId, setDraggedBlockId] = useState<string | null>(null);
  const [dragOverBlockId, setDragOverBlockId] = useState<string | null>(null);
  const [formatBar, setFormatBar] = useState<FormatToolbarState | null>(null);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [pdfExpanded, setPdfExpanded] = useState(true);
  const [pdfTall, setPdfTall] = useState(false);

  const attachedPdfs = useMemo(() => {
    const found: Array<{ name: string; relPath: string }> = [];
    const seen = new Set<string>();
    const rx = /\[([^\]]*)\]\((_assets\/[^\s)]+\.pdf)\)/gi;
    let m: RegExpExecArray | null;
    while ((m = rx.exec(markdown || '')) !== null) {
      const relPath = m[2];
      if (seen.has(relPath)) continue;
      seen.add(relPath);
      const name = (m[1] || relPath.split('/').pop() || '문서.pdf').replace(/^📎\s*원본 문서 첨부:\s*/i, '').trim();
      found.push({ name, relPath });
    }
    return found;
  }, [markdown]);
  const [selectedBlockIds, setSelectedBlockIds] = useState<string[]>([]);
  const [editingToggleId, setEditingToggleId] = useState<string | null>(null);
  const [zoomedBlockId, setZoomedBlockId] = useState<string | null>(null);
  const lastSelectedAnchorRef = useRef<string | null>(null);

  const inputRefs = useRef<Record<string, HTMLTextAreaElement | null>>({});
  const pendingFocusRef = useRef<{ id: string; caret?: 'start' | 'end' } | null>(null);
  const undoStackRef = useRef<Block[][]>([]);
  const redoStackRef = useRef<Block[][]>([]);

  // Sync blocks when switching page OR when markdown was edited externally (e.g. raw .md editor)
  useEffect(() => {
    if (pageId !== lastPageIdRef.current || markdown !== lastSerializedRef.current) {
      if (pageId !== lastPageIdRef.current) {
        undoStackRef.current = [];
        redoStackRef.current = [];
      }
      lastPageIdRef.current = pageId;
      lastSerializedRef.current = markdown;
      setBlocks(markdownToBlocks(markdown));
      setFocusedBlockId(null);
      setSlashMenu(null);
      setBlockMenuId(null);
      setFormatBar(null);
      setSelectedBlockIds([]);
      setZoomedBlockId(null);
    }
  }, [pageId, markdown]);

  // Focus first block when user presses Enter in Page Title
  useEffect(() => {
    if (focusTrigger > 0 && blocks.length > 0) {
      focusBlock(blocks[0].id, 'start');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusTrigger]);

  // Apply pending focus after state commit
  useEffect(() => {
    if (!pendingFocusRef.current) return;
    const { id, caret } = pendingFocusRef.current;
    pendingFocusRef.current = null;
    setFocusedBlockId(id);
    requestAnimationFrame(() => {
      const el = inputRefs.current[id];
      if (!el) return;
      el.focus();
      const pos = caret === 'start' ? 0 : el.value.length;
      el.setSelectionRange(pos, pos);
    });
  }, [blocks]);

  const commitBlocks = (updater: (prev: Block[]) => Block[], recordHistory = true) => {
    setBlocks((prev) => {
      const next = updater(prev);
      const safeNext = next.length > 0 ? next : [createBlock('paragraph', '')];
      if (recordHistory) {
        undoStackRef.current = [...undoStackRef.current.slice(-40), prev];
        redoStackRef.current = [];
      }
      const serialized = blocksToMarkdown(safeNext);
      lastSerializedRef.current = serialized;
      onChangeMarkdown(serialized);
      return safeNext;
    });
  };

  const handleUndo = () => {
    const prevSnapshot = undoStackRef.current.pop();
    if (!prevSnapshot) return false;
    setBlocks((cur) => {
      redoStackRef.current.push(cur);
      const serialized = blocksToMarkdown(prevSnapshot);
      lastSerializedRef.current = serialized;
      onChangeMarkdown(serialized);
      return prevSnapshot;
    });
    return true;
  };

  const handleRedo = () => {
    const nextSnapshot = redoStackRef.current.pop();
    if (!nextSnapshot) return false;
    setBlocks((cur) => {
      undoStackRef.current.push(cur);
      const serialized = blocksToMarkdown(nextSnapshot);
      lastSerializedRef.current = serialized;
      onChangeMarkdown(serialized);
      return nextSnapshot;
    });
    return true;
  };

  const focusBlock = (id: string, caret: 'start' | 'end' = 'end') => {
    setFocusedBlockId(id);
    const idx = blocks.findIndex((b) => b.id === id);
    onFocusBlockChange?.(idx >= 0 ? idx : null);
    requestAnimationFrame(() => {
      const el = inputRefs.current[id];
      if (!el) return;
      el.focus();
      const pos = caret === 'start' ? 0 : el.value.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const filteredSlashCommands = useMemo<SlashCommandItem[]>(() => {
    if (!slashMenu) return [];
    const q = slashMenu.query.trim().toLowerCase();
    if (!q) return SLASH_COMMANDS;
    return SLASH_COMMANDS.filter(
      (cmd) =>
        cmd.label.toLowerCase().includes(q) ||
        cmd.description.toLowerCase().includes(q) ||
        cmd.keywords.some((k) => k.toLowerCase().includes(q))
    );
  }, [slashMenu]);

  const filteredWikiPages = useMemo<PageDoc[]>(() => {
    if (!wikiMenu) return [];
    const q = wikiMenu.query.trim().toLowerCase();
    const candidates = allPages.filter((p) => !p.isTrashed && p.id !== pageId);
    if (!q) return candidates.slice(0, 8);
    return candidates
      .filter((p) => (p.title || '제목 없음').toLowerCase().includes(q))
      .slice(0, 8);
  }, [wikiMenu, allPages, pageId]);

  const updateBlock = (id: string, patch: Partial<Block>) => {
    commitBlocks((prev) =>
      prev.map((b) => (b.id === id ? { ...b, ...patch } : b))
    );
  };

  const insertBlockAfter = (
    afterId: string,
    type: BlockType = 'paragraph',
    content = '',
    extra: Partial<Block> = {}
  ) => {
    const newBlk = createBlock(type, content, extra);
    pendingFocusRef.current = { id: newBlk.id, caret: 'start' };
    commitBlocks((prev) => {
      const idx = prev.findIndex((b) => b.id === afterId);
      if (idx < 0) return [...prev, newBlk];
      const copy = [...prev];
      copy.splice(idx + 1, 0, newBlk);
      return copy;
    });
    return newBlk.id;
  };

  const deleteBlock = (id: string) => {
    commitBlocks((prev) => {
      const idx = prev.findIndex((b) => b.id === id);
      if (prev.length <= 1) {
        const fresh = createBlock('paragraph', '');
        pendingFocusRef.current = { id: fresh.id, caret: 'start' };
        return [fresh];
      }
      const nextFocus = prev[Math.max(0, idx - 1)];
      if (nextFocus) {
        pendingFocusRef.current = { id: nextFocus.id, caret: 'end' };
      }
      return prev.filter((b) => b.id !== id);
    });
  };

  const duplicateBlock = (id: string) => {
    commitBlocks((prev) => {
      const idx = prev.findIndex((b) => b.id === id);
      if (idx < 0) return prev;
      const clone: Block = {
        ...prev[idx],
        id: createBlock().id,
      };
      const copy = [...prev];
      copy.splice(idx + 1, 0, clone);
      return copy;
    });
  };

  const isOutlinerList = (b: Block) =>
    b.type === 'bullet' || b.type === 'numbered' || b.type === 'todo';

  const getSubtreeEnd = (list: Block[], startIdx: number): number => {
    const startBlk = list[startIdx];
    if (!startBlk || !isOutlinerList(startBlk)) return startIdx;
    const baseIndent = startBlk.indent || 0;
    let end = startIdx;
    for (let i = startIdx + 1; i < list.length; i++) {
      if (isOutlinerList(list[i]) && (list[i].indent || 0) > baseIndent) {
        end = i;
      } else {
        break;
      }
    }
    return end;
  };

  const moveBlock = (id: string, delta: -1 | 1) => {
    commitBlocks((prev) => {
      const start = prev.findIndex((b) => b.id === id);
      if (start < 0) return prev;
      const end = getSubtreeEnd(prev, start);
      const count = end - start + 1;

      if (delta === -1) {
        if (start === 0) return prev;
        const myIndent = prev[start].indent || 0;
        let target = start - 1;
        // Skip over previous sibling's subtree if moving up
        if (isOutlinerList(prev[start]) && isOutlinerList(prev[target])) {
          while (target > 0 && isOutlinerList(prev[target]) && (prev[target].indent || 0) > myIndent) {
            target--;
          }
        }
        const copy = [...prev];
        const subtree = copy.splice(start, count);
        copy.splice(target, 0, ...subtree);
        return copy;
      } else {
        if (end >= prev.length - 1) return prev;
        const nextIdx = end + 1;
        const nextEnd = getSubtreeEnd(prev, nextIdx);
        const copy = [...prev];
        const subtree = copy.splice(start, count);
        const insertAt = nextEnd - count + 1;
        copy.splice(insertAt, 0, ...subtree);
        return copy;
      }
    });
  };

  const indentOutlinerBlock = (id: string, delta: 1 | -1) => {
    commitBlocks((prev) => {
      const idx = prev.findIndex((b) => b.id === id);
      if (idx < 0) return prev;
      const cur = prev[idx];
      if (!isOutlinerList(cur)) {
        if (delta === 1 && cur.type === 'paragraph') {
          const prevBlk = idx > 0 ? prev[idx - 1] : null;
          const nextIndent = prevBlk && isOutlinerList(prevBlk) ? Math.min(6, (prevBlk.indent || 0) + 1) : 1;
          return prev.map((b, i) => (i === idx ? { ...b, type: 'bullet', indent: nextIndent } : b));
        }
        return prev;
      }
      const curIndent = cur.indent || 0;
      const prevBlk = idx > 0 ? prev[idx - 1] : null;
      const maxIndent =
        prevBlk && isOutlinerList(prevBlk) ? Math.min(6, (prevBlk.indent || 0) + 1) : 0;
      const nextIndent =
        delta === 1 ? Math.min(maxIndent, curIndent + 1) : Math.max(0, curIndent - 1);
      if (nextIndent === curIndent) return prev;

      const diff = nextIndent - curIndent;
      const end = getSubtreeEnd(prev, idx);
      return prev.map((b, i) => {
        if (i < idx || i > end) return b;
        return { ...b, indent: Math.max(0, Math.min(6, (b.indent || 0) + diff)) };
      });
    });
  };

  const reorderBlock = (sourceId: string, targetId: string) => {
    if (sourceId === targetId) return;
    commitBlocks((prev) => {
      const from = prev.findIndex((b) => b.id === sourceId);
      const to = prev.findIndex((b) => b.id === targetId);
      if (from < 0 || to < 0) return prev;
      const copy = [...prev];
      const [item] = copy.splice(from, 1);
      copy.splice(to, 0, item);
      return copy;
    });
  };

  const applySlashCommand = async (blockId: string, item: SlashCommandItem) => {
    setSlashMenu(null);
    const current = blocks.find((b) => b.id === blockId);
    // Strip trailing /query from block text
    const cleanedText = (current?.content || '').replace(/\/[^\s/]*$/, '').trimEnd();

    if (item.type === 'subpage') {
      updateBlock(blockId, { content: cleanedText });
      onCreateSubpage?.();
      return;
    }

    if (item.type === 'dictation') {
      updateBlock(blockId, { content: cleanedText });
      onStartDictation?.();
      return;
    }

    if (item.type === 'ai') {
      updateBlock(blockId, { content: cleanedText });
      onOpenAI?.();
      return;
    }

    if (item.type === 'template_kpt' || item.type === 'template_book') {
      const tplId = item.type === 'template_kpt' ? 'kpt' : 'book';
      const tpl = PAGE_TEMPLATES.find((t) => t.id === tplId);
      if (tpl) {
        const tplBlocks = markdownToBlocks(tpl.content);
        commitBlocks((prev) => {
          const idx = prev.findIndex((b) => b.id === blockId);
          if (idx < 0) return [...prev, ...tplBlocks];
          const copy = [...prev];
          copy.splice(idx, 1, ...tplBlocks);
          return copy;
        });
      }
      return;
    }

    if (item.type === 'table') {
      updateBlock(blockId, {
        type: 'table',
        content: '',
        rows: [
          ['항목', '내용', '비고'],
          ['', '', ''],
          ['', '', ''],
        ],
      });
      return;
    }

    if (item.type === 'bookmark') {
      updateBlock(blockId, {
        type: 'bookmark',
        content: '',
        bookmarkUrl: 'https://',
        bookmarkTitle: '',
      });
      return;
    }

    if (item.type === 'image') {
      const picked = await storage.pickImage();
      if (picked) {
        if (cleanedText) {
          updateBlock(blockId, { content: cleanedText });
          insertBlockAfter(blockId, 'image', '', {
            imageUrl: picked.relativePath,
            caption: '',
          });
        } else {
          updateBlock(blockId, {
            type: 'image',
            content: '',
            imageUrl: picked.relativePath,
            caption: '',
          });
        }
      } else {
        updateBlock(blockId, { content: cleanedText });
      }
      return;
    }

    if (item.type === 'divider') {
      updateBlock(blockId, { type: 'divider', content: '' });
      insertBlockAfter(blockId, 'paragraph', '');
      return;
    }

    const extra: Partial<Block> = {};
    if (item.type === 'todo') extra.checked = false;
    if (item.type === 'callout') extra.calloutIcon = '💡';
    if (item.type === 'code') extra.language = 'typescript';
    if (item.type === 'toggle') {
      extra.isOpen = true;
      extra.toggleBody = '';
    }

    updateBlock(blockId, {
      type: item.type,
      content: cleanedText,
      ...extra,
    });
    focusBlock(blockId, 'end');
  };

  const applyInlineFormat = (
    blockId: string,
    wrapLeft: string,
    wrapRight: string,
    start?: number,
    end?: number
  ) => {
    const el = inputRefs.current[blockId];
    const blk = blocks.find((b) => b.id === blockId);
    if (!blk) return;
    const s = start ?? el?.selectionStart ?? 0;
    const e = end ?? el?.selectionEnd ?? 0;
    if (s === e) return;

    const selected = blk.content.slice(s, e);
    const nextContent =
      blk.content.slice(0, s) + wrapLeft + selected + wrapRight + blk.content.slice(e);
    updateBlock(blockId, { content: nextContent });
    setFormatBar(null);

    requestAnimationFrame(() => {
      const target = inputRefs.current[blockId];
      if (!target) return;
      target.focus();
      target.setSelectionRange(s + wrapLeft.length, e + wrapLeft.length);
    });
  };

  const handleTextChange = (block: Block, value: string) => {
    // Markdown live shortcuts on paragraph blocks
    if (block.type === 'paragraph') {
      const shortcutRules: Array<[RegExp, BlockType, Partial<Block>?]> = [
        [/^#\s$/, 'h1'],
        [/^##\s$/, 'h2'],
        [/^###\s$/, 'h3'],
        [/^[-*]\s$/, 'bullet'],
        [/^1\.\s$/, 'numbered'],
        [/^\[\]\s$/, 'todo', { checked: false }],
        [/^\[ \]\s$/, 'todo', { checked: false }],
        [/^\[x\]\s$/i, 'todo', { checked: true }],
        [/^>\s$/, 'quote'],
        [/^---$/, 'divider'],
        [/^```$/, 'code', { language: 'typescript' }],
      ];

      for (const [pattern, targetType, extra] of shortcutRules) {
        if (pattern.test(value)) {
          setSlashMenu(null);
          updateBlock(block.id, { type: targetType, content: '', ...extra });
          if (targetType === 'divider') {
            insertBlockAfter(block.id, 'paragraph', '');
          } else {
            focusBlock(block.id, 'start');
          }
          return;
        }
      }
    }

    updateBlock(block.id, { content: value });

    // Check slash command trigger: "/" at start or preceded by space
    const slashMatch = value.match(/(?:^|\s)\/([^\s/]*)$/);
    if (slashMatch && block.type !== 'code') {
      setSlashMenu({
        blockId: block.id,
        query: slashMatch[1] || '',
        selectedIdx: 0,
      });
      setWikiMenu(null);
    } else if (slashMenu?.blockId === block.id) {
      setSlashMenu(null);
    }

    // Check wiki link trigger: "[["
    const wikiMatch = value.match(/\[\[([^\]]*)$/);
    if (wikiMatch && block.type !== 'code') {
      setWikiMenu({
        blockId: block.id,
        query: wikiMatch[1] || '',
        selectedIdx: 0,
      });
    } else if (wikiMenu?.blockId === block.id) {
      setWikiMenu(null);
    }
  };

  const applyWikiLink = (blockId: string, pageTitle: string) => {
    const blk = blocks.find((b) => b.id === blockId);
    if (!blk) return;
    const next = blk.content.replace(/\[\[[^\]]*$/, `[[${pageTitle}]] `);
    updateBlock(blockId, { content: next });
    setWikiMenu(null);
    focusBlock(blockId, 'end');
  };

  const handleKeyDown = (
    e: React.KeyboardEvent<HTMLTextAreaElement>,
    block: Block,
    index: number
  ) => {
    // CRITICAL for Korean Hangul IME: never intercept Enter/Backspace/Arrows during active composition!
    if (e.nativeEvent.isComposing || e.keyCode === 229) return;

    // Slash menu keyboard navigation
    if (slashMenu && slashMenu.blockId === block.id && filteredSlashCommands.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSlashMenu((prev) =>
          prev
            ? { ...prev, selectedIdx: (prev.selectedIdx + 1) % filteredSlashCommands.length }
            : null
        );
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSlashMenu((prev) =>
          prev
            ? {
                ...prev,
                selectedIdx:
                  (prev.selectedIdx - 1 + filteredSlashCommands.length) %
                  filteredSlashCommands.length,
              }
            : null
        );
        return;
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        applySlashCommand(block.id, filteredSlashCommands[slashMenu.selectedIdx]);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setSlashMenu(null);
        return;
      }
    }

    // Wiki-link [[ autocomplete navigation
    if (wikiMenu && wikiMenu.blockId === block.id && filteredWikiPages.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setWikiMenu((prev) =>
          prev ? { ...prev, selectedIdx: (prev.selectedIdx + 1) % filteredWikiPages.length } : null
        );
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setWikiMenu((prev) =>
          prev
            ? {
                ...prev,
                selectedIdx:
                  (prev.selectedIdx - 1 + filteredWikiPages.length) % filteredWikiPages.length,
              }
            : null
        );
        return;
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        const chosen = filteredWikiPages[wikiMenu.selectedIdx];
        if (chosen) applyWikiLink(block.id, chosen.title || '제목 없음');
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setWikiMenu(null);
        return;
      }
    }

    // Block-level Undo/Redo (Cmd+Z / Cmd+Shift+Z)
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
      if (e.shiftKey) {
        if (handleRedo()) {
          e.preventDefault();
          return;
        }
      } else if (undoStackRef.current.length > 0) {
        if (handleUndo()) {
          e.preventDefault();
          return;
        }
      }
    }

    // Inline formatting shortcuts (Cmd+B, Cmd+I, Cmd+E, Cmd+Shift+S)
    if ((e.metaKey || e.ctrlKey) && block.type !== 'code') {
      const k = e.key.toLowerCase();
      if (k === 'b') {
        e.preventDefault();
        applyInlineFormat(block.id, '**', '**');
        return;
      }
      if (k === 'i') {
        e.preventDefault();
        applyInlineFormat(block.id, '*', '*');
        return;
      }
      if (k === 'e') {
        e.preventDefault();
        applyInlineFormat(block.id, '`', '`');
        return;
      }
      if (e.shiftKey && k === 's') {
        e.preventDefault();
        applyInlineFormat(block.id, '~~', '~~');
        return;
      }
    }

    // Outliner shortcuts: Tab / Shift+Tab (indent/outdent), Option+Up/Down (move subtree), Cmd+. (fold/unfold)
    if (block.type !== 'code') {
      if (e.key === 'Tab') {
        e.preventDefault();
        indentOutlinerBlock(block.id, e.shiftKey ? -1 : 1);
        return;
      }
      if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
        e.preventDefault();
        moveBlock(block.id, e.key === 'ArrowUp' ? -1 : 1);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key === '.') {
        const end = getSubtreeEnd(blocks, index);
        if (end > index) {
          e.preventDefault();
          updateBlock(block.id, { collapsed: !block.collapsed });
          return;
        }
      }
    }

    // Code block: allow normal Enter and Tab indentation
    if (block.type === 'code') {
      if (e.key === 'Tab') {
        e.preventDefault();
        const el = e.currentTarget;
        const s = el.selectionStart;
        const end = el.selectionEnd;
        const next = block.content.slice(0, s) + '  ' + block.content.slice(end);
        updateBlock(block.id, { content: next });
        requestAnimationFrame(() => el.setSelectionRange(s + 2, s + 2));
      }
      return;
    }

    // Enter creates new block (Shift+Enter inserts soft newline inside callout/quote/paragraph)
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      setFormatBar(null);
      const el = e.currentTarget;
      const pos = el.selectionStart;

      // Empty list/todo/quote -> outdent first if nested, otherwise revert to paragraph
      if (
        block.content === '' &&
        ['bullet', 'numbered', 'todo', 'quote'].includes(block.type)
      ) {
        if ((block.indent || 0) > 0) {
          updateBlock(block.id, { indent: (block.indent || 0) - 1 });
        } else {
          updateBlock(block.id, { type: 'paragraph', indent: 0 });
        }
        return;
      }

      const before = block.content.slice(0, pos);
      const after = block.content.slice(pos);
      const continueType: BlockType = ['bullet', 'numbered', 'todo'].includes(block.type)
        ? block.type
        : 'paragraph';

      const newBlk = createBlock(continueType, after, {
        ...(continueType === 'todo' ? { checked: false } : {}),
        ...(isOutlinerList(block) ? { indent: block.indent || 0 } : {}),
      });
      pendingFocusRef.current = { id: newBlk.id, caret: 'start' };

      commitBlocks((prev) => {
        const copy = prev.map((b) => (b.id === block.id ? { ...b, content: before } : b));
        copy.splice(index + 1, 0, newBlk);
        return copy;
      });
      return;
    }

    // Backspace at position 0
    if (e.key === 'Backspace' && e.currentTarget.selectionStart === 0 && e.currentTarget.selectionEnd === 0) {
      if (block.type !== 'paragraph') {
        e.preventDefault();
        updateBlock(block.id, { type: 'paragraph' });
        return;
      }
      if (index > 0) {
        const prevBlk = blocks[index - 1];
        if (prevBlk.type === 'divider' || prevBlk.type === 'image') {
          e.preventDefault();
          deleteBlock(prevBlk.id);
          return;
        }
        if (block.content === '') {
          e.preventDefault();
          deleteBlock(block.id);
          return;
        }
        if (!['code', 'toggle'].includes(prevBlk.type)) {
          e.preventDefault();
          const mergeOffset = prevBlk.content.length;
          commitBlocks((prev) => {
            const copy = prev
              .map((b) =>
                b.id === prevBlk.id
                  ? { ...b, content: prevBlk.content + block.content }
                  : b
              )
              .filter((b) => b.id !== block.id);
            return copy;
          });
          setFocusedBlockId(prevBlk.id);
          requestAnimationFrame(() => {
            const target = inputRefs.current[prevBlk.id];
            if (target) {
              target.focus();
              target.setSelectionRange(mergeOffset, mergeOffset);
            }
          });
        }
      }
      return;
    }

    // ArrowUp / ArrowDown across blocks
    if (e.key === 'ArrowUp' && index > 0 && e.currentTarget.selectionStart === 0) {
      e.preventDefault();
      const prevBlk = blocks[index - 1];
      if (prevBlk && prevBlk.type !== 'divider' && prevBlk.type !== 'image') {
        focusBlock(prevBlk.id, 'end');
      }
    } else if (
      e.key === 'ArrowDown' &&
      index < blocks.length - 1 &&
      e.currentTarget.selectionEnd === block.content.length
    ) {
      e.preventDefault();
      const nextBlk = blocks[index + 1];
      if (nextBlk && nextBlk.type !== 'divider' && nextBlk.type !== 'image') {
        focusBlock(nextBlk.id, 'start');
      }
    }
  };

  // Clipboard image paste (Cmd+V screenshot or copied image)
  const handlePaste = async (
    e: React.ClipboardEvent,
    afterBlockId: string
  ) => {
    const items = Array.from(e.clipboardData.items || []);
    const imageItem = items.find((it) => it.type.startsWith('image/'));
    if (!imageItem) return;
    const file = imageItem.getAsFile();
    if (!file) return;
    e.preventDefault();
    const saved = await storage.saveImageFile(file);
    insertBlockAfter(afterBlockId, 'image', '', {
      imageUrl: saved.relativePath,
      caption: '',
    });
  };

  // Drag & drop external image file from macOS Finder onto editor
  const handleFileDrop = async (e: React.DragEvent) => {
    const files = Array.from(e.dataTransfer.files || []);
    const imgFile = files.find((f) => f.type.startsWith('image/'));
    if (!imgFile) return;
    e.preventDefault();
    const saved = await storage.saveImageFile(imgFile);
    const lastId = blocks[blocks.length - 1]?.id;
    if (lastId) {
      insertBlockAfter(lastId, 'image', '', {
        imageUrl: saved.relativePath,
        caption: imgFile.name.replace(/\.[^.]+$/, ''),
      });
    }
  };

  const handleSelectText = (
    e: React.SyntheticEvent<HTMLTextAreaElement>,
    blockId: string
  ) => {
    const el = e.currentTarget;
    if (el.selectionStart !== el.selectionEnd) {
      const rect = el.getBoundingClientRect();
      setFormatBar({
        blockId,
        start: el.selectionStart,
        end: el.selectionEnd,
        top: Math.max(54, rect.top - 42),
        left: Math.min(window.innerWidth - 240, Math.max(16, rect.left + 20)),
      });
    } else if (formatBar?.blockId === blockId) {
      setFormatBar(null);
    }
  };

  const getNumberedIndex = (idx: number): number => {
    let count = 1;
    for (let i = idx - 1; i >= 0; i--) {
      if (blocks[i].type === 'numbered') count++;
      else break;
    }
    return count;
  };

  const textStyleByType: Record<string, string> = {
    h1: 'text-[26px] font-bold leading-snug tracking-tight pt-3 pb-0.5',
    h2: 'text-[21px] font-semibold leading-snug tracking-tight pt-2.5 pb-0.5',
    h3: 'text-[17px] font-semibold leading-snug pt-1.5',
    paragraph: 'text-[15.5px] leading-[1.68]',
    bullet: 'text-[15.5px] leading-[1.68]',
    numbered: 'text-[15.5px] leading-[1.68]',
    todo: 'text-[15.5px] leading-[1.68]',
    quote: 'text-[15.5px] leading-[1.68] italic',
    callout: 'text-[14.5px] leading-[1.65]',
    toggle: 'text-[15.5px] font-medium leading-[1.6]',
  };

  const placeholderByType: Record<string, string> = {
    h1: '제목 1',
    h2: '제목 2',
    h3: '제목 3',
    paragraph: "'/' 를 입력해 블록 명령어 열기...",
    bullet: '목록 항목...',
    numbered: '목록 항목...',
    todo: '할 일을 입력하세요...',
    quote: '인용문을 입력하세요...',
    callout: '강조할 내용을 입력하세요...',
    toggle: '토글 제목...',
  };

  const containerWidthCls = compact
    ? 'pl-11 pr-6 pb-20'
    : fullWidth
    ? 'max-w-[1140px] mx-auto px-12 pb-36'
    : 'max-w-[780px] mx-auto px-12 pb-36';

  const fontCls =
    fontStyle === 'serif'
      ? 'folio-font-serif'
      : fontStyle === 'mono'
      ? 'folio-font-mono'
      : 'folio-font-sans';

  const todoStats = useMemo(() => {
    const todos = blocks.filter((b) => b.type === 'todo');
    if (todos.length === 0) return null;
    const done = todos.filter((b) => b.checked).length;
    return { total: todos.length, done, pct: Math.round((done / todos.length) * 100) };
  }, [blocks]);

  const { charCount, charNoSpaceCount, wordCount } = useMemo(() => {
    const joined = blocks.map((b) => b.content || '').join(' ');
    const chars = blocks.reduce((acc, b) => acc + (b.content || '').length, 0);
    const noSpace = blocks.reduce(
      (acc, b) => acc + (b.content || '').replace(/\s+/g, '').length,
      0
    );
    const words = joined.trim() ? joined.trim().split(/\s+/).length : 0;
    return { charCount: chars, charNoSpaceCount: noSpace, wordCount: words };
  }, [blocks]);

  const visibleBlockEntries = useMemo(() => {
    // 1. Determine active zoom range (Workflowy-style Zoom-in)
    let startRange = 0;
    let endRange = blocks.length - 1;
    let baseZoomIndent = 0;

    if (zoomedBlockId) {
      const zIdx = blocks.findIndex((b) => b.id === zoomedBlockId);
      if (zIdx >= 0) {
        startRange = zIdx;
        endRange = getSubtreeEnd(blocks, zIdx);
        baseZoomIndent = blocks[zIdx].indent || 0;
      }
    }

    // 2. Skip descendants of any collapsed outliner parent
    const result: Array<{
      block: Block;
      index: number;
      hasChildren: boolean;
      childCount: number;
      displayIndent: number;
    }> = [];

    let skipUntil = -1;
    for (let i = startRange; i <= endRange; i++) {
      if (i <= skipUntil) continue;
      const b = blocks[i];
      const subEnd = getSubtreeEnd(blocks, i);
      const childCount = subEnd - i;
      const hasChildren = childCount > 0;
      const displayIndent = isOutlinerList(b)
        ? Math.max(0, (b.indent || 0) - baseZoomIndent)
        : 0;
      result.push({ block: b, index: i, hasChildren, childCount, displayIndent });
      if (hasChildren && b.collapsed) {
        skipUntil = subEnd;
      }
    }
    return result;
  }, [blocks, zoomedBlockId]);

  const zoomedBlock = useMemo(
    () => (zoomedBlockId ? blocks.find((b) => b.id === zoomedBlockId) || null : null),
    [blocks, zoomedBlockId]
  );

  return (
    <div
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) e.preventDefault();
      }}
      onDrop={handleFileDrop}
      className={`${containerWidthCls} ${fontCls} relative`}
    >
      {/* Floating Inline Formatting Toolbar */}
      {formatBar && (
        <div
          style={{ top: formatBar.top, left: formatBar.left }}
          onMouseDown={(e) => e.preventDefault()}
          className="fixed z-50 flex items-center gap-0.5 px-1.5 py-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] shadow-xl"
        >
          <button
            type="button"
            onClick={() => applyInlineFormat(formatBar.blockId, '**', '**', formatBar.start, formatBar.end)}
            className="p-1.5 rounded hover:bg-[var(--bg-hover)]"
            title={`굵게 (${fmtShortcut('Cmd+B')})`}
          >
            <Bold size={14} />
          </button>
          <button
            type="button"
            onClick={() => applyInlineFormat(formatBar.blockId, '*', '*', formatBar.start, formatBar.end)}
            className="p-1.5 rounded hover:bg-[var(--bg-hover)]"
            title={`기울임 (${fmtShortcut('Cmd+I')})`}
          >
            <Italic size={14} />
          </button>
          <button
            type="button"
            onClick={() => applyInlineFormat(formatBar.blockId, '~~', '~~', formatBar.start, formatBar.end)}
            className="p-1.5 rounded hover:bg-[var(--bg-hover)]"
            title={`취소선 (${fmtShortcut('Cmd+Shift+S')})`}
          >
            <Strikethrough size={14} />
          </button>
          <button
            type="button"
            onClick={() => applyInlineFormat(formatBar.blockId, '`', '`', formatBar.start, formatBar.end)}
            className="p-1.5 rounded hover:bg-[var(--bg-hover)]"
            title={`인라인 코드 (${fmtShortcut('Cmd+E')})`}
          >
            <Code size={14} />
          </button>
          <button
            type="button"
            onClick={() => applyInlineFormat(formatBar.blockId, '==', '==', formatBar.start, formatBar.end)}
            className="px-1.5 py-1 rounded hover:bg-[var(--bg-hover)] text-[12px] font-semibold bg-amber-300/40 dark:bg-amber-400/25"
            title="형광펜 강조 (==텍스트==)"
          >
            형광
          </button>
          <button
            type="button"
            onClick={() => applyInlineFormat(formatBar.blockId, '$', '$', formatBar.start, formatBar.end)}
            className="px-1.5 py-1 rounded hover:bg-[var(--bg-hover)] text-[12px] font-mono"
            title="인라인 수식 ($수식$)"
          >
            $x$
          </button>
          <button
            type="button"
            onClick={() => applyInlineFormat(formatBar.blockId, '[', '](https://)', formatBar.start, formatBar.end)}
            className="p-1.5 rounded hover:bg-[var(--bg-hover)]"
            title="링크 추가"
          >
            <Link2 size={14} />
          </button>
        </div>
      )}

      {/* Multi-block selection floating bar */}
      {selectedBlockIds.length > 0 && (
        <div className="sticky top-2 z-40 mb-3 flex items-center justify-between px-3.5 py-2 rounded-xl border border-blue-500/35 bg-[var(--bg-elevated)] shadow-lg text-[12.5px]">
          <span className="font-medium text-blue-600 dark:text-blue-400">
            {selectedBlockIds.length}개 블록 선택됨 (Shift+클릭으로 범위 선택)
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                const selectedBlocks = blocks.filter((b) => selectedBlockIds.includes(b.id));
                storage.copyText(blocksToMarkdown(selectedBlocks));
                setSelectedBlockIds([]);
              }}
              className="px-2.5 py-1 rounded-md bg-[var(--bg-sidebar)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)]"
            >
              마크다운 복사
            </button>
            <button
              type="button"
              onClick={() => {
                commitBlocks((prev) => prev.filter((b) => !selectedBlockIds.includes(b.id)));
                setSelectedBlockIds([]);
              }}
              className="px-2.5 py-1 rounded-md bg-rose-500/15 text-rose-600 dark:text-rose-400 hover:bg-rose-500/25"
            >
              일괄 삭제
            </button>
            <button
              type="button"
              onClick={() => setSelectedBlockIds([])}
              className="px-2 py-1 rounded-md text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
            >
              해제
            </button>
          </div>
        </div>
      )}

      {/* Outliner Zoom-in Breadcrumb Bar */}
      {zoomedBlock && (
        <div className="mb-4 flex items-center justify-between px-3.5 py-2 rounded-xl border border-blue-500/30 bg-blue-500/10 text-[13px]">
          <div className="flex items-center gap-1.5 min-w-0">
            <button
              type="button"
              onClick={() => setZoomedBlockId(null)}
              className="text-blue-600 dark:text-blue-400 hover:underline font-medium shrink-0"
            >
              전체 문서
            </button>
            <ChevronRight size={14} className="text-[var(--text-muted)] shrink-0" />
            <span className="font-semibold truncate">
              {zoomedBlock.content || '제목 없는 항목'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setZoomedBlockId(null)}
            className="px-2.5 py-1 rounded-md text-[12px] bg-[var(--bg-primary)] border border-[var(--border-subtle)] hover:bg-[var(--bg-hover)] shrink-0"
          >
            전체 보기
          </button>
        </div>
      )}

      {/* Blocks List */}
      <div className="space-y-1">
        {visibleBlockEntries.map(({ block, index, hasChildren, childCount, displayIndent }) => {
          const isFocused = focusedBlockId === block.id;
          const isDragOver = dragOverBlockId === block.id && draggedBlockId !== block.id;

          const renderEditableText = (extraClass = '') => {
            const baseCls = `w-full bg-transparent outline-none ${textStyleByType[block.type] || textStyleByType.paragraph} ${extraClass}`;
            if (!isFocused && block.content.trim().length > 0) {
              return (
                <div
                  onClick={() => focusBlock(block.id, 'end')}
                  className={`${baseCls} cursor-text whitespace-pre-wrap break-words min-h-[1.6em]`}
                >
                  <InlineMarkdown
                    text={block.content}
                    onClickWikiLink={onOpenWikiLink}
                  />
                </div>
              );
            }
            return (
              <AutoTextarea
                innerRef={(el) => {
                  inputRefs.current[block.id] = el;
                }}
                value={block.content}
                placeholder={isFocused || blocks.length === 1 ? placeholderByType[block.type] : ''}
                onFocus={() => {
                  setFocusedBlockId(block.id);
                  onFocusBlockChange?.(index);
                }}
                onBlur={() => {
                  setTimeout(() => {
                    setFocusedBlockId((cur) => (cur === block.id ? null : cur));
                    setFormatBar((cur) => (cur?.blockId === block.id ? null : cur));
                  }, 120);
                }}
                onChange={(e) => handleTextChange(block, e.target.value)}
                onKeyDown={(e) => handleKeyDown(e, block, index)}
                onPaste={(e) => handlePaste(e, block.id)}
                onSelect={(e) => handleSelectText(e, block.id)}
                className={`${baseCls} placeholder:text-[var(--text-muted)]/45`}
              />
            );
          };

          return (
            <div
              key={block.id}
              onDragOver={(e) => {
                if (draggedBlockId) {
                  e.preventDefault();
                  setDragOverBlockId(block.id);
                }
              }}
              onDragLeave={() => {
                if (dragOverBlockId === block.id) setDragOverBlockId(null);
              }}
              onDrop={(e) => {
                if (draggedBlockId) {
                  e.preventDefault();
                  reorderBlock(draggedBlockId, block.id);
                  setDraggedBlockId(null);
                  setDragOverBlockId(null);
                }
              }}
              className={`group/block relative flex items-start rounded-md transition-colors ${
                isDragOver ? 'border-t-2 border-blue-500' : ''
              } ${
                selectedBlockIds.includes(block.id)
                  ? 'bg-blue-500/10 ring-1 ring-blue-500/30'
                  : ''
              }`}
            >
              {/* Left Gutter: + and Drag Handle */}
              <div className="absolute -left-10 top-1 flex items-center gap-0.5 opacity-0 group-hover/block:opacity-100 transition-opacity select-none">
                <button
                  type="button"
                  onClick={() => {
                    const newId = insertBlockAfter(block.id, 'paragraph', '/');
                    setSlashMenu({ blockId: newId, query: '', selectedIdx: 0 });
                  }}
                  className="w-5 h-5 flex items-center justify-center rounded hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  title="아래에 블록 추가"
                >
                  <Plus size={14} />
                </button>
                <button
                  type="button"
                  draggable
                  onDragStart={(e) => {
                    setDraggedBlockId(block.id);
                    e.dataTransfer.effectAllowed = 'move';
                  }}
                  onDragEnd={() => {
                    setDraggedBlockId(null);
                    setDragOverBlockId(null);
                  }}
                  onClick={(e) => {
                    if (e.shiftKey) {
                      e.preventDefault();
                      const anchor = lastSelectedAnchorRef.current || block.id;
                      const i1 = blocks.findIndex((b) => b.id === anchor);
                      const i2 = blocks.findIndex((b) => b.id === block.id);
                      if (i1 >= 0 && i2 >= 0) {
                        const [start, end] = i1 <= i2 ? [i1, i2] : [i2, i1];
                        setSelectedBlockIds(blocks.slice(start, end + 1).map((b) => b.id));
                      }
                      return;
                    }
                    lastSelectedAnchorRef.current = block.id;
                    setBlockMenuId(blockMenuId === block.id ? null : block.id);
                  }}
                  className="w-5 h-5 flex items-center justify-center rounded hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-grab active:cursor-grabbing"
                  title="드래그하여 이동 / 클릭하여 메뉴 열기 (Shift+클릭 다중 선택)"
                >
                  <GripVertical size={13} />
                </button>
              </div>

              {/* Block Context Menu */}
              {blockMenuId === block.id && (
                <>
                  <div className="fixed inset-0 z-30" onClick={() => setBlockMenuId(null)} />
                  <div className="absolute left-0 top-7 z-40 w-40 py-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] shadow-2xl text-[12px]">
                    <button
                      type="button"
                      onClick={() => {
                        moveBlock(block.id, -1);
                        setBlockMenuId(null);
                      }}
                      className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-[var(--bg-hover)]"
                    >
                      <ArrowUp size={13} /> 위로 이동
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        moveBlock(block.id, 1);
                        setBlockMenuId(null);
                      }}
                      className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-[var(--bg-hover)]"
                    >
                      <ArrowDown size={13} /> 아래로 이동
                    </button>
                    {hasChildren && (
                      <button
                        type="button"
                        onClick={() => {
                          setZoomedBlockId(block.id);
                          setBlockMenuId(null);
                        }}
                        className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-[var(--bg-hover)] text-blue-600 dark:text-blue-400"
                      >
                        <ChevronRight size={13} /> 이 항목으로 줌인
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        duplicateBlock(block.id);
                        setBlockMenuId(null);
                      }}
                      className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-[var(--bg-hover)]"
                    >
                      <Copy size={13} /> 복제
                    </button>
                    <div className="my-1 border-t border-[var(--border-subtle)]" />
                    <button
                      type="button"
                      onClick={() => {
                        deleteBlock(block.id);
                        setBlockMenuId(null);
                      }}
                      className="w-full px-3 py-1.5 text-left flex items-center gap-2 text-rose-500 hover:bg-rose-500/10"
                    >
                      <Trash2 size={13} /> 블록 삭제
                    </button>
                  </div>
                </>
              )}

              {/* Block Body */}
              <div className="flex-1 min-w-0 py-0.5">
                {block.type === 'divider' && (
                  <div className="py-3 cursor-pointer" onClick={() => insertBlockAfter(block.id)}>
                    <hr className="border-[var(--border-subtle)]" />
                  </div>
                )}

                {block.type === 'bullet' && (
                  <div
                    style={{ paddingLeft: `${displayIndent * 24}px` }}
                    className="flex items-start gap-1.5"
                  >
                    {hasChildren ? (
                      <button
                        type="button"
                        onClick={() => updateBlock(block.id, { collapsed: !block.collapsed })}
                        className="mt-[5px] w-4 h-4 flex items-center justify-center rounded hover:bg-[var(--bg-hover)] text-[var(--text-muted)] shrink-0"
                        title={`하위 항목 접기/펼치기 (${fmtShortcut('Cmd+.')})`}
                      >
                        {block.collapsed ? <ChevronRight size={13} /> : <ChevronDown size={13} />}
                      </button>
                    ) : (
                      <span className="w-4 shrink-0" />
                    )}
                    <button
                      type="button"
                      onClick={() => hasChildren && setZoomedBlockId(block.id)}
                      className={`mt-[7px] w-3.5 h-3.5 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                        hasChildren
                          ? 'hover:bg-blue-500/20 cursor-pointer'
                          : 'cursor-default'
                      }`}
                      title={hasChildren ? '클릭하여 이 항목으로 줌인' : ''}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          block.collapsed
                            ? 'ring-2 ring-blue-500/50 bg-blue-500'
                            : 'bg-[var(--text-primary)]/75'
                        }`}
                      />
                    </button>
                    <div className="flex-1 min-w-0 flex items-start gap-2">
                      <div className="flex-1 min-w-0">{renderEditableText()}</div>
                      {block.collapsed && childCount > 0 && (
                        <button
                          type="button"
                          onClick={() => updateBlock(block.id, { collapsed: false })}
                          className="mt-1 px-1.5 py-0.5 rounded bg-[var(--bg-active)] text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)] shrink-0"
                        >
                          +{childCount}
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {block.type === 'numbered' && (
                  <div
                    style={{ paddingLeft: `${displayIndent * 24}px` }}
                    className="flex items-start gap-1.5"
                  >
                    {hasChildren ? (
                      <button
                        type="button"
                        onClick={() => updateBlock(block.id, { collapsed: !block.collapsed })}
                        className="mt-[5px] w-4 h-4 flex items-center justify-center rounded hover:bg-[var(--bg-hover)] text-[var(--text-muted)] shrink-0"
                        title={`하위 항목 접기/펼치기 (${fmtShortcut('Cmd+.')})`}
                      >
                        {block.collapsed ? <ChevronRight size={13} /> : <ChevronDown size={13} />}
                      </button>
                    ) : (
                      <span className="w-4 shrink-0" />
                    )}
                    <span className="mt-[1px] text-[15px] text-[var(--text-muted)] font-medium min-w-[20px] shrink-0">
                      {getNumberedIndex(index)}.
                    </span>
                    <div className="flex-1 min-w-0 flex items-start gap-2">
                      <div className="flex-1 min-w-0">{renderEditableText()}</div>
                      {block.collapsed && childCount > 0 && (
                        <button
                          type="button"
                          onClick={() => updateBlock(block.id, { collapsed: false })}
                          className="mt-1 px-1.5 py-0.5 rounded bg-[var(--bg-active)] text-[11px] text-[var(--text-muted)] shrink-0"
                        >
                          +{childCount}
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {block.type === 'todo' && (
                  <div
                    style={{ paddingLeft: `${displayIndent * 24}px` }}
                    className="flex items-start gap-1.5"
                  >
                    {hasChildren ? (
                      <button
                        type="button"
                        onClick={() => updateBlock(block.id, { collapsed: !block.collapsed })}
                        className="mt-[5px] w-4 h-4 flex items-center justify-center rounded hover:bg-[var(--bg-hover)] text-[var(--text-muted)] shrink-0"
                        title={`하위 항목 접기/펼치기 (${fmtShortcut('Cmd+.')})`}
                      >
                        {block.collapsed ? <ChevronRight size={13} /> : <ChevronDown size={13} />}
                      </button>
                    ) : (
                      <span className="w-4 shrink-0" />
                    )}
                    <input
                      type="checkbox"
                      checked={Boolean(block.checked)}
                      onChange={(e) => updateBlock(block.id, { checked: e.target.checked })}
                      className="mt-[6px] w-4 h-4 rounded accent-blue-500 cursor-pointer shrink-0"
                    />
                    <div className="flex-1 min-w-0 flex items-start gap-2">
                      <div className="flex-1 min-w-0">
                        {renderEditableText(
                          block.checked ? 'line-through text-[var(--text-muted)]' : ''
                        )}
                      </div>
                      {block.collapsed && childCount > 0 && (
                        <button
                          type="button"
                          onClick={() => updateBlock(block.id, { collapsed: false })}
                          className="mt-1 px-1.5 py-0.5 rounded bg-[var(--bg-active)] text-[11px] text-[var(--text-muted)] shrink-0"
                        >
                          +{childCount}
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {block.type === 'quote' && (
                  <div className="pl-4 py-0.5 border-l-[3px] border-[var(--text-primary)]/60">
                    {renderEditableText('text-[var(--text-primary)]/85')}
                  </div>
                )}

                {block.type === 'callout' && (
                  <div className="relative flex items-start gap-3 px-4 py-3 my-1 rounded-xl bg-[var(--bg-sidebar)] border border-[var(--border-subtle)]">
                    <button
                      type="button"
                      onClick={() =>
                        setCalloutPickerId(calloutPickerId === block.id ? null : block.id)
                      }
                      className="text-[20px] leading-none mt-0.5 hover:scale-110 transition-transform shrink-0"
                      title="아이콘 변경"
                    >
                      {block.calloutIcon || '💡'}
                    </button>
                    {calloutPickerId === block.id && (
                      <>
                        <div
                          className="fixed inset-0 z-30"
                          onClick={() => setCalloutPickerId(null)}
                        />
                        <div className="absolute left-3 top-11 z-40 flex items-center gap-1 p-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] shadow-xl">
                          {CALLOUT_EMOJIS.map((em) => (
                            <button
                              key={em}
                              type="button"
                              onClick={() => {
                                updateBlock(block.id, { calloutIcon: em });
                                setCalloutPickerId(null);
                              }}
                              className="w-7 h-7 rounded hover:bg-[var(--bg-hover)] text-[16px]"
                            >
                              {em}
                            </button>
                          ))}
                        </div>
                      </>
                    )}
                    <div className="flex-1 min-w-0">{renderEditableText()}</div>
                  </div>
                )}

                {block.type === 'toggle' && (
                  <div className="my-1 rounded-lg">
                    <div className="flex items-start gap-1.5">
                      <button
                        type="button"
                        onClick={() => updateBlock(block.id, { isOpen: !block.isOpen })}
                        className="mt-1 p-0.5 rounded hover:bg-[var(--bg-hover)] text-[var(--text-muted)] shrink-0"
                      >
                        {block.isOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                      </button>
                      <div className="flex-1 min-w-0">{renderEditableText()}</div>
                    </div>
                    {block.isOpen && (
                      <div className="ml-6 mt-1 pl-3 border-l-2 border-[var(--border-subtle)]">
                        {editingToggleId !== block.id && (block.toggleBody || '').trim().length > 0 ? (
                          <div
                            onClick={() => setEditingToggleId(block.id)}
                            className="text-[14.5px] leading-relaxed text-[var(--text-primary)]/90 whitespace-pre-wrap cursor-text min-h-[1.5em]"
                          >
                            <InlineMarkdown
                              text={block.toggleBody || ''}
                              onClickWikiLink={onOpenWikiLink}
                            />
                          </div>
                        ) : (
                          <AutoTextarea
                            autoFocus={editingToggleId === block.id}
                            value={block.toggleBody || ''}
                            onBlur={() => setEditingToggleId(null)}
                            onChange={(e) => updateBlock(block.id, { toggleBody: e.target.value })}
                            placeholder="토글 안의 내용을 입력하세요..."
                            className="w-full bg-transparent outline-none text-[14.5px] leading-relaxed text-[var(--text-primary)]/90 placeholder:text-[var(--text-muted)]/45"
                          />
                        )}
                      </div>
                    )}
                  </div>
                )}

                {block.type === 'code' && (
                  <div className="my-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-sidebar)] overflow-hidden">
                    <div className="flex items-center justify-between px-3 py-1.5 border-b border-[var(--border-subtle)] text-[11.5px] text-[var(--text-muted)]">
                      <select
                        value={block.language || 'plaintext'}
                        onChange={(e) => updateBlock(block.id, { language: e.target.value })}
                        className="bg-transparent outline-none cursor-pointer hover:text-[var(--text-primary)]"
                      >
                        {CODE_LANGUAGES.map((lang) => (
                          <option key={lang} value={lang} className="bg-[var(--bg-elevated)]">
                            {lang}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => {
                          storage.copyText(block.content);
                          setCopiedCodeId(block.id);
                          setTimeout(() => setCopiedCodeId(null), 1500);
                        }}
                        className="flex items-center gap-1 px-1.5 py-0.5 rounded hover:bg-[var(--bg-hover)]"
                      >
                        {copiedCodeId === block.id ? (
                          <>
                            <Check size={12} className="text-emerald-500" />
                            복사됨
                          </>
                        ) : (
                          <>
                            <Copy size={12} />
                            복사
                          </>
                        )}
                      </button>
                    </div>
                    {!isFocused && block.content.trim().length > 0 ? (
                      <pre
                        onClick={() => focusBlock(block.id, 'end')}
                        className="w-full p-3.5 font-mono text-[13px] leading-relaxed overflow-x-auto cursor-text"
                      >
                        <code>
                          <HighlightedCode code={block.content} />
                        </code>
                      </pre>
                    ) : (
                      <AutoTextarea
                        innerRef={(el) => {
                          inputRefs.current[block.id] = el;
                        }}
                        value={block.content}
                        spellCheck={false}
                        onFocus={() => {
                          setFocusedBlockId(block.id);
                          onFocusBlockChange?.(index);
                        }}
                        onBlur={() => {
                          setTimeout(() => {
                            setFocusedBlockId((cur) => (cur === block.id ? null : cur));
                          }, 120);
                        }}
                        onChange={(e) => updateBlock(block.id, { content: e.target.value })}
                        onKeyDown={(e) => handleKeyDown(e, block, index)}
                        placeholder="코드를 입력하세요..."
                        className="w-full p-3.5 bg-transparent outline-none font-mono text-[13px] leading-relaxed text-[var(--text-primary)]"
                      />
                    )}
                  </div>
                )}

                {block.type === 'audio' && (
                  <div className="my-2 p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/70 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-1 min-w-0">
                        <span className="w-7 h-7 rounded-lg bg-rose-500/15 text-rose-500 flex items-center justify-center text-[14px] shrink-0">
                          🎙
                        </span>
                        <input
                          type="text"
                          value={block.audioTitle || ''}
                          onChange={(e) => updateBlock(block.id, { audioTitle: e.target.value })}
                          placeholder="음성 녹음 제목..."
                          className="flex-1 min-w-0 bg-transparent outline-none text-[13.5px] font-medium"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => deleteBlock(block.id)}
                        className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-rose-500 hover:bg-rose-500/10"
                        title="오디오 블록 삭제"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                    {block.audioUrl && (
                      <audio
                        controls
                        preload="metadata"
                        src={resolveAssetUrl(block.audioUrl)}
                        className="w-full h-9"
                      />
                    )}
                  </div>
                )}

                {block.type === 'image' && (
                  <div className="my-2">
                    {block.imageUrl ? (
                      <figure className="group/img relative rounded-xl overflow-hidden border border-[var(--border-subtle)] bg-[var(--bg-sidebar)]">
                        <img
                          src={resolveAssetUrl(block.imageUrl)}
                          alt={block.caption || 'Attached image'}
                          onClick={() => setLightboxUrl(resolveAssetUrl(block.imageUrl))}
                          className="max-h-[480px] w-auto mx-auto object-contain cursor-zoom-in"
                        />
                        <div className="absolute right-2.5 top-2.5 opacity-0 group-hover/img:opacity-100 transition-opacity flex items-center gap-1">
                          <button
                            type="button"
                            onClick={async () => {
                              const picked = await storage.pickImage();
                              if (picked) updateBlock(block.id, { imageUrl: picked.relativePath });
                            }}
                            className="px-2 py-1 rounded-md text-[11.5px] bg-black/60 text-white hover:bg-black/80"
                          >
                            교체
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteBlock(block.id)}
                            className="p-1.5 rounded-md bg-black/60 text-white hover:bg-rose-600"
                            title="이미지 삭제"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                        <input
                          type="text"
                          value={block.caption || ''}
                          onChange={(e) => updateBlock(block.id, { caption: e.target.value })}
                          placeholder="이미지 설명(캡션) 추가..."
                          className="w-full px-3 py-2 text-center text-[12.5px] text-[var(--text-muted)] bg-transparent border-t border-[var(--border-subtle)] outline-none"
                        />
                      </figure>
                    ) : (
                      <button
                        type="button"
                        onClick={async () => {
                          const picked = await storage.pickImage();
                          if (picked) updateBlock(block.id, { imageUrl: picked.relativePath });
                        }}
                        className="w-full py-8 rounded-xl border border-dashed border-[var(--border-subtle)] hover:bg-[var(--bg-hover)] flex flex-col items-center gap-2 text-[13px] text-[var(--text-muted)]"
                      >
                        <ImagePlus size={22} />
                        <span>클릭해서 이미지 선택 (또는 스크린샷 {fmtShortcut('Cmd+V')} 붙여넣기)</span>
                      </button>
                    )}
                  </div>
                )}

                {block.type === 'table' && (
                  <div className="my-2 overflow-x-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)]">
                    <table className="w-full border-collapse text-[13.5px]">
                      <tbody>
                        {(block.rows || [['열 1', '열 2'], ['', '']]).map((row, rIdx) => (
                          <tr
                            key={rIdx}
                            className={`border-b last:border-b-0 border-[var(--border-subtle)] ${
                              rIdx === 0 ? 'bg-[var(--bg-sidebar)] font-semibold' : ''
                            }`}
                          >
                            {row.map((cell, cIdx) => (
                              <td
                                key={cIdx}
                                className="border-r last:border-r-0 border-[var(--border-subtle)] p-0 min-w-[110px]"
                              >
                                <input
                                  type="text"
                                  value={cell}
                                  onChange={(e) => {
                                    const nextRows = (block.rows || []).map((r, ri) =>
                                      ri === rIdx
                                        ? r.map((c, ci) => (ci === cIdx ? e.target.value : c))
                                        : r
                                    );
                                    updateBlock(block.id, { rows: nextRows });
                                  }}
                                  placeholder={rIdx === 0 ? `열 ${cIdx + 1}` : ''}
                                  className="w-full px-3 py-2 bg-transparent outline-none focus:bg-blue-500/5"
                                />
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    <div className="flex items-center justify-between px-2.5 py-1.5 bg-[var(--bg-sidebar)]/60 border-t border-[var(--border-subtle)] text-[11.5px] text-[var(--text-muted)]">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            const rows = block.rows || [['열 1', '열 2']];
                            const cols = rows[0]?.length || 2;
                            updateBlock(block.id, { rows: [...rows, Array(cols).fill('')] });
                          }}
                          className="hover:text-[var(--text-primary)]"
                        >
                          + 행 추가
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const rows = block.rows || [['열 1', '열 2']];
                            updateBlock(block.id, { rows: rows.map((r) => [...r, '']) });
                          }}
                          className="hover:text-[var(--text-primary)]"
                        >
                          + 열 추가
                        </button>
                      </div>
                      {(block.rows?.length || 0) > 2 && (
                        <button
                          type="button"
                          onClick={() => {
                            const rows = block.rows || [];
                            updateBlock(block.id, { rows: rows.slice(0, -1) });
                          }}
                          className="hover:text-rose-500"
                        >
                          마지막 행 삭제
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {block.type === 'bookmark' && (
                  <div className="my-2 p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/50 flex items-center justify-between gap-3">
                    <div className="flex-1 min-w-0 space-y-1">
                      <input
                        type="text"
                        value={block.bookmarkTitle || ''}
                        onChange={(e) => updateBlock(block.id, { bookmarkTitle: e.target.value })}
                        placeholder="북마크 제목..."
                        className="w-full bg-transparent outline-none text-[14px] font-medium"
                      />
                      <input
                        type="url"
                        value={block.bookmarkUrl || ''}
                        onChange={(e) => updateBlock(block.id, { bookmarkUrl: e.target.value })}
                        placeholder="https://example.com"
                        className="w-full bg-transparent outline-none text-[12px] text-[var(--text-muted)] font-mono"
                      />
                    </div>
                    {block.bookmarkUrl && block.bookmarkUrl.startsWith('http') && block.bookmarkUrl !== 'https://' && (
                      <button
                        type="button"
                        onClick={() => storage.openExternal(block.bookmarkUrl!)}
                        className="px-3 py-1.5 rounded-lg bg-[var(--bg-primary)] border border-[var(--border-subtle)] hover:bg-[var(--bg-hover)] text-[12px] font-medium shrink-0"
                      >
                        열기 ↗
                      </button>
                    )}
                  </div>
                )}

                {['paragraph', 'h1', 'h2', 'h3'].includes(block.type) && renderEditableText()}
              </div>

              {/* Wiki-Link [[ Autocomplete Menu */}
              {wikiMenu && wikiMenu.blockId === block.id && (
                <div className="absolute left-0 top-full mt-1 z-50 w-72 max-h-64 overflow-y-auto p-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] shadow-2xl">
                  <div className="px-2.5 py-1 text-[11px] font-semibold text-[var(--text-muted)] uppercase tracking-wider">
                    페이지 링크 ([[제목]])
                  </div>
                  {filteredWikiPages.length === 0 ? (
                    <div className="px-3 py-3 text-[12.5px] text-[var(--text-muted)] text-center">
                      일치하는 페이지가 없습니다
                    </div>
                  ) : (
                    filteredWikiPages.map((pg, idx) => (
                      <button
                        key={pg.id}
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          applyWikiLink(block.id, pg.title || '제목 없음');
                        }}
                        onMouseEnter={() =>
                          setWikiMenu((prev) => (prev ? { ...prev, selectedIdx: idx } : null))
                        }
                        className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-left text-[13px] ${
                          idx === wikiMenu.selectedIdx
                            ? 'bg-[var(--bg-active)]'
                            : 'hover:bg-[var(--bg-hover)]'
                        }`}
                      >
                        <span>{pg.icon || '📄'}</span>
                        <span className="truncate font-medium">{pg.title || '제목 없음'}</span>
                      </button>
                    ))
                  )}
                </div>
              )}

              {/* Slash Command Menu anchored under active block */}
              {slashMenu && slashMenu.blockId === block.id && (
                <div className="absolute left-0 top-full mt-1 z-50 w-72 max-h-80 overflow-y-auto p-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] shadow-2xl">
                  <div className="px-2.5 py-1 text-[11px] font-semibold text-[var(--text-muted)] uppercase tracking-wider">
                    블록 유형 선택
                  </div>
                  {filteredSlashCommands.length === 0 ? (
                    <div className="px-3 py-4 text-[12.5px] text-[var(--text-muted)] text-center">
                      일치하는 명령어가 없습니다
                    </div>
                  ) : (
                    filteredSlashCommands.map((cmd, idx) => (
                      <button
                        key={cmd.type}
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          applySlashCommand(block.id, cmd);
                        }}
                        onMouseEnter={() =>
                          setSlashMenu((prev) => (prev ? { ...prev, selectedIdx: idx } : null))
                        }
                        className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left transition-colors ${
                          idx === slashMenu.selectedIdx
                            ? 'bg-[var(--bg-active)]'
                            : 'hover:bg-[var(--bg-hover)]'
                        }`}
                      >
                        <span className="w-8 h-8 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-sidebar)] flex items-center justify-center text-[13px] font-semibold shrink-0">
                          {cmd.badge}
                        </span>
                        <div className="min-w-0">
                          <div className="text-[13px] font-medium truncate">{cmd.label}</div>
                          <div className="text-[11.5px] text-[var(--text-muted)] truncate">
                            {cmd.description}
                          </div>
                        </div>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Bottom Click-to-append Spacer */}
      <div
        onClick={() => {
          const last = blocks[blocks.length - 1];
          if (last && last.type === 'paragraph' && last.content === '') {
            focusBlock(last.id, 'start');
          } else if (last) {
            insertBlockAfter(last.id, 'paragraph', '');
          }
        }}
        className="min-h-[120px] cursor-text"
      />

      {/* Inline PDF Preview Viewer (renders attached _assets/*.pdf directly below the note) */}
      {attachedPdfs.length > 0 && (
        <div className="mt-6 space-y-4">
          {attachedPdfs.map((pdf) => {
            const pdfUrl = `${resolveAssetUrl(pdf.relPath)}#toolbar=1&navpanes=0&view=FitH`;
            return (
              <div
                key={pdf.relPath}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/50 overflow-hidden shadow-sm"
              >
                <div className="flex items-center justify-between gap-2 px-3.5 py-2 border-b border-[var(--border-subtle)] bg-[var(--bg-sidebar)] text-[12.5px]">
                  <button
                    type="button"
                    onClick={() => setPdfExpanded((v) => !v)}
                    className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)] min-w-0"
                  >
                    {pdfExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                    <span>📕 원본 PDF 미리보기</span>
                    <span className="text-[11.5px] font-normal text-[var(--text-muted)] truncate">
                      ({pdf.name})
                    </span>
                  </button>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {pdfExpanded && (
                      <button
                        type="button"
                        onClick={() => setPdfTall((v) => !v)}
                        className="px-2 py-1 rounded-md border border-[var(--border-subtle)] hover:bg-[var(--bg-hover)] text-[11.5px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      >
                        {pdfTall ? '기본 높이' : '크게 보기'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => storage.openAsset(pdf.relPath)}
                      className="px-2.5 py-1 rounded-md bg-blue-600/10 hover:bg-blue-600/20 text-blue-600 dark:text-blue-400 text-[11.5px] font-medium"
                    >
                      외부 앱으로 열기
                    </button>
                  </div>
                </div>
                {pdfExpanded && (
                  <iframe
                    src={pdfUrl}
                    title={pdf.name}
                    className={`w-full bg-white transition-all ${pdfTall ? 'h-[860px]' : 'h-[600px]'}`}
                  />
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Child Pages Section */}
      {childPages.length > 0 && onSelectPage && (
        <div className="mt-6 pt-5 border-t border-[var(--border-subtle)]">
          <div className="text-[12px] font-semibold text-[var(--text-muted)] mb-2">
            하위 페이지 ({childPages.length})
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {childPages.map((child) => (
              <button
                key={child.id}
                type="button"
                onClick={() => onSelectPage(child.id)}
                className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--bg-hover)] text-left transition-colors"
              >
                <span className="text-[16px]">
                  {child.icon || <FileText size={15} className="text-[var(--text-muted)]" />}
                </span>
                <span className="text-[13.5px] font-medium truncate">
                  {child.title || '제목 없음'}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Backlinks Section */}
      {backlinks.length > 0 && onSelectPage && (
        <div className="mt-6 pt-5 border-t border-[var(--border-subtle)]">
          <div className="text-[12px] font-semibold text-[var(--text-muted)] mb-2">
            이 페이지를 참조하는 노트 · 백링크 ({backlinks.length})
          </div>
          <div className="flex flex-wrap gap-2">
            {backlinks.map((refPage) => (
              <button
                key={refPage.id}
                type="button"
                onClick={() => onSelectPage(refPage.id)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/60 hover:bg-[var(--bg-hover)] text-[13px]"
              >
                <span>{refPage.icon || '📄'}</span>
                <span>{refPage.title || '제목 없음'}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Subtle Personal Stats & Todo Progress */}
      {!compact && (
        <div className="mt-8 pt-3 border-t border-[var(--border-subtle)]/60 flex items-center justify-between text-[11.5px] text-[var(--text-muted)]">
          <div className="flex flex-wrap items-center gap-2.5">
            <span>공백 포함 {charCount.toLocaleString()}자</span>
            <span>·</span>
            <span>공백 제외 {charNoSpaceCount.toLocaleString()}자</span>
            <span>·</span>
            <span>{wordCount.toLocaleString()}단어</span>
            <span>·</span>
            <span title="한국어 설교/발표 평균 속도(분당 약 330자) 기준">
              🎙 예상 낭독 약 {Math.max(1, Math.ceil(charNoSpaceCount / 330))}분
            </span>
          </div>
          {todoStats && (
            <div className="flex items-center gap-2">
              <div className="w-24 h-1.5 rounded-full bg-[var(--bg-active)] overflow-hidden">
                <div
                  style={{ width: `${todoStats.pct}%` }}
                  className="h-full bg-emerald-500 transition-all"
                />
              </div>
              <span>
                할 일 {todoStats.done}/{todoStats.total} ({todoStats.pct}%)
              </span>
            </div>
          )}
        </div>
      )}

      {/* Image Zoom Lightbox */}
      {lightboxUrl && (
        <div
          onClick={() => setLightboxUrl(null)}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-8 cursor-zoom-out"
        >
          <img
            src={lightboxUrl}
            alt="Zoomed preview"
            className="max-w-full max-h-full rounded-lg shadow-2xl"
          />
        </div>
      )}
    </div>
  );
};
