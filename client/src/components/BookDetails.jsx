import { useState, useEffect, useCallback } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { addDays, formatDate, notifyEmpruntsMaj } from '../utils/dates'
const base = import.meta.env.VITE_BASE_URL || '/'

const DUREE_MAX_EMPRUNT = 30

const BookDetails = () => {
    const { bookId } = useParams()
    const navigate = useNavigate()
    const [book, setBook] = useState(null)
    const [userRole, setUserRole] = useState('')
    const [dateRetour, setDateRetour] = useState(addDays(14))
    const [empruntMessage, setEmpruntMessage] = useState(null)
    const [deleteError, setDeleteError] = useState('')

    const loadBook = useCallback(() => {
        fetch(`${base}api/books/${bookId}`, {
            credentials: 'include'
        })
            .then(response => response.json())
            .then(data => setBook(data[0]))
            .catch(error => console.error('Erreur:', error));
    }, [bookId])

    useEffect(() => {
        loadBook()

        fetch(base+'api/users/user-role', {
            credentials: 'include'
        })
            .then(response => response.ok ? response.json() : Promise.reject())
            .then(data => setUserRole(data.role))
            .catch(() => setUserRole('Guest'));
    }, [loadBook]);

    const handleEmprunt = async (e) => {
        e.preventDefault()
        setEmpruntMessage(null)

        try {
            const response = await fetch(base+'api/emprunts', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ id_livre: Number(bookId), date_retour_prevue: dateRetour }),
                credentials: 'include'
            })

            if (response.ok) {
                setEmpruntMessage({ success: true, text: `Livre emprunté : à rendre au plus tard le ${formatDate(dateRetour)}.` })
                loadBook()
                notifyEmpruntsMaj()
            } else {
                setEmpruntMessage({ success: false, text: await response.text() || 'Une erreur est survenue' })
            }
        } catch (error) {
            setEmpruntMessage({ success: false, text: error.message })
        }
    }

    const handleBack = () => {
        navigate('/books');
    };

    const handleEdit = () => {
        navigate(`/edit_book/${bookId}`);
    };

    const handleDelete = async () => {
        // Confirmation obligatoire pour éviter les suppressions accidentelles
        if (!window.confirm(`Supprimer définitivement « ${book.titre} » ? Cette action est irréversible.`)) return
        setDeleteError('')

        try {
            const response = await fetch(`${base}api/books/${bookId}`, {
                method: 'DELETE',
                credentials: 'include'
            })

            if (response.ok) {
                navigate('/books')
            } else {
                setDeleteError(await response.text() || 'Une erreur est survenue')
            }
        } catch (error) {
            setDeleteError(error.message)
        }
    };

    if (!book) {
        return <p>Livre non trouvé</p>;
    }

    return (
        <div className="container">
            <div className="details">
                <h3>{book.titre}</h3>
                <img className="book-image" src={book.photo_url} alt={book.titre} />
                <p>Auteur : {book.auteur}</p>
                <p>Année de publication : {book.date_publication}</p>
                <p>ISBN : {book.isbn}</p>
                <p>URL de l&apos;image : {book.photo_url}</p>
                <p>Statut : <span className={`badge badge-${book.statut === 'disponible' ? 'disponible' : 'emprunte'}`}>{book.statut}</span></p>
            </div>
            <div className="emprunt">
                {empruntMessage && (
                    <p className={empruntMessage.success ? 'success-message' : 'error-message'}>
                        {empruntMessage.text} {empruntMessage.success && <Link to="/emprunts">Voir mes emprunts</Link>}
                    </p>
                )}
                {book.statut !== 'disponible' ? (
                    !empruntMessage?.success && <p>Ce livre est actuellement emprunté.</p>
                ) : userRole === 'Guest' ? (
                    <p><Link to="/login">Connectez-vous</Link> pour emprunter ce livre.</p>
                ) : userRole && (
                    <form onSubmit={handleEmprunt}>
                        <label htmlFor="date_retour_prevue">Date de retour prévue ({DUREE_MAX_EMPRUNT} jours maximum) :</label>
                        <input
                            type="date"
                            id="date_retour_prevue"
                            name="date_retour_prevue"
                            min={addDays(0)}
                            max={addDays(DUREE_MAX_EMPRUNT)}
                            value={dateRetour}
                            onChange={(e) => setDateRetour(e.target.value)}
                            required
                        />
                        <button type="submit">Emprunter ce livre</button>
                    </form>
                )}
            </div>
            <div className="back-button">
                {deleteError && <p className="error-message">{deleteError}</p>}
                <button onClick={handleBack}>Retour à la liste des livres</button>
                {userRole === 'admin' && (
                    <>
                        <button onClick={handleEdit}>Modifier le livre</button>
                        <button className="btn-danger" onClick={handleDelete}>Supprimer le livre</button>
                    </>
                )}
            </div>
        </div>
    );
};

export default BookDetails