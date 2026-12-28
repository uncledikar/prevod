import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { loadDictionaries, recordReviews, studyItemsFor } from '../api/dictionaries'
import { PageShell } from '../components/AppHeader'
import { useLiveData } from '../hooks/useLiveData'
import { useTrainKeyboardLock } from '../hooks/useTrainKeyboardLock'
import { useAuthStore } from '../store/authStore'
import { useSettingsStore } from '../store/settingsStore'
import { isLang, lastStudyLang, LANG_FLAGS, rememberStudyLang } from '../utils/languages'
import { patchUiSession, readStudyUi, readTrainUi, studiedIds } from '../utils/uiSession'
import { scoreTranslation } from '../utils/scoring'
import {
  pickTrainingItems,
  promptTranslation,
  trainSessionOptions,
  type TrainOption,
} from '../utils/training'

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
  const [params] = useSearchParams()
  const langParam = params.get('lang')
  const sourceLang = isLang(langParam) && langParam !== nativeLang ? langParam : lastStudyLang(nativeLang)
  const restored = readTrainUi(userId, nativeLang, sourceLang)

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
  const options = useMemo(
    () => trainSessionOptions(pool, studiedIds(readStudyUi(userId, nativeLang, sourceLang))),
    [pool, userId, nativeLang, sourceLang],
  )
  const primaryOption = options.find((option) => option.items.length > 0)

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
  const [studyKey, setStudyKey] = useState(`${nativeLang}:${sourceLang}`)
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
  }

  function start(option: TrainOption) {
    const nextCards: SessionCard[] = pickTrainingItems(option.items).map((item) => ({
      entryId: item.entry.id,
      prompt: promptTranslation(item),
      expected: item.entry.sourceText,
    }))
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

  return (
    <PageShell title={t('train.title')} className="train-page">
      {cache === undefined ? (
        <p className="meta">{t('common.loading')}</p>
      ) : pool.length === 0 ? (
        <div className="empty">
          <h2>{t('train.needWords')}</h2>
        </div>
      ) : !started ? (
        <div className="stack">
          {options.map((option) => (
            <button
              key={option.kind}
              type="button"
              className={`btn btn-block train-option ${option === primaryOption ? 'btn-primary' : 'btn-secondary'}`}
              disabled={option.items.length === 0}
              onClick={() => start(option)}
            >
              {option.kind === 'studied' ? t('train.studiedOnly') : t('train.wholeDictionary')}
            </button>
          ))}
        </div>
      ) : done ? (
        <div className="empty">
          <h2>{t('train.done')}</h2>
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
          <button
            type="button"
            className="btn btn-primary"
            style={{ marginTop: 16 }}
            disabled={saving}
            onClick={resetSession}
          >
            {t('train.again')}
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
    </PageShell>
  )
}
