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
import { patchUiSession, readTrainUi } from '../utils/uiSession'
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
  const options = useMemo(() => trainSessionOptions(pool.length), [pool.length])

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
  const [aborted, setAborted] = useState(() => restored?.aborted ?? false)
  const onlyOneOption = options.length === 1
  const currentStudyKey = `${nativeLang}:${sourceLang}`
  const answerRef = useRef<HTMLInputElement>(null)
  const allowLeaveRef = useRef(false)
  const advancingRef = useRef(false)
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
        aborted,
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
    aborted,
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
    setAborted(false)
  }

  function cardsFor(nextLength: number): SessionCard[] {
    return pickTrainingItems(pool, nextLength).map((item) => ({
      entryId: item.entry.id,
      prompt: promptTranslation(item),
      expected: item.entry.sourceText,
    }))
  }

  function start(nextLength: number) {
    const nextCards = cardsFor(nextLength)
    setReviews([])
    setPersisted(false)
    setStarted(true)
    setCards(nextCards)
    setIndex(0)
    setAnswer('')
    setFeedback(null)
    setCorrectCount(0)
    setDone(nextCards.length === 0)
    setSaving(false)
    setSaveError(null)
    setAborted(false)
  }

  function restartOrChoose() {
    if (onlyOneOption) start(options[0].length)
    else resetSession()
  }

  function finishTraining() {
    if (onlyOneOption) {
      setAborted(true)
      setDone(true)
      setSaveError(null)
      return
    }
    resetSession()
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
    setAborted(false)
  } else if (cache !== undefined && onlyOneOption && pool.length > 0 && !started && !done) {
    const nextCards = cardsFor(options[0].length)
    setReviews([])
    setPersisted(false)
    setStarted(true)
    setCards(nextCards)
    setIndex(0)
    setAnswer('')
    setFeedback(null)
    setCorrectCount(0)
    setDone(nextCards.length === 0)
    setSaving(false)
    setSaveError(null)
    setAborted(false)
  }

  async function persistCompletedSession(sessionReviews: SessionReview[]) {
    if (persisted) return
    setSaving(true)
    setSaveError(null)
    try {
      await recordReviews(sessionReviews)
      setPersisted(true)
    } catch (error) {
      console.error('Training results save failed', error)
      setSaveError(t('train.saveFailed'))
    } finally {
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

  function optionLabel(option: TrainOption): string {
    if (option.kind === 'single') return t('train.single')
    if (option.kind === 'short') return t('train.short')
    if (option.kind === 'optimal') return t('train.optimal')
    return t('train.full', { count: option.length })
  }

  function isPrimaryOption(option: TrainOption, all: TrainOption[]): boolean {
    if (all.length === 1) return true
    if (option.kind === 'optimal') return true
    return all.length === 2 && option.kind === 'full'
  }

  const card = cards[index]
  const sessionComplete = cards.length > 0 && reviews.length >= cards.length
  const showFinish = started && !done && !sessionComplete
  const answeredCorrectly = !!feedback && feedback.similarity >= 0.8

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
        options.length > 1 ? (
          <div className="stack">
            <p className="field-label">{t('train.pickLength')}</p>
            {options.map((option) => (
              <button
                key={option.kind}
                type="button"
                className={`btn btn-block ${isPrimaryOption(option, options) ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => start(option.length)}
              >
                {optionLabel(option)}
              </button>
            ))}
          </div>
        ) : (
          <p className="meta">{t('common.loading')}</p>
        )
      ) : done ? (
        <div className="empty">
          <h2>{t('train.done')}</h2>
          <p>{t('train.score', { correct: correctCount, total: cards.length })}</p>
          {!aborted && saveError ? <p className="meta">{saveError}</p> : null}
          {!aborted && saveError ? (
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
            onClick={restartOrChoose}
          >
            {t('train.again')}
          </button>
        </div>
      ) : card ? (
        <div className="stack">
          <p className="meta train-progress">{t('train.progress', { current: index + 1, total: cards.length })}</p>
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
