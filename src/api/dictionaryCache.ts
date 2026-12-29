import type { Dictionary, DictionaryEntry, DictionaryTranslation, Training, TrainingEntry } from '../types/models'

const KEY = 'prevod.dictionaryCache'

export type DictionaryCache = {
  dictionaries: Dictionary[]
  entries: DictionaryEntry[]
  translations: DictionaryTranslation[]
  trainings: Training[]
  trainingEntries: TrainingEntry[]
}

let memory: DictionaryCache | null = null

function empty(): DictionaryCache {
  return { dictionaries: [], entries: [], translations: [], trainings: [], trainingEntries: [] }
}

export function readDictionaryCache(): DictionaryCache {
  if (memory) return memory
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) {
      memory = empty()
      return memory
    }
    const parsed = JSON.parse(raw) as DictionaryCache
    memory = {
      dictionaries: Array.isArray(parsed.dictionaries) ? parsed.dictionaries : [],
      entries: Array.isArray(parsed.entries) ? parsed.entries : [],
      translations: Array.isArray(parsed.translations) ? parsed.translations : [],
      trainings: Array.isArray(parsed.trainings) ? parsed.trainings : [],
      trainingEntries: Array.isArray(parsed.trainingEntries) ? parsed.trainingEntries : [],
    }
    return memory
  } catch {
    memory = empty()
    return memory
  }
}

export function writeDictionaryCache(next: DictionaryCache): void {
  memory = next
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    /* ignore quota */
  }
}

export function hydrateDictionaryCache(): void {
  readDictionaryCache()
}

export function clearDictionaryCache(): void {
  memory = empty()
  localStorage.removeItem(KEY)
}

export function patchDictionaryCache(mutator: (cache: DictionaryCache) => DictionaryCache): DictionaryCache {
  const next = mutator(readDictionaryCache())
  writeDictionaryCache(next)
  return next
}
