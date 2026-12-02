import React, { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { EMPRUNTS_MAJ, formatDate } from '../utils/dates'
const base = import.meta.env.VITE_BASE_URL || '/'

// Message affiché sur toutes les pages tant que l'utilisateur connecté a un emprunt en retard
const AlerteRetards = () => {
    const [retards, setRetards] = useState([])

    useEffect(() => {
        const loadRetards = () => {
            fetch(base+'api/emprunts/retards', {
                credentials: 'include'
            })
                .then(response => response.ok ? response.json() : [])
                .then(data => setRetards(data))
                .catch(() => setRetards([]))
        }

        loadRetards()
        window.addEventListener(EMPRUNTS_MAJ, loadRetards)
        return () => window.removeEventListener(EMPRUNTS_MAJ, loadRetards)
    }, [])

    if (retards.length === 0) return null

    return (
        <div className="alerte-retard" role="alert">
            <strong>Attention : vous avez {retards.length} emprunt(s) en retard.</strong>
            <ul>
                {retards.map(emprunt => (
                    <li key={emprunt.id_emprunt}>
                        « {emprunt.titre} » devait être rendu le {formatDate(emprunt.date_retour_prevue)} ({emprunt.jours_retard} jour(s) de retard)
                    </li>
                ))}
            </ul>
            <Link to="/emprunts">Voir mes emprunts et signaler un retour</Link>
        </div>
    )
}

export default AlerteRetards
