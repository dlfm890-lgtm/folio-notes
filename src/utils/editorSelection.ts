type Boundary = { node: Node; offset: number };
type SourceBoundary = {
  id: string;
  offset: number;
  delimiter: number;
  tokenEnd: number;
  tokenStart: number;
};

function sourceBoundary(boundary: Boundary, side: 'start' | 'end'): SourceBoundary | null {
  const element = boundary.node instanceof Element ? boundary.node : boundary.node.parentElement;
  const block = element?.closest<HTMLElement>('[data-editor-text]');
  if (!block) return null;
  const probe = document.createRange();
  probe.setStart(boundary.node, boundary.offset);
  probe.collapse(true);
  const segments = [...block.querySelectorAll<HTMLElement>('[data-source-start]')];
  const segment = element?.closest<HTMLElement>('[data-source-start]')
    ?? segments.find(candidate => {
      const interval = document.createRange();
      interval.selectNodeContents(candidate);
      return interval.compareBoundaryPoints(Range.END_TO_END, probe) >= 0;
    })
    ?? segments.at(-1);
  if (!segment) return null;
  const id = block.dataset.editorText!;
  const tokenStart = Number(segment.dataset.sourceStart);
  const tokenEnd = Number(segment.dataset.sourceEnd);
  const position = document.createRange();
  position.selectNodeContents(segment);
  if (position.comparePoint(boundary.node, boundary.offset) < 0) {
    return { id, offset: tokenStart, tokenStart, tokenEnd, delimiter: 0 };
  }
  if (position.comparePoint(boundary.node, boundary.offset) > 0) {
    return { id, offset: tokenEnd, tokenStart, tokenEnd, delimiter: 0 };
  }
  position.setEnd(boundary.node, boundary.offset);
  const index = position.toString().length;
  const renderedLength = segment.textContent?.length || 0;
  const delimiter = Number(segment.dataset.sourceDelimiter || 0);
  let offset: number;
  if (index === 0) offset = tokenStart;
  else if (index >= renderedLength) offset = tokenEnd;
  else if (segment.dataset.sourceMode === 'atomic') offset = side === 'start' ? tokenStart : tokenEnd;
  else offset = tokenStart + delimiter + index;
  return { id, offset, delimiter: offset === tokenStart || offset === tokenEnd ? 0 : delimiter, tokenStart, tokenEnd };
}

export function readEditorSelection(root: HTMLElement) {
  const selection = window.getSelection();
  if (!selection || selection.isCollapsed || !selection.rangeCount) return null;
  const range = selection.getRangeAt(0);
  if (!root.contains(range.startContainer) || !root.contains(range.endContainer)) return null;
  const start = sourceBoundary({ node: range.startContainer, offset: range.startOffset }, 'start');
  const end = sourceBoundary({ node: range.endContainer, offset: range.endOffset }, 'end');
  if (!start || !end || (start.id === end.id && start.offset >= end.offset)) return null;
  return { selection, start, end };
}

export function remainingBefore(text: string, boundary: SourceBoundary) {
  const prefix = text.slice(0, boundary.offset);
  return boundary.delimiter ? prefix + text.slice(boundary.tokenEnd - boundary.delimiter, boundary.tokenEnd) : prefix;
}

export function remainingAfter(text: string, boundary: SourceBoundary) {
  const suffix = text.slice(boundary.offset);
  return boundary.delimiter ? text.slice(boundary.tokenStart, boundary.tokenStart + boundary.delimiter) + suffix : suffix;
}
