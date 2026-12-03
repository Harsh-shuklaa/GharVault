import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import { PWAInstallProvider } from './context/PWAInstallContext';
import { PushNotificationProvider } from './context/PushNotificationContext';

import ProtectedRoute from './components/auth/ProtectedRoute';
import AppLayout from './components/layout/AppLayout';

// Route-level Code Splitting for fast initial load
const LandingPage = lazy(() => import('./pages/LandingPage'));
const LoginPage = lazy(() => import('./pages/LoginPage'));
const AuthCallbackPage = lazy(() => import('./pages/AuthCallbackPage'));
const FamilySetupPage = lazy(() => import('./pages/FamilySetupPage'));
const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const VaultPage = lazy(() => import('./pages/VaultPage'));
const DocumentUploadPage = lazy(() => import('./pages/DocumentUploadPage'));
const DocumentPreviewPage = lazy(() => import('./pages/DocumentPreviewPage'));
const FamilyDirectoryPage = lazy(() => import('./pages/FamilyDirectoryPage'));
const MemberProfilePage = lazy(() => import('./pages/MemberProfilePage'));
const CategoriesPage = lazy(() => import('./pages/CategoriesPage'));
const ActivityAuditPage = lazy(() => import('./pages/ActivityAuditPage'));
const PermissionsMatrixPage = lazy(() => import('./pages/PermissionsMatrixPage'));
const BreakGlassPage = lazy(() => import('./pages/BreakGlassPage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));
const NotificationsPage = lazy(() => import('./pages/NotificationsPage'));
const GasTrackerPage = lazy(() => import('./pages/GasTrackerPage'));
const PublicShareViewPage = lazy(() => import('./pages/PublicShareViewPage'));

function PageFallback() {
  return (
    <div className="min-h-[60vh] flex items-center justify-center">
      <div className="w-7 h-7 rounded-full border-2 border-emerald-500/30 border-t-emerald-500 animate-spin" />
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <ToastProvider>
          <PWAInstallProvider>
            <PushNotificationProvider>
              <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
                <Suspense fallback={<PageFallback />}>
                  <Routes>
                {/* Public Landing, Auth & Safe Share */}
                <Route path="/" element={<LandingPage />} />
                <Route path="/auth/login" element={<LoginPage />} />
                <Route path="/auth/callback" element={<AuthCallbackPage />} />
                <Route path="/share/:token" element={<PublicShareViewPage />} />

                {/* Protected Routes (Strictly blocked if unauthenticated) */}
                <Route element={<ProtectedRoute />}>
                  <Route path="/family/setup" element={<FamilySetupPage />} />
                  <Route path="/family/join" element={<FamilySetupPage />} />

                  <Route element={<AppLayout />}>
                    <Route path="/dashboard" element={<DashboardPage />} />
                    <Route path="/vault" element={<VaultPage />} />
                    <Route path="/vault/upload" element={<DocumentUploadPage />} />
                    <Route path="/vault/documents/:id" element={<DocumentPreviewPage />} />
                    <Route path="/family" element={<FamilyDirectoryPage />} />
                    <Route path="/family/:memberId" element={<MemberProfilePage />} />
                    <Route path="/categories" element={<CategoriesPage />} />
                    <Route path="/activity" element={<ActivityAuditPage />} />
                    <Route path="/permissions" element={<PermissionsMatrixPage />} />
                    <Route path="/break-glass" element={<BreakGlassPage />} />
                    <Route path="/settings" element={<SettingsPage />} />
                    <Route path="/notifications" element={<NotificationsPage />} />
                    <Route path="/gas" element={<GasTrackerPage />} />
                  </Route>
                </Route>

                {/* Catch-all */}
                <Route path="*" element={<Navigate to="/" replace />} />
                  </Routes>
                </Suspense>
              </BrowserRouter>
            </PushNotificationProvider>
          </PWAInstallProvider>
        </ToastProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}
