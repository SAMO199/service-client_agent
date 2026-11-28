/**
 * Rendu Markdown minimal et sûr (sans innerHTML) pour les réponses de Gemini :
 * paragraphes, listes à puces (* ou -), **gras** et `code`.
 */
function Inline({ text }) {
  const morceaux = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g)
  return morceaux.map((m, i) => {
    if (m.startsWith('**') && m.endsWith('**') && m.length > 4) return <strong key={i}>{m.slice(2, -2)}</strong>
    if (m.startsWith('`') && m.endsWith('`') && m.length > 2) return <code key={i}>{m.slice(1, -1)}</code>
    return m
  })
}

export function Markdown({ text }) {
  const blocs = []
  let liste = null
  for (const ligne of text.split('\n')) {
    const puce = ligne.match(/^\s*[*-]\s+(.*)$/)
    if (puce) {
      if (!liste) blocs.push((liste = { type: 'ul', items: [] }))
      liste.items.push(puce[1])
    } else {
      liste = null
      if (ligne.trim()) blocs.push({ type: 'p', text: ligne })
    }
  }
  return (
    <div className="markdown">
      {blocs.map((b, i) =>
        b.type === 'ul' ? (
          <ul key={i}>
            {b.items.map((item, j) => (
              <li key={j}><Inline text={item} /></li>
            ))}
          </ul>
        ) : (
          <p key={i}><Inline text={b.text} /></p>
        ),
      )}
    </div>
  )
}
