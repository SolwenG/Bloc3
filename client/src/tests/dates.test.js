import { describe, test, expect, vi, afterEach } from 'vitest'
import { addDays, formatDate } from '../utils/dates'

describe('utilitaires de dates', () => {
    afterEach(() => {
        vi.useRealTimers()
    })

    test('addDays utilise la date locale et gère les changements de mois et d\'année', () => {
        vi.useFakeTimers({ toFake: ['Date'] })
        vi.setSystemTime(new Date(2026, 11, 2, 23, 30)) // 2 décembre 2026 à 23h30, heure locale
        expect(addDays(0)).toBe('2026-12-02')
        expect(addDays(30)).toBe('2027-01-01')
        expect(addDays(-1)).toBe('2026-12-01')
    })

    test('formatDate affiche la date au format français', () => {
        expect(formatDate('2026-11-22')).toBe('22/11/2026')
        expect(formatDate(null)).toBe('—')
    })
})
