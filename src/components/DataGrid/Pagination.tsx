import styled, { css } from 'styled-components'
import React, { ReactNode, useCallback, useMemo } from 'react'
import TablePagination from '@mui/material/TablePagination'
import { englishLabels } from '../../labels/labels'
import { fontSizeNormal, tableFont } from '../../theme/tableStyles'

/**
 * The house family and the line the footer reads on. Safe on every node the pager holds — a family
 * and a line say nothing about a glyph's size — so it is handed to the whole subtree, unlike the
 * type step below.
 */
const footerFace = css`
    ${tableFont};
    line-height: ${({ theme }) => theme.table.lineHeight};
`

/**
 * The footer is a ROW with two ends: what the table holds on the left, the pager's own controls on
 * the right. The pager keeps the right end to itself when the left one says nothing, so a grid that
 * passes no `totalLabel` looks exactly as it did.
 *
 * Both ends read as ONE thing. The right one is MUI's `TablePagination`, which sizes its parts from
 * its own `body2` — a step no host theme ever named — so a footer stating a token on the left and
 * MUI's stock size on the right showed two type sizes in the same row. The rules below are what
 * hand the pager the very tokens the left end reads; two classes deep, so they out-specify MUI's
 * own single-class styles whatever order the two stylesheets land in.
 */
export const Footer = styled.div<{ $hidden: boolean }>`
    height: ${({ theme }) => theme.table.footerHeight};
    width: 100%;
    visibility: ${({ $hidden }) => ($hidden ? 'hidden' : 'visible')};
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: ${({ theme }) => theme.table.footerGap};

    .MuiTablePagination-root,
    .MuiTablePagination-root * {
        ${footerFace};
    }

    /* ⚠ The SIZE reaches the text-bearing parts and NOT the subtree: font-size is what sizes an MUI
       SvgIcon, so a step handed to every node would shrink the pager's chevrons to the height of a
       word. The Select needs no rule of its own — MUI gives it font-size: inherit. */
    .MuiTablePagination-root,
    .MuiTablePagination-selectLabel,
    .MuiTablePagination-displayedRows {
        ${fontSizeNormal};
    }
`

/** The left end of the footer. Its colour is the footer's, which the host theme paints. */
const TotalLabel = styled.div`
    margin-right: auto;
    ${footerFace};
    ${fontSizeNormal};
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
`

export type Props = {
    currentPage: number
    setCurrentPage: (page: number) => void
    pageSize: number
    setPageSize: (pageSize: number) => void
    totalCount: number
    labels?: {
        rowsPerPageLabel?: string
        ofLabel?: string
    }
    /**
     * What the table holds, rendered at the footer's left end ("58 devices"). The library has no
     * i18n, so the caller words it — and it is handed the count the pager is counting, so the
     * number can never disagree with the "1-25 of 58" beside it.
     */
    totalLabel?: (totalCount: number) => ReactNode
    /**
     * The sizes the dropdown offers. Defaults to the four MUI has always shown here; a consumer
     * paging in tens, or one opening a grid at one of `DEFAULT_PAGE_SIZES`, names its own.
     */
    rowsPerPageOptions?: number[]
    /** Kept in the layout but not drawn — while the grid drafts, so the footer neither jumps nor counts. */
    hidden?: boolean
}

/** What the footer offers when the consumer names nothing — MUI's own list, said out loud. */
const DEFAULT_ROWS_PER_PAGE_OPTIONS = [10, 25, 50, 100]

/**
 * Every row is on screen, and would be at the size the table opened on, so a pager would have nothing
 * to do. Past the first page it still pages back, and over rows that a larger size brought onto one
 * page it still sets the first size back.
 */
export const pagerIsIdle = ({
    currentPage,
    pageSize,
    totalCount,
    openingPageSize
}: Pick<Props, 'currentPage' | 'pageSize' | 'totalCount'> & {
    /** The rows per page the table opens on. */
    openingPageSize: number
}): boolean => currentPage === 0 && totalCount <= Math.min(pageSize, openingPageSize)

export const Pagination = ({
    currentPage,
    setCurrentPage,
    setPageSize,
    pageSize,
    totalCount,
    labels,
    totalLabel,
    rowsPerPageOptions = DEFAULT_ROWS_PER_PAGE_OPTIONS,
    hidden = false
}: Props): React.JSX.Element => {
    /**
     * ⚠ The setters ARE dependencies. A controlled consumer's own handler is part of them, so they
     * change identity while the grid lives — and a closure frozen on the first render would call a
     * stale one, which reads as a rows-per-page dropdown that moves its own label and changes
     * nothing else.
     */
    const handleChangePage = useCallback(
        (_: React.MouseEvent<HTMLButtonElement> | null, newPage: number) => {
            setCurrentPage(newPage)
        },
        [setCurrentPage]
    )
    const handleChangeRowsPerPage = useCallback(
        (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
            setPageSize(parseInt(event.target.value, 10))
            setCurrentPage(0)
        },
        [setPageSize, setCurrentPage]
    )

    /**
     * The size in use is an option whether or not the consumer listed it. MUI renders the Select
     * BLANK when its value is not among the options — so a grid opened at a size of its own
     * (`DEFAULT_PAGE_SIZES.MEDIUM`, a size restored from a URL) showed an empty control, and
     * picking anything from it moved the reader to a page size they had not chosen.
     */
    const options = useMemo(
        () =>
            rowsPerPageOptions.includes(pageSize)
                ? rowsPerPageOptions
                : [...rowsPerPageOptions, pageSize].sort((a, b) => a - b),
        [rowsPerPageOptions, pageSize]
    )

    return (
        <Footer $hidden={hidden}>
            {totalLabel ? <TotalLabel>{totalLabel(totalCount)}</TotalLabel> : null}
            <TablePagination
                labelRowsPerPage={
                    labels?.rowsPerPageLabel ? <span>{labels?.rowsPerPageLabel}</span> : undefined
                }
                labelDisplayedRows={({ from, to, count }) => {
                    return `${from}-${to} ${labels?.ofLabel || englishLabels.of} ${count}`
                }}
                component='div'
                count={totalCount}
                page={currentPage}
                onPageChange={handleChangePage}
                rowsPerPage={pageSize}
                rowsPerPageOptions={options}
                onRowsPerPageChange={handleChangeRowsPerPage}
            />
        </Footer>
    )
}
