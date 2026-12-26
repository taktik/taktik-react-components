import { useState } from 'react'
import { fireEvent, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { renderWithTable } from '../../testUtils/renderWithTable'
import { required } from '../../testUtils/required'
import type { ColumnDefinition } from '../DataGrid/types'
import { CrudTable } from './CrudTable'

interface Row {
    id: string
    name: string
}

const rows: Row[] = Array.from({ length: 60 }, (_, index) => ({
    id: `row-${index}`,
    name: `Name ${index}`
}))
const columns: ColumnDefinition<Row>[] = [{ key: 'name', name: 'Name' }]

const Table = (): React.JSX.Element => {
    const [ids, setIds] = useState<string[]>([])
    return (
        <CrudTable<Row>
            columnVisibilityKey='selectAllBandTest'
            rows={rows}
            columns={columns}
            selection={{ mode: 'ids', ids, onChange: setIds }}
        />
    )
}

const grid = (): HTMLElement => required(document.querySelector<HTMLElement>('.rdg'), 'the grid')

afterEach(() => localStorage.clear())

describe('the band over a table paged locally', () => {
    it('comes and goes without moving the reader', () => {
        renderWithTable(<Table />)
        fireEvent.click(screen.getByRole('button', { name: 'Go to next page' }))
        const opened = grid()
        opened.scrollTop = 80
        fireEvent.scroll(opened)

        fireEvent.click(screen.getByRole('checkbox', { name: 'Select all' }))
        expect(screen.getByText('All 60 matching rows are selected.')).toBeInTheDocument()
        expect(grid()).toBe(opened)
        expect(grid().scrollTop).toBe(80)
        expect(screen.getByText('Name 25')).toBeInTheDocument()

        fireEvent.click(screen.getByRole('button', { name: 'Clear selection' }))
        expect(grid()).toBe(opened)
        expect(screen.getByText('Name 25')).toBeInTheDocument()
    })
})
