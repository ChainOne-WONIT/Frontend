import {
  formatBizNo,
  notImplemented,
  num,
  request,
  toDate,
  toDateTime,
  today,
  USE_MOCK,
} from './client';
import type {
  AlertStage,
  AlertsOverview,
  CompanyPublicDetail,
  CompanyPublicInfo,
  CorpHome,
  CorpLimitApplication,
  CorpUser,
  GradeStatus,
  ConsentKey,
  Counterparty,
  CreateOrderRequest,
  FundOverview,
  LoanStatus,
  MyInfo,
  OrderAction,
  OrderLoan,
  OrderDetail,
  OrderDirection,
  OrderStatus,
  OrderSummary,
  PartnerAlert,
} from './types';
import * as mock from '../mocks/db';

const enc = encodeURIComponent;
const ORDERS = '/api/v1/companies/orders';

// ---------- 백엔드 응답 → 화면 타입 ----------

/** 백엔드 OrderSummaryResponse */
interface OrderSummaryDto {
  id: number;
  orderNumber: string;
  item: string;
  direction: OrderDirection;
  counterpartyName: string;
  amount: number | string;
  dueDate: string;
  status: OrderStatus;
  todo: string | null;
}

/** 백엔드 OrderDetailResponse */
interface OrderDetailDto extends OrderSummaryDto {
  receiptStatus?: string | null;
  senderName: string;
  receiverName: string;
  quantity: number | string;
  place: string;
  payDueDate: string;
  deliveryDate: string | null;
  deliveredAt: string | null;
  receivedAt: string | null;
  paidAt: string | null;
  completedAt: string | null;
  history: { date: string; action: string; actor: string }[];
}

const DELIVERED_OR_LATER: OrderStatus[] = ['DELIVERED', 'RECEIVED', 'PAID', 'COMPLETED'];

function toOrderSummary(d: OrderSummaryDto): OrderSummary {
  return {
    id: String(d.id),
    item: d.item,
    direction: d.direction,
    counterpartyName: d.counterpartyName,
    amount: num(d.amount),
    dueDate: toDate(d.dueDate),
    status: d.status,
    todo: d.todo ?? undefined,
  };
}

function toOrderDetail(d: OrderDetailDto): OrderDetail {
  const quantity = num(d.quantity);
  return {
    ...toOrderSummary(d),
    senderName: d.senderName,
    receiverName: d.receiverName,
    quantity,
    // 백엔드에 수량 단위가 없습니다.
    unit: '',
    place: d.place,
    payDueDate: toDate(d.payDueDate),
    // 백엔드는 나눠 납품하지 않고 한 번에 전량 납품합니다.
    deliveredQuantity: DELIVERED_OR_LATER.includes(d.status) ? quantity : 0,
    deliveredAt: toDateTime(d.deliveredAt) || undefined,
    receivedAt: toDateTime(d.receivedAt) || undefined,
    paidAt: toDateTime(d.paidAt) || undefined,
    completedAt: toDateTime(d.completedAt) || undefined,
    unpaidReported: d.receiptStatus === 'NOT_RECEIVED',
    history: (d.history ?? []).map((h) => ({ ...h, date: toDateTime(h.date) })),
    loan: undefined,
    loanAvailable: null,
  };
}

interface PublicCompanyDto {
  companyId: number;
  companyName: string;
  ceoName: string;
  industry: string | null;
  businessNo: string;
  establishedOn: string | null;
  address: string | null;
  phone: string | null;
  companyUrl: string | null;
  stockCode: string | null;
}

function toPublicCompany(d: PublicCompanyDto): CompanyPublicInfo {
  return {
    id: String(d.companyId),
    name: d.companyName,
    ceoName: d.ceoName ?? '',
    industry: d.industry ?? '',
    bizNo: formatBizNo(d.businessNo),
    establishedOn: d.establishedOn ?? '',
    address: d.address ?? '',
    phone: d.phone ?? '',
    url: d.companyUrl ?? undefined,
    stockCode: d.stockCode ?? undefined,
  };
}

function storedCorpUser(): CorpUser | null {
  try {
    const raw = sessionStorage.getItem('chainone.user');
    const u = raw ? (JSON.parse(raw) as { type?: string }) : null;
    return u?.type === 'corp' ? (u as CorpUser) : null;
  } catch {
    return null;
  }
}

