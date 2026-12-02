const express = require('express')
const router = express.Router()
const db = require('./../services/database')
const { authenticateToken, isAdmin } = require('./../middlewares/auth')

// Renvoie un message d'erreur, ou null si le livre est valide
function validateBook({ title, author, date, isbn, description, cover }) {
    if (!title || !author || !description) return 'Titre, auteur et description requis'
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date ?? '')) return 'Date de publication invalide (AAAA-MM-JJ)'
    if (!isbn || String(isbn).length > 13) return 'ISBN requis (13 caractères maximum)'
    // Seules les URL http(s) sont acceptées, pour éviter les URL javascript: ou data:
    if (!/^https?:\/\//i.test(cover?.trim() ?? '')) return "L'URL de l'image doit commencer par http:// ou https://"
    return null
}

router

.get('/', (_, res, next) => {
    const sql = 'SELECT * FROM livres'
    db.query(sql, (err, results) => {
        if (err) return next(err)
        res.json(results)
    })
})

.post('/', authenticateToken, isAdmin, (req, res, next) => {
    const { title, author, date_publication, isbn, description, cover } = req.body
    const error = validateBook({ title, author, date: date_publication, isbn, description, cover })
    if (error) return res.status(400).send(error)
    // Un nouveau livre est toujours disponible : le statut est ensuite géré par les emprunts
    const sql = 'INSERT INTO livres (titre, auteur, date_publication, isbn, description, statut, photo_url) VALUES (?, ?, ?, ?, ?, ?, ?)'
    db.query(sql, [title, author, date_publication, isbn, description, 'disponible', cover.trim()], (err) => {
        if (err) return next(err)
        res.send('Livre ajouté')
    })
})

.get('/:id', (req, res, next) => {
    const sql = 'SELECT * FROM livres WHERE id = ?'
    db.query(sql, [req.params.id], (err, result) => {
        if (err) return next(err)
        res.json(result)
    })
})

.put('/:id', authenticateToken, isAdmin, (req, res, next) => {
    const { title, author, published_date, isbn, description, photo_url } = req.body
    const error = validateBook({ title, author, date: published_date, isbn, description, cover: photo_url })
    if (error) return res.status(400).send(error)
    const sql = 'UPDATE livres SET titre = ?, auteur = ?, date_publication = ?, isbn = ?, description = ?, photo_url = ? WHERE id = ?'
    db.query(sql, [title, author, published_date, isbn, description, photo_url.trim(), req.params.id], (err, result) => {
        if (err) return next(err)
        if (result.affectedRows === 0) return res.status(404).send('Livre introuvable')
        res.send('Livre mis à jour')
    })
})

.delete('/:id', authenticateToken, isAdmin, (req, res, next) => {
    const sql = 'DELETE FROM livres WHERE id = ?'
    db.query(sql, [req.params.id], (err, result) => {
        if (err?.code === 'ER_ROW_IS_REFERENCED_2') return res.status(409).send('Livre lié à des emprunts, suppression impossible')
        if (err) return next(err)
        if (result.affectedRows === 0) return res.status(404).send('Livre introuvable')
        res.send('Livre supprimé')
    })
})

module.exports = router
