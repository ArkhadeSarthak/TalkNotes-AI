import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { AppLayout } from '../components/layout/AppLayout'
import { ProtectedRoute } from './ProtectedRoute'

const LoginPage = lazy(() => import('../pages/auth/LoginPage').then((m) => ({ default: m.LoginPage })))
const RegisterPage = lazy(() =>
  import('../pages/auth/RegisterPage').then((m) => ({ default: m.RegisterPage }))
)
const ForgotPasswordPage = lazy(() =>
  import('../pages/auth/ForgotPasswordPage').then((m) => ({ default: m.ForgotPasswordPage }))
)
const DashboardPage = lazy(() =>
  import('../pages/dashboard/DashboardPage').then((m) => ({ default: m.DashboardPage }))
)
const UploadPage = lazy(() => import('../pages/upload/UploadPage').then((m) => ({ default: m.UploadPage })))
const MeetingsListPage = lazy(() =>
  import('../pages/meetings/MeetingsListPage').then((m) => ({ default: m.MeetingsListPage }))
)
const MeetingWorkspacePage = lazy(() =>
  import('../pages/meetings/MeetingWorkspacePage').then((m) => ({ default: m.MeetingWorkspacePage }))
)
const AssistantPage = lazy(() =>
  import('../pages/assistant/AssistantPage').then((m) => ({ default: m.AssistantPage }))
)
const SearchPage = lazy(() => import('../pages/search/SearchPage').then((m) => ({ default: m.SearchPage })))
const VoicePage = lazy(() => import('../pages/voice/VoicePage').then((m) => ({ default: m.VoicePage })))
const SettingsPage = lazy(() =>
  import('../pages/settings/SettingsPage').then((m) => ({ default: m.SettingsPage }))
)

function RouteFallback() {
  return (
    <div className="flex min-h-[50vh] items-center justify-center">
      <div className="flex items-center gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-4 py-2.5 text-xs text-[var(--text-secondary)]">
        <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-[var(--color-purple)]" />
        <span>Loading TalkNotes workspace...</span>
      </div>
    </div>
  )
}

export function AppRouter() {
  return (
    <Suspense fallback={<RouteFallback />}>
      <Routes>
        {/* Public Auth Routes */}
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />

        {/* Authenticated Application Routes */}
        <Route
          element={
            <ProtectedRoute>
              <AppLayout />
            </ProtectedRoute>
          }
        >
          <Route path="/" element={<DashboardPage />} />
          <Route path="/upload" element={<UploadPage />} />
          <Route path="/meetings" element={<MeetingsListPage />} />
          <Route path="/meetings/:id" element={<MeetingWorkspacePage />} />
          <Route path="/assistant" element={<AssistantPage />} />
          <Route path="/search" element={<SearchPage />} />
          <Route path="/voice" element={<VoicePage />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Route>

        {/* Fallback */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  )
}
