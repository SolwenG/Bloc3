const db = require('./database')

// Heure de l'envoi quotidien des rappels (0-23)
const HEURE_RAPPEL = Number(process.env.RAPPEL_HEURE ?? 9) // 9H par defaut

// Envoi simulé : en local on journalise le rappel. Remplaçable par un envoi d'email (nodemailer)
function envoyerRappel(emprunt) {
    console.info(
        `[Rappel] ${emprunt.email} : « ${emprunt.titre} » devait être rendu le ${emprunt.date_retour_prevue}` +
        ` (${emprunt.jours_retard} jour(s) de retard)`
    )
}

// Le retard se déduit uniquement des colonnes de la table emprunts : non rendu et date prévue dépassée
async function verifierRetards() {
    const [retards] = await db.promise().query(`
        SELECT e.id_emprunt, e.date_retour_prevue, DATEDIFF(CURRENT_DATE, e.date_retour_prevue) AS jours_retard,
            l.titre, u.email
        FROM emprunts e JOIN livres l ON l.id = e.id_livre JOIN utilisateurs u ON u.id = e.id_utilisateur
        WHERE e.date_retour_effective IS NULL AND e.date_retour_prevue < CURRENT_DATE
        ORDER BY e.date_retour_prevue`)
    retards.forEach(envoyerRappel)
    return retards
}

// Délai jusqu'au prochain passage à HEURE_RAPPEL:00
function delaiProchainEnvoi() {
    const maintenant = new Date()
    const prochain = new Date(maintenant)
    prochain.setHours(HEURE_RAPPEL, 0, 0, 0)
    if (prochain <= maintenant) prochain.setDate(prochain.getDate() + 1)
    return prochain - maintenant
}

// Une exécution par jour à heure fixe : rien n'est stocké en base, et un redémarrage du serveur
// ne renvoie pas les rappels. Si le serveur est éteint à l'heure prévue, l'envoi du jour est sauté.
function demarrerRappels() {
    setTimeout(async () => {
        try {
            await verifierRetards()
        } catch (err) {
            console.error('Vérification des retards impossible :', err.message)
        }
        demarrerRappels()
    }, delaiProchainEnvoi())
}

module.exports = { demarrerRappels, verifierRetards }
