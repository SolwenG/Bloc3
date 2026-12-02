const express = require('express')
const router = express.Router()
const bcrypt = require('bcrypt')
const jwt = require('jsonwebtoken')
const db = require('./../services/database')
const { rateLimit } = require('express-rate-limit')
const { JWT_SECRET, cookieOptions, authenticateToken, isAdmin } = require('./../middlewares/auth')

const ROLES = ['utilisateur', 'admin']
// Colonnes exposées : jamais le hash du mot de passe
const PUBLIC_COLUMNS = 'id, nom, prenom, email, date_inscription, role'
const isValidEmail = email => typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)

const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: 'Trop de tentatives de connexion, réessayez dans 15 minutes'
})

function canAccessUser(req, res, next) {
    if (req.user.role !== 'admin' && req.user.id !== Number(req.params.id)) {
        return res.status(403).send('Accès interdit')
    }
    next()
}

router
.get('/', authenticateToken, isAdmin, (_, res, next) => {
    const sql = `SELECT ${PUBLIC_COLUMNS} FROM utilisateurs`
    db.query(sql, (err, results) => {
        if (err) return next(err)
        res.json(results)
    })
})

.post('/register', async (req, res, next) => {
    const { name, prenom, email, password } = req.body
    if (!name || !prenom || !isValidEmail(email)) {
        return res.status(400).send('Nom, prénom et email valide requis')
    }
    if (typeof password !== 'string' || password.length < 8) {
        return res.status(400).send('Le mot de passe doit contenir au moins 8 caractères')
    }
    try {
        const [existing] = await db.promise().query('SELECT id FROM utilisateurs WHERE email = ?', [email])
        if (existing.length > 0) {
            return res.status(409).send('Un compte existe déjà avec cet email')
        }
        const hashedPassword = await bcrypt.hash(password, 10)
        // Le rôle n'est jamais pris depuis la requête : toute inscription crée un simple utilisateur
        const sql = 'INSERT INTO utilisateurs (nom, prenom, email, mot_de_passe, role) VALUES (?, ?, ?, ?, ?)'
        await db.promise().query(sql, [name, prenom, email, hashedPassword, 'utilisateur'])
        res.send('Utilisateur enregistré')
    } catch (err) {
        next(err)
    }
})

.put('/:id', authenticateToken, canAccessUser, (req, res, next) => {
    const { nom, prenom, email, role } = req.body
    if (!nom || !prenom || !isValidEmail(email)) {
        return res.status(400).send('Nom, prénom et email valide requis')
    }
    if (role !== undefined && req.user.role !== 'admin') {
        return res.status(403).send('Modification du rôle interdite')
    }
    if (role !== undefined && !ROLES.includes(role)) {
        return res.status(400).send('Rôle invalide')
    }
    const sql = 'UPDATE utilisateurs SET nom = ?, prenom = ?, email = ?, role = COALESCE(?, role) WHERE id = ?'
    db.query(sql, [nom, prenom, email, role ?? null, req.params.id], (err, result) => {
        if (err?.code === 'ER_DUP_ENTRY') return res.status(409).send('Un compte existe déjà avec cet email')
        if (err) return next(err)
        if (result.affectedRows === 0) return res.status(404).send('Utilisateur introuvable')
        res.send('Utilisateur mis à jour')
    })
})

.post('/login', loginLimiter, (req, res, next) => {
    const { email, password } = req.body;
    if (typeof email !== 'string' || typeof password !== 'string') {
        return res.status(400).send('Email et mot de passe requis')
    }
    const sql = 'SELECT * FROM utilisateurs WHERE email = ?'
    db.query(sql, [email], async (err, results) => {
        if (err) return next(err)
        try {
            const user = results[0]
            // Même message dans les deux cas pour ne pas révéler quels emails sont inscrits
            if (!user || !(await bcrypt.compare(password, user.mot_de_passe))) {
                return res.status(401).send('Email ou mot de passe incorrect')
            }

            const token = jwt.sign({ id: user.id, email: user.email, role: user.role }, JWT_SECRET, { expiresIn: '2h' })
            res.cookie('token', token, { ...cookieOptions, maxAge: 2 * 60 * 60 * 1000 })
            // Le jeton reste uniquement dans le cookie httpOnly, il n'est pas exposé au JavaScript
            res.json({ user: { id: user.id, email: user.email, role: user.role } })
        } catch (err) {
            next(err)
        }
    })
})

.get('/user-role', authenticateToken, (req, res) => {
    res.json({ role: req.user.role });
})
.get('/:id', authenticateToken, canAccessUser, (req, res, next) => {
    const sql = `SELECT ${PUBLIC_COLUMNS} FROM utilisateurs WHERE id = ?`
    db.query(sql, [req.params.id], (err, result) => {
        if (err) return next(err)
        res.json(result)
    })
})

module.exports = router
