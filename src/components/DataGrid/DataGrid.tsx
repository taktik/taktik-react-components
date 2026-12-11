import React, {
    Key,
    ReactNode,
    useCallback,
    useContext,
    useEffect,
    useLayoutEffect,
    useMemo,
    useRef,
    useState
} from 'react'
import {
    CalculatedColumn,
    CellMouseArgs,
    CellMouseEvent,
    DataGrid as Grid,
    DataGridProps as DataGridPropsFromLib,
    RenderRowProps,
    Renderers,
    Row as GridRow,
    SortColumn
} from 'react-data-grid'
import { DataGridTheme, defaultTheme } from './dataGridTheme'
import { Container } from './Container'
import { VisibilityMenu } from './VisibilityColumnChooser'
import styled from 'styled-components'
import { ColumnDefinition, RowDefinition } from './types'
import { useLocalSorting } from './hooks/useLocalSorting'
import { useComputeFinalColumns } from './hooks/useComputeFinalColumns'
import { renderGridCheckbox } from './GridCheckbox'
import 'react-data-grid/lib/styles.css'
import { PulseLoader } from 'react-spinners'
import { FilterProvider, Filters } from './FilterProvider'
import { useLocalFiltering } from './hooks/useLocalFiltering'
import { FooterCount, Pagination, Props as PaginationProps } from './Pagination'
import { PaginationControl, usePagination } from './hooks/usePagination'
import { VisibilityContext, VisibilityProvider } from './VisibilityProvider'
import { draftColumns, draftRowClass, draftRows } from './draft'
import { DEFAULT_ROW_HEIGHT } from './rowRhythm'
import { useTableRuntime } from '../../TableProvider'
import {
    clickBelongsToRow,
    DataGridExpandable,
    DEFAULT_DETAIL_HEIGHT,
    detailAwareRowHeight,
    detailRowClass,
    toggleExpanded,
    withDetailRendering,
    withDetailRows
} from './Expandable'

/* The expandable-rows PUBLIC surface: the composition entry points, the behaviour helpers a
   consumer's tests may pin (row classing, heights, click handling), and the two column
   identifiers. The styled fragments and remaining internals are implementation — a barrel
   `export *` would freeze them as API. */
export {
    withDetailRows,
    withDetailRendering,
    isDetailRow,
    detailRowClass,
    detailAwareRowHeight,
    clickBelongsToRow,
    ExpanderToggle,
    SELECTION_COLUMN_KEY,
    EXPANDER_COLUMN_KEY
} from './Expandable'
export type { DataGridExpandable } from './Expandable'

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
    onClick?: (row: Row) => void
    /**
     * Columns whose cells belong to themselves rather than to the row, on top of the selection and
     * expander cells the grid already knows. A row-actions column is the case: its kebab does not
     * fill the cell, so a click in the padding beside it would otherwise act on the row.
     */
    excludedColumns?: string[]
}

/**
 * What a consumer's own row renderer is handed: react-data-grid's row props, plus the row's columns
 * as a plain array.
 *
 * react-data-grid hands a row a GENERATOR FACTORY rather than an array, so that a row can be built
 * without materialising anything. A consumer answering the mouse needs the list itself — which
 * column a hovered element sits in is a question about the whole row — and materialising it inside
 * the renderer would allocate one array per row per render, on the hottest path the grid has. The
 * grid does it once instead: the factory is stable for as long as the column layout is, so one array
 * serves every row until the columns, the scroll position or the viewport change it.
 */
export interface DataGridRenderRowProps<Row> extends RenderRowProps<Row> {
    /**
     * The row's columns in the order react-data-grid laid them out, which is not the order they were
     * declared in — and under column virtualization, only the ones it is rendering.
     *
     * ⚠ Not a DOM attribute: a consumer spreading these props onto an element drops this one first.
     */
    viewportColumns: readonly CalculatedColumn<Row, unknown>[]
}

/** The class the row named by `activeRowId` carries — `Container` paints it as a picked row. */
export const ACTIVE_ROW_CLASS = 'rdg-row-active'
/** The class the row named by `menuRowId` carries — `Container` holds its hover paint. */
export const MENU_ROW_CLASS = 'rdg-row-menu-open'

