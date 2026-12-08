import type { ReactNode } from 'react';
import type { BankRole } from './api/types';
import { Navigate, Route, Routes } from 'react-router';
import { CorpLayout } from './layouts/CorpLayout';
import { TerminalLayout } from './layouts/TerminalLayout';
import { useAuth } from './lib/auth-context';
import { AlertsPage } from './pages/corp/AlertsPage';
import { FundPage } from './pages/corp/FundPage';
import { HomePage } from './pages/corp/HomePage';
import { MyInfoPage } from './pages/corp/MyInfoPage';
import { OrderDetailPage } from './pages/corp/OrderDetailPage';
import { OrderNewPage } from './pages/corp/OrderNewPage';
import { OrdersPage } from './pages/corp/OrdersPage';
import { AlertDetailPage } from './pages/bank/loan/AlertDetailPage';
import { EventsPage } from './pages/bank/loan/EventsPage';
import { LoanDashboardPage } from './pages/bank/loan/LoanDashboardPage';
import { LoanDetailPage } from './pages/bank/loan/LoanDetailPage';
import { LoanPendingPage } from './pages/bank/loan/LoanPendingPage';
import { LoansPage } from './pages/bank/loan/LoansPage';
import { PaymentDelaysPage } from './pages/bank/loan/PaymentDelaysPage';
import { RiskAlertsPage } from './pages/bank/loan/RiskAlertsPage';
import { AuditLogPage } from './pages/bank/ops/AuditLogPage';
import { OpsDashboardPage } from './pages/bank/ops/OpsDashboardPage';
import { SignupDetailPage } from './pages/bank/ops/SignupDetailPage';
import { SignupApprovalsPage } from './pages/bank/ops/SignupApprovalsPage';
import { SignupDecidedPage } from './pages/bank/ops/SignupDecidedPage';
import { TerminalChainPage } from './pages/bank/review/TerminalChainPage';
import { CompanyReviewLogsPage } from './pages/bank/review/CompanyReviewLogsPage';
import { CompanyReviewPage } from './pages/bank/review/CompanyReviewPage';
import { ReviewApplicationsPage } from './pages/bank/review/ReviewApplicationsPage';
import { ReviewDonePage } from './pages/bank/review/ReviewDonePage';
import { ReviewDashboardPage } from './pages/bank/review/ReviewDashboardPage';
import { ReviewDetailPage } from './pages/bank/review/ReviewDetailPage';
import { NoticesPage } from './pages/bank/NoticesPage';
import { LoginPage } from './pages/login/LoginPage';
import { SignupPage } from './pages/signup/SignupPage';

function RequireCorp({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  return user?.type === 'corp' ? children : <Navigate to="/login" replace />;
}

/** 해당 역할의 은행 직원만 들어올 수 있습니다. */
function RequireBank({ role, children }: { role: BankRole; children: ReactNode }) {
  const { user } = useAuth();
  return user?.type === 'bank' && user.role === role ? (
    children
  ) : (
    <Navigate to="/login?type=bank" replace />
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/signup" element={<SignupPage />} />
      <Route
        path="/corp"
        element={
          <RequireCorp>
            <CorpLayout />
          </RequireCorp>
        }
      >
        <Route index element={<HomePage />} />
        <Route path="orders" element={<OrdersPage />} />
        <Route path="orders/new" element={<OrderNewPage />} />
        <Route path="orders/:id" element={<OrderDetailPage />} />
        <Route path="fund" element={<FundPage view="apply" />} />
        {/* 대출 현황은 기업 한도 화면 안으로 옮겼습니다. 예전 주소는 그쪽으로 보냅니다. */}
        <Route path="fund/loans" element={<Navigate to="/corp/fund/limits" replace />} />
        <Route path="fund/limits" element={<FundPage view="limits" />} />
        <Route path="alerts" element={<AlertsPage view="current" />} />
        <Route path="alerts/resolved" element={<AlertsPage view="resolved" />} />
        <Route path="me" element={<MyInfoPage />} />
      </Route>
      <Route
        path="/bank/review"
        element={
          <RequireBank role="review">
            <TerminalLayout />
          </RequireBank>
        }
      >
        <Route index element={<ReviewDashboardPage />} />
        <Route path="applications" element={<ReviewApplicationsPage />} />
        <Route path="applications/:id" element={<ReviewDetailPage />} />
        <Route path="done" element={<ReviewDonePage />} />
        <Route path="companies" element={<CompanyReviewPage />} />
        <Route path="companies/logs" element={<CompanyReviewLogsPage />} />
        <Route path="chain" element={<TerminalChainPage view="chains" />} />
        <Route path="chain-loans" element={<TerminalChainPage view="loans" />} />
        <Route path="notices" element={<NoticesPage />} />
      </Route>
      <Route
        path="/bank/loan"
        element={
          <RequireBank role="loan">
            <TerminalLayout />
          </RequireBank>
        }
      >
        <Route index element={<LoanDashboardPage />} />
        <Route path="pending" element={<LoanPendingPage />} />
        <Route path="loans" element={<LoansPage />} />
        <Route path="loans/:id" element={<LoanDetailPage />} />
        <Route path="delays" element={<PaymentDelaysPage />} />
        <Route path="alerts" element={<RiskAlertsPage />} />
        <Route path="alerts/:id" element={<AlertDetailPage />} />
        <Route path="events" element={<EventsPage />} />
        <Route path="chain" element={<TerminalChainPage view="chains" />} />
        <Route path="chain-loans" element={<TerminalChainPage view="loans" />} />
        <Route path="notices" element={<NoticesPage />} />
      </Route>
      <Route
        path="/bank/ops"
        element={
          <RequireBank role="ops">
            <TerminalLayout />
          </RequireBank>
        }
      >
        <Route index element={<OpsDashboardPage />} />
        <Route path="signups" element={<SignupApprovalsPage />} />
        <Route path="signups/:id" element={<SignupDetailPage />} />
        <Route path="rejected" element={<SignupDecidedPage key="rejected" kind="rejected" />} />
        <Route path="approved" element={<SignupDecidedPage key="approved" kind="approved" />} />
        <Route path="logs" element={<AuditLogPage />} />
        <Route path="notices" element={<NoticesPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  );
}
