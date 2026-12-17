import { Block } from '../types';

export function makeBlockId(): string {
  return `blk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function createBlock(
  type: Block['type'] = 'paragraph',
  content = '',
  extra: Partial<Block> = {}
): Block {
  return {
    id: makeBlockId(),
    type,
    content,
    ...extra,
  };
}

/**
 * Parse standard Markdown (with Obsidian/GitHub callout & HTML <details> toggle support)
 * into structured Block[] for the block editor.
 */
export function markdownToBlocks(markdown: string): Block[] {
  const normalized = (markdown || '').replace(/\r\n/g, '\n');
  if (!normalized.trim()) {
    return [createBlock('paragraph', '')];
  }

  const lines = normalized.split('\n');
  const blocks: Block[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Skip blank lines between blocks
    if (line.trim() === '') {
      i += 1;
      continue;
    }

    // 1. Fenced code block
    const fenceMatch = line.match(/^```(\w*)\s*$/);
    if (fenceMatch) {
      const language = fenceMatch[1] || 'plaintext';
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].match(/^```\s*$/)) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1; // consume closing ```
      blocks.push(
        createBlock('code', codeLines.join('\n'), { language })
      );
      continue;
    }

    // 2. Toggle block (<details><summary>...</summary>...</details>)
    if (line.trim().startsWith('<details>')) {
      let summary = '';
      const bodyLines: string[] = [];
      let inBody = false;
      const inlineSummary = line.match(/<summary>(.*?)<\/summary>/);
      if (inlineSummary) {
        summary = inlineSummary[1];
        inBody = true;
      }
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('</details>')) {
        const cur = lines[i];
        if (!inBody) {
          const sumMatch = cur.match(/<summary>(.*?)<\/summary>/);
          if (sumMatch) {
            summary = sumMatch[1];
            inBody = true;
            i += 1;
            continue;
          }
        }
        bodyLines.push(cur);
        i += 1;
      }
      if (i < lines.length) i += 1; // consume </details>
      blocks.push(
        createBlock('toggle', summary, {
          toggleBody: bodyLines.join('\n').trim(),
          isOpen: false,
        })
      );
      continue;
    }

    // 3. Divider
    if (/^(-{3,}|\*{3,}|_{3,})\s*$/.test(line.trim())) {
      blocks.push(createBlock('divider', ''));
      i += 1;
      continue;
    }

    // 4. Headings
    const h1 = line.match(/^#\s+(.*)$/);
    if (h1) {
      blocks.push(createBlock('h1', h1[1]));
      i += 1;
      continue;
    }
    const h2 = line.match(/^##\s+(.*)$/);
    if (h2) {
      blocks.push(createBlock('h2', h2[1]));
      i += 1;
      continue;
    }
    const h3 = line.match(/^###\s+(.*)$/);
    if (h3) {
      blocks.push(createBlock('h3', h3[1]));
      i += 1;
      continue;
    }

    // 5. Todo checkbox (supports leading indentation for outliner!)
    const todo = line.match(/^([ \t]*)[-*]\s+\[([ xX])\]\s*(.*)$/);
    if (todo) {
      const spaces = todo[1].replace(/\t/g, '  ').length;
      const indent = Math.min(6, Math.floor(spaces / 2));
      blocks.push(
        createBlock('todo', todo[3], { checked: todo[2].toLowerCase() === 'x', indent })
      );
      i += 1;
      continue;
    }

    // 6. Bullet list (supports leading indentation for outliner!)
    const bullet = line.match(/^([ \t]*)[-*+]\s+(.*)$/);
    if (bullet) {
      const spaces = bullet[1].replace(/\t/g, '  ').length;
      const indent = Math.min(6, Math.floor(spaces / 2));
      blocks.push(createBlock('bullet', bullet[2], { indent }));
      i += 1;
      continue;
    }

    // 7. Numbered list (supports leading indentation for outliner!)
    const numbered = line.match(/^([ \t]*)\d+\.\s+(.*)$/);
    if (numbered) {
      const spaces = numbered[1].replace(/\t/g, '  ').length;
      const indent = Math.min(6, Math.floor(spaces / 2));
      blocks.push(createBlock('numbered', numbered[2], { indent }));
      i += 1;
      continue;
    }

    // 8. Bookmark (> [!BOOKMARK] [Title](url))
    const bmMatch = line.match(/^>\s*\[!BOOKMARK\]\s*\[([^\]]*)\]\(([^)]+)\)\s*$/);
    if (bmMatch) {
      blocks.push(
        createBlock('bookmark', '', {
          bookmarkTitle: bmMatch[1] || bmMatch[2],
          bookmarkUrl: bmMatch[2],
        })
      );
      i += 1;
      continue;
    }

    // 9. Callout (> [!NOTE] emoji text)
    const callout = line.match(/^>\s*\[!\w+\]\s*(.*)$/);
    if (callout) {
      let rest = callout[1].trim();
      let calloutIcon = '💡';
      // Extract leading emoji if present
      const emojiMatch = rest.match(/^(\p{Extended_Pictographic}\uFE0F?)\s+(.*)$/u);
      if (emojiMatch) {
        calloutIcon = emojiMatch[1];
        rest = emojiMatch[2];
      }
      const extraLines: string[] = [];
      i += 1;
      while (i < lines.length && lines[i].startsWith('>')) {
        extraLines.push(lines[i].replace(/^>\s?/, ''));
        i += 1;
      }
      const fullText = [rest, ...extraLines].filter((s) => s.length > 0).join('\n');
      blocks.push(createBlock('callout', fullText, { calloutIcon }));
      continue;
    }

    // 9. Quote
    if (line.startsWith('>')) {
      const quoteLines = [line.replace(/^>\s?/, '')];
      i += 1;
      while (i < lines.length && lines[i].startsWith('>') && !lines[i].match(/^>\s*\[!\w+\]/)) {
        quoteLines.push(lines[i].replace(/^>\s?/, ''));
        i += 1;
      }
      blocks.push(createBlock('quote', quoteLines.join('\n')));
      continue;
    }

    // 10. Standalone media ![caption](url) -> audio, pdf, or image
    const imgMatch = line.trim().match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
    if (imgMatch) {
      const mediaUrl = imgMatch[2];
      const isAudio = /\.(wav|mp3|m4a|ogg|webm)(\?.*)?$/i.test(mediaUrl) || mediaUrl.startsWith('data:audio/');
      const isPdf = /\.pdf(\?.*)?$/i.test(mediaUrl);
      if (isAudio) {
        blocks.push(
          createBlock('audio', '', {
            audioTitle: imgMatch[1] || '음성 녹음',
            audioUrl: mediaUrl,
          })
        );
      } else if (isPdf) {
        blocks.push(
          createBlock('pdf', '', {
            pdfTitle: (imgMatch[1] || mediaUrl.split('/').pop() || 'PDF 문서').replace(/^📕\s*/, ''),
            pdfUrl: mediaUrl,
          })
        );
      } else {
        blocks.push(
          createBlock('image', '', {
            caption: imgMatch[1] || '',
            imageUrl: mediaUrl,
          })
        );
      }
      i += 1;
      continue;
    }

    // 10b. Markdown Table (| col1 | col2 |)
    if (
      line.trim().startsWith('|') &&
      i + 1 < lines.length &&
      /^\s*\|?[\s:-]+\|[\s|:-]*$/.test(lines[i + 1])
    ) {
      const parseRow = (rowLine: string): string[] => {
        const trimmed = rowLine.trim().replace(/^\|/, '').replace(/\|$/, '');
        return trimmed.split(/(?<!\\)\|/).map((c) =>
          c.trim().replace(/\\\|/g, '|').replace(/<br\s*\/?>/gi, '\n')
        );
      };
      const header = parseRow(line);
      const rows: string[][] = [header];
      i += 2; // skip header and separator
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        const r = parseRow(lines[i]);
        while (r.length < header.length) r.push('');
        rows.push(r.slice(0, header.length));
        i += 1;
      }
      const metadata = lines[i]?.match(/^<!-- folio-column-widths: (\d+(?:,\d+)*) -->$/);
      const widths = metadata?.[1].split(',').map(Number);
      const columnWidths = widths?.length === header.length && widths.every(w => w >= 110 && w <= 100000)
        ? widths : undefined;
      if (columnWidths) i++;
      blocks.push(createBlock('table', '', { rows, columnWidths }));
      continue;
    }

    // 11. Paragraph
    blocks.push(createBlock('paragraph', line));
    i += 1;
  }

  return blocks.length > 0 ? blocks : [createBlock('paragraph', '')];
}

