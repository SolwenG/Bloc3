const path = require('node:path')
require('dotenv').config({ path: path.join(__dirname, '.env'), quiet: true })

const express = require('express')
const server = require('./server')
const { demarrerRappels } = require('./services/rappels')

const app = express()
const baseUrl = process.env.BASE_URL || ''

app.disable('x-powered-by')
app.use(`${baseUrl}/`,server)

// Ne jamais renvoyer la stack trace au client
app.use((err, req, res, next) => {
    const status = err.status || 500
    if (status >= 500) console.error(err)
    if (res.headersSent) return next(err)
    res.status(status).send(status === 404 ? 'Ressource introuvable' : status >= 500 ? 'Erreur serveur' : err.message)
})

// Lancé directement (node app.js) : on démarre le serveur. Importé par les tests : on exporte seulement l'app
if (require.main === module) {
    app.listen(process.env.PORT || 3000, () => {
        console.info('server démarré')
        demarrerRappels()
    })
}

module.exports = app
