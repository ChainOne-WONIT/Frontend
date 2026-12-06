import { ApiError, formatBizNo, request, toDateTime, USE_MOCK } from './client';
import type { ConsentKey, SignupRequest, SignupResponse } from './types';
import * as mock from '../mocks/db';

/** 아이디 중복 확인 — GET /api/v1/companies/signup/login-id-availability?loginId= */
export function checkLoginId(loginId: string): Promise<{ available: boolean }> {
  if (USE_MOCK) return mock.mockCheckLoginId(loginId);
  return request(
    'GET',
    `/api/v1/companies/signup/login-id-availability?loginId=${encodeURIComponent(loginId)}`,
  );
}

/** 사업자등록번호 등록 가능 여부 — GET /api/v1/companies/signup/business-number-availability */
export function checkBusinessNumber(businessNumber: string): Promise<{ available: boolean }> {
  if (USE_MOCK) return Promise.resolve({ available: true });
  return request(
    'GET',
    `/api/v1/companies/signup/business-number-availability?businessNumber=${encodeURIComponent(businessNumber)}`,
  );
}

interface SignupTerm {
  id: number;
  type: string;
  title: string;
  version: string;
  url: string;
  required: boolean;
}

interface IndustryOption {
  code: string;
  label: string;
}

/** 가입 약관 — GET /api/v1/companies/signup/terms */
export function getSignupTerms(): Promise<SignupTerm[]> {
  return request('GET', '/api/v1/companies/signup/terms');
}

/** 업종 선택지 — GET /api/v1/companies/signup/industries */
export function getIndustries(): Promise<IndustryOption[]> {
  return request('GET', '/api/v1/companies/signup/industries');
}

/** 화면 동의 항목 ↔ 백엔드 약관(type·title)을 이어 줄 단서 */
const CONSENT_HINTS: Record<ConsentKey, string[]> = {
  terms: ['SERVICE', 'TERMS', '이용약관'],
  privacy: ['PRIVACY', '개인정보'],
  platformShare: ['PLATFORM', 'SHARE', '공유'],
  financialInfo: ['FINANCIAL', '금융'],
  creditInfo: ['CREDIT', '신용'],
};

/** 백엔드 약관(type·title) → 화면 동의 항목 */
export function consentKeyOf(term: { type?: string; title: string }): ConsentKey | undefined {
  const hay = `${term.type ?? ''} ${term.title}`.toUpperCase();
  return (Object.keys(CONSENT_HINTS) as ConsentKey[]).find((k) =>
    CONSENT_HINTS[k].some((h) => hay.includes(h.toUpperCase())),
  );
}

interface CompanySignupResult {
  companyId: number;
  loginId: string;
  companyName: string;
  businessNumber: string;
  appliedAt: string;
  status: 'PENDING';
}

/** 기업 회원가입 신청 — POST /api/v1/companies/signup */
export async function signupCorp(body: SignupRequest): Promise<SignupResponse> {
  if (USE_MOCK) return mock.mockSignup(body);

  const [terms, industries] = await Promise.all([getSignupTerms(), getIndustries()]);

  const industry = industries.find(
    (i) => i.label === body.company.industry || i.code === body.company.industry,
  );
  if (!industry) {
    throw new ApiError(
      `업종 '${body.company.industry}'을(를) 백엔드 업종 목록에서 찾지 못했습니다.`,
      400,
    );
  }

  const requiredAgreed = (Object.keys(body.consents) as ConsentKey[]).every(
    (k) => body.consents[k] || !['terms', 'privacy', 'platformShare'].includes(k),
  );
  const consents = terms.map((t) => {
    const key = consentKeyOf(t);
    // 화면 항목과 짝을 못 찾은 필수 약관은 화면의 필수 동의를 모두 받았을 때만 동의로 보냅니다.
    const agreed = key ? !!body.consents[key] : t.required && requiredAgreed;
    return { termId: t.id, agreed };
  });

  const m = body.manager;
  const r = await request<CompanySignupResult>('POST', '/api/v1/companies/signup', {
    businessNumber: body.company.bizNo,
    loginId: body.account.loginId,
    password: body.account.password,
    passwordConfirm: body.account.password,
    companyName: body.company.name,
    ceoName: body.company.ceoName,
    industry: industry.code,
    postalCode: body.company.postalCode,
    address: body.company.address,
    addressDetail: body.company.addressDetail || '-',
    contactName: m.name,
    contactDepartmentPosition: [m.department, m.position].filter(Boolean).join(' ') || null,
    contactPhone: m.phone,
    contactEmail: m.email,
    notificationPreferences: {
      orderProgressEmail: body.notifications.orderProgress.email,
      orderProgressSms: body.notifications.orderProgress.sms,
      supplyChainRiskEmail: body.notifications.riskAlert.email,
      supplyChainRiskSms: body.notifications.riskAlert.sms,
    },
    consents,
    payoutAccount: body.payoutAccount,
  });

  return {
    loginId: r.loginId,
    companyName: r.companyName,
    bizNo: formatBizNo(r.businessNumber),
    appliedAt: toDateTime(r.appliedAt),
    status: r.status,
  };
}
