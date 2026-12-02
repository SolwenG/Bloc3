import React, { useEffect, useState } from 'react'
import EmpruntsTable from './EmpruntsTable'
import { notifyEmpruntsMaj } from '../utils/dates'
const base = import.meta.env.VITE_BASE_URL || '/'

// Vue admin : tous les emprunts et déclenchement manuel des rappels de retard
const GestionEmprunts = () => {
    const [emprunts, setEmprunts] = useState(null)
    const [error, setError] = useState('')
    const [info, setInfo] = useState('')

    const loadEmprunts = () => {
        fetch(base+'api/emprunts', {
            credentials: 'include'
        })
            .then(response => {
                if (response.status === 401 || response.status === 403) throw new Error('Accès réservé aux administrateurs.')
                if (!response.ok) throw new Error('Impossible de récupérer les emprunts.')
                return response.json()
            })
            .then(data => setEmprunts(data))
            .catch(error => setError(error.message))
    }

    useEffect(() => {
        loadEmprunts()
    }, [])

    const handleRetour = async (emprunt) => {
        if (!window.confirm(`Confirmer le retour de « ${emprunt.titre} » emprunté par ${emprunt.email} ?`)) return
        setError('')
        setInfo('')

        try {
            const response = await fetch(`${base}api/emprunts/${emprunt.id_emprunt}/retour`, {
                method: 'PUT',
                credentials: 'include'
            })

            if (response.ok) {
                setInfo(`Le retour de « ${emprunt.titre} » a bien été enregistré.`)
                loadEmprunts()
                notifyEmpruntsMaj()
            } else {
                setError(await response.text() || 'Une erreur est survenue')
            }
        } catch (error) {
            setError(error.message)
        }
    }

    const handleRappels = async () => {
        setError('')
        setInfo('')

        try {
            const response = await fetch(base+'api/emprunts/rappels', {
                method: 'POST',
                credentials: 'include'
            })

            if (response.ok) {
                const data = await response.json()
                setInfo(`${data.rappels_envoyes} rappel(s) envoyé(s).`)
            } else {
                setError(await response.text() || 'Une erreur est survenue')
            }
        } catch (error) {
            setError(error.message)
        }
    }

    const enRetard = emprunts?.filter(emprunt => emprunt.statut === 'en_retard').length ?? 0

    return (
        <div className="container">
            <h2>Gestion des emprunts</h2>
            {info && <p className="success-message">{info}</p>}
            {error && <p className="error-message">{error}</p>}
            {emprunts && (
                <>
                    <p>{emprunts.length} emprunt(s), dont {enRetard} en retard. Les rappels sont envoyés automatiquement chaque jour.</p>
                    <button onClick={handleRappels}>Envoyer les rappels maintenant</button>
                    <EmpruntsTable emprunts={emprunts} onRetour={handleRetour} showUser />
                </>
            )}
        </div>
    )
}

export default GestionEmprunts
