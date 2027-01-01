import type { Lang, TranslationVariant } from '../types/models'
import { isLang } from './languages'

const KEY = 'prevod.uiSession'

export type TranslateDraftVariant = {
  translation: string
  explanation: string
  example: string
  explanationOpen: boolean
  exampleOpen: boolean
}

export type TranslateUiState = {
  text: string
  context: string
  contextOpen: boolean
  manualOpen: boolean
  drafts: TranslateDraftVariant[]
  variants: TranslationVariant[]
  saveOpen: boolean
}

export const DICTIONARY_SORTS = ['alpha', 'scoreAsc', 'scoreDesc', 'trainedFirst', 'trainedLast'] as const
export type DictionarySort = (typeof DICTIONARY_SORTS)[number]

export type DictionaryUiState = {
  query: string
  openId: string | null
  sort: DictionarySort
}

export type TrainCardState = {
  entryId: string
  prompt: string
  expected: string
}

export type TrainReviewState = {
  entryId: string
  similarity: number
}

export type TrainUiState = {
  nativeLang: Lang
  sourceLang: Lang
  started: boolean
  cards: TrainCardState[]
  index: number
  answer: string
  feedback: { similarity: number; expected: string } | null
  correctCount: number
  done: boolean
  reviews: TrainReviewState[]
  persisted: boolean
  aborted: boolean
  saveError: string | null
  retry: boolean
}

export type StudyUiState = {
  nativeLang: Lang
  sourceLang: Lang
  order: string[]
  index: number
  stopped: boolean
}

export type UiSession = {
  userId: string
  path: string
  translate?: TranslateUiState
  dictionary?: DictionaryUiState
  train?: TrainUiState | null
  study?: StudyUiState | null
  scrollByPath?: Record<string, number>
}

const APP_PATHS = new Set(['/', '/dictionary', '/train', '/study', '/settings'])

function emptyDraft(): TranslateDraftVariant {
  return { translation: '', explanation: '', example: '', explanationOpen: false, exampleOpen: false }
}

