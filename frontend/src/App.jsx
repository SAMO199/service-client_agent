import { useEffect, useRef, useState } from 'react'
import { ToolCard } from './components/ToolCard.jsx'
import { DbPanel } from './components/DbPanel.jsx'
import { Markdown } from './components/Markdown.jsx'
import './App.css'

const SCENARIOS = [
  'Bonjour, je suis Sophie Martin. Je veux annuler toutes mes commandes en cours parce que je déménage.',
  'Quelles sont les commandes de lucas.b@exemple.fr ?',
  'Je suis Jean Inconnu, annule ma commande CMD-9999.',
]

function lireSessionId() {
  try {
    const id = localStorage.getItem('sessionId') || crypto.randomUUID()
    localStorage.setItem('sessionId', id)
    return id
  } catch {
    return crypto.randomUUID()
  }
}

/** Réponse de l'agent : chaque étape de la boucle ReAct, ses appels d'outils, puis le texte final. */
function AgentMessage({ message }) {
  const etapesOutils = message.steps.filter((s) => s.toolCalls.length > 0)
  return (
    <article className="message assistant">
      {etapesOutils.length > 0 && (
        <div className="trace">
          {message.steps.map((step) =>
            step.toolCalls.length === 0 ? null : (
              <div className="step" key={step.stepNumber}>
                <div className="step-label">Étape {step.stepNumber}</div>
                {step.text && <p className="step-thought">{step.text}</p>}
                {step.toolCalls.map((call) => (
                  <ToolCard key={call.id} call={call} />
                ))}
              </div>
            ),
          )}
        </div>
      )}
      {message.text && <Markdown text={message.text} />}
      <div className="message-meta">
        {message.steps.length} étape(s)
        {message.totalTokens != null && <> · {message.totalTokens} tokens</>}
      </div>
    </article>
  )
}

function App() {
  const [messages, setMessages] = useState([])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [health, setHealth] = useState(null)
  const [refreshKey, setRefreshKey] = useState(0)
  const [sessionId] = useState(lireSessionId)
  const bottomRef = useRef(null)

  useEffect(() => {
    fetch('/api/health')
      .then((r) => r.json())
      .then(setHealth)
      .catch(() => setHealth({ status: 'down' }))
  }, [])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, loading])

  async function envoyer(texte) {
    const text = texte.trim()
    if (!text || loading) return

    setMessages((m) => [...m, { role: 'user', text }])
    setInput('')
    setLoading(true)
    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: text, sessionId }),
      })
      const data = await response.json()
      if (!response.ok) {
        setMessages((m) => [...m, { role: 'error', raison: data.raison, actionCorrective: data.actionCorrective }])
      } else {
        setMessages((m) => [
          ...m,
          { role: 'assistant', text: data.text, steps: data.steps, totalTokens: data.totalTokens },
        ])
      }
    } catch {
      setMessages((m) => [
        ...m,
        {
          role: 'error',
          raison: 'Impossible de joindre le serveur.',
          actionCorrective: 'Lancez le backend avec `npm run dev`.',
        },
      ])
    } finally {
      setLoading(false)
      setRefreshKey((k) => k + 1) // recharge le panneau base de données
    }
  }

  async function nouvelleConversation() {
    await fetch(`/api/chat/${sessionId}`, { method: 'DELETE' }).catch(() => {})
    setMessages([])
  }

  const statut =
    health == null
      ? { cls: 'pending', label: 'Connexion…' }
      : health.status === 'down'
        ? { cls: 'down', label: 'Backend injoignable' }
        : health.aiConfigured
          ? { cls: 'online', label: `Gemini connecté · ${health.model}` }
          : { cls: 'demo', label: 'Clé API Gemini manquante (.env)' }

  return (
    <div className="layout">
      <main className="chat-shell">
        <header className="topbar">
          <div>
            <div className="eyebrow">AI OPS · SÉANCE 1 · GestionCommandesSkill</div>
            <h1>Agent Service Client</h1>
          </div>
          <button className="ghost-button" type="button" onClick={nouvelleConversation}>
            Nouvelle conversation
          </button>
        </header>

        <section className="statusbar">
          <span className={`status-dot ${statut.cls}`} />
          {statut.label}
          <span className="statusbar-right">boucle ReAct · max 6 étapes</span>
        </section>

        <section className="messages" aria-live="polite">
          {messages.length === 0 && (
            <div className="empty">
              <p>Essayez un scénario :</p>
              {SCENARIOS.map((s) => (
                <button key={s} type="button" className="scenario" onClick={() => envoyer(s)} disabled={loading}>
                  {s}
                </button>
              ))}
            </div>
          )}

          {messages.map((message, index) => {
            if (message.role === 'user') {
              return (
                <article className="message user" key={index}>
                  {message.text}
                </article>
              )
            }
            if (message.role === 'error') {
              return (
                <article className="message error" key={index}>
                  <strong>Erreur :</strong> {message.raison}
                  {message.actionCorrective && <div className="muted">{message.actionCorrective}</div>}
                </article>
              )
            }
            return <AgentMessage message={message} key={index} />
          })}

          {loading && (
            <article className="message assistant">
              <div className="typing">
                L’agent raisonne et appelle ses outils<span className="dots" />
              </div>
            </article>
          )}
          <div ref={bottomRef} />
        </section>

        <form
          className="composer"
          onSubmit={(e) => {
            e.preventDefault()
            envoyer(input)
          }}
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ex : je suis Sophie Martin, annule mes commandes…"
            aria-label="Votre message"
          />
          <button type="submit" disabled={loading || !input.trim()}>
            Envoyer
          </button>
        </form>
      </main>

      <DbPanel
        refreshKey={refreshKey}
        onReset={() => {
          setMessages([])
          setRefreshKey((k) => k + 1)
        }}
      />
    </div>
  )
}

export default App
