import { RefObject, useCallback, useLayoutEffect, useRef } from 'react'

export interface KeptScroll {
    /** The element whose only child is the grid. */
    gridBoxRef: RefObject<HTMLDivElement | null>
    onScrollCapture: () => void
}

/**
 * Keeps the reader's vertical place when the same table makes a new grid, which would otherwise
 * start at its first row. Another table (`tableKey`) starts at the top.
 */
export const useKeptScroll = (gridInstance: string, tableKey: string | undefined): KeptScroll => {
    const gridBoxRef = useRef<HTMLDivElement | null>(null)
    const scrollTop = useRef(0)
    const keptFor = useRef(tableKey)

    // A layout effect, so the new grid is never painted at its first row
    useLayoutEffect(() => {
        if (keptFor.current !== tableKey) {
            keptFor.current = tableKey
            scrollTop.current = 0
        }
        const grid = gridBoxRef.current?.firstElementChild
        if (grid) {
            grid.scrollTop = scrollTop.current
        }
    }, [gridInstance, tableKey])

    const onScrollCapture = useCallback(() => {
        scrollTop.current = gridBoxRef.current?.firstElementChild?.scrollTop ?? 0
    }, [])

    return { gridBoxRef, onScrollCapture }
}
