import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  createTraining,
  dictionariesForNative,
  entryIdsForTraining,
  loadDictionaries,
  recordReviews,
  removeEntryFromTraining,
  studyItemsFor,
  trainingsForDictionary,
} from '../api/dictionaries'
import { PageShell } from '../components/AppHeader'
import { LangSelect } from '../components/LangSelect'
import { Score } from '../components/Score'
import { useLiveData } from '../hooks/useLiveData'
import { useTrainKeyboardLock } from '../hooks/useTrainKeyboardLock'
import { useAuthStore } from '../store/authStore'
import { useDataStore } from '../store/dataStore'
import { useSettingsStore } from '../store/settingsStore'
import { LANGS, type Lang, type StudyItem } from '../types/models'
import { isLang, lastStudyLang, LANG_FLAGS, rememberStudyLang } from '../utils/languages'
import { patchUiSession, readTrainUi } from '../utils/uiSession'
import { scoreTranslation } from '../utils/scoring'
import { averageKnowledge, hardWords, pickTrainingItems, promptTranslation } from '../utils/training'

type SessionCard = {
  entryId: string
  prompt: string
  expected: string
}

type SessionReview = {
  entryId: string
  similarity: number
}

const CORRECT_HOLD_MS = 1000
const WRONG_HOLD_MS = 2000