export function sanitizeAppPath(path: string): string {
  try {
    const url = new URL(path, 'https://prevod.local')
    if (!APP_PATHS.has(url.pathname)) return '/'
    if (url.pathname === '/train' || url.pathname === '/study') {
      const lang = url.searchParams.get('lang')
      if (!isLang(lang)) return url.pathname
      const set = url.searchParams.get('set')
      if (url.pathname === '/train' && set) {
        return `/train?${new URLSearchParams({ lang, set }).toString()}`
      }
      return `${url.pathname}?lang=${lang}`
    }
    return url.pathname
  } catch {
    return '/'
  }
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function asBoolean(value: unknown): boolean {
  return value === true
}

function asNumber(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

function parseDraft(value: unknown): TranslateDraftVariant {
  if (!value || typeof value !== 'object') return emptyDraft()
  const row = value as Record<string, unknown>
  return {
    translation: asString(row.translation),
    explanation: asString(row.explanation),
    example: asString(row.example),
    explanationOpen: asBoolean(row.explanationOpen),
    exampleOpen: asBoolean(row.exampleOpen),
  }
}

function parseVariant(value: unknown): TranslationVariant | null {
  if (!value || typeof value !== 'object') return null
  const row = value as Record<string, unknown>
  const translation = asString(row.translation).trim()
  if (!translation) return null
  const examples = Array.isArray(row.examples)
    ? row.examples.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    : undefined
  return {
    translation,
    explanation: asString(row.explanation).trim() || undefined,
    examples: examples?.length ? examples : undefined,
  }
}

function parseTranslate(value: unknown): TranslateUiState | undefined {
  if (!value || typeof value !== 'object') return undefined
  const row = value as Record<string, unknown>
  const drafts = Array.isArray(row.drafts) ? row.drafts.map(parseDraft) : [emptyDraft()]
  const variants = Array.isArray(row.variants)
    ? row.variants.map(parseVariant).filter((item): item is TranslationVariant => !!item)
    : []
  return {
    text: asString(row.text),
    context: asString(row.context),
    contextOpen: asBoolean(row.contextOpen),
    manualOpen: asBoolean(row.manualOpen),
    drafts: drafts.length ? drafts : [emptyDraft()],
    variants,
    saveOpen: asBoolean(row.saveOpen) && variants.length > 0,
  }
}

function parseDictionary(value: unknown): DictionaryUiState | undefined {
  if (!value || typeof value !== 'object') return undefined
  const row = value as Record<string, unknown>
  const sort = DICTIONARY_SORTS.find((item) => item === row.sort) ?? 'alpha'
  return {
    query: asString(row.query),
    openId: typeof row.openId === 'string' && row.openId ? row.openId : null,
    sort,
  }
}

function parseTrainCard(value: unknown): TrainCardState | null {
  if (!value || typeof value !== 'object') return null
  const row = value as Record<string, unknown>
  const entryId = asString(row.entryId)
  const prompt = asString(row.prompt)
  const expected = asString(row.expected)
  if (!entryId || !prompt || !expected) return null
  return { entryId, prompt, expected }
}

function parseTrainReview(value: unknown): TrainReviewState | null {
  if (!value || typeof value !== 'object') return null
  const row = value as Record<string, unknown>
  const entryId = asString(row.entryId)
  if (!entryId) return null
  return { entryId, similarity: asNumber(row.similarity) }
}

function parseTrain(value: unknown): TrainUiState | null | undefined {
  if (value === null) return null
  if (!value || typeof value !== 'object') return undefined
  const row = value as Record<string, unknown>
  if (!isLang(row.nativeLang) || !isLang(row.sourceLang)) return undefined
  const cards = Array.isArray(row.cards)
    ? row.cards.map(parseTrainCard).filter((item): item is TrainCardState => !!item)
    : []
  const reviews = Array.isArray(row.reviews)
    ? row.reviews.map(parseTrainReview).filter((item): item is TrainReviewState => !!item)
    : []
  const feedbackRaw = row.feedback
  const feedback =
    feedbackRaw && typeof feedbackRaw === 'object'
      ? {
          similarity: asNumber((feedbackRaw as Record<string, unknown>).similarity),
          expected: asString((feedbackRaw as Record<string, unknown>).expected),
        }
      : null
  const started = asBoolean(row.started) && cards.length > 0
  const index = Math.min(Math.max(0, Math.floor(asNumber(row.index))), Math.max(0, cards.length - 1))
  return {
    nativeLang: row.nativeLang,
    sourceLang: row.sourceLang,
    started,
    cards,
    index,
    answer: asString(row.answer),
    feedback: feedback?.expected ? feedback : null,
    correctCount: Math.max(0, Math.floor(asNumber(row.correctCount))),
    done: asBoolean(row.done),
    reviews,
    persisted: asBoolean(row.persisted),
    aborted: asBoolean(row.aborted),
    saveError: typeof row.saveError === 'string' ? row.saveError : null,
    retry: asBoolean(row.retry),
  }
}

function parseStudy(value: unknown): StudyUiState | null | undefined {
  if (value === null) return null
  if (!value || typeof value !== 'object') return undefined
  const row = value as Record<string, unknown>
  if (!isLang(row.nativeLang) || !isLang(row.sourceLang)) return undefined
  const order = Array.isArray(row.order)
    ? row.order.filter((id): id is string => typeof id === 'string' && id.length > 0)
    : []
  if (order.length === 0) return null
  return {
    nativeLang: row.nativeLang,
    sourceLang: row.sourceLang,
    order,
    index: Math.min(Math.max(0, Math.floor(asNumber(row.index))), order.length - 1),
    stopped: asBoolean(row.stopped),
  }
}

function parseScroll(value: unknown): Record<string, number> | undefined {
  if (!value || typeof value !== 'object') return undefined
  const next: Record<string, number> = {}
  for (const [path, y] of Object.entries(value as Record<string, unknown>)) {
    if (typeof y === 'number' && Number.isFinite(y) && y >= 0) {
      next[sanitizeAppPath(path)] = y
    }
  }
  return next
}

function parseSession(raw: unknown): UiSession | null {
  if (!raw || typeof raw !== 'object') return null
  const row = raw as Record<string, unknown>
  if (typeof row.userId !== 'string' || !row.userId) return null
  return {
    userId: row.userId,
    path: sanitizeAppPath(asString(row.path) || '/'),
    translate: parseTranslate(row.translate),
    dictionary: parseDictionary(row.dictionary),
    train: parseTrain(row.train),
    study: parseStudy(row.study),
    scrollByPath: parseScroll(row.scrollByPath),
  }
}

export function readUiSession(userId: string | undefined | null): UiSession | null {
  if (!userId) return null
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return null
    const parsed = parseSession(JSON.parse(raw))
    if (!parsed || parsed.userId !== userId) return null
    return parsed
  } catch {
    return null
  }
}

export function writeUiSession(session: UiSession): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(session))
  } catch {
    /* ignore quota / private mode */
  }
}

