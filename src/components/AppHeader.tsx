import type { ReactNode } from 'react'
import { NavLink } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useSettingsStore } from '../store/settingsStore'
import { lastStudyLang } from '../utils/languages'
import { AvatarButton } from './AvatarButton'

type Props = {
  title: string
  pageActions?: ReactNode
  className?: string
  children?: ReactNode
}

function BookIcon() {
  return (
    <svg className="header-icon" viewBox="0 0 24 24" aria-hidden="true" fill="none">
      <path
        d="M12 6.2c-1.6-1.3-3.7-2-6.2-2H4v13.4h1.8c2.5 0 4.6.7 6.2 2 1.6-1.3 3.7-2 6.2-2H20V4.2h-1.8c-2.5 0-4.6.7-6.2 2Z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path d="M12 6.2v13.4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  )
}

function BrainIcon() {
  return (
    <svg className="header-icon" viewBox="0 0 24 24" aria-hidden="true" fill="none">
      <path
        d="M12 5a3 3 0 1 0-5.997.125 4 4 0 0 0-2.526 5.77 4 4 0 0 0 .556 6.588A4 4 0 1 0 12 18Z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path
        d="M12 5a3 3 0 1 1 5.997.125 4 4 0 0 1 2.526 5.77 4 4 0 0 1-.556 6.588A4 4 0 1 1 12 18Z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path d="M12 5v13" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M8.2 10.2c.8.4 1.5 1.2 1.8 2.2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M15.8 10.2c-.8.4-1.5 1.2-1.8 2.2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  )
}

function BulbIcon() {
  return (
    <svg className="header-icon" viewBox="0 0 24 24" aria-hidden="true" fill="none">
      <path
        d="M9.5 16.5v-1.2c0-.7-.3-1.3-.8-1.8A4.8 4.8 0 1 1 15.3 13.5c-.5.5-.8 1.1-.8 1.8v1.2Z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path d="M10 19.5h4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path
        d="M12 1.5v1.3M4.6 4.6l.9.9M19.4 4.6l-.9.9M2.2 10.5h1.3M20.5 10.5h1.3"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  )
}

function GearIcon() {
  return (
    <svg className="header-icon" viewBox="0 0 24 24" aria-hidden="true" fill="none">
      <circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="1.8" />
      <path
        d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9c.3.6.9 1 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export function AppHeader({ title, pageActions }: Omit<Props, 'children' | 'className'>) {
  const { t } = useTranslation()
  const nativeLang = useSettingsStore((s) => s.language)
  const trainLang = lastStudyLang(nativeLang)

  return (
    <header className="app-header">
      <div className="app-header-bar">
        <AvatarButton />
        <span className="app-header-brand">{title}</span>
        <div className="app-header-actions">
          <NavLink
            to="/"
            end
            className={({ isActive }) => `icon-btn ${isActive ? 'icon-btn-accent' : ''}`}
            title={t('nav.translate')}
            aria-label={t('nav.translate')}
          >
            ⇄
          </NavLink>
          <NavLink
            to="/dictionary"
            className={({ isActive }) => `icon-btn ${isActive ? 'icon-btn-accent' : ''}`}
            title={t('nav.dictionary')}
            aria-label={t('nav.dictionary')}
          >
            <BookIcon />
          </NavLink>
          <NavLink
            to={`/study?lang=${trainLang}`}
            className={({ isActive }) => `icon-btn ${isActive ? 'icon-btn-accent' : ''}`}
            title={t('nav.study')}
            aria-label={t('nav.study')}
          >
            <BulbIcon />
          </NavLink>
          <NavLink
            to={`/train?lang=${trainLang}`}
            className={({ isActive }) => `icon-btn ${isActive ? 'icon-btn-accent' : ''}`}
            title={t('nav.train')}
            aria-label={t('nav.train')}
          >
            <BrainIcon />
          </NavLink>
          <NavLink
            to="/settings"
            className={({ isActive }) => `icon-btn ${isActive ? 'icon-btn-accent' : ''}`}
            title={t('nav.settings')}
            aria-label={t('nav.settings')}
          >
            <GearIcon />
          </NavLink>
        </div>
      </div>
      {pageActions ? <div className="page-actions">{pageActions}</div> : null}
    </header>
  )
}

export function PageShell({ title, pageActions, className, children }: Props) {
  return (
    <div className={className ? `app-shell ${className}` : 'app-shell'}>
      <AppHeader title={title} pageActions={pageActions} />
      <h1 className="page-title">{title}</h1>
      {children}
    </div>
  )
}
