const express = require('express')
const bodyParser = require('body-parser')
const booksrouter = require('./router/books')
const usersRouter = require('./router/users')
const empruntsRouter = require('./router/emprunts')
const cors = require('cors')
const helmet = require('helmet')
const path = require('path')
const cookieParser = require('cookie-parser')
const db = require('./services/database')
const { authenticateToken, cookieOptions } = require('./middlewares/auth')

const corsOptions = {
    origin: ['https://exam.andragogy.fr', 'http://localhost:5173'],
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE',
    credentials: true,
    optionsSuccessStatus: 204
}

const router = express.Router()
router.use(helmet({
    contentSecurityPolicy: {
        directives: {
            // Les couvertures de livres sont des images hébergées sur d'autres sites
            'img-src': ["'self'", 'data:', 'https:']
        }
    }
}))
router.use(bodyParser.json({ limit: '10kb' }));
router.use(cors(corsOptions));
router.use(cookieParser());
router.use('/api/books', booksrouter);
router.use('/api/users', usersRouter);
router.use('/api/emprunts', empruntsRouter);

router.post('/api/logout', (req, res) => {
    res.clearCookie('token', cookieOptions);
    res.json({ message: 'Déconnexion réussie' });
});

router.get('/api/session', authenticateToken, (req, res) => {
    if (req?.user) {
        res.json({ user: req.user });
    } else {
        res.status(401).json({ message: 'Non authentifié' });
    }
});

router.get('/api/statistics', authenticateToken, (req, res, next) => {
    const totalBooksQuery = 'SELECT COUNT(*) AS total_books FROM livres';
    const totalUsersQuery = 'SELECT COUNT(*) AS total_users FROM utilisateurs';

    db.query(totalBooksQuery, (err, booksResult) => {
        if (err) return next(err);
        db.query(totalUsersQuery, (err, usersResult) => {
            if (err) return next(err);
            res.json({
                total_books: booksResult[0].total_books,
                total_users: usersResult[0].total_users
            });
        });
    });
});

router.use('/', express.static(path.join(__dirname, "./webpub")))
router.use('/*', (_, res) => {
    res.sendFile(
        path.join(__dirname, "./webpub/index.html")
    );
})

module.exports = router;
