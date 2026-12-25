import { act, renderHook } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { idsSelection, NOTHING_SELECTED, type MatchingSelection } from './selection'
import {
    clickedSelection,
    clickModifiers,
    NO_MODIFIERS,
    NO_TRAIL,
    useSelectionClicks,
    type SelectionClicks,
    type TrailedSelection
} from './selectionClicks'

const order = ['a', 'b', 'c', 'd', 'e']
const TOGGLE = { toggle: true, range: false }
const RANGE = { toggle: false, range: true }

const from = (selection: MatchingSelection): TrailedSelection => ({ selection, trail: NO_TRAIL })
const nothing = from(NOTHING_SELECTED)

type Step = [id: string, modifiers?: typeof NO_MODIFIERS]

/** The selection after these clicks, one after the other. */
const after = (steps: Step[], start = nothing): MatchingSelection =>
    steps.reduce(
        (current, [id, modifiers = NO_MODIFIERS]) =>
            clickedSelection(current, order, id, modifiers),
        start
    ).selection

describe('clickModifiers', () => {
    const keys = { ctrlKey: false, metaKey: false, shiftKey: false }

    it('reads Cmd as Ctrl, and Shift alike on every platform', () => {
        expect(clickModifiers(keys)).toEqual(NO_MODIFIERS)
        expect(clickModifiers({ ...keys, metaKey: true })).toEqual(TOGGLE)
        expect(clickModifiers({ ...keys, ctrlKey: true })).toEqual(TOGGLE)
        expect(clickModifiers({ ...keys, shiftKey: true })).toEqual(RANGE)
    })
})

describe('a plain click', () => {
    it('picks that record alone, whatever was picked', () => {
        expect(after([['c']], from(idsSelection(['a', 'b', 'z'])))).toEqual(idsSelection(['c']))
    })

    it('lets go of the one record already picked', () => {
        expect(after([['c'], ['c']])).toEqual(NOTHING_SELECTED)
    })

    it('leaves a whole-query selection for the record alone', () => {
        expect(after([['c']], from({ all: true, excludedIds: [] }))).toEqual(idsSelection(['c']))
    })
})

describe('Ctrl or Cmd + click', () => {
    it('adds a record, and lets it go', () => {
        expect(after([['a'], ['c', TOGGLE]])).toEqual(idsSelection(['a', 'c']))
        expect(after([['a'], ['c', TOGGLE], ['a', TOGGLE]])).toEqual(idsSelection(['c']))
    })

    it('excludes a record from a whole-query selection', () => {
        expect(after([['c', TOGGLE]], from({ all: true, excludedIds: [] }))).toEqual({
            all: true,
            excludedIds: ['c']
        })
    })
})

describe('Shift + click', () => {
    it('picks everything from the last record clicked, downwards or upwards', () => {
        expect(after([['b'], ['d', RANGE]])).toEqual(idsSelection(['b', 'c', 'd']))
        expect(after([['d'], ['b', RANGE]])).toEqual(idsSelection(['d', 'b', 'c']))
    })

    it('starts from the same record again, so the range shrinks and turns', () => {
        expect(after([['b'], ['e', RANGE], ['c', RANGE]])).toEqual(idsSelection(['b', 'c']))
        expect(after([['c'], ['e', RANGE], ['a', RANGE]])).toEqual(idsSelection(['c', 'a', 'b']))
    })

    it('keeps what was picked beside the range', () => {
        expect(after([['a'], ['c', TOGGLE], ['e', RANGE]])).toEqual(
            idsSelection(['a', 'c', 'd', 'e'])
        )
    })

    it('keeps a record picked by itself when a shrinking range uncovers it', () => {
        expect(after([['d'], ['a', TOGGLE], ['e', RANGE], ['b', RANGE]])).toEqual(
            idsSelection(['d', 'a', 'b'])
        )
    })

    it('adds the record alone where nothing on screen starts a range', () => {
        expect(after([['c', RANGE]])).toEqual(idsSelection(['c']))
        const otherPage = clickedSelection(nothing, ['y', 'z'], 'z', NO_MODIFIERS)
        expect(
            after(
                [
                    ['b', RANGE],
                    ['d', RANGE]
                ],
                otherPage
            )
        ).toEqual(idsSelection(['z', 'b', 'c', 'd']))
    })

    it('starts afresh once the record it would start from was let go elsewhere', () => {
        const { trail } = clickedSelection(nothing, order, 'a', NO_MODIFIERS)
        expect(after([['d', RANGE]], { selection: NOTHING_SELECTED, trail })).toEqual(
            idsSelection(['d'])
        )
    })

    it('takes nothing back from a selection changed elsewhere since the last range', () => {
        const ranged = clickedSelection(
            clickedSelection(nothing, order, 'a', NO_MODIFIERS),
            order,
            'd',
            RANGE
        )
        const everything = { selection: idsSelection(order), trail: ranged.trail }
        expect(after([['b', RANGE]], everything)).toEqual(idsSelection(order))
    })

    it('lifts the exclusions it runs over in a whole-query selection', () => {
        expect(
            after(
                [
                    ['a', TOGGLE],
                    ['a', TOGGLE],
                    ['d', RANGE]
                ],
                from({ all: true, excludedIds: ['c', 'e'] })
            )
        ).toEqual({ all: true, excludedIds: ['e'] })
    })
})

describe('useSelectionClicks', () => {
    /** One view's clicks over a selection held as its consumer holds it. */
    const useView = (): SelectionClicks & { selection: MatchingSelection } => {
        const [selection, setSelection] = useState(NOTHING_SELECTED)
        return { selection, ...useSelectionClicks(selection, setSelection) }
    }

    it('adds a record by its checkbox, or lets it go, whatever else is picked', () => {
        const { result } = renderHook(useView)
        act(() => result.current.click('a', NO_MODIFIERS, order))
        act(() => result.current.tick('c', false, order))
        expect(result.current.selection).toEqual(idsSelection(['a', 'c']))
        act(() => result.current.tick('a', false, order))
        expect(result.current.selection).toEqual(idsSelection(['c']))
    })

    it('ranges alike to a box or to a record, already picked or not', () => {
        const { result } = renderHook(useView)
        act(() => result.current.click('a', NO_MODIFIERS, order))
        act(() => result.current.tick('d', true, order))
        expect(result.current.selection).toEqual(idsSelection(['a', 'b', 'c', 'd']))
        act(() => result.current.tick('b', true, order))
        expect(result.current.selection).toEqual(idsSelection(['a', 'b']))
        act(() => result.current.click('c', RANGE, order))
        expect(result.current.selection).toEqual(idsSelection(['a', 'b', 'c']))
    })
})
