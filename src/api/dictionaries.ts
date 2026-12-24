import type {
  Dictionary,
  DictionaryEntry,
  DictionaryTranslation,
  Lang,
  StudyItem,
  TranslationVariant,
} from '../types/models'
import { requireUserId, toEpochMs, toIso } from './auth'
import {
  patchDictionaryCache,
  readDictionaryCache,
  writeDictionaryCache,
  type DictionaryCache,
} from './dictionaryCache'
import { supabase } from '../lib/supabase'
import { bumpData } from '../store/dataStore'
import { createId } from '../utils/id'
import { capitalizeFirstWord, isLang, normalizeSourceText } from '../utils/languages'
import { applyKnowledgeScore } from '../utils/scoring'

type DictRow = {
  id: string
  native_lang: string
  source_lang: string
  created_at: string
}

type EntryRow = {
  id: string
  dictionary_id: string
  source_text: string
  source_normalized: string
  in_study: boolean
  knowledge_score: number
  times_seen: number
  times_correct: number
  last_score: number | null
  last_reviewed_at: string | null
  learned: boolean
  created_at: string
  updated_at: string
}

type TranslationRow = {
  id: string
  entry_id: string
  translation_text: string
  explanation: string | null
  examples: unknown
  created_at: string
}

const writeQueues = new Map<string, Promise<void>>()
const deletedEntryIds = new Set<string>()

function enqueue(id: string, task: () => Promise<void>): Promise<void> {
  const prev = writeQueues.get(id) ?? Promise.resolve()
  const next = prev.then(task, task)
  writeQueues.set(
    id,
    next.then(
      () => undefined,
      () => undefined,
    ),
  )
  return next
}

function mapDict(row: DictRow): Dictionary | null {
  if (!isLang(row.native_lang) || !isLang(row.source_lang)) return null
  return {
    id: row.id,
    nativeLang: row.native_lang,
    sourceLang: row.source_lang,
    createdAt: toEpochMs(row.created_at) ?? Date.now(),
  }
}

function mapEntry(row: EntryRow): DictionaryEntry {
  return {
    id: row.id,
    dictionaryId: row.dictionary_id,
    sourceText: row.source_text,
    sourceNormalized: row.source_normalized,
    inStudy: row.in_study,
    knowledgeScore: row.knowledge_score,
    timesSeen: row.times_seen,
    timesCorrect: row.times_correct,
    lastScore: row.last_score,
    lastReviewedAt: toEpochMs(row.last_reviewed_at),
    learned: row.learned,
    createdAt: toEpochMs(row.created_at) ?? Date.now(),
    updatedAt: toEpochMs(row.updated_at) ?? Date.now(),
  }
}

function mapExamples(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value.filter((item): item is string => typeof item === 'string')
}

function mapTranslation(row: TranslationRow): DictionaryTranslation {
  return {
    id: row.id,
    entryId: row.entry_id,
    translationText: row.translation_text,
    explanation: row.explanation,
    examples: mapExamples(row.examples),
    createdAt: toEpochMs(row.created_at) ?? Date.now(),
  }
}

function mergeByUpdated<T extends { id: string; updatedAt?: number }>(cached: T[], remote: T[]): T[] {
  const map = new Map<string, T>()
  for (const row of remote) map.set(row.id, row)
  for (const row of cached) {
    const other = map.get(row.id)
    if (!other) {
      map.set(row.id, row)
      continue
    }
    if ((row.updatedAt ?? 0) > (other.updatedAt ?? 0)) map.set(row.id, row)
  }
  return [...map.values()]
}