// ---------- 홈 ----------

/**
 * 기업 홈. 백엔드에 홈 API가 없어 발주 목록으로 만듭니다.
 * 경보 수는 거래처 경보 API, 한도는 생산자금 화면과 같은 생산자금 현황 API에서 가져옵니다.
 */
export async function getHome(): Promise<CorpHome> {
  if (USE_MOCK) return mock.mockHome();
  const [all, alerts, fund] = await Promise.all([
    getOrders(),
    getAlerts(),
    // 한도를 못 읽어도 홈의 나머지는 보여 줍니다 (그때 한도는 심사 전처럼 0).
    getFund().catch(() => null),
  ]);
  const limit = fund?.limitApplication;
  const limitApproved = limit?.approvedAmount ?? 0;
  const limitUsed = limit?.usedAmount ?? 0;
  const received = all.filter((o) => o.direction === 'received' && o.status !== 'COMPLETED');
  const sent = all.filter(
    (o) => o.direction === 'sent' && !['COMPLETED', 'CANCELED'].includes(o.status),
  );
  const toDeliver = sent.filter((o) => o.status === 'DELIVERED').length;
  const toPay = sent.filter((o) => o.status === 'RECEIVED').length;
  const me = storedCorpUser();
  return {
    company: { name: me?.companyName ?? '', industry: '', ceoName: '', bizNo: '' },
    asOf: today(),
    summary: {
      receivedPending: received.filter((o) => o.status === 'PENDING').length,
      sentTodo: toDeliver + toPay,
      sentTodoDetail: `수령 확인 ${toDeliver}건 · 대금 지급 등록 ${toPay}건`,
      // 생산자금 > 기업 한도 카드와 같은 계산: 남은 한도 = 받은 한도 - 사용 중 (0 아래로는 안 내려감)
      limitBalance: Math.max(0, limitApproved - limitUsed),
      limitApproved,
      limitUsed,
      limitMax: limit?.maxAmount ?? 0,
      alertCount: alerts.current.length,
    },
    received,
    sent,
  };
}

// ---------- 발주 ----------

/** 발주 목록 — GET /api/v1/companies/orders?direction=received|sent (최근 100건) */
export async function getOrders(direction?: OrderDirection): Promise<OrderSummary[]> {
  if (USE_MOCK) return mock.mockOrders(direction);
  const qs = new URLSearchParams({ size: '100' });
  if (direction) qs.set('direction', direction);
  const list = await request<OrderSummaryDto[]>('GET', `${ORDERS}?${qs}`);
  return list.map(toOrderSummary);
}

/** 발주 상세 — GET /api/v1/companies/orders/{id} + 생산자금 GET /api/v1/companies/orders/{id}/loan */
export async function getOrder(id: string): Promise<OrderDetail> {
  if (USE_MOCK) return mock.mockOrder(id);
  const [d, fund] = await Promise.all([
    request<OrderDetailDto>('GET', `${ORDERS}/${enc(id)}`),
    // 생산자금은 받은 발주(공급사)만 볼 수 있습니다. 보낸 발주면 실패하므로 없는 것으로 봅니다.
    request<OrderLoanStatusDto>('GET', `${ORDERS}/${enc(id)}/loan`).catch(() => null),
  ]);
  return {
    ...toOrderDetail(d),
    loan: fund?.loan ? toOrderLoan(fund.loan) : undefined,
    loanAvailable: fund?.loanAvailable
      ? { amount: num(fund.loanAvailable.amount), reason: fund.loanAvailable.reason }
      : null,
  };
}

/** 화면 동작 → 백엔드 경로 (POST /api/v1/companies/orders/{id}/...) */
const ACTION_PATH: Record<OrderAction, string> = {
  accept: 'accept',
  reject: 'reject',
  cancel: 'cancel',
  deliver: 'deliveries',
  receive: 'deliveries/confirm',
  pay: 'payments',
  confirmPayment: 'payments/confirm',
  reportUnpaid: 'payments/not-received',
};

/** 발주 진행 처리 — POST /api/v1/companies/orders/{id}/{action}. 처리 뒤 상세를 다시 읽어 돌려줍니다. */
export async function orderAction(id: string, action: OrderAction): Promise<OrderDetail> {
  if (USE_MOCK) return mock.mockOrderAction(id, action);
  await request('POST', `${ORDERS}/${enc(id)}/${ACTION_PATH[action]}`);
  return getOrder(id);
}

