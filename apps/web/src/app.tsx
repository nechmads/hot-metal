import { BrowserRouter, Routes, Route, Navigate } from 'react-router'
import { AnalyticsProviderWrapper } from '@/providers/AnalyticsProviderWrapper'
import { ProtectedRoute } from '@/components/auth/ProtectedRoute'
import { DashboardV2Route } from '@/components/auth/DashboardV2Route'
import { SignInPage } from '@/pages/SignInPage'
import { SignUpPage } from '@/pages/SignUpPage'
import { FaqPage } from '@/pages/FaqPage'
import { AboutPage } from '@/pages/AboutPage'
import { PrivacyPage } from '@/pages/PrivacyPage'
import { TermsPage } from '@/pages/TermsPage'
import { BlogPage } from '@/pages/BlogPage'
import { PricingPage } from '@/pages/PricingPage'
import { AnalyzePage } from '@/pages/AnalyzePage'
import { AnalyzeReportPage } from '@/pages/AnalyzeReportPage'
import { McpConsentRoute } from '@/components/auth/McpConsentRoute'
import { HomePage } from '@/marketing/HomePage'
import { CompaniesPage } from '@/marketing/CompaniesPage'
import { AgentsPage } from '@/marketing/AgentsPage'
import { ChatGptComparisonPage, GhostComparisonPage, MediumComparisonPage, SubstackComparisonPage, TypefullyComparisonPage } from '@/marketing/ComparisonPage'
// The marketing pages' stylesheet (scoped under `.mk`). Imported here rather than
// from the pages because the pre-render script loads them under Node, which
// cannot import CSS; this keeps it in the main bundle the pre-rendered HTML links.
import '@/marketing/marketing.css'

export default function App() {
  return (
    <BrowserRouter>
      <AnalyticsProviderWrapper>
      <Routes>
        {/* Public routes */}
        <Route path="/" element={<HomePage />} />
        <Route path="/companies/*" element={<CompaniesPage />} />
        <Route path="/sign-in/*" element={<SignInPage />} />
        <Route path="/sign-up/*" element={<SignUpPage />} />
        <Route path="/waitlist/*" element={<Navigate to="/sign-up" replace />} />
        <Route path="/faq/*" element={<FaqPage />} />
        <Route path="/about/*" element={<AboutPage />} />
        <Route path="/privacy/*" element={<PrivacyPage />} />
        <Route path="/terms/*" element={<TermsPage />} />
        <Route path="/blog/*" element={<BlogPage />} />
        <Route path="/pricing/*" element={<PricingPage />} />
        <Route path="/ai-agents/*" element={<AgentsPage />} />
        <Route path="/vs/substack" caseSensitive element={<SubstackComparisonPage />} />
        <Route path="/vs/chatgpt" caseSensitive element={<ChatGptComparisonPage />} />
        <Route path="/vs/ghost" caseSensitive element={<GhostComparisonPage />} />
        <Route path="/vs/medium" caseSensitive element={<MediumComparisonPage />} />
        <Route path="/vs/typefully" caseSensitive element={<TypefullyComparisonPage />} />
        <Route path="/analyze" element={<AnalyzePage />} />
        <Route path="/analyze/reports/:reportId" element={<AnalyzeReportPage />} />

        <Route path="/connect/mcp" element={<ProtectedRoute><McpConsentRoute /></ProtectedRoute>} />

        {/* The dashboard. Its pages are routed inside V2App, relative to this mount. */}
        <Route path="/dashboard/*" element={<ProtectedRoute><DashboardV2Route /></ProtectedRoute>} />

        {/* Catch-all: redirect to landing */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </AnalyticsProviderWrapper>
    </BrowserRouter>
  )
}