export async function refreshDictionaries(): Promise<DictionaryCache> {
  const userId = await requireUserId()
  const [dicts, entries, translations] = await Promise.all([
    supabase.from('dictionaries').select('id, native_lang, source_lang, created_at').eq('user_id', userId),
    supabase
      .from('dictionary_entries')
      .select(
        'id, dictionary_id, source_text, source_normalized, in_study, knowledge_score, times_seen, times_correct, last_score, last_reviewed_at, learned, created_at, updated_at',
      )
      .eq('user_id', userId),
    supabase
      .from('dictionary_translations')
      .select('id, entry_id, translation_text, explanation, examples, created_at')
      .eq('user_id', userId),
  ])
  if (dicts.error) throw dicts.error
  if (entries.error) throw entries.error
  if (translations.error) throw translations.error

  const cached = readDictionaryCache()
  const next: DictionaryCache = {
    dictionaries: ((dicts.data ?? []) as DictRow[]).map(mapDict).filter((row): row is Dictionary => !!row),
    entries: mergeByUpdated(
      cached.entries.filter((entry) => !deletedEntryIds.has(entry.id)),
      ((entries.data ?? []) as EntryRow[])
        .map(mapEntry)
        .filter((entry) => !deletedEntryIds.has(entry.id)),
    ),
    translations: ((translations.data ?? []) as TranslationRow[])
      .map(mapTranslation)
      .filter((row) => !deletedEntryIds.has(row.entryId)),
  }
  writeDictionaryCache(next)
  return next
}

export async function loadDictionaries(): Promise<DictionaryCache> {
  const cached = readDictionaryCache()
  if (cached.dictionaries.length || cached.entries.length) {
    void refreshDictionaries()
      .then(() => bumpData())
      .catch((error) => console.error('Dictionary refresh failed', error))
    return cached
  }
  return refreshDictionaries()
}

export function dictionariesForNative(nativeLang: Lang): Dictionary[] {
  return readDictionaryCache().dictionaries.filter((dict) => dict.nativeLang === nativeLang)
}

export function entriesForDictionary(dictionaryId: string): DictionaryEntry[] {
  return readDictionaryCache().entries.filter((entry) => entry.dictionaryId === dictionaryId)
}

export function translationsForEntry(entryId: string): DictionaryTranslation[] {
  return readDictionaryCache().translations.filter((row) => row.entryId === entryId)
}

export function studyItemsFor(nativeLang: Lang, sourceLang: Lang): StudyItem[] {
  const dict = dictionariesForNative(nativeLang).find((row) => row.sourceLang === sourceLang)
  if (!dict) return []
  return entriesForDictionary(dict.id).map((entry) => ({
    entry,
    dictionary: dict,
    translations: translationsForEntry(entry.id),
  }))
}

async function ensureDictionary(nativeLang: Lang, sourceLang: Lang): Promise<Dictionary> {
  const existing = dictionariesForNative(nativeLang).find((row) => row.sourceLang === sourceLang)
  if (existing) return existing

  const userId = await requireUserId()
  const remote = await supabase
    .from('dictionaries')
    .select('id, native_lang, source_lang, created_at')
    .eq('user_id', userId)
    .eq('native_lang', nativeLang)
    .eq('source_lang', sourceLang)
    .maybeSingle()
  if (remote.error) throw remote.error
  if (remote.data) {
    const mapped = mapDict(remote.data as DictRow)
    if (mapped) {
      patchDictionaryCache((cache) => ({
        ...cache,
        dictionaries: cache.dictionaries.some((row) => row.id === mapped.id)
          ? cache.dictionaries
          : [...cache.dictionaries, mapped],
      }))
      return mapped
    }
  }

  const created: Dictionary = {
    id: createId(),
    nativeLang,
    sourceLang,
    createdAt: Date.now(),
  }
  const snapshot = readDictionaryCache()
  patchDictionaryCache((cache) => ({
    ...cache,
    dictionaries: [...cache.dictionaries, created],
  }))
  bumpData()

  const inserted = await supabase
    .from('dictionaries')
    .insert({
      id: created.id,
      user_id: userId,
      native_lang: nativeLang,
      source_lang: sourceLang,
    })
    .select('id, native_lang, source_lang, created_at')
    .maybeSingle()

  let data = inserted.data
  let error = inserted.error
  if (error?.code === '23505') {
    const again = await supabase
      .from('dictionaries')
      .select('id, native_lang, source_lang, created_at')
      .eq('user_id', userId)
      .eq('native_lang', nativeLang)
      .eq('source_lang', sourceLang)
      .maybeSingle()
    data = again.data
    error = again.error
  }

  if (error) {
    writeDictionaryCache(snapshot)
    bumpData()
    throw error
  }
  if (data) {
    const mapped = mapDict(data as DictRow)
    if (mapped) {
      patchDictionaryCache((cache) => ({
        ...cache,
        dictionaries: cache.dictionaries.map((row) =>
          row.nativeLang === nativeLang && row.sourceLang === sourceLang ? mapped : row,
        ),
        entries: cache.entries.map((entry) =>
          entry.dictionaryId === created.id ? { ...entry, dictionaryId: mapped.id } : entry,
        ),
      }))
      return mapped
    }
  }
  return created
}

