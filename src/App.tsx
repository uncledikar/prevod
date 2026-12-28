import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { AuthGate } from './components/AuthGate'
import { BootSplash } from './components/BootSplash'
import { OfflineNotice } from './components/OfflineNotice'
import { RouteErrorBoundary } from './components/RouteErrorBoundary'
import { SessionKeeper } from './components/SessionKeeper'
import { useAuthStore } from './store/authStore'
import { hydrateDictionaryCache } from './api/dictionaryCache'

const TranslatePage = lazy(() =>
  import('./pages/TranslatePage').then((m) => ({ default: m.TranslatePage })),
)
const DictionaryPage = lazy(() =>
  import('./pages/DictionaryPage').then((m) => ({ default: m.DictionaryPage })),
)
const TrainPage = lazy(() => import('./pages/TrainPage').then((m) => ({ default: m.TrainPage })))
const StudyPage = lazy(() => import('./pages/StudyPage').then((m) => ({ default: m.StudyPage })))
const SettingsPage = lazy(() =>
  import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage })),
)

const basename = import.meta.env.BASE_URL.replace(/\/$/, '') || '/'

hydrateDictionaryCache()

function AppRoutes() {
  const location = useLocation()
  return (
    <RouteErrorBoundary key={location.pathname}>
      <Suspense fallback={<BootSplash />}>
        <Routes>
          <Route path="/" element={<TranslatePage />} />
          <Route path="/dictionary" element={<DictionaryPage />} />
          <Route path="/train" element={<TrainPage />} />
          <Route path="/study" element={<StudyPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </RouteErrorBoundary>
  )
}

export default function App() {
  const user = useAuthStore((s) => s.user)

  if (!user) {
    return <AuthGate />
  }

  return (
    <BrowserRouter basename={basename}>
      <SessionKeeper />
      <OfflineNotice />
      <AppRoutes />
    </BrowserRouter>
  )
}
