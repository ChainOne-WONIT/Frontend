import { nowDateTime, num, request, toDate, toDateTime, tokenStore, USE_MOCK } from './client';
import { currentEmployeeRole } from './auth';
import type {
  AlertStage,
  AuditLog,
  BankMessages,
  BankMessage,
  BankRole,
  BankRoleName,
  BankSummary,
  Chain,
  ChainTier,
  GradeStatus,
  LimitApplicationStatus,
  LoanStatus,
  MyActivity,
  ChainQuery,
  ChainView,
  CompanyReviewInfo,
  CompanyReviewLogQuery,
  CompanyReviewLogView,
  CompanyReviewOverview,
  CompanyReviewPatch,
  KoditResultRequest,
  OrderStatus,
  ReviewApplication,
  ReviewKind,
  ReviewApplications,
  ReviewDashboard,
  ReviewDecisionRequest,
  ReviewDetail,
  ViewReason,
} from './types';
import * as mock from '../mocks/bank';
import { toAuditLog as toOpsAuditLog, type OpsLogDto } from './ops';
import { noticesFor } from './notices-data';

const enc = encodeURIComponent;
const REVIEW = '/api/v1/employees/review';

// ---------- 공통 변환 ----------

/** 위험 점수 → 단계 (백엔드 AlertStage: 주의 40 · 위험 70) */
export function stageOf(score: number): AlertStage {
  if (score >= 70) return '위험';
  if (score >= 40) return '주의';
  return '안정';
}

/** 백엔드 LogActionType → 화면 문구 */
const ACTION_LABEL: Record<string, string> = {
  VIEW_EVALUATION: '심사 정보 조회',
  APPROVE: '승인',
  REJECT: '반려',
  NOTICE: '공지',
  READ_MESSAGE: '알림 확인',
  UPDATE_CREDIT_INFO: '심사 정보 수정',
  REGISTER_EVENT: '이벤트 등록',
  ALERT_ACTION: '경보 조치',
};

/** 조회 사유 코드 (ReviewViewReason) → 화면 문구 */
const REASON_LABEL: Record<string, string> = {
  LIMIT_REVIEW: '한도 심사',
  GUARANTEE_RESULT: '신보 승인 결과 입력',
  FOLLOW_UP: '사후 점검',
  CUSTOMER_INQUIRY: '고객 문의 대응',
};

/** 로그인할 때 정한 화면 역할 (review | loan | ops) */
function storedBankRole(): string {
  try {
    return (
      (JSON.parse(sessionStorage.getItem('chainone.user') ?? 'null') as { role?: string } | null)
        ?.role ?? ''
    );
  } catch {
    return '';
  }
}

function me(): string {
  try {
    const u = JSON.parse(sessionStorage.getItem('chainone.user') ?? 'null') as {
      name?: string;
    } | null;
    return u?.name ?? '';
  } catch {
    return '';
  }
}

function toAuditLog(l: {
  logId: number;
  occurredAt?: string;
  createdAt?: string;
  actionType: string;
  targetId?: number | null;
  reason?: string | null;
  content?: string | null;
}): AuditLog {
  const label = ACTION_LABEL[l.actionType] ?? l.actionType;
  const raw = l.content ?? l.reason;
  const extra = raw ? (REASON_LABEL[raw] ?? raw) : raw;
  return {
    id: String(l.logId),
    at: toDateTime(l.occurredAt ?? l.createdAt),
    actor: me(),
    kind: l.actionType === 'VIEW_EVALUATION' ? '조회' : '처리',
    content: extra ? `${label} · ${extra}` : label,
    target: l.targetId != null ? String(l.targetId) : '',
  };
}

const PENDING_STATUSES: LimitApplicationStatus[] = ['SUBMITTED', 'REVIEWING', 'PENDING_GUARANTEE'];

// ---------- 심사 대시보드 ----------

