import { lazy, Suspense } from "react";
import { Outlet, Route, Routes } from "react-router-dom";
import AppCredits from "./components/AppCredits";
import { GuestLayout, ProtectedLayout, RequireRole } from "./auth/AuthContext";
import PortalShell from "./components/PortalShell";
import PwaInstallPrompt from "./components/PwaInstallPrompt";
import PublicMobileNavigation from "./components/PublicMobileNavigation";
import { ACCESS_READ_ROLES, ACTIVITY_READ_ROLES, BOKOLA_READ_ROLES, CALL_READ_ROLES, COMMUNITY_READ_ROLES, DOCUMENT_READ_ROLES, FINANCE_ROLES, INITIATIVE_READ_ROLES, NEWS_READ_ROLES, PARTNER_READ_ROLES, PEDAGOGICAL_ROLES, SERVICE_READ_ROLES, SETTINGS_ROLES } from "./lib/roles";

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
const ProfilePage = lazy(() => import("./pages/ProfilePage"));
const ActivitiesPage = lazy(() => import("./pages/ActivitiesPage"));
const InitiativesPage = lazy(() => import("./pages/InitiativesPage"));
const PartnersPage = lazy(() => import("./pages/PartnersPage"));
const CallsPage = lazy(() => import("./pages/CallsPage"));
const NewsPage = lazy(() => import("./pages/NewsPage"));
const DocumentsPage = lazy(() => import("./pages/DocumentsPage"));
const ServicesPage = lazy(() => import("./pages/ServicesPage"));
const CommunityPage = lazy(() => import("./pages/CommunityPage"));
const PublicCallsPage = lazy(() => import("./pages/PublicCallsPage"));
const PublicNewsPage = lazy(() => import("./pages/PublicNewsPage"));
const PublicDocumentsPage = lazy(() => import("./pages/PublicDocumentsPage"));
const PublicServicesPage = lazy(() => import("./pages/PublicServicesPage"));
const PublicCommunityPage = lazy(() => import("./pages/PublicCommunityPage"));
const PublicBokolaPage = lazy(() => import("./pages/PublicBokolaPage"));
const BokolaBusinessPage = lazy(() => import("./pages/BokolaBusinessPage"));
const PublicNewsDetailPage = lazy(() =>
  import("./pages/PublicNewsPage").then((module) => ({ default: module.PublicNewsDetailPage })),
);
const PublicDocumentDetailPage = lazy(() =>
  import("./pages/PublicDocumentsPage").then((module) => ({ default: module.PublicDocumentDetailPage })),
);
const PublicServiceDetailPage = lazy(() =>
  import("./pages/PublicServicesPage").then((module) => ({ default: module.PublicServiceDetailPage })),
);
const PublicCallApplicationPage = lazy(() =>
  import("./pages/PublicCallsPage").then((module) => ({ default: module.PublicCallApplicationPage })),
);

function PublicSiteLayout() {
  return (
    <>
      <Outlet />
      <AppCredits />
      <PublicMobileNavigation />
    </>
  );
}

export default function App() {
  return (
    <>
      <PwaInstallPrompt />
      <Suspense fallback={<div className="route-loading" role="status">Chargement de votre espace…</div>}>
        <Routes>
          <Route element={<PublicSiteLayout />}>
            <Route path="/" element={<PublicTrainingPage />} />
            <Route path="/inscription" element={<PublicEnrollmentPage />} />
            <Route path="/equipe-dirigeante" element={<LeadershipPage />} />
            <Route path="/appels" element={<PublicCallsPage />} />
            <Route path="/appels/:reference" element={<PublicCallApplicationPage />} />
            <Route path="/actualites" element={<PublicNewsPage />} />
            <Route path="/actualites/:slug" element={<PublicNewsDetailPage />} />
            <Route path="/documents" element={<PublicDocumentsPage />} />
            <Route path="/documents/:slug" element={<PublicDocumentDetailPage />} />
            <Route path="/services" element={<PublicServicesPage />} />
            <Route path="/services/:slug" element={<PublicServiceDetailPage />} />
            <Route path="/communauté" element={<PublicCommunityPage />} />
            <Route path="/bokola-business" element={<PublicBokolaPage />} />
          </Route>
          <Route path="/login" element={<GuestLayout><LoginPage /></GuestLayout>} />
          <Route path="/register" element={<GuestLayout><RegisterPage /></GuestLayout>} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route element={<ProtectedLayout />}>
            <Route element={<PortalShell />}>
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/admin/profile" element={<ProfilePage />} />
              <Route path="/admin/activities" element={<RequireRole roles={ACTIVITY_READ_ROLES}><ActivitiesPage /></RequireRole>} />
              <Route path="/admin/initiatives" element={<RequireRole roles={INITIATIVE_READ_ROLES}><InitiativesPage /></RequireRole>} />
              <Route path="/admin/partners" element={<RequireRole roles={[...PARTNER_READ_ROLES]}><PartnersPage /></RequireRole>} />
              <Route path="/admin/calls" element={<RequireRole roles={[...CALL_READ_ROLES]}><CallsPage /></RequireRole>} />
              <Route path="/admin/news" element={<RequireRole roles={[...NEWS_READ_ROLES]}><NewsPage /></RequireRole>} />
              <Route path="/admin/documents" element={<RequireRole roles={[...DOCUMENT_READ_ROLES]}><DocumentsPage /></RequireRole>} />
              <Route path="/admin/services" element={<RequireRole roles={[...SERVICE_READ_ROLES]}><ServicesPage /></RequireRole>} />
              <Route path="/admin/community" element={<RequireRole roles={[...COMMUNITY_READ_ROLES]}><CommunityPage /></RequireRole>} />
              <Route path="/admin/bokola-business" element={<RequireRole roles={[...BOKOLA_READ_ROLES]}><BokolaBusinessPage /></RequireRole>} />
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