export async function saveWordToDictionary(input: {
  nativeLang: Lang
  sourceLang: Lang
  sourceText: string
  variants: TranslationVariant[]
}): Promise<void> {
  if (input.nativeLang === input.sourceLang) {
    throw new Error('Cannot save a word into a dictionary of the same language')
  }
  const sourceText = capitalizeFirstWord(input.sourceText)
  const variants = input.variants
    .map((variant) => ({
      translation: capitalizeFirstWord(variant.translation),
      explanation: variant.explanation?.trim() || undefined,
      examples: (variant.examples ?? []).map((item) => item.trim()).filter(Boolean),
    }))
    .filter((variant) => variant.translation)
  if (!sourceText || variants.length === 0) throw new Error('Missing word or translation')

  const dict = await ensureDictionary(input.nativeLang, input.sourceLang)
  const normalized = normalizeSourceText(sourceText)
  const cache = readDictionaryCache()
  const existing = cache.entries.find(
    (entry) => entry.dictionaryId === dict.id && entry.sourceNormalized === normalized,
  )

  const now = Date.now()
  const entry: DictionaryEntry = existing
    ? { ...existing, sourceText, updatedAt: now }
    : ({
      id: createId(),
      dictionaryId: dict.id,
      sourceText,
      sourceNormalized: normalized,
      inStudy: true,
      knowledgeScore: 0,
      timesSeen: 0,
      timesCorrect: 0,
      lastScore: null,
      lastReviewedAt: null,
      learned: false,
      createdAt: now,
      updatedAt: now,
    } satisfies DictionaryEntry)

  const existingTexts = new Set(
    cache.translations
      .filter((row) => row.entryId === entry.id)
      .map((row) => row.translationText.trim().toLocaleLowerCase()),
  )
  const translations: DictionaryTranslation[] = []
  for (const variant of variants) {
    const key = variant.translation.toLocaleLowerCase()
    if (existingTexts.has(key)) continue
    existingTexts.add(key)
    translations.push({
      id: createId(),
      entryId: entry.id,
      translationText: variant.translation,
      explanation: variant.explanation ?? null,
      examples: variant.examples,
      createdAt: now,
    })
  }

  const snapshot = readDictionaryCache()
  patchDictionaryCache((current) => ({
    ...current,
    entries: existing
      ? current.entries.map((row) => (row.id === entry.id ? entry : row))
      : [...current.entries, entry],
    translations: [...current.translations, ...translations],
  }))
  bumpData()

  try {
    await enqueue(entry.id, async () => {
      const userId = await requireUserId()
      const { error: entryError } = await supabase.from('dictionary_entries').upsert(
        {
          id: entry.id,
          dictionary_id: dict.id,
          user_id: userId,
          source_text: entry.sourceText,
          source_normalized: entry.sourceNormalized,
          in_study: entry.inStudy,
          knowledge_score: entry.knowledgeScore,
          times_seen: entry.timesSeen,
          times_correct: entry.timesCorrect,
          last_score: entry.lastScore,
          last_reviewed_at: entry.lastReviewedAt ? toIso(entry.lastReviewedAt) : null,
          learned: entry.learned,
          updated_at: toIso(now),
        },
        { onConflict: 'id' },
      )
      if (entryError) throw entryError
      if (translations.length === 0) return
      const { error: trError } = await supabase.from('dictionary_translations').insert(
        translations.map((translation) => ({
          id: translation.id,
          entry_id: entry.id,
          user_id: userId,
          translation_text: translation.translationText,
          explanation: translation.explanation,
          examples: translation.examples,
        })),
      )
      if (trError) throw trError
    })
  } catch (error) {
    writeDictionaryCache(snapshot)
    bumpData()
    throw error
  }
}

