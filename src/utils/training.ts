import type { DictionaryEntry, StudyItem } from '../types/models'

export type TrainOptionKind = 'studied' | 'all'

export type TrainOption = {
  kind: TrainOptionKind
  items: StudyItem[]
}

function studyableItems(items: StudyItem[]): StudyItem[] {
  return items.filter((item) => item.entry.inStudy && item.translations.length > 0)
}

function shuffle<T>(items: T[]): T[] {
  const next = [...items]
  for (let i = next.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[next[i], next[j]] = [next[j], next[i]]
  }
  return next
}

export function trainSessionOptions(items: StudyItem[], studiedIds: string[]): TrainOption[] {
  const studyable = studyableItems(items)
  if (studyable.length === 0) return []
  const studied = new Set(studiedIds)
  return [
    { kind: 'studied', items: studyable.filter((item) => studied.has(item.entry.id)) },
    { kind: 'all', items: studyable },
  ]
}

export function pickTrainingItems(items: StudyItem[]): StudyItem[] {
  return shuffle(studyableItems(items))
}

/** Weakest words first; words with the same knowledge score come in random order. */
export function orderStudyItems(items: StudyItem[]): StudyItem[] {
  return shuffle(studyableItems(items)).sort((a, b) => a.entry.knowledgeScore - b.entry.knowledgeScore)
}

export function promptTranslation(item: StudyItem): string {
  const list = item.translations
  if (list.length === 1) return list[0].translationText
  return list[Math.floor(Math.random() * list.length)].translationText
}

export function studyableCount(entries: DictionaryEntry[]): number {
  return entries.filter((entry) => entry.inStudy).length
}
