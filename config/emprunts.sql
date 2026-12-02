-- À exécuter après library.sql (Docker le fait automatiquement au premier démarrage)

SET NAMES utf8mb4;
USE library;

-- Un email ne peut correspondre qu'à un seul compte
ALTER TABLE `utilisateurs`
  ADD UNIQUE KEY `uq_utilisateurs_email` (`email`);

CREATE TABLE `emprunts` (
  `id_emprunt` int NOT NULL AUTO_INCREMENT,
  `id_utilisateur` int NOT NULL,
  `id_livre` int NOT NULL,
  `date_emprunt` date NOT NULL DEFAULT (CURRENT_DATE),
  `date_retour_prevue` date NOT NULL,
  `date_retour_effective` date DEFAULT NULL,
  PRIMARY KEY (`id_emprunt`),
  KEY `idx_emprunts_utilisateur` (`id_utilisateur`),
  KEY `idx_emprunts_livre` (`id_livre`),
  CONSTRAINT `fk_emprunts_utilisateur` FOREIGN KEY (`id_utilisateur`) REFERENCES `utilisateurs` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_emprunts_livre` FOREIGN KEY (`id_livre`) REFERENCES `livres` (`id`) ON DELETE RESTRICT,
  -- Durée d'emprunt limitée à 30 jours
  CONSTRAINT `chk_emprunts_duree` CHECK (`date_retour_prevue` >= `date_emprunt`
    AND `date_retour_prevue` <= `date_emprunt` + INTERVAL 30 DAY),
  CONSTRAINT `chk_emprunts_retour` CHECK (`date_retour_effective` IS NULL OR `date_retour_effective` >= `date_emprunt`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- Données de démonstration : le livre 1 est marqué « emprunté » dans library.sql sans emprunt associé.
-- On le rattache à Marc avec un emprunt en retard, pour montrer le rappel.
INSERT INTO `emprunts` (`id_utilisateur`, `id_livre`, `date_emprunt`, `date_retour_prevue`) VALUES
(2, 1, CURRENT_DATE - INTERVAL 40 DAY, CURRENT_DATE - INTERVAL 10 DAY);
