const mysql = require('mysql2')

const db = mysql.createPool({
    host: process.env.DB_HOST || 'localhost',
    port: process.env.DB_PORT || 3306,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME || 'library',
    dateStrings: true,
    // MySQL 8 (caching_sha2_password) sans TLS : nécessaire en local avec le conteneur Docker
    allowPublicKeyRetrieval: process.env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL === 'true',
    connectionLimit: 10
})

db.getConnection((err, connection) => {
    if (err) {
        console.error('Connexion à la base impossible :', err.message)
        return
    }
    console.log('Database Connected !')
    connection.release()
})

module.exports = db
