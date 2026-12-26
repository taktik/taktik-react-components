import styled, { css } from 'styled-components'
import { radiusLarge } from '../../theme/tableStyles'

/**
 * What a HOST keeps free under a grid that ends without its pager, whose band is otherwise the air
 * between the last row and the edge of the page. `GridPageBody` says the page's own inset; a host
 * that says nothing gets none.
 */
export const GRID_PAGE_END_VAR = '--tk-grid-page-end'

export const Container = styled.div<{ $endsPage: boolean }>`
    width: 100%;
    position: relative;
    height: 100%;
    display: flex;
    flex-direction: column;
    gap: 12px;
    ${({ $endsPage }) =>
        $endsPage &&
        css`
            box-sizing: border-box;
            padding-bottom: var(${GRID_PAGE_END_VAR}, 0px);
        `}

    *::-webkit-scrollbar {
        width: var(--rdg-scrollbar-width) !important;
        height: var(--rdg-scrollbar-height) !important;
    }

    *::-webkit-scrollbar-thumb {
        background-color: var(--rdg-scrollbar-thumb-background) !important;
        ${radiusLarge};
        border: none;
    }

    *::-webkit-scrollbar-track {
        background-color: var(--rdg-scrollbar-track-background) !important;
        ${radiusLarge};
    }

    *::-webkit-scrollbar-thumb:hover {
        background-color: var(--rdg-scrollbar-thumb-hover-background) !important;
    }

    *::-webkit-scrollbar-track:hover {
        background-color: var(--rdg-scrollbar-track-hover-background) !important;
    }

    /* The box holding the grid itself. Every child of this container is a div — the grid box, the
       pager, the loading overlay — and the grid box is always the first of them, so the first div
       is the grid box. */
    > div:first-of-type {
        flex-grow: 1;
        overflow: hidden;
    }

    /* The grid's face, offered to everything inside it — including a detail panel and whatever a
       consumer renders in a cell, which inherit it and can answer it with a declaration of their
       own. The table's own rows take it as an instruction instead, below. */
    .rdg {
        /* a grid inside a cell or a detail row does not end the page */
        ${GRID_PAGE_END_VAR}: 0px;
        border: none;
        block-size: 100%;
        font-weight: var(--rdg-font-weight);
        line-height: var(--rdg-line-height);
        font-family: var(--rdg-font-family);

        /* A GRID ENDS WHERE ITS ROWS END. rdg paints the grid BOX from --rdg-background-color, the
           same variable its rows take, so a table with opaque rows reached a plane of its own all
           the way down to the pager. Those are two different questions: the variable says what a
           ROW is painted, and the ground under the last row shows whatever the grid stands on — the
           page, a dialog's paper. A consumer that wants a filled box puts the grid inside one. */
        background-color: transparent;
    }

    /* Bare form controls a consumer puts in a cell: the grid draws the cell's own edges, so a UA
       border inside one is a second box around the same thing. Unweighted on purpose — anything
       carrying a border of its own keeps it. */
    * {
        border: none;
    }

    /* The TABLE's own text — its header and its data cells, and nothing else. The declarations are
       important here because a table reads as a table only if its rows share one face, whatever a
       UI kit's own typography says inside a cell.
       Deliberately not the universal selector, which is not "the grid" but every node the consumer
       renders in it: a detail row is a panel the consumer laid out rather than a line of the table,
       and it is left out of this so it can wear its own type — it still inherits the grid's from
       .rdg above, and can now answer it. */
    .rdg-header-row,
    .rdg-row:not(.rdg-detail-row) > .rdg-cell {
        font-weight: var(--rdg-font-weight) !important;
        line-height: var(--rdg-line-height) !important;
        font-family: var(--rdg-font-family) !important;
    }

    .rdg-header-row {
        font-size: var(--rdg-header-font-size) !important;
        color: var(--rdg-header-color);
    }

    .rdg-cell {
        padding: var(--rdg-cell-padding) !important;
    }

    /* A sortable header is [label][sort arrow] in one flex box, with nothing between them — the
       arrow reads as the last letter of the word. The gap goes on the LABEL rather than on the
       arrow (which react-data-grid only renders once the column is sorted), so the header does not
       shift sideways the moment it is clicked. */
    .rdg-header-sort-name {
        margin-inline-end: 6px;
    }

    /* react-data-grid renders the noRowsFallback as a bare grid child; center it in the body
       (below the header, whose height rdg exposes as --rdg-header-row-height) so every empty
       grid shows its message/icon in the same place. .rdg establishes a containing block via
       contain:content, so this absolute box resolves against the grid, not the page. */
    .rdg-no-data {
        position: absolute;
        inset-block: var(--rdg-header-row-height) 0;
        inset-inline: 0;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        padding: 16px;
        box-sizing: border-box;
        text-align: center;
        pointer-events: none;
    }

    /* GRAB AREA and LINE are two boxes, which is what lets the target be big enough to aim at
       while the line stays hairline-thin. The handle itself paints nothing: it is an 8px
       transparent strip carrying the col-resize cursor, and its ::after draws the 2px line at
       the boundary. The same split every other seam in the app uses.

       ⚠ The strip has to sit ENTIRELY INSIDE the cell, because the cell clips
       (overflow: hidden) and a clipped strip is neither painted NOR hit-testable. Hanging it
       over the boundary — the obvious way to centre a seam on the edge it sits on — silently
       threw away half the target: measured, a 5px handle at right: -2.5px answered over 3px of
       screen, so aiming at a column boundary was a matter of luck rather than of pointing.

       The seam is discreet: the cursor is the affordance, the line only hints at it under the
       pointer and commits while the drag is on. :active is what says "dragging" — the handle
       takes pointer capture, so it keeps that state until the drag ends, wherever the pointer
       goes. --rdg-resize-handle-color lets a consumer name the tone; without one it is the
       grid's own border, the line the handle sits on. */
    .rdg-resize-handle {
        position: absolute;
        top: 0;
        right: 0;
        bottom: 0;
        width: 8px;
        cursor: col-resize;

        &::after {
            content: '';
            position: absolute;
            top: 0;
            right: 0;
            bottom: 0;
            width: 2px;
            background-color: var(--rdg-resize-handle-color, var(--rdg-border-color));
            opacity: 0;
            transition: opacity 0.2s ease;
        }

        &:hover::after {
            opacity: 0.5;
        }

        &:active::after {
            opacity: 1;
        }
    }

    /* The gradient rdg paints beside each pinned column is shown deliberately, and provisionally.
       Restyling it has no API either:
       the shadow elements carry no stable class, custom property or prop (upstream PR #3969), and
       the only handle is their shape — children of .rdg with neither a role nor a measuring key,
       which the no-rows box (.rdg-no-data, this component's own) also is and is therefore named
       out: dialled to zero, this rule once took the empty state with it — ⚠ the one selector here
       written against rdg's DOM rather than against a stable rdg-* name, so it wants a re-check on
       every react-data-grid bump. ⚠ Only Chromium
       hides the gradient while the grid cannot scroll (a scroll-state container query); other
       browsers paint it permanently.

       Its own gradient is kept, because each edge fades towards the middle of the grid and only
       rdg's own two generated classes tell the two directions apart. What is dialled down is the
       whole element: a filter multiplies the paint and leaves opacity alone, which matters because
       opacity is the property that scroll-state query drives — one of ours would win over it and
       leave a permanent band on a grid with nothing to scroll.

       Each edge is TWO elements, one over the header rows and one over the body, so no single
       mask can span the grid. The first stop sits at the header's own height, which is the whole
       of the header element: the header row carries no shadow at all, and the band eases in over
       the body's first rows and out again above its last, instead of ending square at both. */
    .rdg > div:not([role]):not([data-measuring-cell-key]):not(.rdg-no-data) {
        filter: opacity(var(--rdg-frozen-shadow-opacity, 0.45));
        mask-image: linear-gradient(
            to bottom,
            transparent var(--rdg-header-row-height, 0px),
            black calc(var(--rdg-header-row-height, 0px) + 36px),
            black calc(100% - 36px),
            transparent 100%
        );
    }

    /* A detail row holds a panel, not a line of text: it needs to wrap, to start at the top, and to
       scroll inside itself rather than spill over the row below. */
    .rdg-detail-row .rdg-cell {
        align-items: flex-start;
        white-space: normal;
        overflow: auto;
    }

    /* One bar down the open row AND its detail, so a reader can tell which pair belongs together
       when several are open at once. On the first cell only — it is pinned at the left edge, so the
       bar stays put while the grid scrolls sideways. */
    .rdg-row-expanded .rdg-cell:first-of-type,
    .rdg-detail-row .rdg-cell:first-of-type {
        box-shadow: inset 3px 0 0 0 var(--rdg-expanded-accent-color);
    }

    /* A row holds nothing but .rdg-cell divs — the selection and expander cells among them — so
       :first-of-type names the row's leading cell.

       The row is a grid box of its own (the header row is display: contents, the data rows are
       not), and rdg paints the plane ON THAT BOX with the cells inheriting it. The first and last
       rows' corner cells are rounded, so the row's square plane showed through behind every rounded
       corner of every table — a square of row colour around a rounded border. The row therefore
       paints nothing, and its CELLS carry the plane in every state rdg gives a row: resting, hovered,
       selected, selected and hovered. A pinned cell stays opaque over the columns scrolling under it,
       since it is painted rather than transparent. */
    .rdg-row {
        background-color: transparent;

        .rdg-cell {
            background-color: var(--rdg-background-color);
        }

        /* The row whose actions menu is open (menuRowId) keeps the hover paint the pointer left
           behind when it moved onto the menu — it is what says which row the menu is about. */
        &:hover .rdg-cell,
        &.rdg-row-menu-open .rdg-cell {
            background-color: var(--rdg-row-hover-background-color);
        }

        /* A ticked row, and the one row a consumer is showing elsewhere (activeRowId): the same
           paint, because to the reader both say "this is the one". */
        &[aria-selected='true'],
        &.rdg-row-active {
            .rdg-cell {
                color: var(--rdg-row-selected-color);
                background-color: var(--rdg-row-selected-background-color);
            }

            &:hover .rdg-cell,
            &.rdg-row-menu-open .rdg-cell {
                background-color: var(--rdg-row-selected-hover-background-color);
            }
        }

        &.first-row {
            .rdg-cell {
                border-top: solid var(--rdg-border-size) var(--rdg-border-color);
            }

            .rdg-cell:first-of-type {
                border-top-left-radius: var(--rdg-border-radius-container);
            }

            .rdg-cell:last-child {
                border-top-right-radius: var(--rdg-border-radius-container);
            }
        }

        &.last-row {
            .rdg-cell:first-of-type {
                border-bottom-left-radius: var(--rdg-border-radius-container);
            }

            .rdg-cell:last-child {
                border-bottom-right-radius: var(--rdg-border-radius-container);
            }
        }

        .rdg-cell {
            border-bottom: solid var(--rdg-border-size) var(--rdg-border-color);

            &:first-of-type {
                border-left: solid var(--rdg-border-size) var(--rdg-border-color);
            }

            &:last-child {
                border-right: solid var(--rdg-border-size) var(--rdg-border-color);
            }
        }
    }
`
