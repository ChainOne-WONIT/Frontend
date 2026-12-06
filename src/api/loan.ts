import { notImplemented, nowDateTime, num, request, toDate, toDateTime, USE_MOCK } from './client';
import { getChains, getSummary } from './bank';
import type {
  AlertActionType,
  AlertStage,
  GradeStatus,
  LoanRow,
  LoanStatus,
  OrderStatus,
  RiskAlert,
  RiskSignal,
  AlertDetail,
  LoanDashboard,
  LoanDetail,
  LoanList,
  LoanViewReason,
  RiskAlerts,
  RiskEvents,
  RiskEventType,
} from './types';
import * as mock from '../mocks/loan';

/*
 * 여신 화면 ↔ 백엔드
 * - 대출 목록·상세: GET /api/v1/loans, GET /api/v1/loans/{id}?reason=
 * - 승인·보류: POST /api/v1/employees/loans/{id}/approve, .../hold
 * - 리스크 경보: GET /api/v1/employees/alerts, GET /api/v1/employees/alerts/{id}?reason=, POST .../actions
 * 확인 항목(flags)은 백엔드에 아직 없어 비어 있습니다.
 */

interface LoanSummaryDto {
  loanId: number;
  companyName: string;
  orderId: number;
  orderNumber: string | null;
  itemName: string | null;
  buyerCompanyName: string | null;
  loanAmount: number | string;
  status: LoanStatus;
  createdAt: string | null;
  loanExecutionDate: string | null;
  loanExpirationDate: string | null;
}

interface LoanDetailDto {
  loanId: number;
  companyName: string;
  createdAt: string | null;
  loanAmount: number | string;
  status: LoanStatus;
  reviewStatus: string | null;
  reviewReason: string | null;
  loanInterestRate: number | string | null;
  loanExecutionDate: string | null;
  loanExpirationDate: string | null;
  employeeName: string | null;
  account: { bankCode: string | null; accountCode: string | null } | null;
  order: {
    orderId: number;
    orderNumber: string | null;
    itemName: string | null;
    orderAmount: number | string;
    orderStatus: OrderStatus;
    deliveryDueDate: string | null;
  };
  creditLimit: {
    creditLimitId: number;
    approvedAmount: number | string;
    usedAmount: number | string;
  };
  gradeStatus: GradeStatus | null;
}

function toLoanRow(d: LoanSummaryDto): LoanRow {
  return {
    id: String(d.loanId),
    companyName: d.companyName,
    orderId: d.orderNumber ?? String(d.orderId),
    orderItem: d.itemName ?? '',
    counterpartyName: d.buyerCompanyName ?? '',
    amount: num(d.loanAmount),
    status: d.status,
    // 확인 항목은 백엔드에 아직 없습니다.
    flagCount: 0,
    appliedAt: toDate(d.createdAt),
    executedAt: toDate(d.loanExecutionDate) || undefined,
    dueDate: toDate(d.loanExpirationDate) || undefined,
  };
}

/** 대출 ID → 목록 한 줄 (상세에 없는 발주처 이름을 채울 때 씀) */
const loanRows = new Map<string, LoanRow>();

async function fetchLoanRows(): Promise<LoanRow[]> {
  const rows = (await request<LoanSummaryDto[]>('GET', '/api/v1/loans')).map(toLoanRow);
  rows.forEach((r) => loanRows.set(r.id, r));
  return rows;
}

/** 여신 대시보드 — 여신 집계 + 승인 대기 대출 + 리스크 경보를 모아 만듭니다. */
export async function getLoanDashboard(): Promise<LoanDashboard> {
  if (USE_MOCK) return mock.mockLoanDashboard();
  const [summary, rows, alerts] = await Promise.all([
    getSummary('loan'),
    fetchLoanRows(),
    getRiskAlerts(),
  ]);
  return {
    ...summary,
    asOf: summary.asOf || nowDateTime(),
    pendingLoans: rows.filter((r) => r.status === 'REQUESTED' || r.status === 'HOLD'),
    alerts: alerts.alerts,
  };
}

