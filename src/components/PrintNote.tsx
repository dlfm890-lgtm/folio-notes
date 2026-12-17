import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import type { Block, PageDoc } from '../types';
import { markdownToBlocks, resolveAssetUrl } from '../utils/markdown';

function PrintTable({ rows, widths }: { rows: string[][]; widths?: number[] }) {
  if (!rows.length) return null;
  // Very wide tables cannot fit even a single Korean character per cell on A4.
  if (rows[0].length > 12) {
    return <>{(rows.length > 1 ? rows.slice(1) : rows).map((row, i) =>
      <section key={i}>{row.map((cell, j) =>
        <p key={j}><strong>{rows[0][j]}</strong> {cell}</p>)}</section>)}</>;
  }
  const total = widths?.reduce((a, b) => a + b, 0) || 0;
  return <table>
    {widths && total > 0 && <colgroup>{widths.map((width, i) =>
      <col key={i} style={{ width: (6 + (100 - 6 * widths.length) * width / total) + '%' }} />
    )}</colgroup>}
    <thead><tr>{rows[0].map((cell, j) => <th key={j}>{cell}</th>)}</tr></thead>
    <tbody>{rows.slice(1).map((row, i) =>
      <tr key={i}>{row.map((cell, j) => <td key={j}>{cell}</td>)}</tr>)}</tbody>
  </table>;
}

function PrintBlock({ b, number }: { b: Block; number: number }) {
  switch (b.type) {
    case 'h1': return <h2>{b.content}</h2>;
    case 'h2': return <h3>{b.content}</h3>;
    case 'h3': return <h4>{b.content}</h4>;
    case 'table': return <PrintTable rows={b.rows || []} widths={b.columnWidths} />;
    case 'code': return <pre>{b.content}</pre>;
    case 'image': return <figure><img src={resolveAssetUrl(b.imageUrl)} alt={b.caption || '이미지'} />
      {b.caption && <figcaption>{b.caption}</figcaption>}</figure>;
    case 'pdf': return <p>PDF · {b.pdfTitle || b.pdfUrl}</p>;
    case 'audio': return <p>오디오 · {b.audioTitle || b.audioUrl}</p>;
    case 'bookmark': return <p>{b.bookmarkTitle} {b.bookmarkUrl}</p>;
    case 'toggle': return <><h4>{b.content}</h4><p>{b.toggleBody}</p></>;
    case 'divider': return <hr />;
    case 'callout': return <blockquote>{b.calloutIcon} {b.content}</blockquote>;
    case 'quote': return <blockquote>{b.content}</blockquote>;
    case 'todo':
    case 'bullet':
    case 'numbered':
      return <p style={{ marginLeft: Math.min(b.indent || 0, 6) * 16 }}>
        {b.type === 'todo' ? (b.checked ? '☑' : '☐') : b.type === 'bullet' ? '•' : number + '.'} {b.content}
      </p>;
    default: return <p>{b.content}</p>;
  }
}

function PrintNote({ page, pages }: { page: PageDoc; pages: PageDoc[] }) {
  let number = 0;
  const schema = page.dbSchema;
  const fields = schema?.customFields || [];
  return <>
    <h1>{page.title || '제목 없음'}</h1>
    {markdownToBlocks(page.content).map(b => {
      number = b.type === 'numbered' ? number + 1 : 0;
      return <PrintBlock key={b.id} b={b} number={number} />;
    })}
    {page.type === 'database' && <PrintTable rows={[
      ['제목', '상태', '우선순위', '기한', '태그', ...fields.map(f => f.name)],
      ...pages.filter(p => p.parentId === page.id && !p.isTrashed).map(p => [
        (p.props?.done ? '☑ ' : '') + p.title,
        schema?.statuses.find(s => s.id === p.props?.status)?.label || p.props?.status || '',
        p.props?.priority || '', p.props?.dueDate || '', p.props?.tags?.join(', ') || '',
        ...fields.map(f => p.props?.custom?.[f.id] || ''),
      ]),
    ]} />}
  </>;
}

// Print a snapshot outside the fixed-height editor, including when split view is open.
export async function printNote(page: PageDoc, pages: PageDoc[]): Promise<string | false> {
  if (document.getElementById('folio-print')) return false;
  const host = document.createElement('article');
  host.id = 'folio-print';
  document.body.append(host);
  const root = createRoot(host);
  try {
    flushSync(() => root.render(<PrintNote page={page} pages={pages} />));
    const images = Array.from(host.querySelectorAll('img'));
    if (images.length) {
      let timeout: number | undefined;
      try {
        await Promise.race([
          Promise.all(images.map(img => img.decode())),
          new Promise<never>((_, reject) => {
            timeout = window.setTimeout(() => reject(new Error('Image timeout')), 15000);
          }),
        ]);
      } catch {
        throw new Error('이미지를 불러오지 못했습니다. 원본 파일과 연결 상태를 확인해 주세요.');
      } finally {
        window.clearTimeout(timeout);
      }
    }
    await document.fonts.ready;
    if (window.folio) return await window.folio.exportPDF({ title: page.title || '제목 없음' });
    window.print();
    return false;
  } finally {
    root.unmount();
    host.remove();
  }
}
