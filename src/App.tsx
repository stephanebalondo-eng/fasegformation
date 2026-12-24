import { lazy, Suspense } from "react";
import { Route, Routes } from "react-router-dom";
import { GuestLayout, ProtectedLayout, RequireRole } from "./auth/AuthContext";
import PortalShell from "./components/PortalShell";
import PwaInstallPrompt from "./components/PwaInstallPrompt";
import { ACCESS_READ_ROLES, FINANCE_ROLES, PEDAGOGICAL_ROLES, SETTINGS_ROLES } from "./lib/roles";

const LoginPage = lazy(() => import("./pages/LoginPage"));
const PublicTrainingPage = lazy(() => import("./pages/PublicTrainingPage"));
const PublicEnrollmentPage = lazy(() => import("./pages/PublicEnrollmentPage"));
const LeadershipPage = lazy(() => import("./pages/LeadershipPage"));
const RegisterPage = lazy(() => import("./pages/RegisterPage"));
const ForgotPasswordPage = lazy(() => import("./pages/ForgotPasswordPage"));
const ResetPasswordPage = lazy(() => import("./pages/ResetPasswordPage"));
const NotFoundPage = lazy(() => import("./pages/NotFoundPage"));
const DashboardPage = lazy(() => import("./pages/DashboardPage"));
const AccessPage = lazy(() => import("./pages/AccessPage"));
const FormationsPage = lazy(() => import("./pages/FormationsPage"));
const FinancesPage = lazy(() => import("./pages/FinancesPage"));
const ReportsPage = lazy(() => import("./pages/ReportsPage"));
const SettingsPage = lazy(() => import("./pages/SettingsPage"));

export default function App() {
  return (
    <>
      <PwaInstallPrompt />
      <Suspense fallback={<div className="route-loading" role="status">Chargement de votre espace…</div>}>
        <Routes>
          <Route path="/" element={<PublicTrainingPage />} />
          <Route path="/inscription" element={<PublicEnrollmentPage />} />
          <Route path="/equipe-dirigeante" element={<LeadershipPage />} />
          <Route path="/login" element={<GuestLayout><LoginPage /></GuestLayout>} />
          <Route path="/register" element={<GuestLayout><RegisterPage /></GuestLayout>} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route element={<ProtectedLayout />}>
            <Route element={<PortalShell />}>
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/admin/access" element={<RequireRole roles={[...ACCESS_READ_ROLES]}><AccessPage /></RequireRole>} />
              <Route path="/admin/formations" element={<RequireRole roles={[...PEDAGOGICAL_ROLES]}><FormationsPage /></RequireRole>} />
              <Route path="/admin/finances" element={<RequireRole roles={[...FINANCE_ROLES]}><FinancesPage /></RequireRole>} />
              <Route path="/admin/reports" element={<ReportsPage />} />
              <Route path="/admin/settings" element={<RequireRole roles={[...SETTINGS_ROLES]}><SettingsPage /></RequireRole>} />
            </Route>
          </Route>
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Suspense>
    </>
  );
}
