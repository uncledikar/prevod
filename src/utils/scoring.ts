import type { KnowledgeBand } from '../types/models'

export function normalizeAnswer(text: string): string {
  return text
    .trim()
    .replace(/\s+/g, ' ')
    .toLocaleLowerCase()
    .replace(/[.,!?;:«»"'“”„()[\]{}]/g, '')
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0
  if (!a.length) return b.length
  if (!b.length) return a.length
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 0; i < a.length; i += 1) {
    let last = i
    prev[0] = i + 1
    for (let j = 0; j < b.length; j += 1) {
      const next = a[i] === b[j] ? last : Math.min(last, prev[j], prev[j + 1]) + 1
      last = prev[j + 1]
      prev[j + 1] = next
    }
  }
  return prev[b.length]
}

/** 0..1 similarity between the expected foreign word and the user's answer. */
export function scoreTranslation(expected: string, actual: string): number {
  const a = normalizeAnswer(expected)
  const b = normalizeAnswer(actual)
  if (!a && !b) return 1
  if (!a || !b) return 0
  if (a === b) return 1
  const dist = levenshtein(a, b)
  const maxLen = Math.max(a.length, b.length)
  return Math.max(0, 1 - dist / maxLen)
}

export function knowledgeBand(score: number, learned: boolean): KnowledgeBand {
  if (learned || score >= 85) return 'learned'
  if (score >= 55) return 'good'
  if (score >= 25) return 'partial'
  return 'unknown'
}

export function applyKnowledgeScore(
  current: number,
  similarity: number,
  timesSeen: number,
): { knowledgeScore: number; learned: boolean; correct: boolean } {
  let next = current
  if (similarity >= 0.95) next += 14
  else if (similarity >= 0.8) next += 8
  else if (similarity >= 0.6) next += 2
  else if (similarity >= 0.4) next -= 8
  else next -= 16

  next = Math.max(0, Math.min(100, next))
  const seen = timesSeen + 1
  const correct = similarity >= 0.8
  const learned = next >= 85 && seen >= 4 && correct
  return { knowledgeScore: next, learned, correct }
}
