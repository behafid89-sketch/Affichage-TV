# Affichage TV, Maison Hammamet

- `/tv` : l'affichage commercial, sans aucun bouton
- `/admin` : produits, photos, prix et promotions, protégé par mot de passe
- `/aide` : guide d'installation sur Samsung, LG et boîtier de secours

## Mise en ligne

1. Supabase : bouton **Connect**, puis copier l'adresse **Session pooler**.
2. Render : service web Node, `npm ci --omit=dev` puis `npm start` (voir `render.yaml`).
3. Dans **Environment**, remplir `DATABASE_URL`, `DB_PASSWORD` (mot de passe de la base) et `ADMIN_PASSWORD` (10 caractères minimum).

Les tables sont créées au premier démarrage, dans un schéma séparé `affichage_tv`.
Mot de passe oublié : changer `ADMIN_PASSWORD` dans Render le réinitialise.

`DB_CA` (facultatif) : certificat de Supabase, pour vérifier aussi l'identité du serveur de base. Sans lui, la liaison est chiffrée mais cette identité n'est pas vérifiée.

## Compatibilité

L'écran est écrit en JavaScript ES5, sans CSS grid ni flexbox. Il a été exécuté sur les moteurs Chrome 53 (LG webOS 4, 2018), 66 et actuel.
Tests : `npm test`.
