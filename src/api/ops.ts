import { formatBizNo, nowDateTime, request, toDate, toDateTime, today, USE_MOCK } from './client';
import { getSummary } from './bank';
import { consentKeyOf } from './signup';
import type {
  AuditLog,
  AuditLogs,
  AuditQuery,
  OpsDashboard,
  SignupApplication,
  SignupApprovals,
  SignupDetail,
  SignupViewReason,
} from './types';
import * as mock from '../mocks/ops';

const enc = encodeURIComponent;
const COMPANIES = '/api/v1/employees/companies';

// ---------- 가입 신청 ----------

type CompanyStatus = SignupApplication['status'];

interface SignupSummaryDto {
  companyId: number;
  companyName: string;
  loginId: string;
  businessNo: string;
  ceoName: string;
  industry: string | null;
  createdAt: string;
  optionalConsents: { financialInfo: boolean | null; creditInfo: boolean | null } | null;
  status: CompanyStatus;
  decidedAt: string | null;
  decidedBy: string | null;
  rejectReason: string | null;
}

function toSignupApplication(d: SignupSummaryDto): SignupApplication {
  return {
    id: String(d.companyId),
    loginId: d.loginId,
    companyName: d.companyName,
    bizNo: formatBizNo(d.businessNo),
    ceoName: d.ceoName ?? '',
    industry: d.industry ?? '',
    // 목록 응답에는 이메일이 없습니다 (상세에서 보임).
    email: '',
    appliedAt: toDate(d.createdAt),
    consents: {
      financialInfo: !!d.optionalConsents?.financialInfo,
      creditInfo: !!d.optionalConsents?.creditInfo,
    },
    status: d.status,
    decidedAt: toDate(d.decidedAt) || undefined,
    decidedBy: d.decidedBy ?? undefined,
    rejectReason: d.rejectReason ?? undefined,
  };
}

async function listSignups(status?: CompanyStatus): Promise<SignupApplication[]> {
  const qs = status ? `?status=${status}` : '';
  const list = await request<SignupSummaryDto[]>('GET', `${COMPANIES}/signups${qs}`);
  return list.map(toSignupApplication);
}

/** 기업 가입 신청 목록 — GET /api/v1/employees/companies/signups (운영 담당만) */
export async function getSignupApprovals(): Promise<SignupApprovals> {
  if (USE_MOCK) return mock.mockSignupApprovals();
  const all = await listSignups();
  return {
    asOf: nowDateTime(),
    pending: all.filter((s) => s.status === 'PENDING'),
    rejected: all.filter((s) => s.status === 'REJECTED'),
    approved: all.filter((s) => s.status === 'APPROVED'),
  };
}

/** 가입 승인 — POST /api/v1/employees/companies/{id}/approve */
export async function approveSignup(id: string): Promise<SignupApprovals> {
  if (USE_MOCK) return mock.mockApproveSignup(id);
  await request('POST', `${COMPANIES}/${enc(id)}/approve`);
  return getSignupApprovals();
}

/** 가입 반려 — POST /api/v1/employees/companies/{id}/reject { reason } */
export async function rejectSignup(id: string, reason: string): Promise<SignupApprovals> {
  if (USE_MOCK) return mock.mockRejectSignup(id, reason);
  await request('POST', `${COMPANIES}/${enc(id)}/reject`, { reason });
  return getSignupApprovals();
}

interface SignupDetailDto {
  companyId: number;
  createdAt: string;
  status: CompanyStatus;
  companyName: string;
  businessNo: string;
  ceoName: string;
  industry: string | null;
  postalCode: string | null;
  address: string | null;
  addressDetail: string | null;
  contactName: string | null;
  contactDepartmentPosition: string | null;
  contactPhone: string | null;
  contactEmail: string | null;
  loginId: string;
  terms: { termId: number; termTitle: string; required: boolean | null; agreed: boolean | null }[];
  notifications: {
    orderProgress: { email: boolean | null; sms: boolean | null };
    riskAlert: { email: boolean | null; sms: boolean | null };
  } | null;
  checks: { label: string; result: string; ok: boolean | null }[];
}

/**
 * 가입 신청 상세 — GET /api/v1/employees/companies/{id}/signup?reason= (조회 기록이 남습니다)
 * 승인·반려 정보는 상세 응답에 없어 목록에서 같은 기업을 찾아 채웁니다.
 */