interface PaymentDelayDto {
  orderPaymentId: number;
  orderId: number;
  orderNumber: string;
  itemName: string;
  buyerCompanyName: string;
  supplierCompanyName: string;
  paymentAmount: number | string;
  expectedPaymentDate: string | null;
  delayDays: number | null;
  receiptStatus: string;
}

/**
 * 생산자금 대출 목록 — GET /api/v1/loans (승인 대기·보류는 pending, 나머지는 loans)
 * 미입금 신고(paymentDelays)는 GET /api/v1/employees/orders/payments?receiptStatus=NOT_RECEIVED
 */
export async function getLoans(): Promise<LoanList> {
  if (USE_MOCK) return mock.mockLoans();
  const [rows, delays] = await Promise.all([
    fetchLoanRows(),
    request<PaymentDelayDto[]>(
      'GET',
      '/api/v1/employees/orders/payments?receiptStatus=NOT_RECEIVED',
    ),
  ]);
  const isPending = (r: LoanRow) => r.status === 'REQUESTED' || r.status === 'HOLD';
  return {
    asOf: nowDateTime(),
    pending: rows.filter(isPending),
    loans: rows.filter((r) => !isPending(r)),
    paymentDelays: delays.map((d) => ({
      orderId: d.orderNumber,
      item: d.itemName,
      from: d.buyerCompanyName,
      to: d.supplierCompanyName,
      amount: num(d.paymentAmount),
      payDueDate: toDate(d.expectedPaymentDate),
    })),
  };
}

/** 기업 이름 → 경보 단계 (대출 상세에 경보 단계를 보여 줄 때 씀) */
const alertStages = new Map<string, AlertStage>();

function toLoanDetail(d: LoanDetailDto): LoanDetail {
  const id = String(d.loanId);
  const row = loanRows.get(id);
  const orderAmount = num(d.order.orderAmount);
  const amount = num(d.loanAmount);
  const decided = d.status !== 'REQUESTED';
  return {
    id,
    companyName: d.companyName,
    orderId: d.order.orderNumber ?? String(d.order.orderId),
    orderItem: d.order.itemName ?? '',
    counterpartyName: row?.counterpartyName ?? '',
    amount,
    status: d.status,
    flagCount: 0,
    appliedAt: toDate(d.createdAt),
    executedAt: toDate(d.loanExecutionDate) || undefined,
    dueDate: toDate(d.loanExpirationDate) || undefined,
    orderAmount,
    // 건별 한도 비율: 발주금액의 80%까지 빌릴 수 있습니다.
    ratio: 80,
    orderStatus: d.order.orderStatus,
    chainPath: row?.counterpartyName ? [row.counterpartyName, d.companyName] : [d.companyName],
    limit: { amount: num(d.creditLimit.approvedAmount), used: num(d.creditLimit.usedAmount) },
    grade: d.gradeStatus ?? 'STABLE',
    alertStage: alertStages.get(d.companyName) ?? '정상',
    account: d.account
      ? [d.account.bankCode, d.account.accountCode].filter(Boolean).join(' ')
      : '-',
    flags: [],
    holdReason: d.status === 'HOLD' ? (d.reviewReason ?? undefined) : undefined,
    decidedBy: decided ? (d.employeeName ?? undefined) : undefined,
    decidedAt: decided ? toDate(d.loanExecutionDate) || undefined : undefined,
  };
}

/** 대출 상세 — GET /api/v1/loans/{id}?reason= (조회 사유가 기록에 남습니다) */
export async function getLoanDetail(id: string, reason: LoanViewReason): Promise<LoanDetail> {
  if (USE_MOCK) return mock.mockLoanDetail(id, reason);
  if (!loanRows.has(id)) await fetchLoanRows().catch(() => []);
  if (!alertStages.size) await getRiskAlerts().catch(() => null);
  const qs = new URLSearchParams({ reason });
  return toLoanDetail(
    await request<LoanDetailDto>('GET', `/api/v1/loans/${encodeURIComponent(id)}?${qs}`),
  );
}