export function patchUiSession(userId: string, patch: Partial<Omit<UiSession, 'userId'>>): UiSession {
  const current = readUiSession(userId) ?? { userId, path: '/' }
  const next: UiSession = {
    ...current,
    ...patch,
    userId,
    path: sanitizeAppPath(patch.path ?? current.path),
    scrollByPath: patch.scrollByPath ?? current.scrollByPath,
  }
  writeUiSession(next)
  return next
}

export function clearUiSession(): void {
  try {
    localStorage.removeItem(KEY)
  } catch {
    /* ignore */
  }
}

export function readTranslateUi(userId: string | undefined | null): TranslateUiState | null {
  return readUiSession(userId)?.translate ?? null
}

export function readDictionaryUi(userId: string | undefined | null): DictionaryUiState | null {
  return readUiSession(userId)?.dictionary ?? null
}

export function readTrainUi(
  userId: string | undefined | null,
  nativeLang: Lang,
  sourceLang: Lang,
): TrainUiState | null {
  const train = readUiSession(userId)?.train
  if (!train) return null
  if (train.nativeLang !== nativeLang || train.sourceLang !== sourceLang) return null
  return train
}

export function readStudyUi(
  userId: string | undefined | null,
  nativeLang: Lang,
  sourceLang: Lang,
): StudyUiState | null {
  const study = readUiSession(userId)?.study
  if (!study) return null
  if (study.nativeLang !== nativeLang || study.sourceLang !== sourceLang) return null
  return study
}

export function forgetUiSessionEntry(entryId: string): void {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return
    const session = parseSession(JSON.parse(raw))
    if (!session) return
    const { study, train, dictionary } = session
    if (study) {
      const order = study.order.filter((id) => id !== entryId)
      const removedBefore = study.order.slice(0, study.index).includes(entryId) ? 1 : 0
      session.study = order.length
        ? { ...study, order, index: Math.min(study.index - removedBefore, order.length - 1) }
        : null
    }
    if (train) {
      const cards = train.cards.filter((card) => card.entryId !== entryId)
      const removedBefore = train.cards.slice(0, train.index).some((card) => card.entryId === entryId) ? 1 : 0
      const reviews = train.reviews.filter((review) => review.entryId !== entryId)
      session.train = cards.length
        ? {
            ...train,
            cards,
            reviews,
            index: Math.min(train.index - removedBefore, cards.length - 1),
            correctCount: Math.min(train.correctCount, reviews.length),
          }
        : null
    }
    if (dictionary?.openId === entryId) session.dictionary = { ...dictionary, openId: null }
    writeUiSession(session)
  } catch {
    /* ignore malformed session */
  }
}

export function studiedIds(study: StudyUiState | null): string[] {
  return study ? study.order.slice(0, study.index + 1) : []
}