/**
 * Serialize Block[] back into clean, human-readable Markdown.
 */
export function blocksToMarkdown(blocks: Block[]): string {
  const out: string[] = [];
  let numberedCounter = 0;

  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    if (b.type === 'numbered') {
      numberedCounter += 1;
    } else {
      numberedCounter = 0;
    }

    switch (b.type) {
      case 'h1':
        out.push(`# ${b.content}`);
        break;
      case 'h2':
        out.push(`## ${b.content}`);
        break;
      case 'h3':
        out.push(`### ${b.content}`);
        break;
      case 'todo': {
        const pad = '  '.repeat(Math.max(0, b.indent || 0));
        out.push(`${pad}- [${b.checked ? 'x' : ' '}] ${b.content}`);
        break;
      }
      case 'bullet': {
        const pad = '  '.repeat(Math.max(0, b.indent || 0));
        out.push(`${pad}- ${b.content}`);
        break;
      }
      case 'numbered': {
        const pad = '  '.repeat(Math.max(0, b.indent || 0));
        out.push(`${pad}${numberedCounter}. ${b.content}`);
        break;
      }
      case 'toggle': {
        const body = (b.toggleBody || '').trim();
        out.push(`<details>\n<summary>${b.content || '토글'}</summary>\n\n${body}\n</details>`);
        break;
      }
      case 'callout': {
        const icon = b.calloutIcon || '💡';
        const parts = (b.content || '').split('\n');
        const first = `> [!NOTE] ${icon} ${parts[0] || ''}`;
        const rest = parts.slice(1).map((l) => `> ${l}`);
        out.push([first, ...rest].join('\n'));
        break;
      }
      case 'quote': {
        const lines = (b.content || '').split('\n').map((l) => `> ${l}`);
        out.push(lines.join('\n'));
        break;
      }
      case 'code': {
        const lang = b.language && b.language !== 'plaintext' ? b.language : '';
        out.push(`\`\`\`${lang}\n${b.content || ''}\n\`\`\``);
        break;
      }
      case 'table': {
        const rows = b.rows && b.rows.length > 0 ? b.rows : [['열 1', '열 2'], ['', '']];
        const colCount = rows[0].length;
        const formatRow = (row: string[]) => {
          const cells = Array.from({ length: colCount }, (_, idx) =>
            (row[idx] || '').replace(/\|/g, '\\|').replace(/\r?\n/g, '<br>')
          );
          return `| ${cells.join(' | ')} |`;
        };
        const sep = `| ${Array(colCount).fill('---').join(' | ')} |`;
        const lines = [formatRow(rows[0]), sep, ...rows.slice(1).map(formatRow)];
        if (b.columnWidths?.length === colCount) {
          lines.push(`<!-- folio-column-widths: ${b.columnWidths.join(',')} -->`);
        }
        out.push(lines.join('\n'));
        break;
      }
      case 'bookmark': {
        if (b.bookmarkUrl) {
          out.push(`> [!BOOKMARK] [${b.bookmarkTitle || b.bookmarkUrl}](${b.bookmarkUrl})`);
        }
        break;
      }
      case 'divider':
        out.push('---');
        break;
      case 'image':
        if (b.imageUrl) {
          out.push(`![${b.caption || ''}](${b.imageUrl})`);
        }
        break;
      case 'audio':
        if (b.audioUrl) {
          out.push(`![${b.audioTitle || '음성 녹음'}](${b.audioUrl})`);
        }
        break;
      case 'pdf':
        if (b.pdfUrl) {
          out.push(`![📕 ${b.pdfTitle || 'PDF 문서'}](${b.pdfUrl})`);
        }
        break;
      case 'paragraph':
      default:
        out.push(b.content || '');
        break;
    }
  }

  // Group compact list items cleanly, separate other blocks by blank lines
  const compactTypes = new Set<Block['type']>(['bullet', 'numbered', 'todo']);
  const joined: string[] = [];
  for (let i = 0; i < out.length; i++) {
    joined.push(out[i]);
    if (i < out.length - 1) {
      const curType = blocks[i].type;
      const nextType = blocks[i + 1].type;
      if (compactTypes.has(curType) && curType === nextType) {
        joined.push('\n');
      } else {
        joined.push('\n\n');
      }
    }
  }

  return joined.join('').trimEnd() + '\n';
}

/**
 * Resolve relative vault image paths (_assets/...) into renderable URLs
 * in both Electron (folio-asset://) and Web fallback (localStorage asset map).
 */
export function resolveAssetUrl(src: string | null | undefined): string {
  if (!src) return '';
  if (
    src.startsWith('http://') ||
    src.startsWith('https://') ||
    src.startsWith('data:') ||
    src.startsWith('blob:') ||
    src.startsWith('folio-asset://')
  ) {
    return src;
  }
  if (window.folio?.isElectron) {
    const encoded = src
      .split('/')
      .map((seg) => encodeURIComponent(seg))
      .join('/');
    return `folio-asset://local/${encoded}`;
  }
  // Web preview fallback lookup
  try {
    const raw = localStorage.getItem('folio_web_assets');
    if (raw) {
      const map = JSON.parse(raw) as Record<string, string>;
      if (map[src]) return map[src];
    }
  } catch {
    // ignore
  }
  return src;
}
