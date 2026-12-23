import { icon } from '../icons';

export type SortDir = 'asc' | 'desc';

export interface TableSortState {
  key: string;
  dir: SortDir;
}

export interface DataTableColumn<T> {
  key: string;
  label: string;
  align?: 'left' | 'right' | 'center';
  numeric?: boolean;
  sortable?: boolean;
  defaultSortDir?: SortDir;
  sortValue?: (row: T) => string | number;
  render: (row: T, index: number) => string;
  cls?: string;
}

export interface DataTableOptions<T> {
  tableId: string;
  columns: DataTableColumn<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  sort?: TableSortState | null;
  selectedKey?: string | null;
  rowClass?: (row: T, index: number) => string;
  emptyText?: string;
  emptySub?: string;
  maxHeight?: 'none' | 'md' | 'lg';
  ariaLabel?: string;
}

/**
 * Deterministically sorts rows using the column's sortValue accessor.
 */
export function sortTableRows<T>(
  rows: T[],
  columns: DataTableColumn<T>[],
  sort: TableSortState | null | undefined
): T[] {
  if (!sort) return rows;
  const col = columns.find((c) => c.key === sort.key && c.sortable && c.sortValue);
  if (!col || !col.sortValue) return rows;

  const accessor = col.sortValue;
  const mult = sort.dir === 'asc' ? 1 : -1;

  return rows
    .map((row, idx) => ({ row, idx, val: accessor(row) }))
    .sort((a, b) => {
      if (typeof a.val === 'number' && typeof b.val === 'number') {
        if (a.val !== b.val) return (a.val - b.val) * mult;
        return a.idx - b.idx;
      }
      const cmp = String(a.val).localeCompare(String(b.val), undefined, { numeric: true, sensitivity: 'base' });
      return cmp !== 0 ? cmp * mult : a.idx - b.idx;
    })
    .map((item) => item.row);
}

/**
 * Toggles a column's sort direction in a per-table sort map.
 */
export function nextSortState(
  current: TableSortState | undefined,
  colKey: string,
  defaultDir: SortDir = 'desc'
): TableSortState {
  if (current && current.key === colKey) {
    return { key: colKey, dir: current.dir === 'asc' ? 'desc' : 'asc' };
  }
  return { key: colKey, dir: defaultDir };
}

/**
 * Rule 04 §4 Shared DataTable Component:
 * Sticky header, sortable columns with aria-sort, right-aligned tabular numerics,
 * row hover (--bg-elevated), selected row (--bg-subtle + 2px club accent), compact density.
 */
export function renderDataTable<T>(opts: DataTableOptions<T>): string {
  const sortedRows = sortTableRows(opts.rows, opts.columns, opts.sort);
  const heightCls = opts.maxHeight === 'lg' ? 'dt-scroll-lg' : opts.maxHeight === 'md' ? 'dt-scroll-md' : '';
  const ariaAttr = opts.ariaLabel ? ` aria-label="${opts.ariaLabel.replace(/"/g, '&quot;')}"` : '';

  if (sortedRows.length === 0) {
    return `
      <div class="dt-empty">
        <div class="dt-empty-title">${opts.emptyText || 'No data available.'}</div>
        ${opts.emptySub ? `<div class="dt-empty-sub">${opts.emptySub}</div>` : ''}
      </div>
    `;
  }

  const headHtml = opts.columns
    .map((col) => {
      const isRight = col.align === 'right' || (col.numeric && col.align !== 'left');
      const isCenter = col.align === 'center';
      const thCls = [
        isRight ? 'dt-num' : '',
        isCenter ? 'dt-center' : '',
        col.cls || ''
      ]
        .filter(Boolean)
        .join(' ');

      if (!col.sortable) {
        return `<th scope="col"${thCls ? ` class="${thCls}"` : ''}>${col.label}</th>`;
      }

      const isActive = opts.sort?.key === col.key;
      const ariaSort = isActive ? (opts.sort!.dir === 'asc' ? 'ascending' : 'descending') : 'none';
      const sortIcon = isActive
        ? icon(opts.sort!.dir === 'asc' ? 'arrowUp' : 'arrowDown', 12, 'dt-sort-icon active')
        : '<span class="dt-sort-idle" aria-hidden="true"></span>';

      return `
        <th scope="col"${thCls ? ` class="${thCls}"` : ''} aria-sort="${ariaSort}">
          <button
            type="button"
            class="dt-sort-btn ${isRight ? 'dt-sort-right' : ''} ${isActive ? 'active' : ''}"
            data-action="dt-sort"
            data-table="${opts.tableId}"
            data-col="${col.key}"
            data-default-dir="${col.defaultSortDir || (col.numeric ? 'desc' : 'asc')}"
          >
            <span>${col.label}</span>
            ${sortIcon}
          </button>
        </th>
      `;
    })
    .join('');

  const bodyHtml = sortedRows
    .map((row, idx) => {
      const key = opts.rowKey(row);
      const isSelected = opts.selectedKey !== undefined && opts.selectedKey !== null && opts.selectedKey === key;
      const extraCls = opts.rowClass ? opts.rowClass(row, idx) : '';
      const trCls = [isSelected ? 'dt-selected' : '', extraCls].filter(Boolean).join(' ');

      const cellsHtml = opts.columns
        .map((col) => {
          const isRight = col.align === 'right' || (col.numeric && col.align !== 'left');
          const isCenter = col.align === 'center';
          const tdCls = [
            isRight ? 'dt-num' : '',
            isCenter ? 'dt-center' : '',
            col.cls || ''
          ]
            .filter(Boolean)
            .join(' ');
          return `<td${tdCls ? ` class="${tdCls}"` : ''}>${col.render(row, idx)}</td>`;
        })
        .join('');

      return `<tr data-row-key="${key.replace(/"/g, '&quot;')}"${trCls ? ` class="${trCls}"` : ''}>${cellsHtml}</tr>`;
    })
    .join('');

  return `
    <div class="dt-wrap ${heightCls}" data-table-id="${opts.tableId}">
      <table class="dt-table"${ariaAttr}>
        <thead><tr>${headHtml}</tr></thead>
        <tbody>${bodyHtml}</tbody>
      </table>
    </div>
  `;
}
