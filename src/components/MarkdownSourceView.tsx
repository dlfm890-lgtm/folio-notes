import React, { useState } from 'react';
import { Copy, Check, FileCode2 } from 'lucide-react';
import { PageDoc } from '../types';
import { storage } from '../utils/storage';

interface MarkdownSourceViewProps {
  page: PageDoc;
  onChangeContent: (markdown: string) => void;
}

export const MarkdownSourceView: React.FC<MarkdownSourceViewProps> = ({
  page,
  onChangeContent,
}) => {
  const [copied, setCopied] = useState(false);

  const frontmatterPreview = [
    '---',
    `id: "${page.id}"`,
    `title: "${page.title}"`,
    page.icon ? `icon: "${page.icon}"` : null,
    page.cover ? `cover: "${page.cover}"` : null,
    page.parentId ? `parentId: "${page.parentId}"` : null,
    `type: "${page.type}"`,
    page.props ? `props: ${JSON.stringify(page.props)}` : null,
    `updatedAt: "${page.updatedAt}"`,
    '---',
  ]
    .filter(Boolean)
    .join('\n');

  const handleCopy = () => {
    storage.copyText(`${frontmatterPreview}\n\n${page.content}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="max-w-[820px] mx-auto px-10 py-6 space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-[13px] font-medium text-[var(--text-muted)]">
          <FileCode2 size={15} />
          <span>{page.fileName || `${page.title || '제목 없음'}.md`}</span>
          <span className="text-[11px] px-1.5 py-0.5 rounded bg-[var(--bg-active)]">
            양방향 실시간 편집
          </span>
        </div>
        <button
          type="button"
          onClick={handleCopy}
          className="flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[12px] border border-[var(--border-subtle)] hover:bg-[var(--bg-hover)]"
        >
          {copied ? <Check size={13} className="text-emerald-500" /> : <Copy size={13} />}
          {copied ? '복사됨' : '전체 복사'}
        </button>
      </div>

      {/* Frontmatter preview */}
      <pre className="p-3.5 rounded-xl bg-[var(--bg-sidebar)] border border-[var(--border-subtle)] font-mono text-[12px] leading-relaxed text-[var(--text-muted)] overflow-x-auto">
        {frontmatterPreview}
      </pre>

      {/* Editable raw markdown body */}
      <textarea
        value={page.content}
        onChange={(e) => onChangeContent(e.target.value)}
        spellCheck={false}
        className="w-full min-h-[480px] p-4 rounded-xl bg-[var(--bg-sidebar)]/60 border border-[var(--border-subtle)] font-mono text-[13.5px] leading-relaxed text-[var(--text-primary)] outline-none focus:border-blue-500 resize-y"
        placeholder="마크다운 내용을 직접 작성하세요..."
      />
    </div>
  );
};