export function TrainPage() {
  const { t } = useTranslation()
  const nativeLang = useSettingsStore((s) => s.language)
  const userId = useAuthStore((s) => s.user?.id)
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const revision = useDataStore((s) => s.revision)
  const langParam = params.get('lang')
  const requestedLang = isLang(langParam) && langParam !== nativeLang ? langParam : lastStudyLang(nativeLang)
  const selectedTrainingId = params.get('set')
  const cache = useLiveData(() => loadDictionaries(), [nativeLang])
  const dictionaries = useMemo(() => {
    void revision
    return dictionariesForNative(nativeLang)
  }, [revision, nativeLang])
  const availableLangs = LANGS.filter(
    (lang) => lang !== nativeLang && dictionaries.some((dict) => dict.sourceLang === lang),
  )
  const sourceLang = availableLangs.includes(requestedLang) ? requestedLang : (availableLangs[0] ?? requestedLang)
  const restored = readTrainUi(userId, nativeLang, sourceLang)

  useEffect(() => {
    rememberStudyLang(sourceLang)
    if (langParam !== sourceLang) setParams({ lang: sourceLang }, { replace: true })
  }, [sourceLang, langParam, setParams])

  const pool = useMemo(() => {
    void revision
    return studyItemsFor(nativeLang, sourceLang).filter((item) => item.translations.length)
  }, [revision, nativeLang, sourceLang])
  const dictionaryId = dictionaries.find((dict) => dict.sourceLang === sourceLang)?.id ?? ''
  const trainings = useMemo(() => {
    void revision
    return trainingsForDictionary(dictionaryId).map((training) => {
      const ids = new Set(entryIdsForTraining(training.id))
      const items = pool
        .filter((item) => ids.has(item.entry.id))
        .sort((a, b) => a.entry.knowledgeScore - b.entry.knowledgeScore)
      return { ...training, items }
    })
  }, [revision, dictionaryId, pool])
  const selectedTraining = trainings.find((training) => training.id === selectedTrainingId) ?? null

  const [started, setStarted] = useState(() => restored?.started ?? false)
  const [cards, setCards] = useState<SessionCard[]>(() => restored?.cards ?? [])
  const [index, setIndex] = useState(() => restored?.index ?? 0)
  const [answer, setAnswer] = useState(() => restored?.answer ?? '')
  const [feedback, setFeedback] = useState<{ similarity: number; expected: string } | null>(
    () => restored?.feedback ?? null,
  )
  const [correctCount, setCorrectCount] = useState(() => restored?.correctCount ?? 0)
  const [done, setDone] = useState(() => restored?.done ?? false)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(() => restored?.saveError ?? null)
  const [reviews, setReviews] = useState<SessionReview[]>(() => restored?.reviews ?? [])
  const [persisted, setPersisted] = useState(() => restored?.persisted ?? false)
  const [retry, setRetry] = useState(() => restored?.retry ?? false)
  const [studyKey, setStudyKey] = useState(`${nativeLang}:${sourceLang}`)
  const [creating, setCreating] = useState(false)
  const [trainingName, setTrainingName] = useState('')
  const [trainingError, setTrainingError] = useState<string | null>(null)
  const [trainingBusy, setTrainingBusy] = useState(false)
  const [detailWordId, setDetailWordId] = useState<string | null>(null)
  const currentStudyKey = `${nativeLang}:${sourceLang}`
  const answerRef = useRef<HTMLInputElement>(null)
  const allowLeaveRef = useRef(false)
  const advancingRef = useRef(false)
  const persistingRef = useRef(false)
  useTrainKeyboardLock(started && !done && cards.length > 0)

  useEffect(() => {
    if (!userId) return
    patchUiSession(userId, {
      train: {
        nativeLang,
        sourceLang,
        started,
        cards,
        index,
        answer,
        feedback,
        correctCount,
        done,
        reviews,
        persisted,
        aborted: false,
        saveError,
        retry,
      },
    })
  }, [
    userId,
    nativeLang,
    sourceLang,
    started,
    cards,
    index,
    answer,
    feedback,
    correctCount,
    done,
    reviews,
    persisted,
    saveError,
    retry,
  ])

  function resetSession() {
    setReviews([])
    setPersisted(false)
    setStarted(false)
    setCards([])
    setIndex(0)
    setAnswer('')
    setFeedback(null)
    setCorrectCount(0)
    setDone(false)
    setSaving(false)
    setSaveError(null)
    setRetry(false)
  }

  function chooseLanguage(lang: Lang) {
    rememberStudyLang(lang)
    setParams({ lang }, { replace: true })
  }

  function begin(nextCards: SessionCard[], isRetry: boolean) {
    if (nextCards.length === 0) return
    setReviews([])
    setPersisted(false)
    setStarted(true)
    setCards(nextCards)
    setIndex(0)
    setAnswer('')
    setFeedback(null)
    setCorrectCount(0)
    setDone(false)
    setSaving(false)
    setSaveError(null)
    setRetry(isRetry)
    window.scrollTo(0, 0)
  }

  function start(items: StudyItem[]) {
    begin(
      pickTrainingItems(items).map((item) => ({
        entryId: item.entry.id,
        prompt: promptTranslation(item),
        expected: item.entry.sourceText,
      })),
      false,
    )
  }

  function startMistakes() {
    const wrongIds = new Set(reviews.filter((review) => review.similarity < 0.8).map((review) => review.entryId))
    const items = pool.filter((item) => wrongIds.has(item.entry.id))
    begin(
      items.map((item) => ({
        entryId: item.entry.id,
        prompt: promptTranslation(item),
        expected: item.entry.sourceText,
      })),
      true,
    )
  }

  async function submitTraining() {
    if (!dictionaryId || !trainingName.trim() || trainingBusy) return
    setTrainingBusy(true)
    setTrainingError(null)
    try {
      await createTraining(dictionaryId, trainingName)
      setCreating(false)
      setTrainingName('')
      openDictionary()
    } catch (error) {
      console.error('Training create failed', error)
      setTrainingError(t('dict.trainingFailed'))
    } finally {
      setTrainingBusy(false)
    }
  }

  function openDictionary() {
    rememberStudyLang(sourceLang)
    navigate('/dictionary')
  }

  function finishTraining() {
    if (done || saving) return
    advancingRef.current = true
    setFeedback(null)
    setDone(true)
    void persistCompletedSession(reviews)
  }

  if (studyKey !== currentStudyKey) {
    setStudyKey(currentStudyKey)
    setReviews([])
    setPersisted(false)
    setStarted(false)
    setCards([])
    setIndex(0)
    setAnswer('')
    setFeedback(null)
    setCorrectCount(0)
    setDone(false)
    setSaving(false)
    setSaveError(null)
    setRetry(false)
  }

  async function persistCompletedSession(sessionReviews: SessionReview[]) {
    if (persisted || persistingRef.current) return
    persistingRef.current = true
    setSaving(true)
    setSaveError(null)
    try {
      await recordReviews(sessionReviews)
      setPersisted(true)
    } catch (error) {
      console.error('Training results save failed', error)
      setSaveError(t('train.saveFailed'))
    } finally {
      persistingRef.current = false
      setSaving(false)
    }
  }

  function focusAnswer() {
    const input = answerRef.current
    if (!input || input.disabled) return
    input.focus({ preventScroll: true })
  }

  async function check() {
    const card = cards[index]
    if (!card || feedback || saving) return
    const similarity = scoreTranslation(card.expected, answer)
    const nextReviews = [...reviews, { entryId: card.entryId, similarity }]
    setFeedback({ similarity, expected: card.expected })
    if (similarity >= 0.8) {
      setCorrectCount((n) => n + 1)
      setAnswer(card.expected)
    }
    setReviews(nextReviews)
    focusAnswer()
    if (index + 1 >= cards.length) {
      await persistCompletedSession(nextReviews)
    }
  }

  function advance() {
    if (advancingRef.current) return
    advancingRef.current = true
    if (index + 1 >= cards.length) {
      setDone(true)
      return
    }
    setIndex((n) => n + 1)
    setAnswer('')
    setFeedback(null)
  }

  const card = cards[index]
  const sessionComplete = cards.length > 0 && reviews.length >= cards.length
  const showFinish = started && !done && !sessionComplete
  const answeredCorrectly = !!feedback && feedback.similarity >= 0.8
  const counter = t('train.counter', {
    correct: correctCount,
    wrong: Math.max(0, reviews.length - correctCount),
  })

  useEffect(() => {
    advancingRef.current = false
    allowLeaveRef.current = false
  }, [index, done, started])

  useEffect(() => {
    if (!started || done || !card) return
    focusAnswer()
  }, [started, done, card, index, feedback])

  useEffect(() => {
    if (!started || done) return
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null
      if (!target) return
      if (target.closest('#train-answer') || target.closest('.train-page .btn-primary')) {
        allowLeaveRef.current = false
        return
      }
      allowLeaveRef.current = true
    }
    document.addEventListener('pointerdown', onPointerDown, true)
    return () => document.removeEventListener('pointerdown', onPointerDown, true)
  }, [started, done])

  useEffect(() => {
    if (!feedback || done) return
    const delay = feedback.similarity >= 0.8 ? CORRECT_HOLD_MS : WRONG_HOLD_MS
    const timer = window.setTimeout(() => advance(), delay)
    return () => window.clearTimeout(timer)
  }, [feedback, done, index])

  const detailWord = selectedTraining?.items.find((item) => item.entry.id === detailWordId) ?? null
  const showList = cache !== undefined && !started
  const hard = hardWords(pool)
  const mistakes = reviews
    .filter((review) => review.similarity < 0.8)
    .map((review) => {
      const item = pool.find((row) => row.entry.id === review.entryId)
      const cardForReview = cards.find((row) => row.entryId === review.entryId)
      return {
        entryId: review.entryId,
        word: item?.entry.sourceText ?? cardForReview?.expected ?? '',
        translation: item?.translations.map((tr) => tr.translationText).join('; ') ?? cardForReview?.prompt ?? '',
      }
    })
    .filter((row) => row.word)

  return (
    <PageShell title={t('train.title')} className="train-page">
      {showList && !selectedTraining && availableLangs.length > 0 ? (
        <div className="field">
          <label className="sr-only" htmlFor="train-lang">
            {t('dict.sourceLang')}
          </label>
          <LangSelect id="train-lang" value={sourceLang} only={availableLangs} onChange={chooseLanguage} />
        </div>
      ) : null}
      {cache === undefined ? (
        <p className="meta">{t('common.loading')}</p>
      ) : pool.length === 0 ? (
        <div className="empty">
          <h2>{t('train.needWords')}</h2>
        </div>
      ) : !started && selectedTraining ? (
        <div className="train-detail">
          <button type="button" className="train-back" onClick={() => setParams({ lang: sourceLang })}>
            ‹ {t('train.back')}
          </button>
          <div className="train-detail-head">
            <h2 className="train-detail-title">{selectedTraining.name}</h2>
            <div className="train-detail-score">
              <Score value={selectedTraining.items.length ? averageKnowledge(selectedTraining.items) : null} />
              <span className="train-detail-caption">{t('train.average')}</span>
            </div>
          </div>
          {trainingError ? <p className="auth-error-inline">{trainingError}</p> : null}
          {selectedTraining.items.length ? (
            <div className="dict-list">
              {selectedTraining.items.map((item) => (
                <button
                  key={item.entry.id}
                  type="button"
                  className="dict-item train-row"
                  onClick={() => {
                    setTrainingError(null)
                    setDetailWordId(item.entry.id)
                  }}
                >
                  <span className="dict-word">{item.entry.sourceText}</span>
                  <Score value={item.entry.knowledgeScore} />
                </button>
              ))}
            </div>
          ) : (
            <div className="empty">
              <h2>{t('train.emptySet')}</h2>
              <button type="button" className="btn btn-secondary" onClick={openDictionary}>
                {t('train.addWords')}
              </button>
            </div>
          )}
          <button
            type="button"
            className="btn btn-primary train-start"
            disabled={selectedTraining.items.length === 0}
            onClick={() => start(selectedTraining.items)}
          >
            {t('train.start')}
          </button>
        </div>
      ) : !started ? (
        <div className="stack">
          <div className="dict-list">
            <button type="button" className="dict-item train-row" onClick={() => start(pool)}>
              <span className="dict-word">{t('train.allWords')}</span>
              <Score value={averageKnowledge(pool)} />
            </button>
            <button
              type="button"
              className="dict-item train-row"
              disabled={hard.length === 0}
              onClick={() => start(hard)}
            >
              <span className="dict-word">{t('train.hardWords')}</span>
              <Score value={hard.length ? averageKnowledge(hard) : null} />
            </button>
            {trainings.map((training) => (
              <button
                key={training.id}
                type="button"
                className="dict-item train-row"
                onClick={() => {
                  setTrainingError(null)
                  setParams({ lang: sourceLang, set: training.id })
                  window.scrollTo(0, 0)
                }}
              >
                <span className="dict-word">{training.name}</span>
                <Score value={training.items.length ? averageKnowledge(training.items) : null} />
              </button>
            ))}
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-block"
            onClick={() => {
              setTrainingName('')
              setTrainingError(null)
              setCreating(true)
            }}
          >
            {t('train.add')}
          </button>
        </div>
      ) : done ? (
        <div className="empty train-done">
          <h2>{retry ? t('train.retryDone') : t('train.done')}</h2>
          <p>{counter}</p>
          {saveError ? <p className="meta">{saveError}</p> : null}
          {saveError ? (
            <button
              type="button"
              className="btn btn-secondary"
              style={{ marginTop: 16 }}
              disabled={saving}
              onClick={() => void persistCompletedSession(reviews)}
            >
              {t('train.retrySave')}
            </button>
          ) : null}
          {!retry && mistakes.length ? (
            <div className="mistake-block">
              <h3 className="section-title">{t('train.mistakes')}</h3>
              <ul className="mistake-list">
                {mistakes.map((row) => (
                  <li key={row.entryId}>
                    <span className="dict-word">{row.word}</span>
                    {row.translation ? <span className="dict-translation"> — {row.translation}</span> : null}
                  </li>
                ))}
              </ul>
              <p className="train-retry-ask">{t('train.retryAsk')}</p>
              <button type="button" className="btn btn-primary" disabled={saving} onClick={startMistakes}>
                {t('train.retryYes')}
              </button>
            </div>
          ) : null}
          <button
            type="button"
            className="btn btn-secondary"
            style={{ marginTop: 16 }}
            disabled={saving}
            onClick={resetSession}
          >
            {retry ? t('train.back') : t('train.again')}
          </button>
        </div>
      ) : card ? (
        <div className="stack">
          <p className="meta train-progress">{counter}</p>
          <article className="card">
            <p className="meta train-prompt-label">
              <span className="train-flag" aria-hidden="true">
                {LANG_FLAGS[sourceLang]}
              </span>
              {t('train.prompt', { lang: t(`langs.${sourceLang}`) })}
            </p>
            <h2 className="card-title train-prompt">{card.prompt}</h2>
          </article>
          <div className="field train-answer-field">
            <label htmlFor="train-answer">{t('train.answer')}</label>
            <input
              ref={answerRef}
              id="train-answer"
              className={feedback ? (answeredCorrectly ? 'is-ok' : 'is-bad') : undefined}
              value={answer}
              autoCapitalize="off"
              autoCorrect="off"
              autoComplete="off"
              spellCheck={false}
              readOnly={!!feedback}
              onChange={(e) => setAnswer(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  if (!feedback) void check()
                }
              }}
              onBlur={() => {
                if (allowLeaveRef.current || done) return
                window.requestAnimationFrame(() => focusAnswer())
              }}
            />
          </div>
          {saveError ? <p className="meta">{saveError}</p> : null}
          {feedback && !answeredCorrectly ? (
            <p className="train-expected" role="status">
              {feedback.expected}
            </p>
          ) : !feedback ? (
            <button
              type="button"
              className="btn btn-primary btn-block"
              disabled={!answer.trim() || saving}
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => void check()}
            >
              {t('train.check')}
            </button>
          ) : (
            <div className="train-feedback-slot" aria-hidden="true" />
          )}
          {showFinish ? (
            <button
              type="button"
              className="btn btn-secondary btn-block train-finish"
              disabled={saving}
              onPointerDown={() => {
                allowLeaveRef.current = true
              }}
              onClick={finishTraining}
            >
              {t('train.finish')}
            </button>
          ) : null}
        </div>
      ) : null}

      {creating
        ? createPortal(
            <div
              className="sheet"
              role="dialog"
              aria-modal="true"
              aria-label={t('train.add')}
              onClick={() => setCreating(false)}
            >
              <form
                className="sheet-panel"
                onClick={(e) => e.stopPropagation()}
                onSubmit={(e) => {
                  e.preventDefault()
                  void submitTraining()
                }}
              >
                <div className="sheet-header">
                  <h2 className="section-title">{t('train.add')}</h2>
                  <button
                    type="button"
                    className="sheet-close"
                    onClick={() => setCreating(false)}
                    aria-label={t('common.cancel')}
                  >
                    ×
                  </button>
                </div>
                <div className="field sheet-field">
                  <label htmlFor="new-training-name">{t('dict.trainingName')}</label>
                  <input
                    id="new-training-name"
                    value={trainingName}
                    autoFocus
                    maxLength={80}
                    onChange={(e) => setTrainingName(e.target.value)}
                  />
                </div>
                <p className="meta" style={{ margin: 0 }}>
                  {t('train.addWordsHint')}
                </p>
                {trainingError ? (
                  <p className="auth-error-inline" role="alert" style={{ margin: 0 }}>
                    {trainingError}
                  </p>
                ) : null}
                <button type="submit" className="btn btn-primary btn-block" disabled={trainingBusy || !trainingName.trim()}>
                  {t('train.addWords')}
                </button>
              </form>
            </div>,
            document.body,
          )
        : null}

      {detailWord && selectedTraining
        ? createPortal(
            <div
              className="sheet"
              role="dialog"
              aria-modal="true"
              aria-label={detailWord.entry.sourceText}
              onClick={() => setDetailWordId(null)}
            >
              <div className="sheet-panel" onClick={(e) => e.stopPropagation()}>
                <div className="sheet-header">
                  <h2 className="section-title">{detailWord.entry.sourceText}</h2>
                  <button
                    type="button"
                    className="sheet-close"
                    onClick={() => setDetailWordId(null)}
                    aria-label={t('common.cancel')}
                  >
                    ×
                  </button>
                </div>
                <p className="study-translation" style={{ margin: 0 }}>
                  {detailWord.translations.map((tr) => tr.translationText).join('; ')}
                </p>
                <p style={{ margin: 0 }}>
                  {t('train.knowledge')}: <Score value={detailWord.entry.knowledgeScore} />
                </p>
                <button
                  type="button"
                  className="btn btn-danger btn-block"
                  onClick={() => {
                    setDetailWordId(null)
                    setTrainingError(null)
                    void removeEntryFromTraining(selectedTraining.id, detailWord.entry.id).catch((error) => {
                      console.error('Training removal failed', error)
                      setTrainingError(t('dict.trainingFailed'))
                    })
                  }}
                >
                  {t('train.exclude')}
                </button>
              </div>
            </div>,
            document.body,
          )
        : null}
    </PageShell>
  )
}
