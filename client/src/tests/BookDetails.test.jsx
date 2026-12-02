import { describe, test, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import BookDetails from '../components/BookDetails'
import { addDays } from '../utils/dates'
import { mockFetch, ROUTER_FUTURE } from './setup'

const livre = statut => [{ id: 4, titre: 'PHP et MySql pour les Nuls', auteur: 'Janet VALADE', statut, photo_url: 'https://example.com/a.jpg' }]
const CONNECTE = { 'GET /api/users/user-role': { body: { role: 'utilisateur' } } }
const ADMIN = { 'GET /api/users/user-role': { body: { role: 'admin' } } }
const ANONYME = { 'GET /api/users/user-role': { status: 401, body: 'Unauthorized' } }

const renderBookDetails = () => render(
    <MemoryRouter initialEntries={["/book/4"]} future={ROUTER_FUTURE}>
        <Routes>
            <Route path="/book/:bookId" element={<BookDetails />} />
            <Route path="/books" element={<p>Liste des livres</p>} />
        </Routes>
    </MemoryRouter>
)

describe('BookDetails : emprunt d\'un livre', () => {
    test('un visiteur non connecté est invité à se connecter, sans formulaire d\'emprunt', async () => {
        mockFetch({ 'GET /api/books/4': { body: livre('disponible') }, ...ANONYME })
        renderBookDetails()

        expect(await screen.findByRole('link', { name: 'Connectez-vous' })).toHaveAttribute('href', '/login')
        expect(screen.queryByRole('button', { name: 'Emprunter ce livre' })).not.toBeInTheDocument()
    })

    test('un utilisateur connecté voit le formulaire, avec une date limitée à 30 jours', async () => {
        mockFetch({ 'GET /api/books/4': { body: livre('disponible') }, ...CONNECTE })
        renderBookDetails()

        expect(await screen.findByRole('button', { name: 'Emprunter ce livre' })).toBeInTheDocument()
        const date = screen.getByLabelText(/Date de retour prévue/)
        expect(date).toHaveAttribute('min', addDays(0))
        expect(date).toHaveAttribute('max', addDays(30))
        expect(date).toHaveValue(addDays(14))
    })

    test('un livre déjà emprunté ne peut pas être emprunté', async () => {
        mockFetch({ 'GET /api/books/4': { body: livre('emprunté') }, ...CONNECTE })
        renderBookDetails()

        expect(await screen.findByText('Ce livre est actuellement emprunté.')).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: 'Emprunter ce livre' })).not.toBeInTheDocument()
    })

    test('l\'emprunt envoie le livre et la date choisie, puis affiche la confirmation', async () => {
        let statut = 'disponible'
        const fetchMock = mockFetch({
            'GET /api/books/4': () => ({ body: livre(statut) }),
            'POST /api/emprunts': () => {
                statut = 'emprunté'
                return { status: 201, body: { id_emprunt: 1 } }
            },
            'GET /api/emprunts/retards': { body: [] },
            ...CONNECTE
        })
        renderBookDetails()

        fireEvent.change(await screen.findByLabelText(/Date de retour prévue/), { target: { value: addDays(7) } })
        fireEvent.click(screen.getByRole('button', { name: 'Emprunter ce livre' }))

        expect(await screen.findByText(/Livre emprunté : à rendre au plus tard le/)).toBeInTheDocument()
        expect(screen.getByRole('link', { name: 'Voir mes emprunts' })).toHaveAttribute('href', '/emprunts')
        const [, options] = fetchMock.mock.calls.find(([, options]) => options?.method === 'POST')
        expect(JSON.parse(options.body)).toEqual({ id_livre: 4, date_retour_prevue: addDays(7) })
        expect(await screen.findByText('emprunté')).toBeInTheDocument()
    })

    test('le message d\'erreur de l\'API est affiché', async () => {
        mockFetch({
            'GET /api/books/4': { body: livre('disponible') },
            'POST /api/emprunts': { status: 409, body: "Ce livre n'est pas disponible" },
            ...CONNECTE
        })
        renderBookDetails()

        fireEvent.click(await screen.findByRole('button', { name: 'Emprunter ce livre' }))
        expect(await screen.findByText("Ce livre n'est pas disponible")).toHaveClass('error-message')
    })
})

describe("BookDetails : suppression d'un livre", () => {
    test("le bouton de suppression est réservé à l'admin", async () => {
        mockFetch({ 'GET /api/books/4': { body: livre('disponible') }, ...CONNECTE })
        renderBookDetails()

        await screen.findByRole('button', { name: 'Emprunter ce livre' })
        expect(screen.queryByRole('button', { name: 'Supprimer le livre' })).not.toBeInTheDocument()
    })

    test("la suppression demande confirmation, appelle l'API puis revient à la liste", async () => {
        const fetchMock = mockFetch({
            'GET /api/books/4': { body: livre('disponible') },
            'DELETE /api/books/4': { body: 'Livre supprimé' },
            ...ADMIN
        })
        const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)
        renderBookDetails()

        fireEvent.click(await screen.findByRole('button', { name: 'Supprimer le livre' }))

        expect(confirm).toHaveBeenCalledWith(expect.stringContaining('« PHP et MySql pour les Nuls »'))
        expect(await screen.findByText('Liste des livres')).toBeInTheDocument()
        expect(fetchMock.mock.calls.some(([, options]) => options?.method === 'DELETE')).toBe(true)
    })

    test("aucune suppression si l'admin annule", async () => {
        const fetchMock = mockFetch({ 'GET /api/books/4': { body: livre('disponible') }, ...ADMIN })
        vi.spyOn(window, 'confirm').mockReturnValue(false)
        renderBookDetails()

        fireEvent.click(await screen.findByRole('button', { name: 'Supprimer le livre' }))

        expect(fetchMock.mock.calls.some(([, options]) => options?.method === 'DELETE')).toBe(false)
        expect(screen.getByText('PHP et MySql pour les Nuls')).toBeInTheDocument()
    })

    test("le refus de l'API est affiché (livre lié à des emprunts)", async () => {
        mockFetch({
            'GET /api/books/4': { body: livre('disponible') },
            'DELETE /api/books/4': { status: 409, body: 'Livre lié à des emprunts, suppression impossible' },
            ...ADMIN
        })
        vi.spyOn(window, 'confirm').mockReturnValue(true)
        renderBookDetails()

        fireEvent.click(await screen.findByRole('button', { name: 'Supprimer le livre' }))

        expect(await screen.findByText('Livre lié à des emprunts, suppression impossible')).toHaveClass('error-message')
    })
})
