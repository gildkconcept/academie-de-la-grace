// components/assistant/Formatted.tsx — mise en forme simple des réponses de l'assistant
// (paragraphes, listes et **gras**), sans jamais interpréter de HTML.
export function Formatted({ text }: { text: string }) {
  return (
    <div className="space-y-2">
      {text.split(/\n{2,}/).map((block, i) => {
        const lines = block.split('\n')
        const isList = lines.every((l) => /^\s*([-*•]|\d+[.)])\s+/.test(l))
        const fmt = (s: string) => s.split(/(\*\*[^*]+\*\*)/g).map((p, k) => (p.startsWith('**') && p.endsWith('**') ? <strong key={k}>{p.slice(2, -2)}</strong> : <span key={k}>{p}</span>))
        if (isList) return <ul key={i} className="list-disc pl-5 space-y-1">{lines.map((l, j) => <li key={j}>{fmt(l.replace(/^\s*([-*•]|\d+[.)])\s+/, ''))}</li>)}</ul>
        return <p key={i} className="whitespace-pre-wrap">{fmt(block.replace(/^#+\s*/, ''))}</p>
      })}
    </div>
  )
}