interface ReviewDashboardDto {
  asOf: string;
  statusCounts: {
    total: number;
    submitted: number;
    reviewing: number;
    pendingGuarantee: number;
    approved: number;
    rejected: number;
  };
  workQueueCounts: {
    pendingLoanApprovals: number;
    pendingCompanySignups: number;
    activeRiskCompanies: number;
    processedToday: number;
  };
  pendingApplications: {
    applicationId: number;
    applicationNumber: string;
    companyId: number;
    companyName: string;
    buyerCompanyName: string;
    appliedAt: string;
    gradeStatus: GradeStatus | null;
    status: LimitApplicationStatus;
    reviewKind: ReviewKind | null;
  }[];
  riskCompanies: {
    companyId: number;
    companyName: string;
    score: number | string;
    gradeStatus: GradeStatus | null;
    reasons: string | null;
  }[];
  capacity: {
    guaranteeSupplyTotal: number | string;
    approvedLimitTotal: number | string;
    usedLimitTotal: number | string;
    outstandingLoanPrincipal: number | string;
    remainingGuaranteeSupply: number | string;
  };
  recentActions: {
    logId: number;
    occurredAt: string;
    actionType: string;
    targetId: number | null;
    reason: string | null;
  }[];
}

/** 심사 대시보드 — GET /api/v1/employees/review/dashboard */
export async function getReviewDashboard(): Promise<ReviewDashboard> {
  if (USE_MOCK) return mock.mockReviewDashboard();
  const d = await request<ReviewDashboardDto>('GET', `${REVIEW}/dashboard`);
  return {
    asOf: toDateTime(d.asOf),
    counts: {
      // 백엔드 공통 집계와 같게 신보 결과 대기도 심사 대기에 넣습니다.
      reviewPending:
        num(d.statusCounts.submitted) +
        num(d.statusCounts.reviewing) +
        num(d.statusCounts.pendingGuarantee),
      loanPending: num(d.workQueueCounts.pendingLoanApprovals),
      alertCompanies: num(d.workQueueCounts.activeRiskCompanies),
      signupPending: num(d.workQueueCounts.pendingCompanySignups),
    },
    product: {
      guaranteeTotal: num(d.capacity.guaranteeSupplyTotal),
      approvedLimitSum: num(d.capacity.approvedLimitTotal),
      loanBalanceSum: num(d.capacity.outstandingLoanPrincipal),
    },
    today: d.pendingApplications.map((a) => ({
      id: String(a.applicationId),
      companyId: String(a.companyId),
      companyName: a.companyName,
      counterpartyName: a.buyerCompanyName,
      appliedAt: toDate(a.appliedAt),
      // 대시보드 응답에는 부실확률이 없습니다.
      pd: 0,
      status: a.status,
      riskStage: null,
      reviewKind: a.reviewKind ?? 'NEW',
    })),
    koditPending: num(d.statusCounts.pendingGuarantee),
    todayDone: num(d.workQueueCounts.processedToday),
    alerts: d.riskCompanies.map((c) => {
      const score = num(c.score);
      return {
        id: String(c.companyId),
        companyName: c.companyName,
        stage: stageOf(score),
        score,
        signals: (c.reasons ?? '')
          .split(/[,·\n]/)
          .map((s) => s.trim())
          .filter(Boolean)
          .map((label) => ({ label, points: 0 })),
      };
    }),
    recentLogs: d.recentActions.map(toAuditLog),
  };
}

// ---------- 한도 신청 ----------

interface ReviewSummaryDto {
  limitApplicationId: number;
  supplierCompanyName: string;
  buyerCompanyName: string;
  createdAt: string;
  defaultProbability: number | string | null;
  gradeStatus: GradeStatus | null;
  status: LimitApplicationStatus;
  approvedAmount: number | string | null;
  endDate: string | null;
  excludeReason: string | null;
  /** NEW 신규 심사 · RE 재심사 */
  reviewKind: ReviewKind | null;
}

function toReviewApplication(a: ReviewSummaryDto): ReviewApplication {
  return {
    id: String(a.limitApplicationId),
    // 목록 응답에는 기업 ID가 없습니다.
    companyId: '',
    companyName: a.supplierCompanyName,
    counterpartyName: a.buyerCompanyName,
    appliedAt: toDate(a.createdAt),
    pd: num(a.defaultProbability),
    status: a.status,
    riskStage: null,
    reviewKind: a.reviewKind ?? 'NEW',
    amount: a.approvedAmount != null ? num(a.approvedAmount) : undefined,
    expireAt: a.endDate ?? undefined,
    excludeReason: a.excludeReason ?? undefined,
  };
}

