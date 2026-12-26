import { fireEvent, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import { englishLabels } from '../../labels/labels'
import { renderWithTable } from '../../testUtils/renderWithTable'
import { required } from '../../testUtils/required'
import { CrudTable } from '../Table/CrudTable'
import { rowActionsColumn } from '../Table/rowActions'
import { DataGrid } from './DataGrid'
import type { ColumnDefinition } from './types'

/** jsdom lays nothing out: these pin which grid is given which place, not the picture. */

interface Row {
    id: string
    name: string
    site: string
}

const rows: Row[] = Array.from({ length: 20 }, (_, index) => ({
    id: `row-${index}`,
    name: `Name ${index}`,
    site: `Site ${index}`
}))
const nameColumn: ColumnDefinition<Row> = { key: 'name', name: 'Name' }
const siteColumn: ColumnDefinition<Row> = { key: 'site', name: 'Site' }
const actionsColumn = rowActionsColumn<Row>({ items: () => [] })

const grid = (): HTMLElement => required(document.querySelector<HTMLElement>('.rdg'), 'the grid')

const scrollTo = (element: HTMLElement, scrollTop: number): void => {
    element.scrollTop = scrollTop
    fireEvent.scroll(element)
}

const table = (columns: ColumnDefinition<Row>[], tableKey = 'fleet'): React.JSX.Element => (
    <CrudTable<Row> rows={rows} columns={columns} columnVisibilityKey={tableKey} />
)

afterEach(() => localStorage.clear())

describe('the place in a table whose grid is made again', () => {
    it('is kept when a column leaves, and when it comes back', () => {
        const { rerender } = renderWithTable(table([nameColumn, siteColumn]))
        const first = grid()
        scrollTo(first, 80)

        rerender(table([nameColumn]))
        expect(grid()).not.toBe(first)
        expect(grid().scrollTop).toBe(80)

        scrollTo(grid(), 120)
        rerender(table([nameColumn, siteColumn]))
        expect(grid().scrollTop).toBe(120)
    })

    it('is kept when the reader hides a column', async () => {
        renderWithTable(table([nameColumn, siteColumn, actionsColumn]))
        scrollTo(grid(), 80)

        await userEvent.click(screen.getByRole('button', { name: englishLabels.hideShowColumns }))
        const first = grid()
        await userEvent.click(screen.getByRole('menuitem', { name: 'Site' }))
        expect(grid()).not.toBe(first)
        expect(grid().scrollTop).toBe(80)
    })

    it.each([
        ['the same columns', [nameColumn, siteColumn]],
        ['other columns', [nameColumn]]
    ])('is not carried to another table with %s', (_, columns) => {
        const { rerender } = renderWithTable(table([nameColumn, siteColumn]))
        scrollTo(grid(), 80)

        rerender(table(columns, 'archive'))
        expect(grid().scrollTop).toBe(0)
    })

    it('is the grid’s own, not that of something scrolling inside it', () => {
        const scroller: ColumnDefinition<Row> = {
            ...nameColumn,
            renderCell: ({ row }) => <div data-testid={row.id}>{row.name}</div>
        }
        const { rerender } = renderWithTable(
            <DataGrid<Row> rows={rows} columns={[scroller, siteColumn]} />
        )
        scrollTo(grid(), 80)
        scrollTo(screen.getByTestId('row-0'), 15)

        rerender(<DataGrid<Row> rows={rows} columns={[scroller]} />)
        expect(grid().scrollTop).toBe(80)
    })
})
