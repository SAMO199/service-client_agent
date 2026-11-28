import { useEffect, useState } from 'react'

/**
 * Panneau latéral : état actuel de la "base de données" du backend.
 * Se recharge quand `refreshKey` change (après chaque réponse de l'agent),
 * pour VOIR l'effet des outils (ex. CMD-5001 qui passe à ANNULEE).
 */
export function DbPanel({ refreshKey, onReset }) {
  const [data, setData] = useState({ clients: [], commandes: [] })
  const [erreur, setErreur] = useState(null)

  useEffect(() => {
    let annule = false
    fetch('/api/commandes', { cache: 'no-store' })
      .then((res) => res.json())
      .then((json) => {
        if (!annule) {
          setData(json)
          setErreur(null)
        }
      })
      .catch(() => !annule && setErreur('API injoignable'))
    return () => {
      annule = true
    }
  }, [refreshKey])

  async function reinitialiser() {
    await fetch('/api/commandes/reset', { method: 'POST' })
    onReset()
  }

  return (
    <aside className="db-panel">
      <div className="db-head">
        <h2>Base de données <span>(simulée)</span></h2>
        <button type="button" className="ghost-button" onClick={reinitialiser}>
          Réinitialiser
        </button>
      </div>

      {erreur && <p className="db-error">{erreur}</p>}

      <section>
        <h3>Clients</h3>
        <ul className="client-list">
          {data.clients.map((c) => (
            <li key={c.id}>
              <span className="mono">{c.id}</span> {c.nom}
              <div className="muted">{c.email}</div>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h3>Commandes</h3>
        <table>
          <thead>
            <tr>
              <th>ID</th>
              <th>Client</th>
              <th className="num">Montant</th>
              <th>Statut</th>
            </tr>
          </thead>
          <tbody>
            {data.commandes.map((cmd) => (
              <tr key={cmd.id}>
                <td className="mono">{cmd.id}</td>
                <td className="mono">{cmd.clientId}</td>
                <td className="num">{cmd.montant.toFixed(2)} €</td>
                <td>
                  <span className={`statut ${cmd.statut}`}>{cmd.statut}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="rules">
        <h3>Règles du skill</h3>
        <ul>
          <li>Toujours <code>rechercherClient</code> avant toute action</li>
          <li>Une commande <code>EXPEDIEE</code> ne peut pas être annulée</li>
          <li>Sur <code>status: 'error'</code>, suivre <code>actionCorrective</code></li>
        </ul>
      </section>
    </aside>
  )
}
