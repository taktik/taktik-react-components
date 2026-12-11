import { describe, expect, it } from 'vitest'
import { type RenderResult, screen } from '@testing-library/react'
import { renderWithTable } from '../../testUtils/renderWithTable'
import { defaultTableTheme } from '../../theme/tableTheme'
import { FooterCount, Pagination, type Props as PaginationProps } from './Pagination'

/** A theme whose type step is nobody's default, so a stock MUI size cannot pass for the token. */
const theme = {
    ...defaultTableTheme,
    table: { ...defaultTableTheme.table, fontSizeNormal: '13px', fontFamily: 'Probe, sans-serif' }
}

const renderFooter = (): void => {
    renderWithTable(
        <Pagination
            currentPage={0}
            setCurrentPage={() => undefined}
            pageSize={25}
            setPageSize={() => undefined}
            totalCount={58}
            totalLabel={(count) => `${count} devices`}
            openingPageSize={25}
        />,
        { theme }
    )
}

/**
 * The footer's two ends are a token-sized label and MUI's own pager, and they have to read as one
 * row. MUI sizes the pager's parts from its `body2` (0.875rem), which no host theme names — so
 * these pin that the pager reads the SAME step and family the label does.
 */
describe('the footer reads at one type step', () => {
    it('sizes the count label from the theme', () => {
        renderFooter()
        expect(getComputedStyle(screen.getByText('58 devices')).fontSize).toBe(
            theme.table.fontSizeNormal
        )
    })

    it('sizes the pager the label is beside from the same token', () => {
        renderFooter()
        const displayedRows = document.querySelector('.MuiTablePagination-displayedRows')
        const selectLabel = document.querySelector('.MuiTablePagination-selectLabel')
        for (const part of [displayedRows, selectLabel]) {
            expect(part).not.toBeNull()
            expect(getComputedStyle(part as Element).fontSize).toBe(theme.table.fontSizeNormal)
        }
    })

    it('gives both ends the same family', () => {
        renderFooter()
        const label = getComputedStyle(screen.getByText('58 devices')).fontFamily
        const pager = getComputedStyle(
            document.querySelector('.MuiTablePagination-displayedRows') as Element
        ).fontFamily
        expect(label).toBe(theme.table.fontFamily)
        expect(pager).toBe(theme.table.fontFamily)
    })

    /**
     * `font-size` is what sizes an MUI `SvgIcon`, so the type step deliberately stops at the parts
     * that carry words: handing it to the whole subtree shrinks the pager's chevrons to the height
     * of a word.
     */
    it('leaves the pager chevrons at their own size', () => {
        renderFooter()
        const chevron = document.querySelector('.MuiTablePagination-actions svg')
        expect(chevron).not.toBeNull()
        expect(getComputedStyle(chevron as Element).fontSize).not.toBe(theme.table.fontSizeNormal)
    })

    /**
     * Why re-sizing the footer's type cannot move the footer: the band's height is the token's, not
     * its content's. A host that let the band size itself would have the pager's type deciding where
     * the grid above it ends.
     */
    it('stands in a band the token sizes, not its own contents', () => {
        renderFooter()
        const footer = document.querySelector('.MuiTablePagination-root')?.parentElement
        expect(footer).toBeTruthy()
        expect(getComputedStyle(footer as Element).height).toBe(theme.table.footerHeight)
    })
})

const renderPager = (props: Partial<PaginationProps> = {}): RenderResult =>
    renderWithTable(
        <Pagination
            currentPage={0}
            setCurrentPage={() => undefined}
            pageSize={25}
            setPageSize={() => undefined}
            totalCount={6}
            totalLabel={(count) => `${count} devices`}
            openingPageSize={25}
            {...props}
        />,
        { theme }
    )

const pagerControls = (): (HTMLElement | null)[] => [
    screen.queryByText(/rows per page/i),
    screen.queryByText(/of \d+$/),
    screen.queryByRole('button', { name: /next page/i }),
    screen.queryByRole('button', { name: /previous page/i })
]

describe('a footer whose rows all fit on one page', () => {
    it('says how much the table holds and draws no pager', () => {
        renderPager()
        expect(screen.getByText('6 devices')).toBeInTheDocument()
        for (const control of pagerControls()) {
            expect(control).toBeNull()
        }
        expect(document.querySelector('.MuiTablePagination-root')).toBeNull()
    })

    it('keeps the band the full footer stands in', () => {
        renderPager()
        const footer = screen.getByText('6 devices').parentElement
        expect(getComputedStyle(footer as Element).height).toBe(theme.table.footerHeight)
    })

    it('draws the pager as soon as one row does not fit', () => {
        renderPager({ totalCount: 26 })
        expect(screen.getByText('26 devices')).toBeInTheDocument()
        for (const control of pagerControls()) {
            expect(control).not.toBeNull()
        }
    })

    it('keeps the pager for a reader past the first page, so they can page back', () => {
        renderPager({ totalCount: 25, currentPage: 1 })
        expect(screen.getByRole('button', { name: /previous page/i })).toBeEnabled()
    })

    it('keeps the pager while the reader has changed the page size, so they can change it back', () => {
        renderPager({ totalCount: 58, pageSize: 100 })
        expect(screen.getByText('58 devices')).toBeInTheDocument()
        for (const control of pagerControls()) {
            expect(control).not.toBeNull()
        }
    })

    it('keeps the pager below the opening size too', () => {
        renderPager({ totalCount: 3, pageSize: 10 })
        expect(screen.getByText(/rows per page/i)).toBeInTheDocument()
    })

    it('counts a page filled exactly as fitting', () => {
        renderPager({ totalCount: 25 })
        expect(screen.getByText('25 devices')).toBeInTheDocument()
        expect(document.querySelector('.MuiTablePagination-root')).toBeNull()
    })

    it('keeps the pager when it has no count to take its place', () => {
        renderPager({ totalLabel: undefined })
        for (const control of pagerControls()) {
            expect(control).not.toBeNull()
        }
    })

    it.each([
        ['with a count', (count: number) => `${count} devices`],
        ['without a count', undefined]
    ])('keeps the band in the layout while the grid drafts, %s', (_name, totalLabel) => {
        const { container } = renderPager({ totalLabel, totalCount: 0, hidden: true })
        const footer = container.firstElementChild
        expect(footer).not.toBeNull()
        expect(getComputedStyle(footer as Element).visibility).toBe('hidden')
        expect(getComputedStyle(footer as Element).height).toBe(theme.table.footerHeight)
    })
})

describe('the footer count on its own', () => {
    it('states the count in the footer band', () => {
        renderWithTable(<FooterCount count={4} totalLabel={(count) => `${count} devices`} />, {
            theme
        })
        const label = screen.getByText('4 devices')
        expect(getComputedStyle(label.parentElement as Element).height).toBe(
            theme.table.footerHeight
        )
        expect(document.querySelector('.MuiTablePagination-root')).toBeNull()
    })
})
