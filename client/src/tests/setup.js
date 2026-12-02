import '@testing-library/jest-dom/vitest'
import { afterEach, vi } from 'vitest'
import { cleanup } from '@testing-library/react'

afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
})

// Remplace fetch par une fausse API : routes = { 'GET /api/books/4': { status, body } | (options) => ({ status, body }) }
export function mockFetch(routes) {
    const fetchMock = vi.fn(async (url, options = {}) => {
        const key = `${options.method || 'GET'} ${new URL(url, 'http://localhost').pathname}`
        const route = routes[key]
        if (!route) return new Response('Ressource introuvable', { status: 404 })
        const { status = 200, body = '' } = typeof route === 'function' ? route(options) : route
        return new Response(typeof body === 'string' ? body : JSON.stringify(body), { status })
    })
    vi.stubGlobal('fetch', fetchMock)
    return fetchMock
}

// Active dès maintenant le comportement de React Router v7 (supprime les avertissements dans les tests)
export const ROUTER_FUTURE = { v7_startTransition: true, v7_relativeSplatPath: true }