type ReviewGroup = 'PENDING' | 'DONE';

/** 묶음별 최근 100건. group을 모르는 이전 서버는 전체를 주므로 화면에서 한 번 더 거릅니다. */
async function fetchReviewGroup(group: ReviewGroup): Promise<ReviewApplication[]> {
  const page = await request<{ content: ReviewSummaryDto[] }>(
    'GET',
    `${REVIEW}/applications?group=${group}&size=100`,
  );
  return page.content
    .map(toReviewApplication)
    .filter((a) => PENDING_STATUSES.includes(a.status) === (group === 'PENDING'));
}

/**
 * 한도 신청 목록 — GET /api/v1/employees/review/applications?group=PENDING|DONE
 * scope 'done'이면 심사 완료만 불러옵니다(심사 완료 화면).
 */
export async function getReviewApplications(
  scope: 'all' | 'done' = 'all',
): Promise<ReviewApplications> {
  if (USE_MOCK) return mock.mockReviewApplications();
  const [pending, done] = await Promise.all([
    scope === 'done' ? Promise.resolve([]) : fetchReviewGroup('PENDING'),
    fetchReviewGroup('DONE'),
  ]);
  return { asOf: nowDateTime(), pending, done };
}

const VIEW_REASON_CODE: Record<ViewReason, string> = {
  '한도 심사': 'LIMIT_REVIEW',
  '신보 승인 결과 입력': 'GUARANTEE_RESULT',
  '사후 점검': 'FOLLOW_UP',
  '고객 문의 대응': 'CUSTOMER_INQUIRY',
};

interface ReviewDetailDto {
  /** NEW 신규 심사 · RE 재심사 */
  reviewKind: ReviewKind | null;
  limitApplicationId: number;
  supplierCompanyName: string;
  buyerCompanyName: string;
  createdAt: string;
  status: LimitApplicationStatus;
  account: { bankCode: string; accountCode: string } | null;
  consentCount: number;
  consentAgreedAt: string | null;
  checks: { label: string; ok: boolean | null; source: string }[];
  grade: {
    defaultProbability: number | string | null;
    gradeStatus: GradeStatus | null;
    /** AI 위험평가 점수 0~100. 평가 전이면 null */
    score: number | null;
    explanation: string | null;
    factors: { text: string; delta: number | string }[];
    stableBelow: number;
    excludeFrom: number;
  } | null;
  order: {
    orderId: number;
    orderNumber: string;
    itemName: string;
    orderAmount: number | string;
    deliveryDueDate: string;
    quantity: number | string;
    deliveryLocation: string;
    orderStatus: OrderStatus;
  } | null;
  chainTier: string | null;
  chainPath: string[];
  systemResult: 'PASS' | 'EXCLUDE' | null;
  reviewResult: 'PASS' | 'EXCLUDE' | null;
  decision: { reason: string | null; employeeId: number; decidedAt: string } | null;
}

/**
 * 한도 신청 상세 — POST /api/v1/employees/review/applications/{id}/view { reasonCode }
 * 열 때마다 조회 기록이 남습니다.
 */
