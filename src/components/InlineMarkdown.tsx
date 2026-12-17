import React from 'react';
import katex from 'katex';
import { storage } from '../utils/storage';

interface InlineMarkdownProps {
  text: string;
  className?: string;
  trackSelection?: boolean;
  onClickWikiLink?: (pageTitle: string) => void;
}

/**
 * Rich inline markdown parser.
 * Supports $$display math$$, $inline math$, ==highlight==, `code`, **bold**,
 * *italic*, ~~strikethrough~~, [label](url or _assets/...), and [[Wiki Link]].
 */
export const InlineMarkdown: React.FC<InlineMarkdownProps> = ({
  text,
  className,
  trackSelection = false,
  onClickWikiLink,
}) => {
  const tokens = parseInline(text, onClickWikiLink, trackSelection);
  return <span className={className}>{tokens}</span>;
};

function renderMathHtml(expr: string, displayMode: boolean): string {
  try {
    return katex.renderToString(expr.trim(), {
      displayMode,
      throwOnError: false,
      strict: false,
      trust: false,
    });
  } catch {
    return expr;
  }
}

function parseInline(
  input: string,
  onClickWikiLink?: (pageTitle: string) => void,
  trackSelection = false,
): React.ReactNode[] {
  if (!input) return [];
  const regex =
    /(\$\$[^$]+\$\$|\$[^$\n]+\$|`[^`]+`|==[^=]+==|\*\*[^*]+\*\*|~~[^~]+~~|\*[^*]+\*|\[\[([^\]]+)\]\]|\[([^\]]+)\]\((https?:\/\/[^\s)]+|_assets\/[^)]+)\))/g;

  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;
  const addPlain = (start: number, end: number) => {
    const text = input.slice(start, end);
    nodes.push(trackSelection
      ? <span key={key++} data-source-start={start} data-source-end={end} data-source-mode="plain">{text}</span>
      : text);
  };

  while ((match = regex.exec(input)) !== null) {
    if (match.index > lastIndex) {
      addPlain(lastIndex, match.index);
    }

    const token = match[0];
    if (token.startsWith('$$') && token.endsWith('$$')) {
      const html = renderMathHtml(token.slice(2, -2), true);
      nodes.push(
        <span
          key={key++}
          className="block my-2 overflow-x-auto"
          dangerouslySetInnerHTML={{ __html: html }}
        />
      );
    } else if (token.startsWith('$') && token.endsWith('$')) {
      const html = renderMathHtml(token.slice(1, -1), false);
      nodes.push(
        <span
          key={key++}
          className="inline-block align-middle mx-0.5"
          dangerouslySetInnerHTML={{ __html: html }}
        />
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code key={key++} className="inline-md-code">
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('==') && token.endsWith('==')) {
      nodes.push(
        <mark
          key={key++}
          className="px-1 py-0.2 rounded bg-amber-300/60 dark:bg-amber-400/30 text-inherit"
        >
          {parseInline(token.slice(2, -2), onClickWikiLink)}
        </mark>
      );
    } else if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong key={key++} className="font-semibold">
          {parseInline(token.slice(2, -2), onClickWikiLink)}
        </strong>
      );
    } else if (token.startsWith('~~') && token.endsWith('~~')) {
      nodes.push(
        <del key={key++} className="opacity-65 line-through">
          {parseInline(token.slice(2, -2), onClickWikiLink)}
        </del>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(
        <em key={key++} className="italic">
          {parseInline(token.slice(1, -1), onClickWikiLink)}
        </em>
      );
    } else if (match[2]) {
      const targetTitle = match[2].trim();
      nodes.push(
        <button
          key={key++}
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onClickWikiLink?.(targetTitle);
          }}
          className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded bg-blue-500/10 text-blue-600 dark:text-blue-400 hover:bg-blue-500/20 font-medium underline decoration-blue-500/35 underline-offset-2"
          title={`"${targetTitle}" 페이지로 이동`}
        >
          📄 {targetTitle}
        </button>
      );
    } else if (match[3] && match[4]) {
      const href = match[4];
      if (href.startsWith('_assets/')) {
        nodes.push(
          <button
            key={key++}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              storage.openAsset(href);
            }}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 border border-emerald-500/25 font-medium text-[0.92em]"
            title="클릭하여 원본 파일 열기"
          >
            📎 {match[3]}
          </button>
        );
      } else {
        nodes.push(
          <a
            key={key++}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="text-blue-600 dark:text-blue-400 underline decoration-blue-500/40 underline-offset-2 hover:decoration-blue-500"
          >
            {match[3]}
          </a>
        );
      }
    } else {
      nodes.push(token);
    }

    if (trackSelection) {
      const rendered = nodes.pop();
      const width = token.startsWith('**') || token.startsWith('~~') || token.startsWith('==') ? 2
        : token.startsWith('*') || token.startsWith('`') ? 1 : 0;
      const plainInside = width > 0 && (token.startsWith('`') || !/[\$*=~`\[]/.test(token.slice(width, -width)));
      nodes.push(<span key={key++} data-source-start={match.index} data-source-end={regex.lastIndex}
        data-source-mode={plainInside ? 'delimited' : 'atomic'}
        data-source-delimiter={plainInside ? width : undefined}>{rendered}</span>);
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < input.length) {
    addPlain(lastIndex, input.length);
  }

  return nodes;
}
