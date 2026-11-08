import { Column, Row, flexRender } from '@tanstack/react-table';
import classcat from 'classcat';
import { memo } from 'preact/compat';

import { c } from '../helpers';
import { columnWidthStyle } from './sizing';
import { TableItem } from './types';

interface TableBodyProps {
  rows: Row<TableItem>[];
  // Only used to invalidate the memo when the set of columns changes.
  columns: Column<TableItem, unknown>[];
  isResizing: boolean;
}

function TableBodyInner({ rows }: TableBodyProps) {
  return (
    <tbody>
      {rows.map((row) => (
        <tr key={row.id}>
          {row.getVisibleCells().map((cell) => {
            return (
              <td
                key={cell.id}
                className={classcat({
                  'mod-has-icon': cell.column.id === 'lane',
                  'mod-search-match': row.columnFiltersMeta[cell.column.id]
                    ? (row.columnFiltersMeta[cell.column.id] as any).itemRank.passed
                    : false,
                })}
              >
                <div
                  className={c('table-cell-wrapper')}
                  style={{ width: columnWidthStyle(cell.column.getIndex()) }}
                >
                  {flexRender(cell.column.columnDef.cell, cell.getContext())}
                </div>
              </td>
            );
          })}
        </tr>
      ))}
    </tbody>
  );
}

/**
 * Widths come from CSS variables on the table, so a column resize never needs
 * to touch the body. While a resize is in progress, skip re-rendering as long
 * as the rows and columns are unchanged. The first frame of a resize and the
 * frame that ends it still render normally.
 */
export const TableBody = memo(TableBodyInner, (prev, next) => {
  return (
    prev.isResizing && next.isResizing && prev.rows === next.rows && prev.columns === next.columns
  );
});
