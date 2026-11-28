import 'dotenv/config'
import cors from 'cors'
import express from 'express'
import { google } from '@ai-sdk/google'
import { generateText, stepCountIs } from 'ai'
import { commandeSkill, DB_CLIENTS, DB_COMMANDES, resetDb } from './commandeSkill.js'

// =====================================================================
// 2. MOTEUR D'ORCHESTRATION DE L'AGENT — exposé en HTTP pour le frontend
//    (reprend executerAgentAvecSkill de la page 15)
// =====================================================================
const MODEL_ID = process.env.GOOGLE_MODEL || 'gemini-3.5-flash-lite'
const MAX_HISTORY = 40

const app = express()
app.use(cors())
app.use(express.json({ limit: '1mb' }))

// Historique par session (gestion d'état côté backend — chapitre 1.3)
const sessions = new Map()

/** Coupe l'historique sans séparer un tool-call de son tool-result : on repart d'un message user. */
function trimHistory(history) {
  if (history.length <= MAX_HISTORY) return history
  const start = history.findIndex((m, i) => i >= history.length - MAX_HISTORY && m.role === 'user')
  return start === -1 ? history : history.slice(start)
}

/** Transforme les steps du SDK en un format simple pour le frontend. */
function serialiserSteps(steps) {
  return steps.map((step) => {
    const outils = new Map()
    for (const part of step.content) {
      if (part.type === 'tool-call') {
        outils.set(part.toolCallId, { id: part.toolCallId, toolName: part.toolName, input: part.input })
      } else if (part.type === 'tool-result') {
        const o = outils.get(part.toolCallId) ?? { id: part.toolCallId, toolName: part.toolName, input: part.input }
        o.output = part.output
        outils.set(part.toolCallId, o)
      } else if (part.type === 'tool-error') {
        // Erreur technique (ex : arguments refusés par le schéma Zod)
        const o = outils.get(part.toolCallId) ?? { id: part.toolCallId, toolName: part.toolName, input: part.input }
        o.errorText = part.error instanceof Error ? part.error.message : String(part.error)
        outils.set(part.toolCallId, o)
      }
    }
    return {
      stepNumber: step.stepNumber + 1,
      text: step.text,
      toolCalls: [...outils.values()],
      tokens: step.usage?.totalTokens ?? null,
      finishReason: step.finishReason,
    }
  })
}

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    aiConfigured: Boolean(process.env.GOOGLE_GENERATIVE_AI_API_KEY),
    model: MODEL_ID,
    skill: commandeSkill.name,
  })
})

// État actuel de la "base" : le panneau latéral du frontend l'affiche
app.get('/api/commandes', (_req, res) => {
  res.json({ clients: DB_CLIENTS, commandes: DB_COMMANDES })
})

// Réinitialise les commandes pour rejouer le scénario de test
app.post('/api/commandes/reset', (_req, res) => {
  resetDb()
  sessions.clear()
  res.json({ ok: true })
})

app.post('/api/chat', async (req, res) => {
  const { message, sessionId = 'default' } = req.body ?? {}
  if (typeof message !== 'string' || !message.trim()) {
    return res.status(400).json({
      status: 'error',
      raison: 'Le message est vide.',
      actionCorrective: 'Saisissez une demande avant d’envoyer.',
    })
  }

  if (!process.env.GOOGLE_GENERATIVE_AI_API_KEY) {
    return res.status(503).json({
      status: 'error',
      raison: 'Aucune clé API Gemini configurée.',
      actionCorrective:
        'Copiez .env.example en .env, renseignez GOOGLE_GENERATIVE_AI_API_KEY puis redémarrez le serveur.',
    })
  }

  const skill = commandeSkill
  const history = sessions.get(sessionId) ?? []
  history.push({ role: 'user', content: message.trim() })
  console.log(`\nRequête utilisateur : "${message.trim()}"\n`)

  try {
    const { text, steps, totalUsage } = await generateText({
      model: google(MODEL_ID),
      instructions: `Tu es un assistant service client autonome et rigoureux.\n${skill.instructions}`,
      messages: history,
      tools: skill.tools,
      temperature: 0,
      // Autorise jusqu'à 6 tours de raisonnement / appels d'outils / corrections d'erreurs
      stopWhen: stepCountIs(6),
      // Hook d'observabilité : trace la boucle ReAct dans le terminal du serveur
      onStepEnd: ({ stepNumber, toolCalls, toolResults }) => {
        console.log(`[Étape ${stepNumber + 1}]`)
        for (const call of toolCalls) {
          console.log(`  -> Appel outil : ${call.toolName} (${JSON.stringify(call.input)})`)
        }
        for (const r of toolResults) {
          console.log(`  <- Résultat    : ${JSON.stringify(r.output)}`)
        }
      },
    })

    // Persistance : on ajoute les messages assistant + tool générés par le SDK.
    // En AI SDK v7, `response.messages` ne contient que la DERNIÈRE étape :
    // on récupère donc les messages de chaque étape pour garder les tool-calls/tool-results.
    history.push(...steps.flatMap((step) => step.response.messages))
    sessions.set(sessionId, trimHistory(history))

    console.log('\n--- Bilan d’exécution ---')
    console.log(`Étapes totales : ${steps.length} | Tokens consommés : ${totalUsage?.totalTokens}`)
    console.log(`Réponse finale :\n${text}`)

    res.json({
      text,
      steps: serialiserSteps(steps),
      totalTokens: totalUsage?.totalTokens ?? null,
      model: MODEL_ID,
    })
  } catch (error) {
    history.pop() // on retire le message utilisateur qui n'a pas abouti
    console.error(error)
    res.status(502).json({
      status: 'error',
      raison: `L’appel à Gemini a échoué : ${error?.message ?? 'erreur inconnue'}`,
      actionCorrective: 'Vérifiez la clé API, le modèle configuré (GOOGLE_MODEL) et la connexion réseau.',
    })
  }
})

app.delete('/api/chat/:sessionId', (req, res) => {
  sessions.delete(req.params.sessionId)
  res.status(204).end()
})

const port = Number(process.env.PORT || 3001)
app.listen(port, () => {
  console.log(`API listening on http://localhost:${port} (modèle : ${MODEL_ID})`)
})
