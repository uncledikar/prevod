import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { dictionariesForNative, loadDictionaries, studyItemsFor } from '../api/dictionaries'
import { PageShell } from '../components/AppHeader'
import { LangSelect } from '../components/LangSelect'
import { WordManager } from '../components/WordManager'
import { useLiveData } from '../hooks/useLiveData'
import { useAuthStore } from '../store/authStore'
import { useSettingsStore } from '../store/settingsStore'
import { LANGS, type StudyItem } from '../types/models'
import { isLang, lastStudyLang, rememberStudyLang } from '../utils/languages'
import { orderStudyItems } from '../utils/training'
import { patchUiSession, readStudyUi, readTrainUi, studiedIds, type StudyUiState } from '../utils/uiSession'

export function StudyPage() {
  const { t } = useTranslation()
  const nativeLang = useSettingsStore((s) => s.language)
  const userId = useAuthStore((s) => s.user?.id)
  const [params, setParams] = useSearchParams()
  const langParam = params.get('lang')
  const requestedLang = isLang(langParam) && langParam !== nativeLang ? langParam : lastStudyLang(nativeLang)
  const [session, setSession] = useState<StudyUiState | null>(() => readStudyUi(userId, nativeLang, requestedLang))
  const [openId, setOpenId] = useState<string | null>(null)

  const cache = useLiveData(() => loadDictionaries(), [nativeLang])
  const availableLangs = useMemo(() => {
    void cache
    const langs = new Set(dictionariesForNative(nativeLang).map((dict) => dict.sourceLang))
    return LANGS.filter((lang) => langs.has(lang) && lang !== nativeLang)
  }, [cache, nativeLang])
  const sourceLang = availableLangs.includes(requestedLang) ? requestedLang : (availableLangs[0] ?? requestedLang)

  useEffect(() => {
    rememberStudyLang(sourceLang)
    if (langParam !== sourceLang) setParams({ lang: sourceLang }, { replace: true })
  }, [sourceLang, langParam, setParams])

  const pool = useMemo(() => {
    void cache
    return studyItemsFor(nativeLang, sourceLang).filter((item) => item.translations.length)
  }, [cache, nativeLang, sourceLang])
  const byId = useMemo(() => new Map(pool.map((item) => [item.entry.id, item])), [pool])

  function freshSession(): StudyUiState {
    return {
      nativeLang,
      sourceLang,
      order: orderStudyItems(pool).map((item) => item.entry.id),
      index: 0,
      stopped: false,
    }
  }

  const current =
    session && session.nativeLang === nativeLang && session.sourceLang === sourceLang ? session : null

  if (cache !== undefined && pool.length > 0) {
    if (!current) {
      setSession(freshSession())
    } else if (current.order.some((id) => !byId.has(id))) {
      const order = current.order.filter((id) => byId.has(id))
      const index = current.order.slice(0, current.index).filter((id) => byId.has(id)).length
      if (order.length === 0) setSession(freshSession())
      else if (index >= order.length) setSession({ ...current, order, index: order.length - 1, stopped: true })
      else setSession({ ...current, order, index })
    }
  }

  useEffect(() => {
    if (!userId || !current) return
    patchUiSession(userId, { study: current })
  }, [userId, current])

  function next() {
    if (!current) return
    if (current.index + 1 >= current.order.length) {
      setSession({ ...current, stopped: true })
      return
    }
    setSession({ ...current, index: current.index + 1 })
  }

  function stop() {
    if (!current) return
    setSession({ ...current, stopped: true })
  }

  function prepareTraining() {
    if (!userId || !current) return
    const train = readTrainUi(userId, nativeLang, sourceLang)
    patchUiSession(userId, {
      study: current,
      ...(train && (train.done || !train.started) ? { train: null } : {}),
    })
  }

  const item: StudyItem | undefined = current ? byId.get(current.order[current.index]) : undefined
  const learnedCount = studiedIds(current).length

  return (
    <PageShell title={t('study.title')} className="train-page study-page">
      {availableLangs.length > 0 ? (
        <div className="field">
          <label className="sr-only" htmlFor="study-page-lang">
            {t('dict.sourceLang')}
          </label>
          <LangSelect
            id="study-page-lang"
            value={sourceLang}
            only={availableLangs}
            onChange={(lang) => {
              rememberStudyLang(lang)
              setOpenId(null)
              setParams({ lang }, { replace: true })
            }}
          />
        </div>
      ) : null}
      {cache === undefined ? (
        <p className="meta">{t('common.loading')}</p>
      ) : pool.length === 0 ? (
        <div className="empty">
          <h2>{t('train.needWords')}</h2>
        </div>
      ) : !current ? (
        <p className="meta">{t('common.loading')}</p>
      ) : current.stopped ? (
        <div className="empty study-summary">
          <h2>{t('study.learned', { count: learnedCount })}</h2>
          <Link className="study-train-link" to={`/train?lang=${sourceLang}`} onClick={prepareTraining}>
            {t('study.startTrain')}
          </Link>
          <button type="button" className="btn btn-secondary" onClick={() => setSession(freshSession())}>
            {t('study.again')}
          </button>
        </div>
      ) : item ? (
        <div className="study-body">
          <article className="card study-card" aria-live="polite" onClick={() => setOpenId(item.entry.id)}>
            <h2 className="card-title train-prompt">
              <button type="button" className="study-word">
                {item.entry.sourceText}
              </button>
            </h2>
            <ul className="study-translations">
              {item.translations.map((tr) => (
                <li key={tr.id}>
                  <span className="study-translation">{tr.translationText}</span>
                  {tr.explanation ? (
                    <span className="meta study-note study-transcription">{tr.explanation}</span>
                  ) : null}
                  {(tr.examples ?? []).map((example, i) => (
                    <span key={i} className="meta study-note study-example">
                      {example}
                    </span>
                  ))}
                </li>
              ))}
            </ul>
          </article>
          <div className="study-actions">
            <button type="button" className="btn btn-primary btn-block" onClick={next}>
              {t('study.next')}
            </button>
            <button type="button" className="btn btn-secondary btn-block study-finish" onClick={stop}>
              {t('study.finish')}
            </button>
          </div>
        </div>
      ) : null}
      <WordManager item={openId ? (byId.get(openId) ?? null) : null} onClose={() => setOpenId(null)} />
    </PageShell>
  )
}