export async function getReviewDetail(id: string, reason: ViewReason): Promise<ReviewDetail> {
  if (USE_MOCK) return mock.mockReviewDetail(id, reason);
  const d = await request<ReviewDetailDto>('POST', `${REVIEW}/applications/${enc(id)}/view`, {
    reasonCode: VIEW_REASON_CODE[reason],
  });
  const g = d.grade;
  // 등급·점수가 없으면(AI 위험평가 전) 미평가로 두고, 안정·0점으로 채우지 않습니다.
  const gradeLabel: GradeStatus | null = g?.gradeStatus ?? null;
  const pd = num(g?.defaultProbability);
  return {
    id: String(d.limitApplicationId),
    companyId: '',
    companyName: d.supplierCompanyName,
    counterpartyName: d.buyerCompanyName,
    appliedAt: toDate(d.createdAt),
    pd,
    status: d.status,
    riskStage: null,
    reviewKind: d.reviewKind ?? 'NEW',
    account: d.account ? `${d.account.bankCode} ${d.account.accountCode}` : '',
    consentCount: num(d.consentCount),
    consentAt: toDateTime(d.consentAgreedAt),
    // ok가 null이면 확인할 자료가 없다는 뜻입니다. 화면 타입이 참/거짓뿐이라 이름에 표시합니다.
    checks: (d.checks ?? []).map((c) => ({
      label: c.ok === null ? `${c.label} (확인 자료 없음)` : c.label,
      ok: c.ok !== false,
    })),
    grade: {
      label: gradeLabel,
      factors: (g?.factors ?? []).map((f) => ({ text: f.text, delta: num(f.delta) })),
      stableBelow: num(g?.stableBelow),
      excludeFrom: num(g?.excludeFrom),
      score: g?.score == null ? null : num(g.score),
      riskLabel: gradeLabel,
    },
    // 끝난 발주 내역 API가 아직 없습니다.
    pastOrders: [],
    order: {
      id: d.order?.orderNumber ?? '',
      item: d.order?.itemName ?? '',
      amount: num(d.order?.orderAmount),
      dueDate: toDate(d.order?.deliveryDueDate),
      quantity: num(d.order?.quantity),
      unit: '',
      place: d.order?.deliveryLocation ?? '',
      status: d.order?.orderStatus ?? 'ACCEPTED',
    },
    chainPath: d.chainPath ?? [],
    systemDecision: d.systemResult ?? 'PASS',
    decision: d.reviewResult
      ? {
          result: d.reviewResult,
          reason: d.decision?.reason ?? undefined,
          by: d.decision ? `직원 #${d.decision.employeeId}` : '',
          at: toDateTime(d.decision?.decidedAt),
        }
      : undefined,
  };
}

/**
 * 판정 확정 — POST /api/v1/employees/review/applications/{id}/decision { result, reason }
 * 시스템 판정과 다르게 확정하면 사유가 필요합니다. 확정 뒤 상세를 '한도 심사' 사유로 다시 읽습니다.
 */
export async function decideReview(id: string, body: ReviewDecisionRequest): Promise<ReviewDetail> {
  if (USE_MOCK) return mock.mockReviewDecision(id, body);
  await request('POST', `${REVIEW}/applications/${enc(id)}/decision`, {
    result: body.result,
    reason: body.reason || undefined,
  });
  return getReviewDetail(id, '한도 심사');
}

/**
 * 신용보증기금에 신청 기업 데이터 보내기 — POST /api/v1/employees/review/applications/{id}/guarantee-submission
 * 보낸 뒤 상세를 '한도 심사' 사유로 다시 읽습니다.
 */
export async function sendToKodit(id: string): Promise<ReviewDetail> {
  if (USE_MOCK) return mock.mockSendToKodit(id);
  await request('POST', `${REVIEW}/applications/${enc(id)}/guarantee-submission`);
  return getReviewDetail(id, '한도 심사');
}

/**
 * 신보 승인 결과 입력 — POST /api/v1/employees/limit-applications/{id}/guarantee
 * 입력 뒤 상세를 '신보 승인 결과 입력' 사유로 다시 읽습니다(조회 기록이 한 번 더 남습니다).
 */
export async function submitKoditResult(
  id: string,
  body: KoditResultRequest,
): Promise<ReviewDetail> {
  if (USE_MOCK) return mock.mockKoditResult(id, body);
  await request('POST', `/api/v1/employees/limit-applications/${enc(id)}/guarantee`, {
    approved: body.approved,
    approvedAmount: body.approved ? body.amount : undefined,
    endDate: body.approved ? body.expireAt : undefined,
    reason: body.reason,
  });
  return getReviewDetail(id, '신보 승인 결과 입력');
}

// ---------- 기업 심사 정보 ----------

interface CreditInfoDto {
  creditInfoId: number;
  companyId: number;
  companyName: string;
  gradeStatus: GradeStatus | null;
  defaultProbability: number | string | null;
  businessYears: number | null;
  revenue: number | string | null;
  debtRatio: number | string | null;
  /** null = 자료 없음 */
  hasDelinquency: boolean | null;
  hasTaxArrears: boolean | null;
  hasBankruptcy: boolean | null;
}

/** 수정할 때 바뀐 값만 보내려고 마지막으로 읽은 값을 둡니다. */
const creditCache = new Map<string, CompanyReviewInfo>();

