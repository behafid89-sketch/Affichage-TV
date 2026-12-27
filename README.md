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

## Bibliothèque de photos

Onglet **Photos** de `/admin` : importer, générer, choisir la photo principale, supprimer. Toutes les photos sont mises en 1280 x 720 JPEG et gardées dans la base.
Par défaut, la génération utilise Z-Image Turbo ou FLUX.1 [schnell] sur AI Horde, réseau public de volontaires, avec la clé anonyme officielle. Délai variable, sans garantie. Le serveur crée une proposition pour chaque produit sans photo ; rien ne va sur la télévision sans validation.
En option : FLUX.2 [klein] sur Cloudflare Workers AI. Sa clé se saisit dans l'application, est vérifiée puis chiffrée ; elle est liée à `DB_PASSWORD` (à reconnecter si ce mot de passe change).
Le catalogue de départ et les descriptions d'images sont dans `catalogue.js`.

## Compatibilité

L'écran est écrit en JavaScript ES5, sans CSS grid ni flexbox. Il a été exécuté sur les moteurs Chrome 53 (LG webOS 4, 2018), 66 et actuel.
Tests : `npm test`.
