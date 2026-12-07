import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext'
import { GroupProvider } from './context/GroupContext'
import Login from './pages/auth/Login'
import Signup from './pages/auth/Signup'
import ForgotPassword from './pages/auth/ForgotPassword'
import ResetPassword from './pages/auth/ResetPassword'
import InviteAccept from './pages/auth/InviteAccept'
import GroupSelector from './pages/home/GroupSelector'
import HomePage from './pages/home/HomePage'
import TrophyRoomPage from './pages/home/TrophyRoomPage'
import CareerPage from './pages/home/CareerPage'
import TripWizard from './pages/onboarding/TripWizard'
import TripDashboard from './pages/dashboard/TripDashboard'
import JoinTrip from './pages/JoinTrip'
import ProfilePage from './pages/ProfilePage'
import AppShell from './components/layout/AppShell'
import LegalPage from './pages/legal/LegalPage'

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <GroupProvider>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/signup" element={<Signup />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route path="/invite/:token" element={<InviteAccept />} />
            <Route path="/join/:inviteToken" element={<JoinTrip />} />
            <Route path="/terms" element={<LegalPage doc="terms" />} />
            <Route path="/privacy" element={<LegalPage doc="privacy" />} />
            <Route element={<AppShell />}>
              <Route path="/groups" element={<GroupSelector />} />
              <Route path="/home" element={<HomePage />} />
              <Route path="/trophies" element={<TrophyRoomPage />} />
              <Route path="/career" element={<CareerPage />} />
              <Route path="/group" element={<Navigate to="/career?view=group" replace />} />
              <Route path="/onboarding/trip" element={<TripWizard />} />
              <Route path="/dashboard" element={<TripDashboard />} />
              <Route path="/profile" element={<ProfilePage />} />
            </Route>
            <Route path="*" element={<Navigate to="/login" replace />} />
          </Routes>
        </GroupProvider>
      </AuthProvider>
    </BrowserRouter>
  )
}
