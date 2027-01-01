import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { dictionariesForNative, loadDictionaries, studyItemsFor, trainedEntryIds } from '../api/dictionaries'
import { LangSelect } from '../components/LangSelect'
import { Score } from '../components/Score'
import { PageShell } from '../components/AppHeader'
import { WordManager } from '../components/WordManager'
import { useLiveData } from '../hooks/useLiveData'
import { useAuthStore } from '../store/authStore'
import { useSettingsStore } from '../store/settingsStore'
import { LANGS, type Lang } from '../types/models'
import { compareSourceText, lastStudyLang, rememberDictionaryLang } from '../utils/languages'
import { DICTIONARY_SORTS, patchUiSession, readDictionaryUi, type DictionarySort } from '../utils/uiSession'

export function DictionaryPage() {
  const { t } = useTranslation()
  const nativeLang = useSettingsStore((s) => s.language)
  const userId = useAuthStore((s) => s.user?.id)
  const restored = readDictionaryUi(userId)
  const cache = useLiveData(() => loadDictionaries(), [nativeLang])
  const [pickedLang, setPickedLang] = useState<Lang>(() => lastStudyLang(nativeLang))
  const [query, setQuery] = useState(() => restored?.query ?? '')
  const [openId, setOpenId] = useState<string | null>(() => restored?.openId ?? null)
  const [sort, setSort] = useState<DictionarySort>(() => restored?.sort ?? 'alpha')

  useEffect(() => {
    if (!userId) return
    patchUiSession(userId, {
      dictionary: { query, openId, sort },
    })
  }, [userId, query, openId, sort])

  const availableLangs = useMemo(() => {
    void cache
    const langs = new Set(dictionariesForNative(nativeLang).map((dict) => dict.sourceLang))
    return LANGS.filter((lang) => langs.has(lang) && lang !== nativeLang)
  }, [cache, nativeLang])

  const sourceLang = availableLangs.includes(pickedLang) ? pickedLang : (availableLangs[0] ?? pickedLang)

  const trained = useMemo(() => {
    void cache
    return trainedEntryIds()
  }, [cache])

  const items = useMemo(() => {
    void cache
    const list = studyItemsFor(nativeLang, sourceLang)
    const q = query.trim().toLocaleLowerCase()
    const filtered = q
      ? list.filter(
          (item) =>
            item.entry.sourceText.toLocaleLowerCase().includes(q) ||
            item.translations.some((tr) => tr.translationText.toLocaleLowerCase().includes(q)),
        )
      : list
    const alpha = (a: (typeof filtered)[number], b: (typeof filtered)[number]) =>
      compareSourceText(a.entry.sourceText, b.entry.sourceText, sourceLang)
    return filtered.sort((a, b) => {
      if (sort === 'scoreAsc') return a.entry.knowledgeScore - b.entry.knowledgeScore || alpha(a, b)
      if (sort === 'scoreDesc') return b.entry.knowledgeScore - a.entry.knowledgeScore || alpha(a, b)
      if (sort === 'trainedFirst' || sort === 'trainedLast') {
        const diff = Number(trained.has(b.entry.id)) - Number(trained.has(a.entry.id))
        return (sort === 'trainedFirst' ? diff : -diff) || alpha(a, b)
      }
      return alpha(a, b)
    })
  }, [cache, nativeLang, sourceLang, query, sort, trained])

  const selected = items.find((item) => item.entry.id === openId) ?? null

  return (
    <PageShell title={t('dict.title')}>
      {availableLangs.length > 0 ? (
        <div className="field">
          <label className="sr-only" htmlFor="study-lang">
            {t('dict.sourceLang')}
          </label>
          <LangSelect
            id="study-lang"
            value={sourceLang}
            only={availableLangs}
            onChange={(lang) => {
              setPickedLang(lang)
              rememberDictionaryLang(lang)
              setOpenId(null)
            }}
          />
        </div>
      ) : null}

      {availableLangs.length > 0 ? (
        <div className="field">
          <label className="sr-only" htmlFor="dict-search">
            {t('dict.search')}
          </label>
          <div className="search-field">
            <svg className="search-icon" viewBox="0 0 24 24" aria-hidden="true" fill="none">
              <circle cx="11" cy="11" r="6.25" stroke="currentColor" strokeWidth="1.8" />
              <path d="M16 16.5 20 20.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
            <input
              id="dict-search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('dict.search')}
            />
          </div>
        </div>
      ) : null}

      {availableLangs.length > 0 ? (
        <div className="field">
          <label className="sr-only" htmlFor="dict-sort">
            {t('dict.sort')}
          </label>
          <select
            id="dict-sort"
            className="lang-select"
            value={sort}
            onChange={(e) => setSort(e.target.value as DictionarySort)}
          >
            {DICTIONARY_SORTS.map((option) => (
              <option key={option} value={option}>
                {t(`dict.sort_${option}`)}
              </option>
            ))}
          </select>
        </div>
      ) : null}

      {cache === undefined ? (
        <p className="meta">{t('common.loading')}</p>
      ) : availableLangs.length === 0 ? (
        <div className="empty">
          <h2>{t('dict.noDicts')}</h2>
          <p>{t('dict.emptyHint')}</p>
        </div>
      ) : items.length === 0 ? (
        <div className="empty">
          <h2>{t('dict.empty')}</h2>
          <p>{t('dict.emptyHint')}</p>
        </div>
      ) : (
        <div className="dict-list">
          {items.map((item) => {
            const translation = item.translations.map((tr) => tr.translationText).join('; ')
            return (
              <button
                key={item.entry.id}
                type="button"
                className="dict-item train-row"
                onClick={() => setOpenId(item.entry.id)}
              >
                <span className="dict-text">
                  <span className="dict-word">{item.entry.sourceText}</span>
                  {trained.has(item.entry.id) ? (
                    <span className="dict-star" role="img" aria-label={t('dict.inTraining')}>
                      ★
                    </span>
                  ) : null}
                  {translation ? <span className="dict-translation"> — {translation}</span> : null}
                </span>
                <Score value={item.entry.knowledgeScore} />
              </button>
            )
          })}
        </div>
      )}

      <WordManager item={selected} onClose={() => setOpenId(null)} />
    </PageShell>
  )
}
