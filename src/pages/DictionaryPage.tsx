import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  deleteEntry,
  dictionariesForNative,
  loadDictionaries,
  setEntryInStudy,
  studyItemsFor,
} from '../api/dictionaries'
import { LangSelect } from '../components/LangSelect'
import { PageShell } from '../components/AppHeader'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { WordActionsModal } from '../components/WordActionsModal'
import { useLiveData } from '../hooks/useLiveData'
import { useAuthStore } from '../store/authStore'
import { useSettingsStore } from '../store/settingsStore'
import { LANGS, type Lang } from '../types/models'
import { compareSourceText, lastStudyLang, rememberDictionaryLang } from '../utils/languages'
import { patchUiSession, readDictionaryUi } from '../utils/uiSession'

export function DictionaryPage() {
  const { t } = useTranslation()
  const nativeLang = useSettingsStore((s) => s.language)
  const userId = useAuthStore((s) => s.user?.id)
  const restored = readDictionaryUi(userId)
  const cache = useLiveData(() => loadDictionaries(), [nativeLang])
  const [pickedLang, setPickedLang] = useState<Lang>(() => lastStudyLang(nativeLang))
  const [query, setQuery] = useState(() => restored?.query ?? '')
  const [openId, setOpenId] = useState<string | null>(() => restored?.openId ?? null)
  const [deleteId, setDeleteId] = useState<string | null>(null)

  useEffect(() => {
    if (!userId) return
    patchUiSession(userId, {
      dictionary: { query, openId },
    })
  }, [userId, query, openId])

  const availableLangs = useMemo(() => {
    void cache
    const langs = new Set(dictionariesForNative(nativeLang).map((dict) => dict.sourceLang))
    return LANGS.filter((lang) => langs.has(lang) && lang !== nativeLang)
  }, [cache, nativeLang])

  const sourceLang = availableLangs.includes(pickedLang) ? pickedLang : (availableLangs[0] ?? pickedLang)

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
    return filtered.sort((a, b) => compareSourceText(a.entry.sourceText, b.entry.sourceText, sourceLang))
  }, [cache, nativeLang, sourceLang, query])

  const studyCount = items.filter((item) => item.entry.inStudy).length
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
                className={`dict-item ${item.entry.inStudy ? '' : 'is-excluded'}`}
                onClick={() => setOpenId(item.entry.id)}
              >
                <span className="dict-word">{item.entry.sourceText}</span>
                {translation ? <span className="dict-translation"> — {translation}</span> : null}
              </button>
            )
          })}
        </div>
      )}

      {studyCount === 0 && items.length > 0 ? <p className="meta">{t('train.needWords')}</p> : null}

      <WordActionsModal
        open={!!selected}
        word={selected?.entry.sourceText ?? ''}
        inStudy={selected?.entry.inStudy ?? true}
        onClose={() => setOpenId(null)}
        onExcludeToggle={() => {
          if (!selected) return
          void setEntryInStudy(selected.entry.id, !selected.entry.inStudy)
        }}
        onDelete={() => {
          if (!selected) return
          setDeleteId(selected.entry.id)
          setOpenId(null)
        }}
      />

      <ConfirmDialog
        open={!!deleteId}
        title={t('dict.delete')}
        body={t('dict.deleteConfirm')}
        confirmLabel={t('common.delete')}
        danger
        onCancel={() => setDeleteId(null)}
        onConfirm={() => {
          if (!deleteId) return
          void deleteEntry(deleteId)
          setDeleteId(null)
          setOpenId(null)
        }}
      />
    </PageShell>
  )
}
