import React from 'react';

interface InlineMarkdownProps {
  text: string;
  className?: string;
  onClickWikiLink?: (pageTitle: string) => void;
}

/**
 * Pure React inline markdown parser (no dangerouslySetInnerHTML).
 * Supports `code`, **bold**, *italic*, ~~strikethrough~~, [label](url), and [[Wiki Link]].
 */
export const InlineMarkdown: React.FC<InlineMarkdownProps> = ({
  text,
  className,
  onClickWikiLink,
}) => {
  const tokens = parseInline(text, onClickWikiLink);
  return <span className={className}>{tokens}</span>;
};

function parseInline(
  input: string,
  onClickWikiLink?: (pageTitle: string) => void
): React.ReactNode[] {
  if (!input) return [];
  const regex =
    /(`[^`]+`|\*\*[^*]+\*\*|~~[^~]+~~|\*[^*]+\*|\[\[([^\]]+)\]\]|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\))/g;

  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = regex.exec(input)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(input.slice(lastIndex, match.index));
    }

    const token = match[0];
    if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code key={key++} className="inline-md-code">
          {token.slice(1, -1)}
        </code>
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
      nodes.push(
        <a
          key={key++}
          href={match[4]}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
          className="text-blue-600 dark:text-blue-400 underline decoration-blue-500/40 underline-offset-2 hover:decoration-blue-500"
        >
          {match[3]}
        </a>
      );
    } else {
      nodes.push(token);
    }

    lastIndex = regex.lastIndex;
  }

  if (lastIndex < input.length) {
    nodes.push(input.slice(lastIndex));
  }

  return nodes;
}