export type DataGridRenderers<Row> = Omit<Renderers<Row, unknown>, 'renderRow'> & {
    renderRow?: (key: Key, props: DataGridRenderRowProps<Row>) => ReactNode
}

/**
 * ⚠ `onColumnsReorder` is omitted deliberately: react-data-grid's own drag-a-header reorder is NOT
 * supported here. Column order is the column chooser's, reported as an array of keys
 * (`visibilityColumnFeature.onColumnOrderChange`) — two vocabularies for one idea, and letting both
 * through would mean two gestures writing an order neither knows about.
 */
export type DataGridProps<Row extends RowDefinition> = Omit<
    DataGridPropsFromLib<Row>,
    | 'columns'
    | 'rows'
    | 'selectedRows'
    | 'onSelectedRowsChange'
    | 'onColumnResize'
    | 'onColumnsReorder'
    | 'renderers'
> & {
    /** See {@link DataGridRenderRowProps} for what `renderRow` is handed on top of the library's own props. */
    renderers?: DataGridRenderers<Row>
    /**
     * A column the user dragged wider or narrower, by KEY and in pixels, reported on every step of
     * the drag.
     *
     * react-data-grid reports the resize by COLUMN, and the grid's own array is not the one the
     * consumer handed it — the selection (or expander) column is injected, the visibility feature has
     * already dropped the hidden ones, and react-data-grid re-orders what is left. The key is the one
     * identifier that means the same thing on both sides, so that is what a consumer is given.
     *
     * A consumer PERSISTING a width wants `columnWidths`/`onColumnWidthsChange` instead: those report
     * once, when the drag settles.
     */
    onColumnResize?: (columnKey: string, width: number) => void
    /**
     * Whether rows can be picked at all. Defaults to true, so a grid that hands over
     * `onSelectedRowsChange` gets its checkbox column as it always has; set it `false` to keep the
     * handler and drop the column — for a table whose selection is driven from somewhere else, or
     * one that turns picking off for a reader who may not act on the rows.
     */
    selectable?: boolean
    /**
     * Accessible name of the header's select-all checkbox — override it to match the consumer's
     * language, or to say what is being selected ("Select all devices").
     */
    selectAllLabel?: string
    /**
     * The order a grid that holds its own sort opens on, and comes back to: its header cycles
     * ascending → descending → this, so the third click is the way back rather than a dead end.
     */
    defaultSortColumns?: SortColumn[]
    /**
     * Whether the GRID orders the rows — a different question from where the sort VALUE lives.
     *
     * Set it `true` alongside `sortColumns`/`onSortColumnsChange` and the grid still sorts the rows
     * it holds while the consumer keeps the value somewhere it survives a remount (a URL, a store).
     * It is the sorting counterpart of `pagination.control`, which lets a consumer own the page
     * without giving up the slicing.
     *
     * Omitted, it is inferred: the grid sorts unless the consumer took the value, which is the right
     * answer for a grid the SERVER orders and pages.
     */
    sortRowsLocally?: boolean
    columns: ColumnDefinition<Row>[]
    rows: Row[]
    theme?: DataGridTheme
    /**
     * With no rows yet, the grid drafts placeholder rows in its own columns. With rows on screen, it
     * keeps them and shows the refresh: over its rows, or through the host's `reportRefresh`.
     */
    loading?: boolean
    selectedRows?: string[]
    onSelectedRowsChange?: (rows: string[]) => void
    /**
     * The ONE row the consumer is showing elsewhere — a details panel beside the grid — painted as
     * a picked row is, without a selection column: a table that opens one record at a time has no
     * set to tick, and a highlight that needed the checkbox column would force one on it.
     */
    activeRowId?: string
    /**
     * The row whose actions menu is open — from its kebab or from a right-click. It keeps its HOVER
     * paint while the menu shows, since the pointer has left it for the menu and nothing else on
     * screen would say which row the menu is about. Deliberately not the picked paint: that one
     * says "this is the one shown elsewhere", and a menu is a passing thing.
     */
    menuRowId?: string
    /**
     * Rendered centered in the empty grid body when there are no rows (and not loading). A string
     * shows as a plain message; pass a node for a richer empty state (icon + title + hint).
     */
    noDataMessage?: React.ReactNode
    filters?: Filters
    setFilters?: (filters: Filters) => void
    pagination?: {
        enabled?: boolean
        /**
         * The rows per page the grid opens on (`DEFAULT_PAGE_SIZES.SMALL` when omitted). Under
         * `remotePagination` it opens nothing, but it still names the size a reader has not changed:
         * the pager stays drawn while the size in use is another, so it can be set back.
         */
        defaultPageSize?: number
        remotePagination?: PaginationProps
        /** Footer wording ("Rows per page", "of"); applies to local and remote pagination alike. */
        labels?: PaginationProps['labels']
        /**
         * The sizes the footer's dropdown offers. The page size in use is always among them,
         * whoever chose it — a control rendering a value it has no option for shows BLANK, and the
         * next pick silently moves the reader to a size they did not ask for.
         */
        rowsPerPageOptions?: PaginationProps['rowsPerPageOptions']
        /**
         * What the table holds, at the footer's LEFT end ("58 devices") — the counterpart of the
         * pager's own "1-25 of 58". It is called with the count the pager is counting, so the two
         * cannot disagree; the library has no i18n, so the caller words it.
         *
         * When every row fits on the first page at `defaultPageSize`, this count is the whole
         * footer and the pager is not drawn; a grid that names none keeps its pager. With
         * `enabled: false` it is drawn too, over every row after filtering, so a grid that does
         * not page still says how much it holds.
         */
        totalLabel?: PaginationProps['totalLabel']
        /**
         * Controls the LOCAL pager, in the ordinary React shape — pass a value and a callback and
         * the consumer owns that piece of state, pass neither and the grid keeps it as it always
         * has. It is what lets a locally-paged grid put its page somewhere the grid cannot see (a
         * URL, a store) without giving up the slicing it does for you; `remotePagination` remains
         * the separate answer for a grid the SERVER pages.
         */
        control?: PaginationControl
    }
    visibilityColumnFeature?: {
        enabled?: boolean
        visibilityFeatureDisabledFor?: string[]
        /**
         * Columns hidden until the user says otherwise, read once per storage key. Compared by
         * value, so an inline array is safe — the identity of the one passed does not matter.
         */
        hiddenByDefault?: string[]
        localStorageKey?: string
        /**
         * Already translated by the consumer — the library has no i18n. Passing it adds a final
         * "reset column layout" item to the chooser's menu; omitting it leaves the menu as it was.
         */
        resetLabel?: string
        /**
         * Runs when the USER hides or shows a column, never when a grid reads the stored set on
         * mount — for a page holding several tables over one schema, which want one answer between
         * them. Feeding the reported set back as `hiddenByDefault` re-reads it in every sibling.
         */
        onHiddenColumnsChange?: (hiddenColumns: string[]) => void
        /**
         * Runs when the user picks the reset item. "Reset column layout" is ONE way back for every
         * stored layout, so a consumer keeping a second one of its own (the widths its columns were
         * dragged to, the order it arranged them in) clears it from here rather than growing a
         * second menu item beside this one.
         */
        onReset?: () => void
        /**
         * Runs when the reader ARRANGES the chooser's rows — dragged by the grip, or moved with
         * Alt+ArrowUp/ArrowDown — reporting every chooser column in its new order. Top to bottom in
         * the menu is left to right in the table.
         *
         * ⚠ The library reports this one and does not store it: the consumer applies the order to
         * the `columns` it hands back, which is what makes the table and the menu show it. Passing a
         * handler is also what puts the gesture in the menu at all.
         */
        onColumnOrderChange?: (columnKeys: string[]) => void
        /**
         * Already translated by the consumer — the library has no i18n. How a moved column's new
         * place is announced to a screen reader; without one it is said as "Name 2/7".
         */
        reorderAnnouncement?: (column: string, position: number, total: number) => string
    }
    /**
     * Master-detail rows: an open row is followed by one of its own, spanning the grid's width.
     * Expansion state belongs to the consumer, so it survives a re-render of the grid and can be
     * driven from outside it (a url, a "expand all").
     */
    expandable?: DataGridExpandable<Row>
    /** What the whole row answers to a click. */
    rowGestures?: DataGridRowGestures<Row>
}