/** 확인 항목 확인 표시 — 백엔드 미구현 (확인 항목 자체가 아직 없습니다) */
export function checkLoanFlag(id: string, flagId: string): Promise<LoanDetail> {
  if (USE_MOCK) return mock.mockCheckLoanFlag(id, flagId);
  return notImplemented('확인 항목 확인 표시');
}

/** 승인하고 실행 — POST /api/v1/employees/loans/{id}/approve. 처리 뒤 상세를 다시 읽습니다. */
export async function approveLoan(id: string): Promise<LoanDetail> {
  if (USE_MOCK) return mock.mockApproveLoan(id);
  await request('POST', `/api/v1/employees/loans/${encodeURIComponent(id)}/approve`);
  return getLoanDetail(id, '승인 심사');
}

/** 보류 — POST /api/v1/employees/loans/{id}/hold { reason } */
export async function holdLoan(id: string, reason: string): Promise<LoanDetail> {
  if (USE_MOCK) return mock.mockHoldLoan(id, reason);
  if (!alertStages.size) await getRiskAlerts().catch(() => null);
  return toLoanDetail(
    await request<LoanDetailDto>('POST', `/api/v1/employees/loans/${encodeURIComponent(id)}/hold`, {
      reason,
    }),
  );
}

// ---------- 리스크 경보 ----------

interface RiskAlertDto {
  alertId: number;
  companyId: number;
  companyName: string;
  tier: string;
  industry: string | null;
  signals: RiskSignal[];
  score: number;
  stage: AlertStage;
  immediate: string | null;
  actions: { type: AlertActionType; by: string; at: string }[];
  propagation: {
    companyId: number;
    name: string;
    distance: number;
    dependency: number;
    exposure: number | string;
    grade: GradeStatus | null;
    risk: number;
  }[];
}

function toRiskAlert(a: RiskAlertDto): RiskAlert {
  alertStages.set(a.companyName, a.stage);
  return {
    id: String(a.alertId),
    companyName: a.companyName,
    tier: a.tier,
    industry: a.industry ?? '',
    signals: a.signals,
    score: a.score,
    stage: a.stage,
    immediate: a.immediate ?? undefined,
    actions: a.actions.map((x) => ({ ...x, at: toDateTime(x.at) })),
    propagation: a.propagation.map((p) => ({
      name: p.name,
      distance: p.distance,
      dependency: p.dependency,
      exposure: num(p.exposure),
      grade: p.grade ?? 'STABLE',
      risk: p.risk,
    })),
  };
}

/** 리스크 경보 — GET /api/v1/employees/alerts */
export async function getRiskAlerts(): Promise<RiskAlerts> {
  if (USE_MOCK) return mock.mockRiskAlerts();
  const d = await request<{
    stats: RiskAlerts['stats'];
    stages: RiskAlerts['stages'];
    weights: RiskAlerts['weights'];
    alerts: RiskAlertDto[];
  }>('GET', '/api/v1/employees/alerts');
  return {
    asOf: nowDateTime(),
    stats: d.stats,
    stages: d.stages,
    weights: d.weights,
    alerts: d.alerts.map(toRiskAlert),
  };
}

/** 경보 상세 — GET /api/v1/employees/alerts/{id}?reason= (조회 사유가 기록에 남습니다) */
export async function getAlertDetail(id: string, reason: LoanViewReason): Promise<AlertDetail> {
  if (USE_MOCK) return mock.mockAlertDetail(id, reason);
  const qs = new URLSearchParams({ reason });
  const d = await request<{ alert: RiskAlertDto; stages: RiskAlerts['stages'] }>(
    'GET',
    `/api/v1/employees/alerts/${encodeURIComponent(id)}?${qs}`,
  );
  return { ...toRiskAlert(d.alert), stages: d.stages };
}

/**
 * 경보 조치 기록 — POST /api/v1/employees/alerts/{id}/actions { actionType }.
 * 처리 뒤 목록에서 그 경보를 다시 읽습니다 (상세를 다시 열면 조회 기록이 한 번 더 남아서).
 */