function toCompanyReview(c: CreditInfoDto): CompanyReviewInfo {
  return {
    id: String(c.companyId),
    name: c.companyName,
    grade: c.gradeStatus,
    years: num(c.businessYears),
    revenue: num(c.revenue),
    // 백엔드는 부채비율만 돌려주고 부채총계·자본총계는 주지 않습니다.
    totalDebt: 0,
    totalEquity: 0,
    debtRatio: num(c.debtRatio),
    pd: num(c.defaultProbability),
    overdue: !!c.hasDelinquency,
    taxArrears: !!c.hasTaxArrears,
    closed: false,
    bankruptcy: !!c.hasBankruptcy,
  };
}

/** 기업 심사 정보 — GET /api/v1/credit-infos */
export async function getCompanyReviews(): Promise<CompanyReviewOverview> {
  if (USE_MOCK) return mock.mockCompanyReviews();
  const list = await request<CreditInfoDto[]>('GET', '/api/v1/credit-infos');
  const companies = list.map(toCompanyReview);
  creditCache.clear();
  companies.forEach((c) => creditCache.set(c.id, c));
  return { asOf: nowDateTime(), companies };
}

interface CreditInfoLogDto {
  logId: number;
  createdAt: string;
  companyId: number;
  companyName: string;
  employeeName: string | null;
  content: string | null;
  reason: string | null;
}

/**
 * 기업 심사 정보 수정 이력 — GET /api/v1/credit-infos/logs?companyName=&from=&to=
 * 수정자는 고르기 목록을 만들어야 해서 받은 뒤 화면에서 거릅니다.
 */
export async function getCompanyReviewLogs(
  q: CompanyReviewLogQuery = {},
): Promise<CompanyReviewLogView> {
  if (USE_MOCK) return mock.mockCompanyReviewLogs(q);
  const qs = new URLSearchParams();
  if (q.company?.trim()) qs.set('companyName', q.company.trim());
  if (q.from) qs.set('from', q.from);
  if (q.to) qs.set('to', q.to);
  const list = await request<CreditInfoLogDto[]>(
    'GET',
    `/api/v1/credit-infos/logs${qs.size ? `?${qs}` : ''}`,
  );
  const actor = q.actor?.trim() ?? '';
  return {
    asOf: nowDateTime(),
    actors: [...new Set(list.map((l) => l.employeeName ?? '').filter(Boolean))].sort(),
    logs: list
      .filter((l) => !actor || (l.employeeName ?? '').includes(actor))
      .map((l) => ({
        date: toDateTime(l.createdAt),
        actor: l.employeeName ?? '',
        companyId: String(l.companyId),
        companyName: l.companyName,
        text: l.content ?? '',
        reason: l.reason ?? undefined,
      })),
  };
}

/**
 * 기업 심사 정보 수정 — POST /api/v1/companies/{id}/credit-infos { ...바뀐 값, reason }
 * 보내지 않은 값은 백엔드가 직전 값을 그대로 씁니다. (휴·폐업 여부는 백엔드에 아직 없음)
 */
export async function updateCompanyReview(
  id: string,
  patch: CompanyReviewPatch,
  reason?: string,
): Promise<CompanyReviewOverview> {
  if (USE_MOCK) return mock.mockUpdateCompanyReview(id, patch, reason);
  const prev = creditCache.get(id);
  const changed = <K extends keyof CompanyReviewPatch>(k: K) =>
    patch[k] !== undefined && (!prev || patch[k] !== prev[k]) ? patch[k] : undefined;
  await request('POST', `/api/v1/companies/${enc(id)}/credit-infos`, {
    businessYears: changed('years'),
    revenue: changed('revenue'),
    totalLiabilities: changed('totalDebt'),
    totalEquity: changed('totalEquity'),
    hasDelinquency: changed('overdue'),
    hasTaxArrears: changed('taxArrears'),
    hasBankruptcy: changed('bankruptcy'),
    reason: reason?.trim() || '심사 정보 수정',
  });
  return getCompanyReviews();
}

// ---------- 발주 체인 ----------

