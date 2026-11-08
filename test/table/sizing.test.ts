import { describe, expect, it } from 'vitest';

import {
  buildColumnSizeVars,
  columnSizeVarName,
  columnWidthStyle,
} from '../../src/components/Table/sizing';

const col = (index: number, size: number) => ({ getIndex: () => index, getSize: () => size });

describe('table column size variables', () => {
  it('names variables by column index', () => {
    expect(columnSizeVarName(3)).toBe('--col-3-size');
    expect(columnWidthStyle(3)).toBe('calc(var(--col-3-size) * 1px)');
  });

  it('builds one variable per column from current sizes', () => {
    expect(buildColumnSizeVars([col(0, 272), col(1, 150), col(2, 90)])).toEqual({
      '--col-0-size': 272,
      '--col-1-size': 150,
      '--col-2-size': 90,
    });
  });

  it('reflects a resized column', () => {
    expect(buildColumnSizeVars([col(0, 300), col(1, 150)])['--col-0-size']).toBe(300);
  });

  it('returns an empty map for no columns', () => {
    expect(buildColumnSizeVars([])).toEqual({});
  });
});
