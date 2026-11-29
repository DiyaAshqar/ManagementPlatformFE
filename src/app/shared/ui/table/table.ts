import { UiTemplate } from '../template.directive';
import { UiCellEditor, UiEditableRow, UiResizableColumn, UiRowEditAction, UiSortableColumn, UiSortIcon, UiTableCheckbox } from './table-controls';
import { UiTable } from './table.component';

export { UiTable, UiTable as Table } from './table.component';
export type { UiTableLazyLoadEvent as TableLazyLoadEvent } from './table.component';
export { UiTemplate } from '../template.directive';
export { UiCellEditor, UiEditableRow, UiResizableColumn, UiRowEditAction, UiSortableColumn, UiSortIcon, UiTableCheckbox } from './table-controls';

export const TableModule = [
  UiTable, UiTemplate, UiSortableColumn, UiSortIcon, UiResizableColumn, UiEditableRow, UiRowEditAction, UiCellEditor, UiTableCheckbox,
] as const;
