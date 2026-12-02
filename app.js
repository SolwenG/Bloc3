const express = require('express')
const server = require('./server')

const app = express()
const baseUrl = process.env.BASE_URL || ''

app.use(`${baseUrl}/`,server)

app.listen(3000, () => {
    console.info('server démarré')
})