export async function addAlertAction(id: string, type: AlertActionType): Promise<AlertDetail> {
  if (USE_MOCK) return mock.mockAlertAction(id, type);
  await request('POST', `/api/v1/employees/alerts/${encodeURIComponent(id)}/actions`, {
    actionType: type,
  });
  const list = await getRiskAlerts();
  const alert = list.alerts.find((a) => a.id === id);
  if (!alert) throw new Error('경보를 찾을 수 없습니다.');
  return { ...alert, stages: list.stages };
}

// ---------- 이벤트 신호 ----------

/** 백엔드 CompanyEventType ↔ 화면 이벤트 종류 */
const EVENT_LABEL: Record<string, RiskEventType> = {
  TAX_ARREARS: '체납',
  CREDIT_RATING_DOWNGRADED: '신용등급 하락',
  DISHONORED: '부도',
  REHABILITATION: '회생 신청',
  CLOSED: '휴·폐업',
  SUSPENDED: '휴·폐업',
};
const EVENT_CODE: Record<RiskEventType, string> = {
  체납: 'TAX_ARREARS',
  '신용등급 하락': 'CREDIT_RATING_DOWNGRADED',
  부도: 'DISHONORED',
  '회생 신청': 'REHABILITATION',
  // 화면은 휴업·폐업을 한 종류로 다룹니다. 백엔드에는 폐업(CLOSED)으로 보냅니다.
  '휴·폐업': 'CLOSED',
};

interface CompanyEventDto {
  companyEventId: number;
  companyId: number;
  companyName: string;
  eventType: string;
  occurredOn: string;
  employeeName: string | null;
  createdAt: string;
}

/** 이벤트를 등록할 때 기업 이름 → ID (이벤트 목록과 발주 체인에 나온 기업) */
const companyIds = new Map<string, number>();

/**
 * 이벤트 신호 목록 — GET /api/v1/employees/company-events
 * 기업 고르기 목록은 발주 체인에 들어 있는 기업으로 만듭니다 (전체 기업 목록 API가 직원 역할마다 달라서).
 */
export async function getRiskEvents(): Promise<RiskEvents> {
  if (USE_MOCK) return mock.mockRiskEvents();
  const [events, chains] = await Promise.all([
    request<CompanyEventDto[]>('GET', '/api/v1/employees/company-events'),
    getChains(),
  ]);
  events.forEach((e) => companyIds.set(e.companyName, e.companyId));
  chains.chains.forEach((c) =>
    c.nodes.forEach((n) => n.companyId && companyIds.set(n.name, n.companyId)),
  );
  return {
    asOf: nowDateTime(),
    companies: [...companyIds.keys()].sort(),
    events: events.map((e) => ({
      id: String(e.companyEventId),
      companyName: e.companyName,
      type: EVENT_LABEL[e.eventType] ?? (e.eventType as RiskEventType),
      occurredAt: e.occurredOn,
      registeredBy: e.employeeName ?? '',
      // ERD에 등록 취소 칸이 없어 등록한 이벤트는 그대로 남습니다.
      cancelled: false,
    })),
  };
}

/** 이벤트 등록 — POST /api/v1/employees/company-events { companyId, eventType, occurredOn } (상세 내용은 ERD에 칸이 없어 보내지 않음) */
export async function registerEvent(body: {
  companyName: string;
  type: RiskEventType;
  occurredAt: string;
  detail?: string;
}): Promise<RiskEvents> {
  if (USE_MOCK) return mock.mockRegisterEvent(body);
  if (!companyIds.size) await getRiskEvents();
  const companyId = companyIds.get(body.companyName);
  if (!companyId) return notImplemented(`'${body.companyName}' 기업 ID를 찾지 못했습니다`);
  await request('POST', '/api/v1/employees/company-events', {
    companyId,
    eventType: EVENT_CODE[body.type],
    occurredOn: body.occurredAt.slice(0, 10),
  });
  return getRiskEvents();
}

/** 이벤트 등록 취소 — ERD에 취소 칸이 없어 백엔드에서 지원하지 않습니다 */
export function cancelEvent(id: string): Promise<RiskEvents> {
  if (USE_MOCK) return mock.mockCancelEvent(id);
  return notImplemented(`이벤트 등록 취소 (${id}) — 지원하지 않음`);
}