/**
 * 납품 등록 — POST /api/v1/companies/orders/{id}/deliveries
 * 백엔드는 나눠 납품을 받지 않고 전량 납품으로 등록합니다.
 */
export async function deliverOrder(id: string, quantity: number): Promise<OrderDetail> {
  if (USE_MOCK) return mock.mockDeliverOrder(id, quantity);
  const current = await getOrder(id);
  if (quantity < current.quantity - current.deliveredQuantity) {
    return notImplemented('나눠서 납품 등록 — 남은 수량 전부로 등록해 주세요');
  }
  return orderAction(id, 'deliver');
}

interface OrderRegistrationDto {
  orderId: number;
  orderNumber: string;
  orderStatus: string;
  createdAt: string;
}

/** 발주 등록 — POST /api/v1/companies/orders */
export async function createOrder(body: CreateOrderRequest): Promise<OrderDetail> {
  if (USE_MOCK) return mock.mockCreateOrder(body);
  const r = await request<OrderRegistrationDto>('POST', ORDERS, {
    supplierId: Number(body.receiverId),
    itemName: body.item,
    quantity: body.quantity,
    orderAmount: body.amount,
    deliveryDueDate: body.dueDate,
    deliveryLocation: body.place,
    expectedPaymentDate: body.payDueDate,
    memo: body.memo,
  });
  return getOrder(String(r.orderId));
}

// ---------- 거래처·기업 검색 ----------

/** 발주를 낼 수 있는 기업 목록 — GET /api/v1/companies/counterparties */
export async function getCounterparties(): Promise<Counterparty[]> {
  if (USE_MOCK) return mock.mockCounterparties();
  const list = await request<{ companyId: number; companyName: string; businessNo: string }[]>(
    'GET',
    '/api/v1/companies/counterparties',
  );
  return list.map((c) => ({
    id: String(c.companyId),
    name: c.companyName,
    bizNo: formatBizNo(c.businessNo),
  }));
}

/** 기업 검색 (공개 정보) — GET /api/v1/companies/counterparties/search?query= */
export async function searchCompanies(query: string): Promise<CompanyPublicInfo[]> {
  if (USE_MOCK) return mock.mockSearchCompanies(query);
  const list = await request<PublicCompanyDto[]>(
    'GET',
    `/api/v1/companies/counterparties/search?query=${enc(query)}`,
  );
  return list.map(toPublicCompany);
}

/** 기업 공개 정보 상세 — GET /api/v1/companies/counterparties/{id} */
export async function getCompanyDetail(id: string): Promise<CompanyPublicDetail> {
  if (USE_MOCK) return mock.mockCompanyDetail(id);
  const d = await request<PublicCompanyDto & { myOrders: { received: number; sent: number } }>(
    'GET',
    `/api/v1/companies/counterparties/${enc(id)}`,
  );
  return {
    ...toPublicCompany(d),
    myOrders: { received: num(d.myOrders?.received), sent: num(d.myOrders?.sent) },
  };
}

// ---------- 생산자금 ----------

const FUND = '/api/v1/companies/fund';

interface FundLoanDto {
  loanId: number;
  amount: number | string;
  status: LoanStatus;
  executedOn: string | null;
  dueDate: string | null;
  repaidAt: string | null;
  orderId: number;
  orderNumber: string | null;
  itemName: string | null;
  counterpartyName: string | null;
  requestedAt: string | null;
  maxAmount: number | string;
  canIncrease: boolean;
}

interface CorpLimitDto {
  status: CorpLimitApplication['status'];
  applicationNumber: string | null;
  appliedAt: string | null;
  maxAmount: number | string;
  approvedAmount: number | string | null;
  usedAmount: number | string | null;
  approvedScore: number | null;
  approvedAt: string | null;
  reappliedAt: string | null;
  basis: { orderCount: number; orderAmount: number | string; asOf: string } | null;
}

