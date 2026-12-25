import { createContext, JSX, useContext } from 'react'
import { SelectCellFormatter, useRowSelection } from 'react-data-grid'
import type { RowDefinition } from './types'

/** A click on a row's checkbox, with Shift held or not. */
export type RowTick = (rowId: string, range: boolean) => void

/** Who answers a row's checkbox in place of the grid; nobody, and the grid does. */
export const RowTickContext = createContext<RowTick | undefined>(undefined)

/** A row's box in the selection column. */
export const SelectionCell = <Row extends RowDefinition>({
    row,
    tabIndex
}: {
    row: Row
    tabIndex: number
}): JSX.Element => {
    const { isRowSelected, isRowSelectionDisabled, onRowSelectionChange } = useRowSelection()
    const tick = useContext(RowTickContext)
    return (
        <SelectCellFormatter
            aria-label='Select'
            tabIndex={tabIndex}
            disabled={isRowSelectionDisabled}
            value={isRowSelected}
            onChange={(checked, isShiftClick) => {
                if (tick) {
                    tick(row.id, isShiftClick)
                } else {
                    onRowSelectionChange({ row, checked, isShiftClick })
                }
            }}
        />
    )
}
