import { createContext } from 'react'
import type { TableMenuItem } from '../../slots'

/** Says which row's kebab menu is open, or has just closed. */
export type RowMenuReport = (rowId: string, open: boolean) => void

/**
 * How a row's kebab tells the table its menu is showing. The kebab is rendered by a column the
 * consumer declared, far from the table that draws the row, so the report travels by context rather
 * than by prop — `CrudTable` provides it, `rowActionsColumn`'s cell consumes it. Absent (a grid
 * mounted outside `CrudTable`), the kebab reports to nobody and nothing is painted.
 */
export const RowMenuReportContext = createContext<RowMenuReport | undefined>(undefined)

/** The menu of the ticked rows, which acts on every one of them. */
export interface SelectionActions {
    items: TableMenuItem[]
    /** Already-translated name of the menu; it carries the count, e.g. "Actions for 5 devices". */
    label: string
}

/** The menu of the ticked rows where this row opens it, nothing where the row keeps its own. */
export type SelectionActionsOfRow = (rowId: string) => SelectionActions | undefined

/** By context like the report above: passed through the columns, every tick would rebuild them. */
export const SelectionActionsContext = createContext<SelectionActionsOfRow | undefined>(undefined)