interface FundDto {
  limitApplication: CorpLimitDto;
  grade: {
    label: GradeStatus;
    pd: number | string;
    score: number;
    reasons: { text: string; kind: 'warn' | 'good' }[];
  } | null;
  applicable: {
    orderId: number;
    orderNumber: string | null;
    itemName: string | null;
    counterpartyName: string | null;
    amount: number | string;
    status: OrderStatus;
    availableAmount: number | string | null;
    blockedReason: string | null;
  }[];
  loans: FundLoanDto[];
}

interface OrderLoanStatusDto {
  loan: FundLoanDto | null;
  loanAvailable: { amount: number | string; reason: string } | null;
}

const opt = (v: number | string | null | undefined) => (v == null ? undefined : num(v));

function toOrderLoan(d: FundLoanDto): OrderLoan {
  return {
    id: String(d.loanId),
    amount: num(d.amount),
    status: d.status,
    executedAt: toDate(d.executedOn) || undefined,
    dueDate: toDate(d.dueDate) || undefined,
    repaidAt: toDate(d.repaidAt) || undefined,
    maxAmount: num(d.maxAmount),
    canIncrease: d.canIncrease,
  };
}

function toCorpLimit(d: CorpLimitDto): CorpLimitApplication {
  return {
    status: d.status,
    applicationId: d.applicationNumber ?? undefined,
    appliedAt: toDate(d.appliedAt) || undefined,
    maxAmount: num(d.maxAmount),
    approvedAmount: opt(d.approvedAmount),
    usedAmount: opt(d.usedAmount),
    approvedScore: d.approvedScore ?? undefined,
    approvedAt: toDate(d.approvedAt) || undefined,
    reappliedAt: toDate(d.reappliedAt) || undefined,
    basis: d.basis
      ? {
          orderCount: d.basis.orderCount,
          orderAmount: num(d.basis.orderAmount),
          asOf: toDate(d.basis.asOf),
        }
      : undefined,
  };
}

/** 생산자금 현황 — GET /api/v1/companies/fund */
export async function getFund(): Promise<FundOverview> {
  if (USE_MOCK) return mock.mockFund();
  const d = await request<FundDto>('GET', FUND);
  return {
    limitApplication: toCorpLimit(d.limitApplication),
    grade: d.grade ? { ...d.grade, pd: num(d.grade.pd) } : null,
    applicable: d.applicable.map((a) => ({
      orderId: String(a.orderId),
      item: a.itemName ?? '',
      counterpartyName: a.counterpartyName ?? '',
      amount: num(a.amount),
      status: a.status,
      availableAmount: opt(a.availableAmount),
      blockedReason: a.blockedReason ?? undefined,
    })),
    loans: d.loans.map((l) => ({
      ...toOrderLoan(l),
      orderId: String(l.orderId),
      orderLabel: `${l.orderId} · ${l.itemName ?? ''} · ${l.counterpartyName ?? ''}`,
      requestedAt: toDate(l.requestedAt),
      maxAmount: num(l.maxAmount),
      canIncrease: l.canIncrease,
    })),
  };
}

/** 기업 한도 신청 — POST /api/v1/companies/limit-applications (기업 한도는 기업 하나에 하나, 신청도 한 건) */
export async function applyCorpLimit(): Promise<CorpLimitApplication> {
  if (USE_MOCK) return mock.mockApplyCorpLimit();
  return toCorpLimit(await request<CorpLimitDto>('POST', '/api/v1/companies/limit-applications'));
}

/** 기업 한도 재신청 — POST /api/v1/companies/limit-applications/reapply */
export async function reapplyCorpLimit(): Promise<CorpLimitApplication> {
  if (USE_MOCK) return mock.mockReapplyCorpLimit();
  return toCorpLimit(
    await request<CorpLimitDto>('POST', '/api/v1/companies/limit-applications/reapply'),
  );
}

/**
 * [시연용] 기업 한도 심사 완료 처리. 실제 연결에서는 은행 심사 화면에서 처리합니다.
 * 목업 모드에서만 동작합니다.
 */
export function completeCorpLimitReviewDemo(label: GradeStatus): Promise<CorpLimitApplication> {
  if (USE_MOCK) return mock.mockCompleteCorpLimitReview(label);
  return Promise.reject(new Error('시연용 기능은 목업 모드에서만 쓸 수 있습니다.'));
}

