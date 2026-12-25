import { useCallback, useRef } from 'react'
import {
    idsSelection,
    isSelected,
    NOTHING_SELECTED,
    toggledMatching,
    withoutIds,
    withSelectedIds,
    type MatchingSelection
} from './selection'

/**
 * What a click does to a selection, the way every list of files answers it: a plain click picks that
 * record alone, Ctrl or Cmd adds it or lets it go, Shift picks everything from the last one clicked.
 * One rule for a table's rows, its boxes and a consumer's own cards.
 */

/** The keys held during a click, by what they ask for. */
export interface ClickModifiers {
    /** Ctrl or Cmd: add the record to the selection, or take it out. */
    toggle: boolean
    /** Shift: every record between the last one clicked and this one. */
    range: boolean
}

export const NO_MODIFIERS: ClickModifiers = { toggle: false, range: false }

export const clickModifiers = ({
    ctrlKey,
    metaKey,
    shiftKey
}: {
    ctrlKey: boolean
    metaKey: boolean
    shiftKey: boolean
}): ClickModifiers => ({ toggle: ctrlKey || metaKey, range: shiftKey })

/** What the next Shift + click has to know of the clicks before it. */
export interface ClickTrail {
    /** The record a range starts from. */
    anchor?: string
    /** What the last range added: the next one from the same anchor replaces it. */
    extension: readonly string[]
    /** The selection as the last click left it, which tells whether something else changed it since. */
    left: MatchingSelection
}

export const NO_TRAIL: ClickTrail = { extension: [], left: NOTHING_SELECTED }

/** A selection, and the trail that led to it. */
export interface TrailedSelection {
    selection: MatchingSelection
    trail: ClickTrail
}

const startingAt = (selection: MatchingSelection, id: string): TrailedSelection => ({
    selection,
    trail: { anchor: id, extension: [], left: selection }
})

const namedIds = (selection: MatchingSelection): readonly string[] =>
    selection.all ? selection.excludedIds : selection.ids

const isSameSelection = (one: MatchingSelection, other: MatchingSelection): boolean => {
    const ids = namedIds(one)
    const otherIds = namedIds(other)
    return (
        one.all === other.all &&
        ids.length === otherIds.length &&
        ids.every((id, index) => id === otherIds[index])
    )
}

const isPickedAlone = (selection: MatchingSelection, id: string): boolean =>
    !selection.all && selection.ids.length === 1 && selection.ids[0] === id

const between = (order: readonly string[], from: string, to: string): string[] => {
    const start = order.indexOf(from)
    const end = order.indexOf(to)
    return order.slice(Math.min(start, end), Math.max(start, end) + 1)
}

/**
 * The selection stretched from the anchor to this record. The rest of the selection stays, picks made
 * on another page included. With nothing on screen to start from, the record is simply added.
 */
const stretched = (
    { selection, trail }: TrailedSelection,
    order: readonly string[],
    id: string
): TrailedSelection => {
    const { anchor } = trail
    if (anchor === undefined || !order.includes(anchor) || !isSelected(selection, anchor)) {
        return startingAt(withSelectedIds(selection, [id]), id)
    }
    const kept = isSameSelection(selection, trail.left)
        ? withoutIds(selection, trail.extension)
        : selection
    const extension = between(order, anchor, id).filter((one) => !isSelected(kept, one))
    const next = withSelectedIds(kept, extension)
    return { selection: next, trail: { anchor, extension, left: next } }
}

/**
 * A record's own click. The one record picked is let go by a plain click on it, which is how a panel
 * opened by the first click closes on the second.
 */
export const clickedSelection = (
    current: TrailedSelection,
    order: readonly string[],
    id: string,
    { toggle, range }: ClickModifiers
): TrailedSelection => {
    if (range) {
        return stretched(current, order, id)
    }
    if (toggle) {
        return startingAt(toggledMatching(current.selection, id), id)
    }
    return startingAt(
        isPickedAlone(current.selection, id) ? NOTHING_SELECTED : idsSelection([id]),
        id
    )
}

export interface SelectionClicks {
    /** A click on the record itself. `shownIds` are the ids as the reader sees them: a range's run. */
    click: (id: string, modifiers: ClickModifiers, shownIds: readonly string[]) => void
    /** A click on its checkbox: adds the record or lets it go; with Shift, picks the same range. */
    tick: (id: string, range: boolean, shownIds: readonly string[]) => void
}

/** The clicks of one collection view, over a selection its consumer holds. */
export const useSelectionClicks = (
    selection: MatchingSelection,
    onChange: (selection: MatchingSelection) => void
): SelectionClicks => {
    const trail = useRef(NO_TRAIL)
    const click = useCallback<SelectionClicks['click']>(
        (id, modifiers, shownIds) => {
            const next = clickedSelection(
                { selection, trail: trail.current },
                shownIds,
                id,
                modifiers
            )
            trail.current = next.trail
            onChange(next.selection)
        },
        [selection, onChange]
    )
    const tick = useCallback<SelectionClicks['tick']>(
        (id, range, shownIds) => click(id, { toggle: true, range }, shownIds),
        [click]
    )
    return { click, tick }
}
