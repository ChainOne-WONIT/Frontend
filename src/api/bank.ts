import { request, USE_MOCK } from './client';
import type {
  BankMessages,
  BankRole,
  BankSummary,
  MyActivity,
  ChainQuery,
  ChainView,
  CompanyReviewLogQuery,
  CompanyReviewLogView,
  CompanyReviewOverview,
  CompanyReviewPatch,
  KoditResultRequest,
  ReviewApplications,
  ReviewDashboard,
  ReviewDecisionRequest,
  ReviewDetail,
  ViewReason,
} from './types';
import * as mock from '../mocks/bank';

/** 심사 대시보드 — GET /api/bank/review/dashboard */
export function getReviewDashboard(): Promise<ReviewDashboard> {
  if (USE_MOCK) return mock.mockReviewDashboard();
  return request('GET', '/api/bank/review/dashboard');
}

/** 한도 신청 목록 — GET /api/bank/review/applications */
export function getReviewApplications(): Promise<ReviewApplications> {
  if (USE_MOCK) return mock.mockReviewApplications();
  return request('GET', '/api/bank/review/applications');
}

/** 한도 신청 상세 — GET /api/bank/review/applications/{id}?reason= (조회 기록이 남습니다) */
export function getReviewDetail(id: string, reason: ViewReason): Promise<ReviewDetail> {
  if (USE_MOCK) return mock.mockReviewDetail(id, reason);
  return request(
    'GET',
    `/api/bank/review/applications/${encodeURIComponent(id)}?reason=${encodeURIComponent(reason)}`,
  );
}

/** 판정 확정 — POST /api/bank/review/applications/{id}/decision { result, reason? } */
export function decideReview(id: string, body: ReviewDecisionRequest): Promise<ReviewDetail> {
  if (USE_MOCK) return mock.mockReviewDecision(id, body);
  return request('POST', `/api/bank/review/applications/${encodeURIComponent(id)}/decision`, body);
}

/** 신보 승인 결과 입력 — POST /api/bank/review/applications/{id}/kodit */
/**
 * 신용보증기금에 신청 기업 데이터 보내기 — POST /api/bank/review/applications/{id}/kodit/submit
 * 보내면 상태가 신보 심사 중(PENDING_GUARANTEE)으로 바뀝니다.
 */
export function sendToKodit(id: string): Promise<ReviewDetail> {
  if (USE_MOCK) return mock.mockSendToKodit(id);
  return request('POST', `/api/bank/review/applications/${encodeURIComponent(id)}/kodit/submit`);
}

export function submitKoditResult(id: string, body: KoditResultRequest): Promise<ReviewDetail> {
  if (USE_MOCK) return mock.mockKoditResult(id, body);
  return request('POST', `/api/bank/review/applications/${encodeURIComponent(id)}/kodit`, body);
}

/** 기업 심사 정보 — GET /api/bank/review/companies */
export function getCompanyReviews(): Promise<CompanyReviewOverview> {
  if (USE_MOCK) return mock.mockCompanyReviews();
  return request('GET', '/api/bank/review/companies');
}

/** 기업 심사 정보 수정 이력 — GET /api/bank/review/companies/logs?company=&actor=&from=&to= */
export function getCompanyReviewLogs(q: CompanyReviewLogQuery = {}): Promise<CompanyReviewLogView> {
  if (USE_MOCK) return mock.mockCompanyReviewLogs(q);
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(q)) if (v) params.set(k, v);
  const qs = params.toString();
  return request('GET', `/api/bank/review/companies/logs${qs ? `?${qs}` : ''}`);
}

/** 기업 심사 정보 수정 — PATCH /api/bank/review/companies/{id} { ...값, reason? } */
export function updateCompanyReview(
  id: string,
  patch: CompanyReviewPatch,
  reason?: string,
): Promise<CompanyReviewOverview> {
  if (USE_MOCK) return mock.mockUpdateCompanyReview(id, patch, reason);
  return request('PATCH', `/api/bank/review/companies/${encodeURIComponent(id)}`, {
    ...patch,
    reason,
  });
}

/** 발주 체인 조회 — GET /api/bank/chains?company=&company=&tier= (기업은 여러 개 가능) */
export function getChains(q: ChainQuery = {}): Promise<ChainView> {
  if (USE_MOCK) return mock.mockChains(q);
  const params = new URLSearchParams();
  q.companies?.forEach((c) => params.append('company', c));
  if (q.tier) params.set('tier', q.tier);
  const qs = params.toString();
  return request('GET', `/api/bank/chains${qs ? `?${qs}` : ''}`);
}

/** 은행 공통 집계 (심사·승인·가입 대기 건수) — GET /api/bank/summary */
export function getBankSummary(): Promise<BankSummary> {
  if (USE_MOCK) return mock.mockBankSummary();
  return request('GET', '/api/bank/summary');
}

/** 단말 알림메시지 (로그인한 담당자 역할의 알림만) — GET /api/bank/messages */
export function getBankMessages(role: BankRole): Promise<BankMessages> {
  if (USE_MOCK) return mock.mockBankMessages(role);
  return request('GET', '/api/bank/messages');
}

/** 확인용 알림을 열어 봄 (다음부터 빠짐) — POST /api/bank/messages/{id}/read */
export function readBankMessage(role: BankRole, id: string): Promise<void> {
  if (USE_MOCK) return mock.mockReadBankMessage(role, id);
  return request('POST', `/api/bank/messages/${encodeURIComponent(id)}/read`);
}

/** 로그인한 뒤 내 처리·조회 기록 — GET /api/bank/me/activity?since= */
export function getMyActivity(employeeNo: string, since: string): Promise<MyActivity> {
  if (USE_MOCK) return mock.mockMyActivity(employeeNo, since);
  return request('GET', `/api/bank/me/activity?since=${encodeURIComponent(since)}`);
}
