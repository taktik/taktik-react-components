import { useState } from 'react'
import { fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { MatchingSelection } from '../../selection'
import { renderWithTable } from '../../testUtils/renderWithTable'
import { required } from '../../testUtils/required'
import type { ColumnDefinition } from '../DataGrid/types'
import { CrudTable, type CrudTablePaging } from './CrudTable'
import { rowActionsColumn } from './rowActions'
import type { SelectionActions } from './rowMenuContext'

/** jsdom measures no glyphs: the value under the pointer is the element right-clicked. */
const pointed = vi.hoisted(() => ({ value: undefined as Element | undefined }))
vi.mock('../DataGrid/copy', async (importOriginal) => ({
    ...(await importOriginal<typeof import('../DataGrid/copy')>()),
    hoveredLineAt: () =>
        pointed.value ? { element: pointed.value, text: pointed.value.textContent } : undefined
}))

interface Row {
    id: string
    name: string
}

const rows: Row[] = [
    { id: 'a', name: 'Alpha' },
    { id: 'b', name: 'Bravo' },
    { id: 'c', name: 'Charlie' }
]

const rebootTicked = vi.fn()

/** The one act of each row, which a table draws as a bare button. */
const COLUMNS: ColumnDefinition<Row>[] = [
    { key: 'name', name: 'Name' },
    rowActionsColumn<Row>({
        label: (row) => `Actions for ${row.name}`,
        items: () => [{ id: 'reboot', label: 'Reboot this one', onClick: vi.fn() }]
    })
]

const actionsFor = (count: number, onClick: () => void): SelectionActions => ({
    label: `Actions for ${count} devices`,
    items: [{ id: 'reboot', label: 'Reboot them', onClick }]
})

const IdsTable = ({
    ticked,
    withSelectionActions = true
}: {
    ticked: string[]
    withSelectionActions?: boolean
}): React.JSX.Element => {
    const [ids, setIds] = useState(ticked)
    const rebootAndUntick = (): void => {
        rebootTicked()
        setIds([])
    }
    return (
        <CrudTable<Row>
            columnVisibilityKey='selectionActionsTest'
            rows={rows}
            columns={COLUMNS}
            selection={{ mode: 'ids', ids, onChange: setIds }}
            selectionActions={
                withSelectionActions ? actionsFor(ids.length, rebootAndUntick) : undefined
            }
        />
    )
}

const MatchingTable = ({ value }: { value: MatchingSelection }): React.JSX.Element => {
    const paging: CrudTablePaging = {
        mode: 'server',
        total: 4,
        pageSize: 25,
        currentPage: 0,
        onPageChange: vi.fn(),
        onPageSizeChange: vi.fn()
    }
    return (
        <CrudTable<Row>
            columnVisibilityKey='selectionActionsTest'
            rows={rows}
            columns={COLUMNS}
            paging={paging}
            selection={{ mode: 'allMatching', value, onChange: vi.fn() }}
            selectionActions={actionsFor(4, vi.fn())}
        />
    )
}

const rowOf = (name: string): HTMLElement =>
    required(screen.getByText(name).closest<HTMLElement>('[role="row"]'), name)
const actionsButtonOf = (name: string): HTMLElement =>
    within(rowOf(name)).getByRole('button', { name: /^Actions for/ })
const entries = (): (string | null)[] =>
    screen.getAllByRole('menuitem').map((item) => item.textContent)

beforeEach(() => {
    pointed.value = undefined
    rebootTicked.mockReset()
    Object.assign(navigator, { clipboard: { writeText: vi.fn().mockResolvedValue(undefined) } })
})
afterEach(() => localStorage.clear())

describe('the kebab, with several rows ticked', () => {
    it('opens the menu of the ticked rows, a kebab even for one entry', async () => {
        renderWithTable(<IdsTable ticked={['a', 'b']} />)
        expect(actionsButtonOf('Bravo')).toHaveAccessibleName('Actions for 2 devices')

        await userEvent.click(actionsButtonOf('Bravo'))
        expect(entries()).toEqual(['Reboot them'])

        await userEvent.click(screen.getByRole('menuitem', { name: 'Reboot them' }))
        expect(rebootTicked).toHaveBeenCalledOnce()
    })

    it('opens it from the keyboard', async () => {
        renderWithTable(<IdsTable ticked={['a', 'b']} />)
        actionsButtonOf('Alpha').focus()
        await userEvent.keyboard('{Enter}')
        expect(entries()).toEqual(['Reboot them'])
    })

    it('leaves a row that is not ticked its own action', () => {
        renderWithTable(<IdsTable ticked={['a', 'b']} />)
        expect(actionsButtonOf('Charlie')).toHaveAccessibleName('Actions for Charlie')
        expect(actionsButtonOf('Charlie')).not.toHaveAttribute('aria-haspopup')
    })

    it('leaves the only ticked row its own action', () => {
        renderWithTable(<IdsTable ticked={['a']} />)
        expect(actionsButtonOf('Alpha')).toHaveAccessibleName('Actions for Alpha')
    })

    it('leaves every row its own on a table that gives no such menu', () => {
        renderWithTable(<IdsTable ticked={['a', 'b']} withSelectionActions={false} />)
        expect(actionsButtonOf('Alpha')).toHaveAccessibleName('Actions for Alpha')
    })

    it('takes the focus of the button it replaces, and gives it back', async () => {
        renderWithTable(<IdsTable ticked={['b']} />)
        actionsButtonOf('Alpha').focus()
        fireEvent.click(within(rowOf('Alpha')).getByRole('checkbox'))
        expect(actionsButtonOf('Alpha')).toHaveAccessibleName('Actions for 2 devices')
        expect(actionsButtonOf('Alpha')).toHaveFocus()

        await userEvent.keyboard('{Enter}')
        await userEvent.keyboard('{Enter}')
        expect(rebootTicked).toHaveBeenCalledOnce()
        expect(actionsButtonOf('Alpha')).toHaveAccessibleName('Actions for Alpha')
        expect(actionsButtonOf('Alpha')).toHaveFocus()
    })

    it('does not call back a reader who left its button', () => {
        renderWithTable(<IdsTable ticked={['b']} />)
        actionsButtonOf('Alpha').focus()
        actionsButtonOf('Alpha').blur()
        fireEvent.click(within(rowOf('Alpha')).getByRole('checkbox'))
        expect(actionsButtonOf('Alpha')).toHaveAccessibleName('Actions for 2 devices')
        expect(document.body).toHaveFocus()
    })

    it('leaves the focus to the field an entry opens', async () => {
        const Renaming = (): React.JSX.Element => {
            const [ids, setIds] = useState(['a', 'b'])
            const [asking, setAsking] = useState(false)
            const askAndUntick = (): void => {
                setAsking(true)
                setIds([])
            }
            return (
                <>
                    {asking && <input aria-label='New name' autoFocus />}
                    <CrudTable<Row>
                        columnVisibilityKey='selectionActionsTest'
                        rows={rows}
                        columns={COLUMNS}
                        selection={{ mode: 'ids', ids, onChange: setIds }}
                        selectionActions={actionsFor(ids.length, askAndUntick)}
                    />
                </>
            )
        }
        renderWithTable(<Renaming />)
        actionsButtonOf('Alpha').focus()
        await userEvent.keyboard('{Enter}')
        await userEvent.keyboard('{Enter}')
        expect(actionsButtonOf('Alpha')).toHaveAccessibleName('Actions for Alpha')
        expect(screen.getByRole('textbox', { name: 'New name' })).toHaveFocus()
    })

    it('is the same control, still focused, after one more tick', () => {
        renderWithTable(<IdsTable ticked={['a', 'b']} />)
        const kebab = actionsButtonOf('Alpha')
        kebab.focus()
        fireEvent.click(within(rowOf('Charlie')).getByRole('checkbox'))
        expect(actionsButtonOf('Alpha')).toBe(kebab)
        expect(kebab).toHaveFocus()
        expect(kebab).toHaveAccessibleName('Actions for 3 devices')
    })
})

describe('a right-click, with several rows ticked', () => {
    it('opens the menu of the ticked rows, by its name', async () => {
        renderWithTable(<IdsTable ticked={['a', 'b']} />)
        fireEvent.contextMenu(screen.getByText('Alpha'))
        expect(
            await screen.findByRole('menu', { name: 'Actions for 2 devices' })
        ).toBeInTheDocument()
        expect(entries()).toEqual(['Reboot them'])
    })

    it('opens its own menu on a row that is not ticked', async () => {
        renderWithTable(<IdsTable ticked={['a', 'b']} />)
        fireEvent.contextMenu(screen.getByText('Charlie'))
        await screen.findByRole('menu')
        expect(entries()).toEqual(['Reboot this one'])
    })

    it('still copies the one value it lands on', async () => {
        renderWithTable(<IdsTable ticked={['a', 'b']} />)
        pointed.value = screen.getByText('Bravo')
        fireEvent.contextMenu(pointed.value)
        await screen.findByRole('menu')
        expect(entries()).toEqual(['Reboot them', 'Copy value'])

        await userEvent.click(screen.getByRole('menuitem', { name: 'Copy value' }))
        expect(navigator.clipboard.writeText).toHaveBeenCalledWith('Bravo')
    })
})

describe('a selection that reaches past the page', () => {
    it('counts the rows of the other pages', () => {
        renderWithTable(<MatchingTable value={{ all: false, ids: ['a', 'on-another-page'] }} />)
        expect(actionsButtonOf('Alpha')).toHaveAccessibleName('Actions for 4 devices')
        expect(actionsButtonOf('Bravo')).toHaveAccessibleName('Actions for Bravo')
    })

    it('covers every row but those ticked off', () => {
        renderWithTable(<MatchingTable value={{ all: true, excludedIds: ['b'] }} />)
        expect(actionsButtonOf('Alpha')).toHaveAccessibleName('Actions for 4 devices')
        expect(actionsButtonOf('Bravo')).toHaveAccessibleName('Actions for Bravo')
    })

    it('counts what is left of the whole query, past the rows on screen', () => {
        renderWithTable(
            <MatchingTable value={{ all: true, excludedIds: ['b', 'on-another-page'] }} />
        )
        expect(actionsButtonOf('Alpha')).toHaveAccessibleName('Actions for 4 devices')
    })

    it('leaves the last row of the whole query its own action', () => {
        renderWithTable(
            <MatchingTable value={{ all: true, excludedIds: ['b', 'c', 'on-another-page'] }} />
        )
        expect(actionsButtonOf('Alpha')).toHaveAccessibleName('Actions for Alpha')
    })
})
