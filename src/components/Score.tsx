import { knowledgeTone } from '../utils/training'

export function Score({ value }: { value: number | null }) {
  if (value === null) return <span className="knowledge-score is-empty">—</span>
  const score = Math.round(value)
  return <span className={`knowledge-score is-${knowledgeTone(score)}`}>{score}</span>
}
