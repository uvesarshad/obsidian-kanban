/**
 * Column-width CSS variables for the table view.
 *
 * While a column is being resized the table state changes on every pointer
 * move. Instead of passing pixel widths to every cell (which forces the whole
 * body to re-render), widths are exposed once as CSS variables on the <table>
 * element and cells reference them via `calc(var(--col-N-size) * 1px)`.
 *
 * Variables are keyed by column index, not column id: ids can come from user
 * metadata keys and may contain characters that are awkward in CSS identifiers.
 */

export interface SizedColumn {
  getIndex(): number;
  getSize(): number;
}

export function columnSizeVarName(index: number): string {
  return `--col-${index}-size`;
}

export function columnWidthStyle(index: number): string {
  return `calc(var(${columnSizeVarName(index)}) * 1px)`;
}

export function buildColumnSizeVars(columns: SizedColumn[]): Record<string, number> {
  const vars: Record<string, number> = {};
  for (const column of columns) {
    vars[columnSizeVarName(column.getIndex())] = column.getSize();
  }
  return vars;
}