interface ChainDto {
  rootOrderId: number;
  rootCompanyName: string;
  orderTotal: number | string;
  loanBalance: number | string;
  nodes: { companyId: number; companyName: string; tier: string; alertStage: string }[];
  orders: {
    orderId: number;
    orderNumber: string;
    buyerCompanyName: string;
    supplierCompanyName: string;
    orderAmount: number | string;
    orderStatus: OrderStatus;
    loan: { loanId: number; loanAmount: number | string; status: LoanStatus } | null;
  }[];
}

const LOAN_STATUS_LABEL: Record<LoanStatus, string> = {
  REQUESTED: '승인 대기',
  HOLD: '보류',
  EXECUTED: '실행',
  OVERDUE: '연체',
  REPAID: '상환 완료',
};

function toChain(c: ChainDto): Chain {
  return {
    id: String(c.rootOrderId),
    rootName: c.rootCompanyName,
    orderTotal: num(c.orderTotal),
    loanBalance: num(c.loanBalance),
    nodes: c.nodes.map((n) => ({
      name: n.companyName,
      companyId: n.companyId,
      tier: n.tier as ChainTier,
      stage: (n.alertStage as AlertStage) ?? '안정',
    })),
    links: c.orders.map((o) => ({ orderId: o.orderNumber })),
    rows: c.orders.map((o) => ({
      orderId: o.orderNumber,
      seq: o.orderId,
      from: o.buyerCompanyName,
      to: o.supplierCompanyName,
      amount: num(o.orderAmount),
      status: o.orderStatus,
      loan: o.loan
        ? {
            id: String(o.loan.loanId),
            amount: num(o.loan.loanAmount),
            statusLabel: LOAN_STATUS_LABEL[o.loan.status] ?? o.loan.status,
          }
        : undefined,
    })),
  };
}

/** 발주 체인 조회 — GET /api/v1/employees/orders/chains?companyName=&companyName=&tier= */
export async function getChains(q: ChainQuery = {}): Promise<ChainView> {
  if (USE_MOCK) return mock.mockChains(q);
  const params = new URLSearchParams();
  q.companies?.forEach((c) => params.append('companyName', c));
  if (q.tier) params.set('tier', q.tier);
  const qs = params.toString();
  const list = await request<ChainDto[]>(
    'GET',
    `/api/v1/employees/orders/chains${qs ? `?${qs}` : ''}`,
  );
  const chains = list.map(toChain);
  const companies = [...new Set(chains.flatMap((c) => c.nodes.map((n) => n.name)))].sort();
  return { asOf: nowDateTime(), companies, chains };
}

// ---------- 은행 공통 ----------

interface SummaryDto {
  counts: {
    signupPending: number;
    reviewPending: number;
    loanPending: number;
    alertCompanies: number;
  };
  product: {
    guaranteeTotal: number | string;
    approvedLimitSum: number | string;
    loanBalanceSum?: number | string;
  };
}

function toBankSummary(d: SummaryDto): BankSummary {
  return {
    counts: {
      reviewPending: num(d.counts.reviewPending),
      loanPending: num(d.counts.loanPending),
      alertCompanies: num(d.counts.alertCompanies),
      signupPending: num(d.counts.signupPending),
    },
    product: {
      guaranteeTotal: num(d.product.guaranteeTotal),
      approvedLimitSum: num(d.product.approvedLimitSum),
      loanBalanceSum: num(d.product.loanBalanceSum),
    },
  };
}

type SummaryKind = 'review' | 'loan' | 'operation';

/** 역할별 집계 — GET /api/v1/employees/summary/{review|loan|operation} */
export async function getSummary(kind: SummaryKind): Promise<BankSummary & { asOf: string }> {
  const d = await request<SummaryDto & { asOf: string }>(
    'GET',
    `/api/v1/employees/summary/${kind}`,
  );
  return { asOf: d.asOf, ...toBankSummary(d) };
}

/** 은행 공통 집계 — 로그인한 직원 역할(REVIEWER=심사, ADMIN=운영)에 맞는 집계를 씁니다. */
export function getBankSummary(): Promise<BankSummary> {
  if (USE_MOCK) return mock.mockBankSummary();
  const role = currentEmployeeRole(tokenStore.get());
  if (storedBankRole() === 'loan') return getSummary('loan');
  return getSummary(role === 'ADMIN' ? 'operation' : 'review');
}

