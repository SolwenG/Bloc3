// Tests d'intégration de l'API : authentification, sécurité, emprunts et retours.
// Prérequis : la base MySQL du docker-compose est démarrée (docker compose up -d).
// Les données de test (2 utilisateurs, 1 livre, leurs emprunts) sont créées puis supprimées.
const { describe, test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const app = require('../app')
const db = require('../services/database')

const PASSWORD = 'motdepasse1'
const suffix = Date.now().toString().slice(-9)
const emailA = `test.a.${suffix}@test.fr`
const emailB = `test.b.${suffix}@test.fr`
const isbn = `T${suffix}`

let server
let baseUrl
let admin, userA, userB
let idUserA, idUserB, idLivre

// Date locale AAAA-MM-JJ décalée de n jours (même logique que le front)
function addDays(n) {
    const date = new Date()
    date.setDate(date.getDate() + n)
    const pad = value => String(value).padStart(2, '0')
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

async function request(method, path, { body, cookie } = {}) {
    const headers = {}
    if (body) headers['Content-Type'] = 'application/json'
    if (cookie) headers.Cookie = cookie
    const response = await fetch(baseUrl + path, { method, headers, body: body && JSON.stringify(body) })
    const text = await response.text()
    let data
    try {
        data = JSON.parse(text)
    } catch {
        data = text
    }
    return { status: response.status, data, headers: response.headers }
}

async function login(email, password = PASSWORD) {
    const response = await request('POST', '/api/users/login', { body: { email, password } })
    assert.equal(response.status, 200, `connexion de ${email}`)
    return response.headers.get('set-cookie').split(';')[0]
}

const query = (sql, params) => db.promise().query(sql, params).then(([rows]) => rows)
const statutLivre = async () => (await query('SELECT statut FROM livres WHERE id = ?', [idLivre]))[0].statut
const emprunter = (cookie, body) => request('POST', '/api/emprunts', { cookie, body: { id_livre: idLivre, date_retour_prevue: addDays(7), ...body } })

before(async () => {
    server = app.listen(0)
    await new Promise(resolve => server.once('listening', resolve))
    baseUrl = `http://localhost:${server.address().port}`

    admin = await login('john@smith.com', 'azerty')

    for (const email of [emailA, emailB]) {
        const response = await request('POST', '/api/users/register', {
            body: { name: 'Test', prenom: 'Test', email, password: PASSWORD, role: 'admin' }
        })
        assert.equal(response.status, 200)
    }
    userA = await login(emailA)
    userB = await login(emailB)
    ;[{ id: idUserA }] = await query('SELECT id FROM utilisateurs WHERE email = ?', [emailA])
    ;[{ id: idUserB }] = await query('SELECT id FROM utilisateurs WHERE email = ?', [emailB])

    const response = await request('POST', '/api/books', {
        cookie: admin,
        body: {
            title: 'Livre de test', author: 'Auteur', description: 'Description', date_publication: '2020-01-01',
            isbn, cover: 'https://example.com/couverture.jpg'
        }
    })
    assert.equal(response.status, 200)
    ;[{ id: idLivre }] = await query('SELECT id FROM livres WHERE isbn = ?', [isbn])
})

after(async () => {
    await query('DELETE FROM emprunts WHERE id_livre = ? OR id_utilisateur IN (?, ?)', [idLivre ?? 0, idUserA ?? 0, idUserB ?? 0])
    await query('DELETE FROM livres WHERE isbn = ?', [isbn])
    await query('DELETE FROM utilisateurs WHERE email IN (?, ?)', [emailA, emailB])
    await db.promise().end()
    server.close()
})

describe('Authentification et sécurité', () => {
    test("l'inscription ignore le rôle envoyé et crée un simple utilisateur", async () => {
        const [user] = await query('SELECT role, mot_de_passe FROM utilisateurs WHERE id = ?', [idUserA])
        assert.equal(user.role, 'utilisateur')
        assert.match(user.mot_de_passe, /^\$2b\$10\$/, 'mot de passe haché avec bcrypt')
    })

    test("l'inscription refuse un email déjà utilisé et un mot de passe trop court", async () => {
        const doublon = await request('POST', '/api/users/register', { body: { name: 'T', prenom: 'T', email: emailA, password: PASSWORD } })
        assert.equal(doublon.status, 409)
        const court = await request('POST', '/api/users/register', { body: { name: 'T', prenom: 'T', email: `x${emailA}`, password: '123' } })
        assert.equal(court.status, 400)
    })

    test('la connexion renvoie le même message pour un email inconnu et un mauvais mot de passe', async () => {
        const mauvaisMdp = await request('POST', '/api/users/login', { body: { email: emailA, password: 'mauvais' } })
        const inconnu = await request('POST', '/api/users/login', { body: { email: 'inconnu@test.fr', password: 'mauvais' } })
        assert.equal(mauvaisMdp.status, 401)
        assert.equal(inconnu.status, 401)
        assert.equal(mauvaisMdp.data, inconnu.data)
    })

    test('le jeton est dans un cookie httpOnly et pas dans le corps de la réponse', async () => {
        const response = await request('POST', '/api/users/login', { body: { email: emailB, password: PASSWORD } })
        assert.match(response.headers.get('set-cookie'), /HttpOnly/i)
        assert.equal(response.data.token, undefined)
    })

    test("seul l'admin peut ajouter un livre", async () => {
        const anonyme = await request('POST', '/api/books', { body: {} })
        const utilisateur = await request('POST', '/api/books', { cookie: userA, body: {} })
        assert.equal(anonyme.status, 401)
        assert.equal(utilisateur.status, 403)
    })

    test("un utilisateur ne voit pas le profil d'un autre et ne reçoit jamais de hash", async () => {
        const autre = await request('GET', `/api/users/${idUserB}`, { cookie: userA })
        assert.equal(autre.status, 403)
        const soi = await request('GET', `/api/users/${idUserA}`, { cookie: userA })
        assert.equal(soi.status, 200)
        assert.equal(soi.data[0].mot_de_passe, undefined)
    })

    test('un utilisateur ne peut pas se donner le rôle admin', async () => {
        const response = await request('PUT', `/api/users/${idUserA}`, {
            cookie: userA, body: { nom: 'Test', prenom: 'Test', email: emailA, role: 'admin' }
        })
        assert.equal(response.status, 403)
    })
})

describe('Emprunt d\'un livre', () => {
    test('il faut être connecté pour emprunter', async () => {
        const response = await emprunter(undefined)
        assert.equal(response.status, 401)
    })

    test('les dates de retour invalides sont refusées', async () => {
        for (const date of ['demain', '2026-02-31', addDays(-1), addDays(31)]) {
            const response = await emprunter(userA, { date_retour_prevue: date })
            assert.equal(response.status, 400, `date ${date}`)
        }
        assert.equal(await statutLivre(), 'disponible')
    })

    test('un livre inexistant renvoie 404', async () => {
        const response = await emprunter(userA, { id_livre: 999999 })
        assert.equal(response.status, 404)
    })

    test("l'emprunt valide est enregistré au nom de l'utilisateur connecté", async () => {
        // id_utilisateur envoyé par le client : doit être ignoré au profit de celui du jeton
        const response = await emprunter(userA, { date_retour_prevue: addDays(30), id_utilisateur: idUserB })
        assert.equal(response.status, 201)
        const [emprunt] = await query('SELECT * FROM emprunts WHERE id_emprunt = ?', [response.data.id_emprunt])
        assert.equal(emprunt.id_utilisateur, idUserA)
        assert.equal(emprunt.date_emprunt, addDays(0))
        assert.equal(emprunt.date_retour_prevue, addDays(30))
        assert.equal(await statutLivre(), 'emprunté')
    })

    test('un livre déjà emprunté ne peut pas être emprunté', async () => {
        const response = await emprunter(userB)
        assert.equal(response.status, 409)
    })

    test("l'historique de l'utilisateur affiche l'emprunt en cours", async () => {
        const response = await request('GET', '/api/emprunts/me', { cookie: userA })
        assert.equal(response.status, 200)
        const emprunt = response.data.find(e => e.id_livre === idLivre)
        assert.equal(emprunt.statut, 'en_cours')
        assert.equal(emprunt.date_retour_prevue, addDays(30))
    })
})

describe('Retour d\'un livre', () => {
    let idEmprunt

    before(async () => {
        ;[{ id_emprunt: idEmprunt }] = await query(
            'SELECT id_emprunt FROM emprunts WHERE id_livre = ? AND date_retour_effective IS NULL', [idLivre]
        )
    })

    test("un utilisateur ne peut pas signaler le retour de l'emprunt d'un autre", async () => {
        const response = await request('PUT', `/api/emprunts/${idEmprunt}/retour`, { cookie: userB })
        assert.equal(response.status, 403)
    })

    test("l'emprunteur signale le retour : le livre redevient disponible", async () => {
        const response = await request('PUT', `/api/emprunts/${idEmprunt}/retour`, { cookie: userA })
        assert.equal(response.status, 200)
        const [emprunt] = await query('SELECT date_retour_effective FROM emprunts WHERE id_emprunt = ?', [idEmprunt])
        assert.equal(emprunt.date_retour_effective, addDays(0))
        assert.equal(await statutLivre(), 'disponible')
    })

    test('un livre ne peut pas être rendu deux fois', async () => {
        const response = await request('PUT', `/api/emprunts/${idEmprunt}/retour`, { cookie: userA })
        assert.equal(response.status, 409)
    })

    test("l'historique conserve l'emprunt rendu", async () => {
        const response = await request('GET', '/api/emprunts/me', { cookie: userA })
        const emprunt = response.data.find(e => e.id_emprunt === idEmprunt)
        assert.equal(emprunt.statut, 'rendu')
    })
})

describe('Concurrence', () => {
    test('5 demandes simultanées sur le même livre : un seul emprunt accepté', async () => {
        const responses = await Promise.all([userA, userB, userA, userB, userA].map(cookie => emprunter(cookie)))
        const statuts = responses.map(response => response.status)
        assert.equal(statuts.filter(status => status === 201).length, 1, `statuts : ${statuts}`)
        assert.equal(statuts.filter(status => status === 409).length, 4, `statuts : ${statuts}`)
        const enCours = await query('SELECT COUNT(*) AS n FROM emprunts WHERE id_livre = ? AND date_retour_effective IS NULL', [idLivre])
        assert.equal(enCours[0].n, 1)

        // Remise à disposition du livre pour la suite
        const [{ id_emprunt }] = await query('SELECT id_emprunt FROM emprunts WHERE id_livre = ? AND date_retour_effective IS NULL', [idLivre])
        await request('PUT', `/api/emprunts/${id_emprunt}/retour`, { cookie: admin })
    })
})

describe('Retards et rappels', () => {
    before(async () => {
        // Emprunt commencé il y a 40 jours, retour prévu il y a 10 jours : en retard
        await query(
            'INSERT INTO emprunts (id_utilisateur, id_livre, date_emprunt, date_retour_prevue) VALUES (?, ?, ?, ?)',
            [idUserB, idLivre, addDays(-40), addDays(-10)]
        )
        await query("UPDATE livres SET statut = 'emprunté' WHERE id = ?", [idLivre])
    })

    test("l'emprunt dépassé apparaît dans les retards de l'utilisateur", async () => {
        const response = await request('GET', '/api/emprunts/retards', { cookie: userB })
        assert.equal(response.status, 200)
        const retard = response.data.find(e => e.id_livre === idLivre)
        assert.equal(retard.statut, 'en_retard')
        assert.equal(retard.jours_retard, 10)
    })

    test("un utilisateur sans retard n'a pas d'alerte", async () => {
        const response = await request('GET', '/api/emprunts/retards', { cookie: userA })
        assert.deepEqual(response.data, [])
    })

    test("seul l'admin peut déclencher les rappels et voir tous les emprunts", async () => {
        assert.equal((await request('POST', '/api/emprunts/rappels', { cookie: userB })).status, 403)
        assert.equal((await request('GET', '/api/emprunts', { cookie: userB })).status, 403)

        const rappels = await request('POST', '/api/emprunts/rappels', { cookie: admin })
        assert.equal(rappels.status, 200)
        assert.ok(rappels.data.emprunts.some(e => e.email === emailB), 'rappel envoyé à l\'emprunteur en retard')
    })
})

describe('Protection contre le bruteforce', () => {
    test('la connexion est bloquée après 10 tentatives', async () => {
        let status
        for (let i = 0; i < 11 && status !== 429; i++) {
            status = (await request('POST', '/api/users/login', { body: { email: emailA, password: 'mauvais' } })).status
        }
        assert.equal(status, 429)
    })
})
