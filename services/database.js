const mysql = require('mysql2')

const db = mysql.createPool({
    host: process.env.DB_HOST || 'localhost',
    port: process.env.DB_PORT || 3306,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME || 'library',
    dateStrings: true,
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
