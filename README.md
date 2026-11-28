# Agent Service Client — AI Ops séance 1 (projet page 13)

Frontend React (Vite) pour le `GestionCommandesSkill` du cours : le backend fourni
(page 13–15 : `rechercherClient`, `listerCommandesClient`, `annulerCommande`,
`stopWhen: stepCountIs(6)`, erreurs `{status, raison, actionCorrective}`) est exposé
en HTTP par un serveur Express.

## Lancer

```bash
npm install
cp .env.example .env      # renseigner GOOGLE_GENERATIVE_AI_API_KEY
npm run dev               # API :3001 + interface http://localhost:5173
```

Le terminal du serveur affiche chaque étape (`[Étape N]`, appels et résultats d'outils)
via le hook `onStepEnd`.

## Structure

```
Mini_chat/
├── backend/                 ← fourni par le cours (page 13–15), exposé en HTTP
│   ├── commandeSkill.js     Skill : règles, base simulée, 3 outils
│   └── server.js            Moteur de l'agent (generateText, boucle ReAct) + routes /api
├── frontend/                ← réalisé pour le projet
│   ├── index.html
│   └── src/
│       ├── App.jsx          Chat, scénarios de test, trace des étapes ReAct
│       └── components/
│           ├── ToolCard.jsx Un appel d'outil : vert = succès, ambre = erreur + action corrective
│           ├── DbPanel.jsx  État live de la base (clients, commandes, statuts)
│           └── Markdown.jsx Mise en forme des réponses de Gemini
├── vite.config.js           Vite (root: frontend, proxy /api → :3001)
├── package.json
└── .env                     Clé API Gemini (non versionnée)
```

| Route | Rôle |
|---|---|
| `POST /api/chat` | Exécute l'agent et renvoie la réponse + chaque étape (outils, arguments, résultats) |
| `GET /api/commandes` | État actuel de la base simulée |
| `POST /api/commandes/reset` | Réinitialise les commandes |
| `GET /api/health` | Indique si la clé Gemini est configurée |

## Scénario du cours

« Bonjour, je suis Sophie Martin. Je veux annuler toutes mes commandes en cours parce que je déménage. »
→ `rechercherClient` (CLI-101) → `listerCommandesClient` → `annulerCommande(CMD-5002)` échoue (EXPEDIEE)
→ `annulerCommande(CMD-5001)` réussit. Le panneau de droite montre CMD-5001 passer à `ANNULEE`.
