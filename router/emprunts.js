const express = require('express')
const router = express.Router()
const db = require('./../services/database')
const { authenticateToken, isAdmin } = require('./../middlewares/auth')
const { verifierRetards } = require('./../services/rappels')

// Colonnes communes aux listes d'emprunts. Un emprunt est en retard si sa date de retour prévue
// est dépassée, ce qui couvre aussi le dépassement des 30 jours (date prévue <= emprunt + 30 jours)
const EMPRUNT_COLUMNS = `
    e.id_emprunt, e.id_livre, l.titre, l.auteur, l.photo_url,
    e.date_emprunt, e.date_retour_prevue, e.date_retour_effective,
    CASE
        WHEN e.date_retour_effective IS NOT NULL THEN 'rendu'
        WHEN e.date_retour_prevue < CURRENT_DATE THEN 'en_retard'
        ELSE 'en_cours'
    END AS statut,
    IF(e.date_retour_effective IS NULL, GREATEST(DATEDIFF(CURRENT_DATE, e.date_retour_prevue), 0), 0) AS jours_retard`

const isValidDate = date => typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date)

router.use(authenticateToken)

router
// Emprunter un livre disponible
.post('/', async (req, res, next) => {
    const idLivre = Number(req.body.id_livre)
    const { date_retour_prevue } = req.body
    if (!Number.isInteger(idLivre) || idLivre <= 0) return res.status(400).send('Livre invalide')
    if (!isValidDate(date_retour_prevue)) return res.status(400).send('Date de retour prévue invalide (AAAA-MM-JJ)')

    let conn
    try {
        conn = await db.promise().getConnection()
        await conn.beginTransaction()
        // FOR UPDATE verrouille la ligne du livre : deux emprunts simultanés ne peuvent pas passer
        const [[livre]] = await conn.query('SELECT id, statut FROM livres WHERE id = ? FOR UPDATE', [idLivre])
        if (!livre) {
            await conn.rollback()
            return res.status(404).send('Livre introuvable')
        }
        if (livre.statut !== 'disponible') {
            await conn.rollback()
            return res.status(409).send("Ce livre n'est pas disponible")
        }
        // L'emprunteur est toujours l'utilisateur du jeton, jamais une valeur envoyée par le client
        const [result] = await conn.query(
            'INSERT INTO emprunts (id_utilisateur, id_livre, date_retour_prevue) VALUES (?, ?, ?)',
            [req.user.id, idLivre, date_retour_prevue]
        )
        await conn.query("UPDATE livres SET statut = 'emprunté' WHERE id = ?", [idLivre])
        await conn.commit()
        res.status(201).json({ id_emprunt: result.insertId, id_livre: idLivre, date_retour_prevue })
    } catch (err) {
        await conn?.rollback().catch(() => {})
        if (err.code === 'ER_CHECK_CONSTRAINT_VIOLATED') {
            return res.status(400).send("La date de retour doit être comprise entre aujourd'hui et 30 jours maximum")
        }
        if (err.code === 'ER_TRUNCATED_WRONG_VALUE' || err.code === 'ER_WRONG_VALUE') {
            return res.status(400).send('Date de retour prévue invalide')
        }
        next(err)
    } finally {
        conn?.release()
    }
})

// Historique de l'utilisateur connecté : emprunts en cours d'abord, puis les plus récents
.get('/me', (req, res, next) => {
    const sql = `SELECT ${EMPRUNT_COLUMNS}
        FROM emprunts e JOIN livres l ON l.id = e.id_livre
        WHERE e.id_utilisateur = ?
        ORDER BY e.date_retour_effective IS NULL DESC, e.date_emprunt DESC, e.id_emprunt DESC`
    db.query(sql, [req.user.id], (err, results) => {
        if (err) return next(err)
        res.json(results)
    })
})

// Emprunts en retard de l'utilisateur connecté, pour le message d'alerte
.get('/retards', (req, res, next) => {
    const sql = `SELECT ${EMPRUNT_COLUMNS}
        FROM emprunts e JOIN livres l ON l.id = e.id_livre
        WHERE e.id_utilisateur = ? AND e.date_retour_effective IS NULL AND e.date_retour_prevue < CURRENT_DATE
        ORDER BY e.date_retour_prevue`
    db.query(sql, [req.user.id], (err, results) => {
        if (err) return next(err)
        res.json(results)
    })
})

// Vue admin : tous les emprunts, avec l'emprunteur
.get('/', isAdmin, (req, res, next) => {
    const sql = `SELECT ${EMPRUNT_COLUMNS}, u.id AS id_utilisateur, u.nom, u.prenom, u.email
        FROM emprunts e JOIN livres l ON l.id = e.id_livre JOIN utilisateurs u ON u.id = e.id_utilisateur
        ORDER BY e.date_retour_effective IS NULL DESC, e.date_retour_prevue`
    db.query(sql, (err, results) => {
        if (err) return next(err)
        res.json(results)
    })
})

// Déclenchement manuel des rappels par un admin, sans attendre l'envoi quotidien (utile pour la démo)
.post('/rappels', isAdmin, async (req, res, next) => {
    try {
        const retards = await verifierRetards()
        res.json({ rappels_envoyes: retards.length, emprunts: retards })
    } catch (err) {
        next(err)
    }
})

// Signaler le retour d'un livre
.put('/:id/retour', async (req, res, next) => {
    let conn
    try {
        conn = await db.promise().getConnection()
        await conn.beginTransaction()
        const [[emprunt]] = await conn.query('SELECT * FROM emprunts WHERE id_emprunt = ? FOR UPDATE', [req.params.id])
        if (!emprunt) {
            await conn.rollback()
            return res.status(404).send('Emprunt introuvable')
        }
        // Seul l'emprunteur (ou un admin) peut déclarer le retour
        if (emprunt.id_utilisateur !== req.user.id && req.user.role !== 'admin') {
            await conn.rollback()
            return res.status(403).send('Accès interdit')
        }
        if (emprunt.date_retour_effective) {
            await conn.rollback()
            return res.status(409).send('Ce livre a déjà été rendu')
        }
        await conn.query('UPDATE emprunts SET date_retour_effective = CURRENT_DATE WHERE id_emprunt = ?', [emprunt.id_emprunt])
        await conn.query("UPDATE livres SET statut = 'disponible' WHERE id = ?", [emprunt.id_livre])
        await conn.commit()
        res.send('Retour enregistré')
    } catch (err) {
        await conn?.rollback().catch(() => {})
        next(err)
    } finally {
        conn?.release()
    }
})

module.exports = router
