import type { StudyItem } from '../types/models'

export type KnowledgeTone = 'good' | 'mid' | 'bad'

export function knowledgeTone(score: number): KnowledgeTone {
  if (score >= 55) return 'good'
  if (score >= 25) return 'mid'
  return 'bad'
}

export function averageKnowledge(items: StudyItem[]): number {
  if (items.length === 0) return 0
  const total = items.reduce((sum, item) => sum + item.entry.knowledgeScore, 0)
  return Math.round(total / items.length)
}

function words(items: StudyItem[]): StudyItem[] {
  return items.filter((item) => item.translations.length > 0)
}

const SESSION_CAP = 50

function inclusionChance(score: number): number {
  const clamped = Math.max(0, Math.min(100, score))
  return 1 - 0.85 * (clamped / 100)
}

function weight(score: number): number {
  return Math.max(0.08, 1 - Math.max(0, Math.min(100, score)) / 100)
}

function weightedOrder(items: StudyItem[]): StudyItem[] {
  const pool = [...items]
  const ordered: StudyItem[] = []
  while (pool.length) {
    const weights = pool.map((item) => weight(item.entry.knowledgeScore))
    let roll = Math.random() * weights.reduce((sum, value) => sum + value, 0)
    let index = pool.length - 1
    for (let i = 0; i < pool.length; i += 1) {
      roll -= weights[i]
      if (roll <= 0) {
        index = i
        break
      }
    }
    ordered.push(pool.splice(index, 1)[0])
  }
  return ordered
}

/**
 * Well-known words are both less likely to enter a session and tend to appear later.
 * Weak words are always included.
 */
export function pickTrainingItems(items: StudyItem[]): StudyItem[] {
  const studyable = words(items)
  if (studyable.length === 0) return []

  const picked = studyable.filter((item) => Math.random() < inclusionChance(item.entry.knowledgeScore))
  const minimum = Math.min(studyable.length, Math.max(3, Math.ceil(studyable.length * 0.3)))
  if (picked.length < minimum) {
    const used = new Set(picked.map((item) => item.entry.id))
    const rest = weightedOrder(studyable.filter((item) => !used.has(item.entry.id)))
    picked.push(...rest.slice(0, minimum - picked.length))
  }
  return weightedOrder(picked).slice(0, SESSION_CAP)
}

/** Words the user knows poorly: knowledge score below 25. */
export function hardWords(items: StudyItem[]): StudyItem[] {
  return words(items).filter((item) => item.entry.knowledgeScore < 25)
}

/** Weakest words first; equal scores stay in random order. */
export function orderStudyItems(items: StudyItem[]): StudyItem[] {
  return [...words(items)]
    .map((item) => ({ item, tie: Math.random() }))
    .sort((a, b) => a.item.entry.knowledgeScore - b.item.entry.knowledgeScore || a.tie - b.tie)
    .map((row) => row.item)
}

export function promptTranslation(item: StudyItem): string {
  const list = item.translations
  if (list.length === 1) return list[0].translationText
  return list[Math.floor(Math.random() * list.length)].translationText
}
