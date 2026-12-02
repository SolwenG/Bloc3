import { Link } from 'react-router-dom'
import { formatDate } from '../utils/dates'

const STATUTS = {
    en_cours: 'En cours',
    en_retard: 'En retard',
    rendu: 'Rendu'
}

const EmpruntsTable = ({ emprunts, onRetour, showUser = false }) => <table>
    <thead>
        <tr>
            <th>Image</th>
            <th>Livre</th>
            {showUser && <th>Emprunteur</th>}
            <th>Emprunté le</th>
            <th>Retour prévu le</th>
            <th>Statut</th>
            <th>Rendu le</th>
            <th>Action</th>
        </tr>
    </thead>
    <tbody>
        {emprunts.map(emprunt => (
            <tr key={emprunt.id_emprunt} className={emprunt.statut === 'en_retard' ? 'row-retard' : undefined}>
                <td><img className="book-image" src={emprunt.photo_url?.trim()} alt={emprunt.titre} /></td>
                <td><Link to={`/book/${emprunt.id_livre}`}>{emprunt.titre}</Link><br />{emprunt.auteur}</td>
                {showUser && <td>{emprunt.prenom} {emprunt.nom}<br />{emprunt.email}</td>}
                <td>{formatDate(emprunt.date_emprunt)}</td>
                <td>{formatDate(emprunt.date_retour_prevue)}</td>
                <td>
                    <span className={`badge badge-${emprunt.statut}`}>
                        {STATUTS[emprunt.statut]}
                        {emprunt.statut === 'en_retard' && ` (${emprunt.jours_retard} j)`}
                    </span>
                </td>
                <td>{formatDate(emprunt.date_retour_effective)}</td>
                <td>
                    {emprunt.statut !== 'rendu' && (
                        <button onClick={() => onRetour(emprunt)}>Signaler le retour</button>
                    )}
                </td>
            </tr>
        ))}
    </tbody>
</table>

export default EmpruntsTable
