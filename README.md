# Académie de la Grâce — site

Site Next.js de l'Académie de la Grâce (espace étudiant et espace administration). Version **3.0**, en production depuis le 2 décembre 2026.

- Hébergé sur **Vercel** : chaque push sur `main` redéploie le site automatiquement.
- Le site appelle l'API par `/api/...` ; Next.js transmet ces appels au backend (dépôt `backend-academie`, sur le VPS).
- Le site doit être servi en **https** : le GPS, les notifications push et le mode hors ligne l'exigent.

## Fonctionnalités

**Étudiant** : tableau de bord, présence par code (GPS) ou par carte QR, « Mon dossier », cours, quiz, classements, documents (consultables hors ligne), chat de groupe, notifications push, assistant pédagogique IA, profil (photo, baptême, maison de grâce).

**Administration** : étudiants et dossiers, séances et présences, scan des cartes, cartes étudiantes (suspendre, réactiver, remplacer), alertes de décrochage, cours dispensés, rapports PDF et Excel, attestations et certificats, documents, chat, surveillance technique, réglages, assistant IA.

**Pages publiques** : connexion, inscription, récupération de compte, vérification d'une carte (`/verify/...`) et d'un certificat (`/verify-certificate/...`).

## Installation en local

```bash
npm install
npm run dev        # http://localhost:3000
```

Créer un fichier `.env.local` (jamais committé) :

```
NEXT_PUBLIC_API_URL=http://localhost:3000
BACKEND_URL=http://localhost:3001
NEXT_PUBLIC_SITE_URL=http://localhost:3000
```

Le backend doit tourner en parallèle sur le port 3001 (voir le README du backend).

## Variables d'environnement

| Variable | Rôle |
|---|---|
| `BACKEND_URL` | Adresse du backend vers laquelle `/api` est transmis (ex. `http://85.31.238.112:3001`). Lue uniquement par Next.js, jamais par le navigateur |
| `NEXT_PUBLIC_API_URL` | Adresse que le navigateur appelle (le site lui-même, pour passer par `/api`) |
| `NEXT_PUBLIC_SITE_URL` | Adresse publique du site, utilisée dans les QR codes des cartes et des certificats |

Sur Vercel, ces variables sont déjà configurées : la v3 n'en demande aucune nouvelle.

## Commandes

```bash
npm run dev        # développement
npm run build      # compilation de production (échoue s'il reste une erreur TypeScript)
npm run start      # lancer la version compilée
npx tsc --noEmit   # vérifier le typage sans compiler
```

## Déploiement et retour arrière

- Déploiement : push sur `main` → Vercel compile et met en ligne (1 à 3 minutes).
- Toujours mettre à jour le **backend d'abord** quand une évolution touche les deux : un nouveau site ne fonctionne pas avec un ancien backend.
- Retour arrière : Vercel → Deployments → choisir le déploiement précédent → « Promote ».

## Organisation du code

- `app/` : pages (App Router). `app/dashboard/student/...` côté étudiant, `app/dashboard/superadmin/...` côté administration.
- `components/` : composants (dont `components/v3/` pour les écrans de la v3).
- `hooks/useAuth.ts` : session (cookie httpOnly ; une coupure réseau passagère ne déconnecte pas).
- `lib/axios.ts` : appels à l'API. `lib/pwa.ts` : notifications push et mode hors ligne. `lib/imageResize.ts` : réduction des photos avant l'envoi.
- `services/` : fonctions d'appel à l'API par domaine.
- `public/sw.js` : service worker (push, hors ligne).
