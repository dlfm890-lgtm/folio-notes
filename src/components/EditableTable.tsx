import { useState } from 'react';
import type { Block } from '../types';

type Props = {
  block: Block;
  updateBlock: (id: string, patch: Partial<Block>) => void;
};

export function EditableTable({ block, updateBlock }: Props) {
  const rows = block.rows ?? [['열 1', '열 2'], ['', '']];
  const [drag, setDrag] = useState<{
    index: number; startX: number; initial: number[]; widths: number[];
  } | null>(null);
  const widths = drag?.widths ?? block.columnWidths;

  return (
    <table className="table-fixed border-collapse text-[13.5px]"
      style={{ width: widths ? widths.reduce((a, b) => a + b, 0) : '100%', minWidth: rows[0].length * 110 }}>
      <colgroup>
        {rows[0].map((_, i) => <col key={i} style={{ width: widths?.[i] }} />)}
      </colgroup>
      <tbody>
        {rows.map((row, r) => (
          <tr key={r} className={`border-b last:border-b-0 border-[var(--border-subtle)] ${
            r === 0 ? 'bg-[var(--bg-sidebar)] font-semibold' : ''
          }`}>
            {row.map((cell, c) => (
              <td key={c} className="relative align-top border-r last:border-r-0 border-[var(--border-subtle)] p-0">
                <textarea
                  rows={1}
                  aria-label={`${r + 1}행 ${c + 1}열`}
                  value={cell}
                  onChange={(e) => {
                    const value = e.currentTarget.value;
                    const next = rows.slice();
                    next[r] = row.slice();
                    next[r][c] = value;
                    updateBlock(block.id, { rows: next });
                  }}
                  placeholder={r === 0 ? `열 ${c + 1}` : ''}
                  className="block w-full min-w-0 resize-none [field-sizing:content] [overflow-wrap:anywhere] px-3 py-2 bg-transparent outline-none focus:bg-blue-500/5"
                />
                {r === 0 && (
                  <button type="button"
                    aria-label={`${c + 1}열 너비 조절`}
                    title="드래그해서 열 너비 조절 · 더블클릭해서 전체 너비 초기화"
                    className="absolute inset-y-0 right-0 w-2 cursor-col-resize touch-none hover:bg-blue-500/40 focus-visible:bg-blue-500/40"
                    onDoubleClick={() => updateBlock(block.id, { columnWidths: undefined })}
                    onPointerDown={(e) => {
                      if (e.button !== 0 || !e.isPrimary) return;
                      const initial = Array.from(e.currentTarget.closest('tr')!.cells, td => td.offsetWidth);
                      e.currentTarget.setPointerCapture(e.pointerId);
                      setDrag({ index: c, startX: e.clientX, initial, widths: initial });
                    }}
                    onPointerMove={(e) => {
                      if (drag?.index !== c || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
                      const next = drag.initial.slice();
                      next[c] = Math.max(110, Math.round(next[c] + e.clientX - drag.startX));
                      setDrag({ ...drag, widths: next });
                    }}
                    onPointerUp={() => {
                      if (drag?.index === c && drag.widths !== drag.initial) {
                        updateBlock(block.id, { columnWidths: drag.widths });
                      }
                      setDrag(null);
                    }}
                    onLostPointerCapture={() => setDrag(null)}
                  />
                )}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
