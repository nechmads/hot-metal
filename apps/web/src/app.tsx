import { BrowserRouter, Routes, Route, Navigate } from 'react-router'
import { AnalyticsProviderWrapper } from '@/providers/AnalyticsProviderWrapper'
import { ProtectedRoute } from '@/components/auth/ProtectedRoute'
import { DashboardV2Route } from '@/components/auth/DashboardV2Route'
import { LandingPage } from '@/pages/LandingPage'
import { SignInPage } from '@/pages/SignInPage'
import { SignUpPage } from '@/pages/SignUpPage'
import { FaqPage } from '@/pages/FaqPage'
import { AboutPage } from '@/pages/AboutPage'
import { PrivacyPage } from '@/pages/PrivacyPage'
import { TermsPage } from '@/pages/TermsPage'
import { BlogPage } from '@/pages/BlogPage'
import { PricingPage } from '@/pages/PricingPage'
import { AgentsPage } from '@/pages/AgentsPage'
import { AnalyzePage } from '@/pages/AnalyzePage'
import { AnalyzeReportPage } from '@/pages/AnalyzeReportPage'
import { McpConsentPage } from '@/pages/McpConsentPage'

export default function App() {
  return (
    <BrowserRouter>
      <AnalyticsProviderWrapper>
      <Routes>
        {/* Public routes */}
        <Route path="/" element={<LandingPage />} />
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
        <Route path="/analyze" element={<AnalyzePage />} />
        <Route path="/analyze/reports/:reportId" element={<AnalyzeReportPage />} />

        <Route path="/connect/mcp" element={<ProtectedRoute><McpConsentPage /></ProtectedRoute>} />

        {/* The dashboard. Its pages are routed inside V2App, relative to this mount. */}
        <Route path="/dashboard/*" element={<ProtectedRoute><DashboardV2Route /></ProtectedRoute>} />

        {/* Catch-all: redirect to landing */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </AnalyticsProviderWrapper>
    </BrowserRouter>
  )
}
