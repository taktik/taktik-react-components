import { screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { renderWithTable } from '../../testUtils/renderWithTable'
import { defaultTableTheme } from '../../theme/tableTheme'
import { GRID_PAGE_END_VAR } from '../DataGrid/Container'
import { CrudTable, type CrudTableProps } from './CrudTable'
import { GridPageBody } from './GridPage'
import { GRID_PAGE_SIZE } from './useGridPresentation'

interface Row {
    id: string
    name: string
}

const rowsOf = (count: number): Row[] =>
    Array.from({ length: count }, (_, index) => ({ id: `r${index}`, name: `Row ${index}` }))

const renderTable = (props: Partial<CrudTableProps<Row>>): HTMLElement => {
    renderWithTable(
        <GridPageBody>
            <CrudTable<Row>
                columnVisibilityKey='tableFooterTest'
                rows={rowsOf(3)}
                columns={[{ key: 'name', name: 'Name' }]}
                totalLabel={(count) => `${count} devices`}
                {...props}
            />
        </GridPageBody>
    )
    const container = document.querySelector('.rdg')?.parentElement?.parentElement
    if (!container) {
        throw new Error('the table rendered no grid')
    }
    return container
}

const nextPage = (): HTMLElement | null => screen.queryByRole('button', { name: /next page/i })

describe('a table’s footer', () => {
    it('is not drawn while every row fits on the page, which keeps its own inset under the rows', () => {
        const container = renderTable({})
        expect(screen.queryByText('3 devices')).toBeNull()
        expect(nextPage()).toBeNull()
        expect(container.children).toHaveLength(1)
        expect(getComputedStyle(container).paddingBottom).toContain(GRID_PAGE_END_VAR)
        expect(
            getComputedStyle(container.parentElement as Element).getPropertyValue(GRID_PAGE_END_VAR)
        ).toBe(defaultTableTheme.table.pagePadding)
    })

    it('says the count beside the pager once the rows outgrow the page, with no inset under it', () => {
        const container = renderTable({ rows: rowsOf(GRID_PAGE_SIZE + 1) })
        expect(screen.getByText(`${GRID_PAGE_SIZE + 1} devices`)).toBeInTheDocument()
        expect(nextPage()).toBeEnabled()
        expect(getComputedStyle(container).paddingBottom).not.toContain(GRID_PAGE_END_VAR)
    })

    describe('under a page size the reader raised', () => {
        const at100 = {
            mode: 'url' as const,
            page: 0,
            onPageChange: vi.fn(),
            pageSize: 100,
            onPageSizeChange: vi.fn()
        }

        it('is not drawn for a few rows', () => {
            renderTable({ paging: at100 })
            expect(screen.queryByText('3 devices')).toBeNull()
            expect(screen.queryByText(/rows per page/i)).toBeNull()
        })

        it('stays over the rows that size brought onto one page', () => {
            renderTable({ rows: rowsOf(58), paging: at100 })
            expect(screen.getByText('58 devices')).toBeInTheDocument()
            expect(screen.getByText(/rows per page/i)).toBeInTheDocument()
        })
    })
})
