import { useTranslation } from 'react-i18next'
import { LangSelect } from '../components/LangSelect'
import { PageShell } from '../components/AppHeader'
import { useAuthStore } from '../store/authStore'
import { useSettingsStore } from '../store/settingsStore'

export function SettingsPage() {
  const { t } = useTranslation()
  const busy = useAuthStore((s) => s.busy)
  const error = useAuthStore((s) => s.error)
  const signOut = useAuthStore((s) => s.signOut)
  const language = useSettingsStore((s) => s.language)
  const setLanguage = useSettingsStore((s) => s.setLanguage)
  const theme = useSettingsStore((s) => s.theme)
  const setTheme = useSettingsStore((s) => s.setTheme)

  return (
    <PageShell title={t('settings.title')}>
      <div className="field">
        <label htmlFor="ui-lang">{t('language.title')}</label>
        <LangSelect id="ui-lang" value={language} onChange={(lang) => void setLanguage(lang)} />
        <p className="field-hint">{t('language.hint')}</p>
      </div>

      <h2 className="section-title">{t('theme.title')}</h2>
      <div className="choice-row">
        <button
          type="button"
          className={`btn ${theme === 'light' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => void setTheme('light')}
        >
          {t('theme.light')}
        </button>
        <button
          type="button"
          className={`btn ${theme === 'dark' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => void setTheme('dark')}
        >
          {t('theme.dark')}
        </button>
      </div>

      {error ? (
        <p className="auth-error-inline" role="alert">
          {error}
        </p>
      ) : null}

      <button
        type="button"
        className="btn btn-secondary btn-block"
        style={{ marginTop: 24 }}
        disabled={busy}
        onClick={() => void signOut()}
      >
        {t('auth.signOut')}
      </button>
    </PageShell>
  )
}