/**
 * 생산자금 신청 — POST /api/v1/companies/orders/{orderId}/loans.
 * 백엔드는 승인 대기(REQUESTED)로 만들고, 여신 담당자가 승인하면 실행됩니다. 처리 뒤 발주 상세를 다시 읽습니다.
 */
export async function requestLoan(orderId: string, amount: number): Promise<OrderDetail> {
  if (USE_MOCK) return mock.mockRequestLoan(orderId, amount);
  await request('POST', `${ORDERS}/${enc(orderId)}/loans`, { amount });
  return getOrder(orderId);
}

/** 생산자금 추가 실행 — POST /api/v1/companies/loans/{loanId}/increase. 처리 뒤 발주 상세를 다시 읽습니다. */
export async function increaseLoan(loanId: string, amount: number): Promise<OrderDetail> {
  if (USE_MOCK) return mock.mockIncreaseLoan(loanId, amount);
  const r = await request<OrderLoanStatusDto>(
    'POST',
    `/api/v1/companies/loans/${enc(loanId)}/increase`,
    {
      amount,
    },
  );
  return getOrder(String(r.loan?.orderId ?? ''));
}

// ---------- 경보 ----------

interface CompanyAlertItemDto {
  alertId: number;
  companyName: string;
  stage: string;
  reasons: string[] | null;
  impact: string | null;
  endAt: string | null;
}

function toPartnerAlert(a: CompanyAlertItemDto): PartnerAlert {
  return {
    companyName: a.companyName,
    stage: a.stage as AlertStage,
    reasons: a.reasons ?? [],
    impact: a.impact ?? '',
    resolvedAt: toDate(a.endAt) || undefined,
  };
}

/** 거래처 경보 — GET /api/v1/companies/alerts (나와 거래 중인 기업의 경보) */
export async function getAlerts(): Promise<AlertsOverview> {
  if (USE_MOCK) return mock.mockAlerts();
  const d = await request<{ current: CompanyAlertItemDto[]; resolved: CompanyAlertItemDto[] }>(
    'GET',
    '/api/v1/companies/alerts',
  );
  return { current: d.current.map(toPartnerAlert), resolved: d.resolved.map(toPartnerAlert) };
}

// ---------- 내 정보 ----------

interface MyInfoDto {
  company: MyInfo['company'];
  consents: {
    termId: number;
    key: ConsentKey;
    label: string;
    required: boolean;
    agreed: boolean;
    agreedAt: string | null;
  }[];
  account: {
    loginId: string;
    accountType: string;
    lastLogin: string | null;
    passwordChangedAt: string | null;
  };
  payoutAccount: { bankCode: string; accountCode: string } | null;
}

/** 동의 항목(key) → 약관 번호. 선택 동의를 바꿀 때 씁니다. */
const termIds = new Map<string, number>();

function toMyInfo(d: MyInfoDto): MyInfo {
  d.consents.forEach((c) => termIds.set(c.key, c.termId));
  return {
    company: { ...d.company, bizNo: formatBizNo(d.company.bizNo) },
    consents: d.consents.map((c) => ({
      key: c.key,
      label: c.label,
      required: c.required,
      agreed: c.agreed,
      agreedAt: toDateTime(c.agreedAt),
    })),
    account: {
      loginId: d.account.loginId,
      accountType: d.account.accountType,
      // 백엔드에 최근 접속 기록이 없습니다.
      lastLogin: toDateTime(d.account.lastLogin) || '-',
    },
    payoutAccount: d.payoutAccount,
  };
}

/** 내 정보 — GET /api/v1/companies/me */
export async function getMyInfo(): Promise<MyInfo> {
  if (USE_MOCK) return mock.mockMyInfo();
  return toMyInfo(await request<MyInfoDto>('GET', '/api/v1/companies/me'));
}

/** 선택 동의 변경 — PATCH /api/v1/companies/me/consents/{termId} */
export async function updateConsent(key: string, agreed: boolean): Promise<MyInfo> {
  if (USE_MOCK) return mock.mockUpdateConsent(key, agreed);
  if (!termIds.has(key)) await getMyInfo();
  const termId = termIds.get(key);
  if (termId == null) throw new Error('동의 항목을 찾을 수 없습니다.');
  return toMyInfo(
    await request<MyInfoDto>('PATCH', `/api/v1/companies/me/consents/${termId}`, { agreed }),
  );
}
