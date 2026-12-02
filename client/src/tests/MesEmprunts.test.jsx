import { describe, test, expect, vi } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import MesEmprunts from '../components/MesEmprunts'
import { mockFetch, ROUTER_FUTURE } from './setup'

const emprunt = (id, statut, extra = {}) => ({
    id_emprunt: id, id_livre: id, titre: `Livre ${id}`, auteur: 'Auteur', photo_url: 'https://example.com/a.jpg',
    date_emprunt: '2026-11-01', date_retour_prevue: '2026-11-22', date_retour_effective: null,
    statut, jours_retard: 0, ...extra
})

const EMPRUNTS = [
    emprunt(1, 'en_retard', { jours_retard: 10 }),
    emprunt(2, 'en_cours', { date_retour_prevue: '2026-12-20' }),
    emprunt(3, 'rendu', { date_retour_effective: '2026-11-15' })
]

const renderMesEmprunts = () => render(<MemoryRouter future={ROUTER_FUTURE}><MesEmprunts /></MemoryRouter>)
const ligne = titre => screen.getByRole('link', { name: titre }).closest('tr')

describe('MesEmprunts : historique et retour', () => {
    test('affiche chaque emprunt avec son statut, ses dates et le retard', async () => {
        mockFetch({ 'GET /api/emprunts/me': { body: EMPRUNTS } })
        renderMesEmprunts()

        await screen.findByRole('link', { name: 'Livre 1' })
        expect(within(ligne('Livre 1')).getByText('En retard (10 j)')).toBeInTheDocument()
        expect(ligne('Livre 1')).toHaveClass('row-retard')
        expect(within(ligne('Livre 2')).getByText('En cours')).toBeInTheDocument()
        expect(within(ligne('Livre 2')).getByText('20/12/2026')).toBeInTheDocument()
        expect(within(ligne('Livre 3')).getByText('Rendu')).toBeInTheDocument()
        expect(within(ligne('Livre 3')).getByText('15/11/2026')).toBeInTheDocument()
    })

    test('le bouton de retour n\'apparaît que pour les livres non rendus', async () => {
        mockFetch({ 'GET /api/emprunts/me': { body: EMPRUNTS } })
        renderMesEmprunts()

        await screen.findByRole('link', { name: 'Livre 1' })
        expect(screen.getAllByRole('button', { name: 'Signaler le retour' })).toHaveLength(2)
        expect(within(ligne('Livre 3')).queryByRole('button')).not.toBeInTheDocument()
    })

    test('signaler un retour demande confirmation puis appelle l\'API', async () => {
        const fetchMock = mockFetch({
            'GET /api/emprunts/me': { body: EMPRUNTS },
            'PUT /api/emprunts/1/retour': { body: 'Retour enregistré' }
        })
        const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)
        renderMesEmprunts()

        await screen.findByRole('link', { name: 'Livre 1' })
        fireEvent.click(within(ligne('Livre 1')).getByRole('button', { name: 'Signaler le retour' }))

        expect(confirm).toHaveBeenCalledWith('Confirmer le retour de « Livre 1 » ?')
        expect(await screen.findByText('Le retour de « Livre 1 » a bien été enregistré.')).toBeInTheDocument()
        expect(fetchMock).toHaveBeenCalledWith(expect.stringMatching(/\/api\/emprunts\/1\/retour$/), expect.objectContaining({ method: 'PUT' }))
    })

    test('aucun appel à l\'API si l\'utilisateur annule la confirmation', async () => {
        const fetchMock = mockFetch({ 'GET /api/emprunts/me': { body: EMPRUNTS } })
        vi.spyOn(window, 'confirm').mockReturnValue(false)
        renderMesEmprunts()

        await screen.findByRole('link', { name: 'Livre 1' })
        fireEvent.click(within(ligne('Livre 1')).getByRole('button', { name: 'Signaler le retour' }))

        expect(fetchMock.mock.calls.some(([, options]) => options?.method === 'PUT')).toBe(false)
    })

    test('un visiteur non connecté est invité à se connecter', async () => {
        mockFetch({ 'GET /api/emprunts/me': { status: 401, body: 'Unauthorized' } })
        renderMesEmprunts()

        expect(await screen.findByText('Connectez-vous pour voir vos emprunts.')).toBeInTheDocument()
    })
})
