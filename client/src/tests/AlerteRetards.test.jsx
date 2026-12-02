import { describe, test, expect } from 'vitest'
import { render, screen, act } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import AlerteRetards from '../components/AlerteRetards'
import { notifyEmpruntsMaj } from '../utils/dates'
import { mockFetch, ROUTER_FUTURE } from './setup'

const RETARD = { id_emprunt: 1, titre: 'Developpement Web mobile', date_retour_prevue: '2026-11-22', jours_retard: 10 }

const renderAlerte = () => render(<MemoryRouter future={ROUTER_FUTURE}><AlerteRetards /></MemoryRouter>)

describe('AlerteRetards : message de retard', () => {
    test('rien n\'est affiché sans emprunt en retard', async () => {
        const fetchMock = mockFetch({ 'GET /api/emprunts/retards': { body: [] } })
        renderAlerte()

        await act(() => fetchMock.mock.results[0].value)
        expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    })

    test('rien n\'est affiché pour un visiteur non connecté', async () => {
        const fetchMock = mockFetch({ 'GET /api/emprunts/retards': { status: 401, body: 'Unauthorized' } })
        renderAlerte()

        await act(() => fetchMock.mock.results[0].value)
        expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    })

    test('les emprunts en retard sont listés avec un lien vers « Mes emprunts »', async () => {
        mockFetch({ 'GET /api/emprunts/retards': { body: [RETARD] } })
        renderAlerte()

        const alerte = await screen.findByRole('alert')
        expect(alerte).toHaveTextContent('vous avez 1 emprunt(s) en retard')
        expect(alerte).toHaveTextContent('« Developpement Web mobile » devait être rendu le 22/11/2026 (10 jour(s) de retard)')
        expect(screen.getByRole('link', { name: 'Voir mes emprunts et signaler un retour' })).toHaveAttribute('href', '/emprunts')
    })

    test('le message disparaît après le retour du livre', async () => {
        let retards = [RETARD]
        mockFetch({ 'GET /api/emprunts/retards': () => ({ body: retards }) })
        renderAlerte()
        await screen.findByRole('alert')

        retards = []
        act(() => notifyEmpruntsMaj())

        await expect.poll(() => screen.queryByRole('alert')).toBeNull()
    })
})