export async function getSignupDetail(id: string, reason: SignupViewReason): Promise<SignupDetail> {
  if (USE_MOCK) return mock.mockSignupDetail(id, reason);
  const [d, all] = await Promise.all([
    request<SignupDetailDto>('GET', `${COMPANIES}/${enc(id)}/signup?reason=${enc(reason)}`),
    listSignups(),
  ]);
  const summary = all.find((s) => s.id === String(d.companyId));
  const consentList = (d.terms ?? []).map((t) => ({
    key: consentKeyOf({ title: t.termTitle }) ?? ('terms' as const),
    label: t.termTitle,
    required: !!t.required,
    agreed: !!t.agreed,
  }));
  const agreedOf = (k: string) => consentList.some((c) => c.key === k && c.agreed);
  // '구매팀 과장' → 부서 '구매팀', 직위 '과장'
  const [department = '', ...rest] = (d.contactDepartmentPosition ?? '').split(' ');
  const n = d.notifications;
  return {
    id: String(d.companyId),
    loginId: d.loginId,
    companyName: d.companyName,
    bizNo: formatBizNo(d.businessNo),
    ceoName: d.ceoName ?? '',
    industry: d.industry ?? '',
    email: d.contactEmail ?? '',
    appliedAt: toDate(d.createdAt),
    consents: { financialInfo: agreedOf('financialInfo'), creditInfo: agreedOf('creditInfo') },
    status: d.status,
    decidedAt: summary?.decidedAt,
    decidedBy: summary?.decidedBy,
    rejectReason: summary?.rejectReason,
    appliedTime: toDateTime(d.createdAt),
    zipCode: d.postalCode ?? '',
    address: d.address ?? '',
    addressDetail: d.addressDetail ?? '',
    manager: {
      name: d.contactName ?? '',
      department,
      position: rest.join(' '),
      phone: d.contactPhone ?? '',
      email: d.contactEmail ?? '',
    },
    notifications: {
      orderProgress: { email: !!n?.orderProgress?.email, sms: !!n?.orderProgress?.sms },
      riskAlert: { email: !!n?.riskAlert?.email, sms: !!n?.riskAlert?.sms },
    },
    consentList,
    checks: (d.checks ?? []).map((c) => ({ label: c.label, result: c.result, ok: c.ok !== false })),
  };
}

// ---------- 처리·조회 기록 ----------

export interface OpsLogDto {
  logId: number;
  createdAt: string;
  employeeName: string | null;
  employeeRole: 'ADMIN' | 'REVIEWER' | null;
  actionType: 'VIEW_EVALUATION' | 'APPROVE' | 'REJECT' | 'SIGNUP_APPROVE' | 'SIGNUP_REJECT';
  outcome: string;
  content: string | null;
  target: string | null;
  reason: string | null;
}

const ROLE_SHORT: Record<string, string> = { ADMIN: '운영', REVIEWER: '심사' };
const ACTION_LABEL: Record<OpsLogDto['actionType'], string> = {
  VIEW_EVALUATION: '조회',
  APPROVE: '승인',
  REJECT: '반려',
  SIGNUP_APPROVE: '가입 승인',
  SIGNUP_REJECT: '가입 반려',
};

/** 처리·조회 기록 한 줄 (운영 처리·조회 기록 화면과 단말의 내 처리 기록이 같이 씁니다) */
export function toAuditLog(l: OpsLogDto): AuditLog {
  const role = l.employeeRole ? ROLE_SHORT[l.employeeRole] : '';
  const content = l.content || ACTION_LABEL[l.actionType];
  return {
    id: String(l.logId),
    at: toDateTime(l.createdAt),
    actor: role ? `${l.employeeName ?? ''}(${role})` : (l.employeeName ?? ''),
    kind: l.actionType === 'VIEW_EVALUATION' ? '조회' : '처리',
    content: l.reason && !content.includes(l.reason) ? `${content} · ${l.reason}` : content,
    target: l.target ?? '',
  };
}

async function fetchLogs(params: Record<string, string | undefined>): Promise<AuditLog[]> {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v) qs.set(k, v);
  const list = await request<OpsLogDto[]>('GET', `/api/v1/employees/logs?${qs}`);
  return list.map(toAuditLog);
}

/**
 * 처리·조회 기록 — GET /api/v1/employees/logs?from=&to=&employeeName=&actionType= (운영 담당만)
 * 백엔드는 승인·반려를 따로 거르므로 '처리'는 받아 온 뒤 화면에서 거릅니다.
 */
export async function getAuditLogs(q: AuditQuery): Promise<AuditLogs> {
  if (USE_MOCK) return mock.mockAuditLogs(q);
  // 수정자 고르기 목록은 이름 조건 없이 받은 기록에서 만듭니다.
  const base = { from: q.from, to: q.to, size: '500' };
  const [all, filtered] = await Promise.all([
    fetchLogs(base),
    fetchLogs({
      ...base,
      employeeName: q.actor?.replace(/\(.*\)$/, ''),
      actionType: q.kind === '조회' ? 'VIEW_EVALUATION' : undefined,
    }),
  ]);
  return {
    asOf: nowDateTime(),
    actors: [...new Set(all.map((l) => l.actor).filter(Boolean))],
    logs: q.kind === '처리' ? filtered.filter((l) => l.kind === '처리') : filtered,
  };
}

// ---------- 운영 대시보드 ----------

/**
 * 운영 대시보드 — 집계(GET /employees/summary/operation),
 * 가입 대기(GET /employees/companies/signups?status=PENDING), 오늘 기록(GET /employees/logs).
 */
export async function getOpsDashboard(): Promise<OpsDashboard> {
  if (USE_MOCK) return mock.mockOpsDashboard();
  // 집계는 꼭 필요하고, 가입 대기·기록은 실패해도 대시보드는 보여 줍니다.
  const [summary, signups, logs] = await Promise.all([
    getSummary('operation'),
    listSignups('PENDING').catch(warnEmpty<SignupApplication>('가입 신청 목록')),
    fetchLogs({ from: today(), size: '5' }).catch(warnEmpty<AuditLog>('처리·조회 기록')),
  ]);
  return {
    ...summary,
    asOf: toDateTime(summary.asOf),
    pendingSignups: signups,
    recentLogs: logs,
  };
}

function warnEmpty<T>(label: string) {
  return (e: unknown): T[] => {
    console.warn(`[ops] ${label}을(를) 불러오지 못해 비워 둡니다:`, e);
    return [];
  };
}
