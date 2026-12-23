import type { DictionaryEntry, KnowledgeBand, StudyItem } from '../types/models'
import { knowledgeBand } from './scoring'

export const SHORT_TRAIN = 10
export const OPTIMAL_TRAIN = 30
export const FULL_TRAIN_CAP = 100

export type TrainOptionKind = 'single' | 'short' | 'optimal' | 'full'

export type TrainOption = {
  kind: TrainOptionKind
  length: number
}

export function fullTrainLength(count: number): number {
  return Math.min(Math.max(0, count), FULL_TRAIN_CAP)
}

export function trainSessionOptions(count: number): TrainOption[] {
  if (count <= 0) return []
  if (count <= SHORT_TRAIN) return [{ kind: 'single', length: count }]
  if (count <= OPTIMAL_TRAIN) {
    return [
      { kind: 'short', length: SHORT_TRAIN },
      { kind: 'full', length: fullTrainLength(count) },
    ]
  }
  return [
    { kind: 'short', length: SHORT_TRAIN },
    { kind: 'optimal', length: OPTIMAL_TRAIN },
    { kind: 'full', length: fullTrainLength(count) },
  ]
}

const BAND_WEIGHT: Record<Exclude<KnowledgeBand, 'learned'>, number> = {
  unknown: 0.5,
  partial: 0.3,
  good: 0.15,
}

function shuffle<T>(items: T[]): T[] {
  const next = [...items]
  for (let i = next.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[next[i], next[j]] = [next[j], next[i]]
  }
  return next
}

function takeRandom<T>(pool: T[], count: number): T[] {
  return shuffle(pool).slice(0, Math.max(0, count))
}

/**
 * Pick a mixed session: mostly unknown words, then partial, then well-known,
 * plus 1–2 learned words so they are not forgotten. Order is shuffled.
 */
export function pickTrainingItems(items: StudyItem[], length: number): StudyItem[] {
  const studyable = items.filter((item) => item.entry.inStudy && item.translations.length > 0)
  if (studyable.length === 0) return []
  const sessionLength = Math.min(Math.max(0, length), studyable.length)

  const groups: Record<KnowledgeBand, StudyItem[]> = {
    unknown: [],
    partial: [],
    good: [],
    learned: [],
  }
  for (const item of studyable) {
    groups[knowledgeBand(item.entry.knowledgeScore, item.entry.learned)].push(item)
  }

  const learnedQuota = groups.learned.length === 0 ? 0 : sessionLength >= 30 ? 2 : 1
  const learnedPick = takeRandom(groups.learned, Math.min(learnedQuota, groups.learned.length, sessionLength))

  const remainingSlots = Math.max(0, sessionLength - learnedPick.length)
  const unknownWanted = Math.round(remainingSlots * BAND_WEIGHT.unknown)
  const partialWanted = Math.round(remainingSlots * BAND_WEIGHT.partial)
  const goodWanted = Math.max(0, remainingSlots - unknownWanted - partialWanted)

  const picked: StudyItem[] = [...learnedPick]
  const used = new Set(picked.map((item) => item.entry.id))

  const fill = (band: KnowledgeBand, wanted: number) => {
    const available = groups[band].filter((item) => !used.has(item.entry.id))
    const chosen = takeRandom(available, wanted)
    for (const item of chosen) {
      picked.push(item)
      used.add(item.entry.id)
    }
  }

  fill('unknown', unknownWanted)
  fill('partial', partialWanted)
  fill('good', goodWanted)

  const leftovers = shuffle(studyable.filter((item) => !used.has(item.entry.id)))
  for (const item of leftovers) {
    if (picked.length >= sessionLength) break
    picked.push(item)
    used.add(item.entry.id)
  }

  return shuffle(picked).slice(0, sessionLength)
}

export function promptTranslation(item: StudyItem): string {
  const list = item.translations
  if (list.length === 1) return list[0].translationText
  return list[Math.floor(Math.random() * list.length)].translationText
}

export function studyableCount(entries: DictionaryEntry[]): number {
  return entries.filter((entry) => entry.inStudy).length
}
