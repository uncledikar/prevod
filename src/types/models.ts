export const LANGS = ['ru', 'sr', 'en', 'fr', 'es', 'zh', 'th'] as const
export type Lang = (typeof LANGS)[number]

export type Theme = 'light' | 'dark'

export type SettingsRecord = {
  theme: Theme
  language: string | null
}

export type Dictionary = {
  id: string
  nativeLang: Lang
  sourceLang: Lang
  createdAt: number
}

export type DictionaryEntry = {
  id: string
  dictionaryId: string
  sourceText: string
  sourceNormalized: string
  inStudy: boolean
  knowledgeScore: number
  timesSeen: number
  timesCorrect: number
  lastScore: number | null
  lastReviewedAt: number | null
  learned: boolean
  createdAt: number
  updatedAt: number
}

export type DictionaryTranslation = {
  id: string
  entryId: string
  translationText: string
  explanation: string | null
  examples: string[]
  createdAt: number
}

export type Training = {
  id: string
  dictionaryId: string
  name: string
  createdAt: number
  updatedAt: number
}

export type TrainingEntry = {
  trainingId: string
  entryId: string
}

export type StudyItem = {
  entry: DictionaryEntry
  dictionary: Dictionary
  translations: DictionaryTranslation[]
}

export type TranslationVariant = {
  translation: string
  explanation?: string
  examples?: string[]
}

export type TranslationRequest = {
  text: string
  sourceLang: Lang
  targetLang: Lang
  context?: string
}

export type TranslationResult = {
  variants: TranslationVariant[]
  provider: string
}

export type KnowledgeBand = 'unknown' | 'partial' | 'good' | 'learned'