export async function deleteEntry(entryId: string): Promise<void> {
  const snapshot = readDictionaryCache()
  deletedEntryIds.add(entryId)
  patchDictionaryCache((cache) => ({
    ...cache,
    entries: cache.entries.filter((entry) => entry.id !== entryId),
    translations: cache.translations.filter((row) => row.entryId !== entryId),
  }))
  bumpData()
  try {
    await enqueue(entryId, async () => {
      const { error: translationError } = await supabase
        .from('dictionary_translations')
        .delete()
        .eq('entry_id', entryId)
      if (translationError) throw translationError
      const { error } = await supabase.from('dictionary_entries').delete().eq('id', entryId)
      if (error) throw error
    })
  } catch (error) {
    deletedEntryIds.delete(entryId)
    writeDictionaryCache(snapshot)
    bumpData()
    throw error
  }
}

export async function setEntryInStudy(entryId: string, inStudy: boolean): Promise<void> {
  const now = Date.now()
  patchDictionaryCache((cache) => ({
    ...cache,
    entries: cache.entries.map((entry) =>
      entry.id === entryId ? { ...entry, inStudy, updatedAt: now } : entry,
    ),
  }))
  bumpData()
  await enqueue(entryId, async () => {
    const latest = readDictionaryCache().entries.find((entry) => entry.id === entryId)
    if (!latest) return
    const { error } = await supabase
      .from('dictionary_entries')
      .update({ in_study: latest.inStudy, updated_at: toIso(latest.updatedAt) })
      .eq('id', entryId)
    if (error) throw error
  })
}

function applyReview(current: DictionaryEntry, similarity: number, now: number): DictionaryEntry {
  const applied = applyKnowledgeScore(current.knowledgeScore, similarity, current.timesSeen)
  const next: DictionaryEntry = {
    ...current,
    knowledgeScore: applied.knowledgeScore,
    learned: applied.learned ? true : similarity < 0.75 ? false : current.learned,
    timesSeen: current.timesSeen + 1,
    timesCorrect: current.timesCorrect + (applied.correct ? 1 : 0),
    lastScore: similarity,
    lastReviewedAt: now,
    updatedAt: now,
  }
  if (next.knowledgeScore < 85) next.learned = false
  return next
}

async function persistReviewedEntries(entries: DictionaryEntry[]): Promise<void> {
  for (const entry of entries) {
    await enqueue(entry.id, async () => {
      const latest = readDictionaryCache().entries.find((row) => row.id === entry.id)
      if (!latest) return
      const { error } = await supabase
        .from('dictionary_entries')
        .update({
          knowledge_score: latest.knowledgeScore,
          learned: latest.learned,
          times_seen: latest.timesSeen,
          times_correct: latest.timesCorrect,
          last_score: latest.lastScore,
          last_reviewed_at: latest.lastReviewedAt ? toIso(latest.lastReviewedAt) : null,
          updated_at: toIso(latest.updatedAt),
        })
        .eq('id', entry.id)
      if (error) throw error
    })
  }
}

export async function recordReview(entryId: string, similarity: number): Promise<DictionaryEntry | null> {
  const current = readDictionaryCache().entries.find((entry) => entry.id === entryId)
  if (!current) return null
  const next = applyReview(current, similarity, Date.now())

  patchDictionaryCache((cache) => ({
    ...cache,
    entries: cache.entries.map((entry) => (entry.id === entryId ? next : entry)),
  }))
  bumpData()
  await persistReviewedEntries([next])
  return next
}

export async function recordReviews(
  reviews: Array<{ entryId: string; similarity: number }>,
): Promise<void> {
  if (reviews.length === 0) return
  const snapshot = readDictionaryCache()
  const now = Date.now()
  const nextById = new Map<string, DictionaryEntry>()

  for (const review of reviews) {
    const current =
      nextById.get(review.entryId) ?? snapshot.entries.find((entry) => entry.id === review.entryId)
    if (!current) continue
    nextById.set(review.entryId, applyReview(current, review.similarity, now))
  }

  const updated = [...nextById.values()]
  patchDictionaryCache((cache) => ({
    ...cache,
    entries: cache.entries.map((entry) => nextById.get(entry.id) ?? entry),
  }))
  bumpData()

  try {
    await persistReviewedEntries(updated)
  } catch (error) {
    writeDictionaryCache(snapshot)
    bumpData()
    throw error
  }
}
