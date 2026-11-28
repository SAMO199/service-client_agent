import { useState } from 'react'

const LIBELLES = {
  rechercherClient: '🔎 rechercherClient',
  listerCommandesClient: '📦 listerCommandesClient',
  annulerCommande: '🗑 annulerCommande',
}

/**
 * Un appel d'outil : nom, arguments envoyés par le LLM, résultat renvoyé par le backend.
 * Les erreurs métier (status: 'error') restent visibles avec leur actionCorrective,
 * car c'est ce retour qui permet à l'agent de se corriger à l'étape suivante.
 */
export function ToolCard({ call }) {
  const [ouvert, setOuvert] = useState(false)
  const { toolName, input, output, errorText } = call

  const erreurMetier = output?.status === 'error'
  const erreurTechnique = Boolean(errorText)
  const etat = erreurTechnique || erreurMetier ? 'error' : 'success'
  const badge = erreurTechnique ? 'erreur schéma' : (output?.status ?? 'ok')

  return (
    <div className={`tool-card ${etat}`}>
      <button type="button" className="tool-head" onClick={() => setOuvert(!ouvert)} aria-expanded={ouvert}>
        <span className="tool-name">{LIBELLES[toolName] ?? toolName}</span>
        <span className="tool-meta">
          <span className="tool-badge">{badge}</span>
          <span className="chevron">{ouvert ? '▲' : '▼'}</span>
        </span>
      </button>

      {erreurMetier && (
        <div className="tool-error">
          <p><strong>Raison :</strong> {output.raison}</p>
          <p><strong>Action corrective :</strong> {output.actionCorrective}</p>
        </div>
      )}
      {erreurTechnique && <div className="tool-error"><p>{errorText}</p></div>}

      {ouvert && (
        <div className="tool-body">
          <div>
            <div className="tool-label">Arguments (LLM → outil)</div>
            <pre>{JSON.stringify(input, null, 2)}</pre>
          </div>
          {output !== undefined && (
            <div>
              <div className="tool-label">Résultat (outil → LLM)</div>
              <pre>{JSON.stringify(output, null, 2)}</pre>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
