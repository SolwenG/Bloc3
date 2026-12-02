// Date locale (et non UTC) au format AAAA-MM-JJ, décalée de n jours par rapport à aujourd'hui
export const addDays = (n) => {
    const date = new Date()
    date.setDate(date.getDate() + n)
    const pad = value => String(value).padStart(2, '0')
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

// Passe le format des dates en français : 2026-11-22 -> 22/11/2026
export const formatDate = (date) => date ? date.split('-').reverse().join('/') : '—'

// Prévient les composants (alerte de retard) qu'un emprunt a changé
export const EMPRUNTS_MAJ = 'emprunts:maj'
export const notifyEmpruntsMaj = () => window.dispatchEvent(new Event(EMPRUNTS_MAJ))
