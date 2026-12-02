import React, { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import EmpruntsTable from './EmpruntsTable'
import { notifyEmpruntsMaj } from '../utils/dates'
const base = import.meta.env.VITE_BASE_URL || '/'

const MesEmprunts = () => {
    const [emprunts, setEmprunts] = useState(null)
    const [error, setError] = useState('')
    const [info, setInfo] = useState('')

    const loadEmprunts = () => {
        fetch(base+'api/emprunts/me', {
            credentials: 'include'
        })
            .then(response => {
                if (response.status === 401 || response.status === 403) throw new Error('Connectez-vous pour voir vos emprunts.')
                if (!response.ok) throw new Error('Impossible de récupérer vos emprunts.')
                return response.json()
            })
            .then(data => setEmprunts(data))
            .catch(error => setError(error.message))
    }

    useEffect(() => {
        loadEmprunts()
    }, [])

    const handleRetour = async (emprunt) => {
        if (!window.confirm(`Confirmer le retour de « ${emprunt.titre} » ?`)) return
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

    return (
        <div className="container">
            <h2>Mes emprunts</h2>
            <p>Chaque emprunt est limité à 30 jours. Pensez à signaler le retour de vos livres.</p>
            {info && <p className="success-message">{info}</p>}
            {error && <p className="error-message">{error}</p>}
            {emprunts?.length === 0 && (
                <p>Vous n&apos;avez encore emprunté aucun livre. <Link to="/books">Voir la liste des livres</Link></p>
            )}
            {emprunts?.length > 0 && <EmpruntsTable emprunts={emprunts} onRetour={handleRetour} />}
        </div>
    )
}

export default MesEmprunts