interface MessageDto {
  messageId: string;
  createdAt: string;
  tag: string;
  urgent: boolean;
  title: string;
  detail: string;
  to: string;
  readOnOpen: boolean;
}

const BANK_ROLE_NAME: Record<BankRole, BankRoleName> = {
  review: '심사',
  loan: '여신',
  ops: '운영',
};

/** 공지 알림을 확인한 기록 (공지가 프론트에 고정되어 있어 브라우저에 직원번호별로 둡니다) */
const noticeReadKey = () => {
  try {
    const user = JSON.parse(sessionStorage.getItem('chainone.user') ?? 'null') as {
      employeeNo?: string;
    } | null;
    return `chainone.noticeRead.${user?.employeeNo ?? ''}`;
  } catch {
    return 'chainone.noticeRead.';
  }
};
function readNoticeIds(): string[] {
  try {
    return JSON.parse(localStorage.getItem(noticeReadKey()) ?? '[]') as string[];
  } catch {
    return [];
  }
}

/** 이 역할 대상 공지 중 아직 확인하지 않은 것 → 알림 (누르면 그 공지가 열리고 알림에서 빠짐) */
function noticeMessages(role: BankRole): BankMessage[] {
  const read = new Set(readNoticeIds());
  return noticesFor(BANK_ROLE_NAME[role])
    .map((n) => ({
      id: `notice-${n.id}`,
      at: n.postedAt,
      tag: n.kind,
      title: n.title,
      detail: `${n.author} 게시`,
      to: `/bank/${role}/notices?id=${n.id}`,
      readOnOpen: true,
    }))
    .filter((m) => !read.has(m.id));
}

/**
 * 단말 알림메시지 (로그인한 직원 역할의 알림만) — GET /api/v1/employees/messages
 * 백엔드가 역할별 처리할 일(심사 대기·대출 승인 대기·경보·상환 지연·가입 승인 대기)을 주고,
 * 공지 알림은 프론트 고정 공지로 만듭니다. 최근 것이 위로 옵니다.
 */
export async function getBankMessages(role: BankRole): Promise<BankMessages> {
  if (USE_MOCK) return mock.mockBankMessages(role);
  const list = await request<MessageDto[]>('GET', '/api/v1/employees/messages');
  const work: BankMessage[] = list.map((m) => ({
    id: m.messageId,
    at: toDateTime(m.createdAt),
    tag: m.tag,
    urgent: m.urgent,
    title: m.title,
    detail: m.detail,
    to: m.to,
    readOnOpen: m.readOnOpen,
  }));
  return {
    messages: [...work, ...noticeMessages(role)].sort(
      (a, b) => Number(!!b.urgent) - Number(!!a.urgent) || b.at.localeCompare(a.at),
    ),
  };
}

/**
 * 확인용 알림을 열어 봄 (다음부터 빠짐).
 * 상환 지연 등은 POST /api/v1/employees/messages/{id}/read 로 기록(log READ_MESSAGE)하고,
 * 공지 알림은 브라우저에 확인 기록을 둡니다.
 */
export async function readBankMessage(role: BankRole, id: string): Promise<void> {
  if (USE_MOCK) return mock.mockReadBankMessage(role, id);
  if (id.startsWith('notice-')) {
    const read = readNoticeIds();
    if (!read.includes(id)) localStorage.setItem(noticeReadKey(), JSON.stringify([...read, id]));
    return;
  }
  await request('POST', `/api/v1/employees/messages/${enc(id)}/read`);
}

/** 내 처리 기록에 보여 줄 최근 기록 수 */
export const MY_ACTIVITY_SIZE = 100;

/**
 * 내 처리·조회 기록 — GET /api/v1/employees/logs/me?size=
 * 운영의 [처리·조회 기록]에 나오는 기록 중 로그인한 본인 것만, 같은 모양으로 최근 순으로 보여 줍니다.
 * 이번 로그인 이전 기록도 함께 보여 줍니다.
 */
export async function getMyActivity(employeeNo: string): Promise<MyActivity> {
  if (USE_MOCK) return mock.mockMyActivity(employeeNo);
  const list = await request<OpsLogDto[]>(
    'GET',
    `/api/v1/employees/logs/me?size=${MY_ACTIVITY_SIZE}`,
  );
  return { items: list.map(toOpsAuditLog) };
}
