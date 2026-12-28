import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { loadDictionaries, studyItemsFor } from '../api/dictionaries'
import { PageShell } from '../components/AppHeader'
import { useLiveData } from '../hooks/useLiveData'
import { useAuthStore } from '../store/authStore'
import { useSettingsStore } from '../store/settingsStore'
import type { StudyItem } from '../types/models'
import { isLang, lastStudyLang, LANG_FLAGS, LANG_LABELS, rememberStudyLang } from '../utils/languages'
import { orderStudyItems } from '../utils/training'
import { patchUiSession, readStudyUi, readTrainUi, studiedIds, type StudyUiState } from '../utils/uiSession'

export function StudyPage() {
  const { t } = useTranslation()
  const nativeLang = useSettingsStore((s) => s.language)
  const userId = useAuthStore((s) => s.user?.id)
  const [params] = useSearchParams()
  const langParam = params.get('lang')
  const sourceLang = isLang(langParam) && langParam !== nativeLang ? langParam : lastStudyLang(nativeLang)
  const [session, setSession] = useState<StudyUiState | null>(() => readStudyUi(userId, nativeLang, sourceLang))

  useEffect(() => {
    rememberStudyLang(sourceLang)
  }, [sourceLang])

  const cache = useLiveData(() => loadDictionaries(), [nativeLang, sourceLang])
  const pool = useMemo(() => {
    void cache
    return studyItemsFor(nativeLang, sourceLang).filter(
      (item) => item.entry.inStudy && item.translations.length,
    )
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
      const seen = studiedIds(current).filter((id) => byId.has(id))
      const rest = current.order.slice(current.index + 1).filter((id) => byId.has(id))
      const order = [...seen, ...rest]
      if (order.length === 0) setSession(freshSession())
      else setSession({ ...current, order, index: Math.max(0, seen.length - 1) })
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
          <article className="card study-card" aria-live="polite">
            <p className="meta train-prompt-label">
              <span className="train-flag" aria-hidden="true">
                {LANG_FLAGS[sourceLang]}
              </span>
              {LANG_LABELS[sourceLang]}
            </p>
            <h2 className="card-title train-prompt">{item.entry.sourceText}</h2>
            <ul className="study-translations">
              {item.translations.map((tr) => (
                <li key={tr.id}>
                  <span className="study-translation">{tr.translationText}</span>
                  {tr.explanation ? <span className="meta study-note">{tr.explanation}</span> : null}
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
            <button type="button" className="btn btn-secondary btn-block" onClick={stop}>
              {t('study.stop')}
            </button>
          </div>
        </div>
      ) : null}
    </PageShell>
  )
}
