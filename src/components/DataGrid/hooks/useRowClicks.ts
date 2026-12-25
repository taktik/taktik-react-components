import { useCallback, useMemo } from 'react'
import type { CellMouseArgs, CellMouseEvent } from 'react-data-grid'
import { clickModifiers, type ClickModifiers } from '../../../selectionClicks'
import {
    clickBelongsToRow,
    SELECTION_COLUMN_KEY,
    toggleExpanded,
    type DataGridExpandable
} from '../Expandable'
import type { RowTick } from '../SelectionCell'
import type { RowDefinition } from '../types'

/** The keys a click was made with, and the rows it was made among. */
export interface RowClick {
    modifiers: ClickModifiers
    /** The rows that can be selected on the page as it stands on screen: filtered and sorted. */
    shownIds: readonly string[]
}

/**
 * What the row answers to a mouse, for the whole row rather than one cell — a click opening the
 * record it stands for. The grid decides WHERE a gesture counts, not the consumer (see
 * `clickBelongsToRow`): a checkbox, an expander chevron, a link or a button inside a cell keeps
 * answering for itself, and a detail row is never a handle.
 */
export interface DataGridRowGestures<Row extends RowDefinition> {
    /**
     * A single click on the row. On an `expandable` grid, expanding the row is what a click does
     * unless this replaces it — a consumer that sets it owns the gesture, and the chevron stays as
     * the way to open a detail.
     */
    onClick?: (row: Row, click: RowClick) => void
    /**
     * A row's checkbox, answered here instead of by the grid: its own Shift + click ranges from the
     * last BOX clicked, and knows nothing of a row picked by its click. Setting it also keeps a
     * Shift + click from selecting the text it runs over.
     */
    onTick?: (rowId: string, range: boolean, shownIds: readonly string[]) => void
    /**
     * Columns whose cells belong to themselves rather than to the row, on top of the selection and
     * expander cells the grid already knows. A row-actions column is the case: its kebab does not
     * fill the cell, so a click in the padding beside it would otherwise act on the row.
     */
    excludedColumns?: string[]
}

type CellMouseHandler<R> = (args: CellMouseArgs<R, unknown>, event: CellMouseEvent) => void

interface RowClicksOptions<R extends RowDefinition> {
    /** The rows as they stand on screen. */
    rows: readonly R[]
    canSelect: (row: R) => boolean
    expandable?: DataGridExpandable<R>
    rowGestures?: DataGridRowGestures<R>
    /** The consumer's own handlers, which run first. */
    onCellMouseDown?: CellMouseHandler<R> | null
    onCellClick?: CellMouseHandler<R> | null
}

interface RowClicks<R> {
    /** Who answers a row's checkbox; undefined leaves it to the grid. */
    tickRow: RowTick | undefined
    handleCellMouseDown: CellMouseHandler<R>
    handleCellClick: CellMouseHandler<R>
}

/** What the grid makes of a click on a row or on its checkbox. */
export const useRowClicks = <R extends RowDefinition>({
    rows,
    canSelect,
    expandable,
    rowGestures,
    onCellMouseDown,
    onCellClick
}: RowClicksOptions<R>): RowClicks<R> => {
    const shownIds = useMemo(() => rows.filter(canSelect).map((row) => row.id), [rows, canSelect])

    /** What a click on the row means: the consumer's action, or opening the row where it expands. */
    const runRowClick = useCallback(
        (row: R, modifiers: ClickModifiers) => {
            if (rowGestures?.onClick) {
                rowGestures.onClick(row, { modifiers, shownIds })
            } else if (expandable) {
                toggleExpanded(expandable, row.id)
            }
        },
        [rowGestures, expandable, shownIds]
    )

    const onTick = rowGestures?.onTick
    const tickRow = useMemo<RowTick | undefined>(
        () => onTick && ((rowId, range) => onTick(rowId, range, shownIds)),
        [onTick, shownIds]
    )

    const handleCellMouseDown = useCallback(
        (args: CellMouseArgs<R, unknown>, event: CellMouseEvent) => {
            onCellMouseDown?.(args, event)
            if (
                event.shiftKey &&
                onTick &&
                (args.column.key === SELECTION_COLUMN_KEY ||
                    clickBelongsToRow(
                        args.row,
                        args.column.key,
                        event.target,
                        rowGestures?.excludedColumns
                    ))
            ) {
                // The browser would select the text of every row from the last click to this one
                event.preventDefault()
            }
        },
        [onCellMouseDown, onTick, rowGestures?.excludedColumns]
    )

    /**
     * A click anywhere on a row runs its action — the consumer's, or the expansion an `expandable`
     * grid does by itself. The consumer's own `onCellClick` runs first and can claim the click with
     * `preventGridDefault()`, as for any other grid default.
     */
    const handleCellClick = useCallback(
        (args: CellMouseArgs<R, unknown>, event: CellMouseEvent) => {
            onCellClick?.(args, event)
            if (event.isGridDefaultPrevented()) {
                return
            }
            if (!expandable && !rowGestures?.onClick) {
                return
            }
            const modifiers = clickModifiers(event)
            // The click that ENDS a text-selection drag still fires on the cell. Running the row
            // action would rebuild the row and destroy the selection the user just made — before
            // they could right-click it for the browser's Copy.
            //
            // ⚠ Only a FIRST click (detail 1) can be that drag's end. A rapid second or third click
            // (detail ≥ 2) makes a selection of its own — the browser selects the word or line under
            // the caret, snapping to the nearest text even from a cell's blank space — and eating
            // those turned fast toggle-clicking into a lottery: every other click died against a
            // selection the click itself had just created.
            const selection = window.getSelection()
            if (
                !(modifiers.range && onTick) &&
                event.detail <= 1 &&
                selection &&
                !selection.isCollapsed &&
                event.target instanceof Node &&
                selection.containsNode(event.target, true)
            ) {
                return
            }
            if (
                clickBelongsToRow(
                    args.row,
                    args.column.key,
                    event.target,
                    rowGestures?.excludedColumns
                )
            ) {
                runRowClick(args.row, modifiers)
            }
        },
        [onCellClick, expandable, rowGestures, onTick, runRowClick]
    )

    return { tickRow, handleCellMouseDown, handleCellClick }
}