const ContainerLoading = styled.div`
    position: absolute;
    top: 0;
    height: 100%;
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: center;
`

/**
 * The translucent veil the spinner turns over; out of flow, so the spinner stays centred.
 *
 * It sits OUTSIDE the element the grid's custom properties are set on, so the colour is handed down
 * from the merged theme rather than read with `var()` — and it is the HOST's accent, since a colour
 * of the library's own painted a light-blue wash over a dark grid.
 */
const LoadingScrim = styled.div<{ $color: string }>`
    background-color: ${({ $color }) => $color};
    opacity: 0.1;

    position: absolute;
    top: 0;
    width: 100%;
    height: 100%;
`

/** What a select-all checkbox says when the consumer does not name it. */
const DEFAULT_SELECT_ALL_LABEL = 'Select all rows'

const DataGridBase = <R extends RowDefinition = RowDefinition>({
    theme,
    loading,
    rows,
    columns,
    sortColumns,
    onSortColumnsChange,
    defaultSortColumns,
    sortRowsLocally,
    selectable = true,
    selectedRows,
    onSelectedRowsChange,
    activeRowId,
    menuRowId,
    selectAllLabel = DEFAULT_SELECT_ALL_LABEL,
    noDataMessage,
    filters,
    setFilters,
    pagination,
    renderers,
    expandable,
    rowGestures,
    rowHeight,
    rowClass,
    onCellClick,
    onColumnResize,
    columnWidths,
    onColumnWidthsChange,
    onCellMouseDown,
    onCellDoubleClick,
    onCellContextMenu,
    onCellKeyDown,
    onCellCopy,
    onCellPaste,
    onActivePositionChange,
    onRowsChange,
    onFill,
    isRowSelectionDisabled,
    rowKeyGetter,
    ...rest
}: DataGridProps<R>): React.JSX.Element => {
    const { gridKey } = useContext(VisibilityContext)
    const { reportRefresh } = useTableRuntime()

    // Once a load has answered, an empty table is an answer: refetching it is a refresh, not a draft
    const [answered, setAnswered] = useState(!loading)
    if (!loading && !answered) {
        setAnswered(true)
    }
    // The first answer is on its way: nothing about the rows is known yet, not even how many there are
    const drafting = !!loading && !answered && rows.length === 0
    const refreshing = !!loading && !drafting
    useEffect(
        () => (refreshing && reportRefresh ? reportRefresh() : undefined),
        [refreshing, reportRefresh]
    )
    const { pageSize, defaultPageSize, currentPage, setCurrentPage, setPageSize } = usePagination(
        pagination?.defaultPageSize,
        pagination?.control
    )

    // The grid's own fallback goes through the `Checkbox` SLOT, so a consumer that injects one is
    // followed in the selection column too — the one column every table has.
    const renderCheckbox = renderers?.renderCheckbox ?? renderGridCheckbox

    /**
     * The consumer's theme over the library's. Everything INSIDE the grid element reads these as
     * custom properties; the loader sits outside it and takes its colour from here.
     */
    const gridTheme = { ...defaultTheme, ...(theme ?? {}) }
    // `currentColor` rather than a colour of the library's own: a consumer that blanks the variable
    // gets the veil in the text colour it already stands in, not a brand blue from in here.
    const loadingColor = gridTheme['--rdg-loading-color'] ?? 'currentColor'

    const finalColumns = useComputeFinalColumns({
        columns,
        // The expand toggle rides in the selection cell, ahead of the checkbox
        expandable,
        selectionEnabled: selectable && !!onSelectedRowsChange,
        selectableRows: rows,
        selectedRows,
        onSelectedRowsChange,
        renderCheckbox,
        selectAllLabel
    })

    // react-data-grid caches each measured flexible-column width by column key and only
    // re-measures on a grid *width* change, so when the column set changes after first paint
    // (the injected selection column arriving once data loads, a column added or removed by
    // the page) the stale widths make the grid wider or narrower than its container by exactly
    // the added/removed columns' width. Remount the grid whenever the column set changes —
    // the same idiom the visibility feature uses through gridKey.
    //
    // ⚠ This clears rdg's OWN cache and nothing else. The stale measurements a CONSUMER stores and
    // hands back survive a remount and would be re-applied to the fresh grid, which is what the
    // measured-width reset further down drops. Neither replaces the other: one owner each.
    //
    // ⚠ WHICH columns, not in which order: the keys are sorted before they are joined. rdg holds
    // its measured widths BY KEY, so a reorder leaves every one of them right and needs no fresh
    // measurement — and an order-sensitive key would throw the grid away and rebuild it on each
    // step of a reorder (one per Alt+ArrowDown), losing the scroll position and every cell with it.
    //
    // A draft is a layout of its own too: its widths were measured against placeholder bars, so the
    // rows that replace it are measured afresh.
    const columnsKey = useMemo(
        () =>
            finalColumns
                .map((col) => col.key)
                .sort()
                .join('|') + (drafting ? ':draft' : ''),
        [finalColumns, drafting]
    )

    const filtersEnabled = useMemo(
        () => finalColumns.some((col) => col.filterEnabled),
        [finalColumns]
    )
    const isLocalPagination = useMemo(
        () => pagination?.enabled && !pagination.remotePagination,
        [pagination]
    )

    const isLocalFiltering = useMemo(() => !setFilters, [setFilters])

    const rowsFiltered = useLocalFiltering({
        columns: finalColumns,
        rows,
        enabled: isLocalFiltering
    })

    /** Where the sort VALUE lives: with the consumer from the moment it hands over a callback. */
    const isLocalSorting = useMemo(() => !onSortColumnsChange, [onSortColumnsChange])
    /** Who ORDERS THE ROWS — see `sortRowsLocally`, which is the consumer's answer when it has one. */
    const sortsRowsHere = sortRowsLocally ?? isLocalSorting

    const {
        sortedRows: sortedRows,
        sortColumns: localSortColumns,
        setSortedColumns: localSetSortedColumns
    } = useLocalSorting({
        columns: finalColumns,
        rows: rowsFiltered,
        defaultSortColumns,
        sortColumns: isLocalSorting ? undefined : sortColumns,
        enabled: sortsRowsHere
    })

    // The row set can shrink under the current page (a filter narrows it, rows are deleted). Slicing
    // past the end would render an empty grid — and the consumer's "no results" message — while
    // matches exist, so fall back to the last page that still holds rows. A draft has no last page
    // yet: clamping there would send a table opened on page 3 back to page 1 before its rows arrive.
    const safePage = useMemo(() => {
        if (!isLocalPagination || drafting) {
            return currentPage
        }
        const lastPage = Math.max(0, Math.ceil(rowsFiltered.length / pageSize) - 1)
        return Math.min(currentPage, lastPage)
    }, [isLocalPagination, drafting, currentPage, pageSize, rowsFiltered.length])

    useEffect(() => {
        if (safePage !== currentPage) {
            setCurrentPage(safePage)
        }
    }, [safePage, currentPage, setCurrentPage])

    const rowsToDisplay = useMemo(() => {
        if (isLocalPagination) {
            return sortedRows.slice(safePage * pageSize, (safePage + 1) * pageSize)
        }
        return sortedRows
    }, [sortedRows, isLocalPagination, safePage, pageSize])

    // Detail rows are injected LAST, after filtering, sorting and the page slice: a synthetic row
    // added any earlier would be sorted away from its parent and counted by the pager.
    const rowsWithDetails = useMemo(
        () => (expandable ? withDetailRows(rowsToDisplay, expandable.expandedIds) : rowsToDisplay),
        [expandable, rowsToDisplay]
    )

    const displayColumns = useMemo(
        () =>
            drafting
                ? draftColumns(finalColumns)
                : expandable
                  ? withDetailRendering(finalColumns, expandable.renderDetail)
                  : finalColumns,
        [drafting, expandable, finalColumns]
    )

    const reportColumnResize = useCallback(
        (column: CalculatedColumn<R, unknown>, width: number) =>
            onColumnResize?.(column.key, width),
        [onColumnResize]
    )

    /**
     * A measured width belongs to the column set it was measured in. react-data-grid only
     * re-measures on a grid WIDTH change, so a width map handed back after the column set changed
     * keeps every surviving column at the size it had beside its old neighbours — and the grid ends
     * up wider or narrower than its container by exactly the columns that came or went. Dropping the
     * measurements and keeping only what the user DRAGGED is what asks for a fresh measurement;
     * a dragged width is the user's answer and survives.
     *
     * ⚠ The remount above is the other half and covers the other owner: it throws away the cache
     * rdg keeps internally, while this drops the copy the CONSUMER stores. A grid remounted around a
     * width map still holding measurements would simply be handed them again.
     */
    const measuredFor = useRef(columnsKey)
    useLayoutEffect(() => {
        if (measuredFor.current === columnsKey) {
            return
        }
        measuredFor.current = columnsKey
        if (!columnWidths || !onColumnWidthsChange) {
            return
        }
        const dragged = new Map([...columnWidths].filter(([, width]) => width.type === 'resized'))
        if (dragged.size !== columnWidths.size) {
            onColumnWidthsChange(dragged)
        }
    }, [columnsKey, columnWidths, onColumnWidthsChange])

    /**
     * The consumer's row renderer, handed the row's columns as an array — see
     * {@link DataGridRenderRowProps}. Cached on the identity of react-data-grid's own iterator
     * factory, which is what changes when the column layout does, so the array is built once per
     * layout rather than once per row.
     */
    const {
        renderRow: consumerRenderRow,
        renderCell: consumerRenderCell,
        ...consumerRenderers
    } = renderers ?? {}
    const viewportColumns = useRef<{
        iterate: unknown
        columns: readonly CalculatedColumn<R, unknown>[]
    }>(undefined)
    const renderRow = useMemo(() => {
        return (key: Key, props: RenderRowProps<R>) => {
            /**
             * The picked row SAYS so, beside the paint. A table that opens one record at a time has
             * no selection column, so the tint is otherwise the only statement that this is the
             * record the panel beside the grid describes — nothing a screen reader or a
             * forced-colours reader can read. `aria-current` rather than `aria-selected`, which
             * belongs to the checkbox column and means a set the reader is acting on.
             */
            const current =
                activeRowId !== undefined && props.row.id === activeRowId ? true : undefined
            if (!consumerRenderRow) {
                return <GridRow key={key} {...props} aria-current={current} />
            }
            const { iterateOverViewportColumnsForRow: iterate } = props
            if (viewportColumns.current?.iterate !== iterate) {
                viewportColumns.current = {
                    iterate,
                    columns: [...iterate(undefined)].map(([column]) => column)
                }
            }
            return consumerRenderRow(key, {
                ...props,
                'aria-current': current,
                viewportColumns: viewportColumns.current.columns
            })
        }
    }, [consumerRenderRow, activeRowId])

    /**
     * The grid's own row classes, composed with the consumer's `rowClass` rather than replaced by it:
     * the detail rows `expandable` draws are styled through this class, so a consumer passing a
     * `rowClass` of its own would otherwise switch the feature's appearance off without a word.
     */
    const computeRawClass = useCallback(
        (row: R, index: number) => {
            // The rounded corners belong to the first and last rows RENDERED, and the index rdg
            // reports is an index into that same array — not into the consumer's full row set, which
            // a page slice or an open detail row makes a different length.
            const own = [
                detailRowClass(row, expandable?.expandedIds),
                activeRowId !== undefined && row.id === activeRowId ? ACTIVE_ROW_CLASS : '',
                menuRowId !== undefined && row.id === menuRowId ? MENU_ROW_CLASS : '',
                index === 0 ? 'first-row' : '',
                index === rowsWithDetails.length - 1 ? 'last-row' : ''
            ]
            return [rowClass?.(row, index), ...own].filter(Boolean).join(' ')
        },
        [rowsWithDetails, expandable?.expandedIds, rowClass, activeRowId, menuRowId]
    )

    /** What a click on the row means: the consumer's action, or opening the row where it expands. */
    const runRowClick = useCallback(
        (row: R) => {
            if (rowGestures?.onClick) {
                rowGestures.onClick(row)
            } else if (expandable) {
                toggleExpanded(expandable, row.id)
            }
        },
        [rowGestures, expandable]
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
                runRowClick(args.row)
            }
        },
        [onCellClick, expandable, rowGestures, runRowClick]
    )

    /**
     * Drop selected ids that no longer name a row — one deleted under the selection, or gone from the
     * set the consumer handed over. Measured against `rows` as it arrived, so narrowing a LOCAL
     * filter never silently unpicks anything: a row hidden by a filter is still a row the reader
     * chose, and it comes back ticked when the filter widens again.
     *
     * ⚠ Only when the grid holds EVERY row. Under server pagination `rows` is one page, so "not among
     * the rows" means "not on this page": a picker opened on thirty already-chosen devices would keep
     * only those on page one and hand that back as the user's answer. Nor while the grid drafts: its
     * rows have not arrived, which says nothing about whether the selected ones still exist.
     */
    const holdsEveryRow = !pagination?.remotePagination
    useEffect(() => {
        if (!holdsEveryRow || drafting) {
            return
        }
        const rowIds = new Set(rows.map((row) => row.id))
        const selectedRowsAvailable = selectedRows?.filter((rowId) => rowIds.has(rowId))
        if (selectedRowsAvailable?.length !== selectedRows?.length) {
            onSelectedRowsChange?.(selectedRowsAvailable ?? [])
        }
    }, [rows, selectedRows, holdsEveryRow, drafting, onSelectedRowsChange])

    // Not truthiness: an empty message is one a consumer chose, and rendering it is still its wish.
    const hasEmptyMessage = noDataMessage !== undefined && noDataMessage !== null

    // Everything below that is handed a row stays off while the grid drafts: a placeholder row has
    // no fields to read and stands for no record to select, open or edit.
    const rowHandlers = drafting
        ? {}
        : {
              onCellMouseDown,
              onCellDoubleClick,
              onCellContextMenu,
              onCellKeyDown,
              onCellCopy,
              onCellPaste,
              onActivePositionChange,
              onRowsChange,
              onFill,
              isRowSelectionDisabled
          }
    const rowsSelection = drafting
        ? {}
        : {
              selectedRows: selectedRows ? new Set(selectedRows) : undefined,
              onSelectedRowsChange: (value: ReadonlySet<unknown>) => {
                  onSelectedRowsChange?.(Array.from(value) as string[])
              }
          }
    // A height that is a function of the row cannot be asked of a placeholder; a fixed one is kept,
    // so the draft has the table's own rhythm.
    const draftRowHeight = typeof rowHeight === 'number' ? rowHeight : DEFAULT_ROW_HEIGHT

    return (
        <Container $pagination={!!pagination?.enabled}>
            <div aria-busy={loading || undefined}>
                <Grid
                    key={`${gridKey}:${columnsKey}`}
                    {...rowsSelection}
                    rowKeyGetter={
                        rowKeyGetter && !drafting ? rowKeyGetter : (row: RowDefinition) => row.id
                    }
                    rows={drafting ? draftRows<R>() : rowsWithDetails}
                    onSortColumnsChange={
                        isLocalSorting ? localSetSortedColumns : onSortColumnsChange
                    }
                    sortColumns={isLocalSorting ? localSortColumns : sortColumns}
                    columns={displayColumns}
                    rowClass={drafting ? draftRowClass : computeRawClass}
                    headerRowHeight={filtersEnabled ? 70 : undefined}
                    onCellClick={drafting ? undefined : handleCellClick}
                    onColumnResize={onColumnResize ? reportColumnResize : undefined}
                    columnWidths={columnWidths}
                    onColumnWidthsChange={onColumnWidthsChange}
                    {...rest}
                    {...rowHandlers}
                    // After the spread: a detail row's height is the feature's to decide, and a
                    // consumer's own rowHeight still applies to every ordinary row.
                    rowHeight={
                        drafting
                            ? draftRowHeight
                            : expandable
                              ? detailAwareRowHeight(
                                    rowHeight,
                                    DEFAULT_ROW_HEIGHT,
                                    expandable.detailHeight ?? DEFAULT_DETAIL_HEIGHT
                                )
                              : (rowHeight ?? DEFAULT_ROW_HEIGHT)
                    }
                    renderers={{
                        renderCheckbox,
                        // react-data-grid renders this only when there are no rows; suppress it
                        // while loading so the empty message never flashes under the loader.
                        ...(hasEmptyMessage && !loading
                            ? {
                                  noRowsFallback: <div className='rdg-no-data'>{noDataMessage}</div>
                              }
                            : {}),
                        ...consumerRenderers,
                        // the consumer's row and cell renderers read their row; a placeholder takes
                        // rdg's own
                        ...(drafting
                            ? {}
                            : {
                                  renderRow,
                                  ...(consumerRenderCell ? { renderCell: consumerRenderCell } : {})
                              })
                    }}
                    style={gridTheme as React.CSSProperties}
                />
            </div>
            {pagination?.enabled ? (
                <Pagination
                    {...(pagination?.remotePagination ?? {
                        // a draft counts no rows, so it shows the first page rather than one past the end
                        currentPage: drafting ? 0 : safePage,
                        setCurrentPage,
                        pageSize,
                        setPageSize,
                        totalCount: rowsFiltered.length
                    })}
                    labels={pagination.labels ?? pagination.remotePagination?.labels}
                    totalLabel={pagination.totalLabel ?? pagination.remotePagination?.totalLabel}
                    rowsPerPageOptions={
                        pagination.rowsPerPageOptions ??
                        pagination.remotePagination?.rowsPerPageOptions
                    }
                    // its counts would say "0 of 0" under rows that are on their way
                    hidden={drafting}
                    openingPageSize={defaultPageSize}
                />
            ) : pagination?.totalLabel ? (
                <FooterCount
                    count={rowsFiltered.length}
                    totalLabel={pagination.totalLabel}
                    hidden={drafting}
                />
            ) : null}
            {refreshing && !reportRefresh ? (
                <ContainerLoading>
                    <LoadingScrim $color={loadingColor} />
                    <PulseLoader color={loadingColor} />
                </ContainerLoading>
            ) : null}
            {/* Outside the keyed Grid on purpose: a column toggle remounts the grid, and a menu
                rendered inside it would close (or flicker closed and open) on every toggle. */}
            <VisibilityMenu />
        </Container>
    )
}

export const DataGrid = <R extends RowDefinition = RowDefinition>({
    filters,
    setFilters,
    columns,
    visibilityColumnFeature: {
        enabled: visibilityFeatureEnabled,
        visibilityFeatureDisabledFor,
        hiddenByDefault,
        localStorageKey,
        onHiddenColumnsChange,
        onReset,
        onColumnOrderChange,
        reorderAnnouncement,
        resetLabel
    } = {},
    ...rest
}: DataGridProps<R>): React.JSX.Element => (
    <FilterProvider filters={filters} setFilters={setFilters}>
        <VisibilityProvider
            columns={columns as ColumnDefinition[]}
            enabled={visibilityFeatureEnabled}
            hiddenByDefault={hiddenByDefault}
            localStorageKey={localStorageKey}
            onHiddenColumnsChange={onHiddenColumnsChange}
            onReset={onReset}
            onColumnOrderChange={onColumnOrderChange}
            reorderAnnouncement={reorderAnnouncement}
            resetLabel={resetLabel}
            visibilityFeatureDisabledFor={visibilityFeatureDisabledFor}>
            <DataGridBase {...rest} columns={columns} filters={filters} setFilters={setFilters} />
        </VisibilityProvider>
    </FilterProvider>
)
