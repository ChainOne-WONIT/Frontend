/* 은행 백오피스(심사) 목업 데이터와 동작. 모든 기업·거래 데이터는 가상입니다. */
import { ApiError, mockDelay } from '../api/client';
import { isBankReview, isOpenApplication, isRejected } from '../lib/status';
import type {
  BankLoginResponse,
  BankMessage,
  BankMessages,
  BankRole,
  BankRoleName,
  MyActivity,
  BankUser,
  Chain,
  ChainQuery,
  ChainTier,
  GradeStatus,
  PastOrder,
  AlertStage,
  OrderStatus,
  BankSummary,
  ChainView,
  CompanyReviewInfo,
  CompanyReviewLog,
  CompanyReviewLogQuery,
  CompanyReviewLogView,
  CompanyReviewOverview,
  CompanyReviewPatch,
  KoditResultRequest,
  ReviewApplication,
  ReviewApplications,
  ReviewDashboard,
  ReviewDecisionRequest,
  ReviewDetail,
  ViewReason,
} from '../api/types';
import { won } from '../lib/format';
import { computeAlerts, loanCounts, loans, paymentDelays } from './loan-data';
import { noticesFor } from './notices';
import {
  addAudit,
  auditLogs,
  isMessageHandled,
  markMessageHandled,
  nowStamp,
  settings,
  signupApps,
} from './shared';

const AS_OF = '2026-11-23';
const REVIEWER = '김하늘(심사)';
const today = () => new Date().toISOString().slice(0, 10);
const addYear = (d: string) => `${Number(d.slice(0, 4)) + 1}${d.slice(4)}`;

// ---------- 로그인 ----------
/** 시연용 은행 직원 계정 */
export const MOCK_BANK_ACCOUNTS: (BankUser & { password: string; ready: boolean })[] = [
  {
    type: 'bank',
    employeeNo: 'review01',
    password: 'chainone1!',
    name: '김하늘',
    role: 'review',
    roleLabel: '심사 담당',
    ready: true,
  },
  {
    type: 'bank',
    employeeNo: 'ops01',
    password: 'chainone1!',
    name: '박서진',
    role: 'ops',
    roleLabel: '운영 담당',
    ready: true,
  },
  {
    type: 'bank',
    employeeNo: 'loan01',
    password: 'chainone1!',
    name: '이도윤',
    role: 'loan',
    roleLabel: '여신 담당',
    ready: true,
  },
];

export function mockLoginBank(employeeNo: string, password: string): Promise<BankLoginResponse> {
  const acc = MOCK_BANK_ACCOUNTS.find((a) => a.employeeNo === employeeNo);
  if (!acc || acc.password !== password) {
    return Promise.reject(
      new ApiError('직원번호 또는 비밀번호가 맞지 않습니다.', 401, 'INVALID_CREDENTIALS'),
    );
  }
  if (!acc.ready) {
    return Promise.reject(
      new ApiError(`${acc.roleLabel} 화면은 아직 준비 중입니다.`, 501, 'NOT_IMPLEMENTED'),
    );
  }
  const { type, name, role, roleLabel } = acc;
  return mockDelay({
    accessToken: `mock-token-${employeeNo}`,
    user: { type, employeeNo, name, role, roleLabel },
  });
}

// ---------- 기업 심사 정보 ----------
const companies: CompanyReviewInfo[] = [
  {
    id: 'X',
    name: '한성모터스(주)',
    grade: 'STABLE',
    years: 28,
    revenue: 164_000_000_000,
    totalDebt: 115_000_000_000,
    totalEquity: 50_000_000_000,
    debtRatio: 230,
    pd: 1.2,
    overdue: false,
    taxArrears: false,
    closed: false,
    bankruptcy: false,
  },
  {
    id: 'A',
    name: '에이스정밀(주)',
    grade: 'STABLE',
    years: 14,
    revenue: 12_000_000_000,
    totalDebt: 8_000_000_000,
    totalEquity: 5_000_000_000,
    debtRatio: 160,
    pd: 2.1,
    overdue: false,
    taxArrears: false,
    closed: false,
    bankruptcy: false,
  },
  {
    id: 'B',
    name: '청운테크(주)',
    grade: 'WATCH',
    years: 7,
    revenue: 3_800_000_000,
    totalDebt: 2_100_000_000,
    totalEquity: 1_000_000_000,
    debtRatio: 210,
    pd: 5.3,
    overdue: false,
    taxArrears: false,
    closed: false,
    bankruptcy: false,
  },
  {
    id: 'C',
    name: '동진산업(주)',
    grade: 'EXCLUDED',
    years: 3,
    revenue: 900_000_000,
    totalDebt: 1_700_000_000,
    totalEquity: 500_000_000,
    debtRatio: 340,
    pd: 9.4,
    overdue: false,
    taxArrears: true,
    closed: false,
    bankruptcy: false,
  },
  {
    id: 'D',
    name: '대광금속(주)',
    grade: 'STABLE',
    years: 11,
    revenue: 6_400_000_000,
    totalDebt: 4_500_000_000,
    totalEquity: 2_500_000_000,
    debtRatio: 180,
    pd: 3.1,
    overdue: false,
    taxArrears: false,
    closed: false,
    bankruptcy: false,
  },
];

const editLogs: CompanyReviewLog[] = [
  {
    date: '2026-11-20',
    actor: REVIEWER,
    companyId: 'C',
    companyName: '동진산업(주)',
    text: '세금 체납 없음 → 있음',
    reason: '국세청 체납 확인 (11-20)',
  },
  {
    date: '2026-11-12',
    actor: REVIEWER,
    companyId: 'B',
    companyName: '청운테크(주)',
    text: '부채비율 190% → 210%',
    reason: '3분기 재무제표 반영',
  },
  {
    date: '2026-11-05',
    actor: '박서준(심사)',
    companyId: 'D',
    companyName: '대광금속(주)',
    text: '매출 58억 → 64억',
    reason: '부가세 신고 자료 반영',
  },
  {
    date: '2026-10-28',
    actor: '박서준(심사)',
    companyId: 'A',
    companyName: '에이스정밀(주)',
    text: '업력 13년 → 14년',
    reason: '설립일 재확인',
  },
];

/** 예측 부실확률로 등급: 안정 기준 미만 안정 · 제외 기준 이상 제외 · 그 사이 관찰 (운영 설정값) */
function gradeOf(pd: number): GradeStatus {
  const g = settings.grade;
  return pd < g.stableBelow ? 'STABLE' : pd >= g.excludeFrom ? 'EXCLUDED' : 'WATCH';
}

// ---------- 한도 신청 ----------
/** 위험 단계(riskStage)는 조회할 때 리스크 레이더 결과로 채웁니다. */
const applications: Omit<ReviewApplication, 'riskStage'>[] = [
  {
    id: 'LA-31',
    reviewKind: 'NEW',
    companyId: 'C',
    companyName: '동진산업(주)',
    counterpartyName: '청운테크(주)',
    appliedAt: '2026-11-20',
    pd: 9.4,
    status: 'SUBMITTED',
  },
  {
    id: 'LA-32',
    reviewKind: 'RE',
    companyId: 'D',
    companyName: '대광금속(주)',
    counterpartyName: '에이스정밀(주)',
    appliedAt: '2026-11-22',
    pd: 3.1,
    status: 'SUBMITTED',
  },
  {
    id: 'LA-29',
    reviewKind: 'NEW',
    companyId: 'B',
    companyName: '청운테크(주)',
    counterpartyName: '에이스정밀(주)',
    appliedAt: '2026-11-18',
    pd: 5.3,
    status: 'PENDING_GUARANTEE',
  },
  {
    id: 'LA-27',
    reviewKind: 'NEW',
    companyId: 'A',
    companyName: '에이스정밀(주)',
    counterpartyName: '한성모터스(주)',
    appliedAt: '2026-11-11',
    pd: 2.1,
    status: 'APPROVED',
    amount: 800_000_000,
    expireAt: '2027-11-12',
  },
  {
    id: 'LA-22',
    reviewKind: 'NEW',
    companyId: 'X',
    companyName: '한성모터스(주)',
    counterpartyName: '대한오토(주)',
    appliedAt: '2026-10-28',
    pd: 1.2,
    status: 'APPROVED',
    amount: 2_200_000_000,
    expireAt: '2027-10-30',
  },
  {
    id: 'LA-18',
    reviewKind: 'NEW',
    companyId: 'X',
    companyName: '한성모터스(주)',
    counterpartyName: '미래모빌리티(주)',
    appliedAt: '2026-08-12',
    pd: 1.2,
    status: 'APPROVED',
    amount: 800_000_000,
    expireAt: '2027-08-14',
  },
  {
    id: 'LA-20',
    reviewKind: 'NEW',
    companyId: 'E',
    companyName: '세진테크(주)',
    counterpartyName: '청운테크(주)',
    appliedAt: '2026-10-05',
    pd: 4.6,
    status: 'BANK_REJECTED',
    excludeReason: '세금 체납',
  },
];

/**
 * 신청 기업의 현재 위험 단계: 신규 심사는 아직 심사 전이라 등급 없음(null).
 * 재심사는 리스크 레이더에 잡힌 기업이면 그 단계, 아니면 정상.
 */
function withRisk(list: Omit<ReviewApplication, 'riskStage'>[]): ReviewApplication[] {
  const alerts = computeAlerts();
  return list.map((a) => ({
    ...a,
    riskStage:
      a.reviewKind === 'NEW'
        ? null
        : (alerts.find((al) => al.companyName === a.companyName)?.stage ?? '정상'),
  }));
}

interface Extra {
  account: string;
  factors: { text: string; delta: number }[];
  order: ReviewDetail['order'];
  chainPath: string[];
  decision?: ReviewDetail['decision'];
}

const extras: Record<string, Extra> = {
  'LA-31': {
    account: '1005-402-778800',
    factors: [
      { text: '최근 6개월 연체 2회', delta: 2.6 },
      { text: '부채비율 340%', delta: 1.5 },
      { text: '거래 기간 1년 미만', delta: 0.9 },
    ],
    order: {
      id: 'PO-1003',
      item: '강판 절단',
      amount: 100_000_000,
      dueDate: '2026-12-20',
      quantity: 6000,
      unit: '개',
      place: '청운테크(주) 시흥공장',
      status: 'ACCEPTED',
    },
    chainPath: ['한성모터스(주)', '에이스정밀(주)', '청운테크(주)', '동진산업(주)'],
  },
  'LA-32': {
    account: '1005-881-204417',
    factors: [
      { text: '업력 10년 이상', delta: -1.2 },
      { text: '최근 1년 연체 없음', delta: -0.8 },
      { text: '부채비율 180%', delta: 0.4 },
    ],
    order: {
      id: 'PO-1012',
      item: '알루미늄 주물',
      amount: 240_000_000,
      dueDate: '2026-12-28',
      quantity: 3200,
      unit: '개',
      place: '에이스정밀(주) 안산공장',
      status: 'ACCEPTED',
    },
    chainPath: ['한성모터스(주)', '에이스정밀(주)', '대광금속(주)'],
  },
  'LA-29': {
    account: '1005-317-662090',
    factors: [
      { text: '부채비율 210%', delta: 1.1 },
      { text: '매출 감소 (전년 대비 -12%)', delta: 0.9 },
      { text: '거래 기간 5년 이상', delta: -0.6 },
    ],
    order: {
      id: 'PO-1002',
      item: '브래킷 도금',
      amount: 400_000_000,
      dueDate: '2026-12-15',
      quantity: 20000,
      unit: '개',
      place: '에이스정밀(주) 안산공장',
      status: 'PENDING',
    },
    chainPath: ['한성모터스(주)', '에이스정밀(주)', '청운테크(주)'],
    decision: { result: 'PASS', by: REVIEWER, at: '2026-11-19' },
  },
};

/** 신청 기업이 과거에 주고받은 발주 (지급 완료·반려·취소) */
const PAST_ORDERS: Record<string, PastOrder[]> = {
  '동진산업(주)': [
    {
      orderId: 'PO-0871',
      direction: '수주',
      counterparty: '청운테크(주)',
      item: '브래킷 가공',
      amount: 85_000_000,
      dueDate: '2026-06-30',
      closedAt: '2026-07-22',
      status: 'COMPLETED',
      delayDays: 9,
    },
    {
      orderId: 'PO-0794',
      direction: '수주',
      counterparty: '청운테크(주)',
      item: '볼트 체결부',
      amount: 60_000_000,
      dueDate: '2026-04-15',
      closedAt: '2026-05-08',
      status: 'COMPLETED',
      delayDays: 14,
    },
    {
      orderId: 'PO-0702',
      direction: '수주',
      counterparty: '청운테크(주)',
      item: '브래킷 가공',
      amount: 40_000_000,
      dueDate: '2026-02-20',
      closedAt: '2026-02-24',
      status: 'CANCELED',
      delayDays: 0,
    },
  ],
  '대광금속(주)': [
    {
      orderId: 'PO-0912',
      direction: '수주',
      counterparty: '한성모터스(주)',
      item: '프레스 금형 부품',
      amount: 210_000_000,
      dueDate: '2026-08-31',
      closedAt: '2026-09-15',
      status: 'COMPLETED',
      delayDays: 0,
    },
    {
      orderId: 'PO-0915',
      direction: '발주',
      counterparty: '세림소재(주)',
      item: '냉연 강판',
      amount: 80_000_000,
      dueDate: '2026-08-10',
      closedAt: '2026-08-28',
      status: 'COMPLETED',
      delayDays: 0,
    },
    {
      orderId: 'PO-0833',
      direction: '수주',
      counterparty: '한성모터스(주)',
      item: '프레스 금형 부품',
      amount: 180_000_000,
      dueDate: '2026-05-31',
      closedAt: '2026-06-18',
      status: 'COMPLETED',
      delayDays: 2,
    },
  ],
  '청운테크(주)': [
    {
      orderId: 'PO-0868',
      direction: '수주',
      counterparty: '에이스정밀(주)',
      item: '전장 하네스',
      amount: 320_000_000,
      dueDate: '2026-07-15',
      closedAt: '2026-08-05',
      status: 'COMPLETED',
      delayDays: 3,
    },
    {
      orderId: 'PO-0871',
      direction: '발주',
      counterparty: '동진산업(주)',
      item: '브래킷 가공',
      amount: 85_000_000,
      dueDate: '2026-06-30',
      closedAt: '2026-07-22',
      status: 'COMPLETED',
      delayDays: 9,
    },
    {
      orderId: 'PO-0790',
      direction: '수주',
      counterparty: '한성모터스(주)',
      item: '전장 하네스',
      amount: 150_000_000,
      dueDate: '2026-04-30',
      closedAt: '2026-05-02',
      status: 'REJECTED',
      delayDays: 0,
    },
  ],
};

/** 예측 부실확률 → 신용위험 점수(0~100, 높을수록 위험)와 기업 화면과 같은 등급 */
function riskScore(pd: number): { score: number; riskLabel: GradeStatus } {
  const score = Math.max(0, Math.min(100, Math.round(20 + pd * 5.6)));
  return { score, riskLabel: score < 40 ? 'STABLE' : score < 70 ? 'WATCH' : 'EXCLUDED' };
}

function find(id: string) {
  const a = applications.find((x) => x.id === id);
  if (!a) throw new ApiError('신청을 찾을 수 없습니다.', 404, 'NOT_FOUND');
  return a;
}

function toDetail(src: Omit<ReviewApplication, 'riskStage'>): ReviewDetail {
  const [a] = withRisk([src]);
  const c = companies.find((x) => x.id === a.companyId);
  const e = extras[a.id] ?? {
    account: '-',
    factors: [],
    order: {
      id: '-',
      item: '-',
      amount: 0,
      dueDate: '-',
      quantity: 0,
      unit: '',
      place: '-',
      status: 'ACCEPTED' as const,
    },
    chainPath: [a.counterpartyName, a.companyName],
  };
  const checks = [
    { label: '현재 연체', ok: !c?.overdue },
    { label: '세금 체납', ok: !c?.taxArrears },
    { label: '휴·폐업', ok: !c?.closed },
    { label: '부도·회생 이력', ok: !c?.bankruptcy },
    { label: '수락된 발주', ok: e.order.status !== 'PENDING' || !isBankReview(a.status) },
  ];
  const label = gradeOf(a.pd);
  return {
    ...a,
    account: e.account,
    consentCount: 5,
    consentAt: a.appliedAt,
    checks,
    grade: {
      label,
      factors: e.factors,
      stableBelow: settings.grade.stableBelow,
      excludeFrom: settings.grade.excludeFrom,
      ...riskScore(a.pd),
    },
    pastOrders: PAST_ORDERS[a.companyName] ?? [],
    order: e.order,
    chainPath: e.chainPath,
    systemDecision: checks.every((x) => x.ok) && label !== 'EXCLUDED' ? 'PASS' : 'EXCLUDE',
    decision: e.decision,
  };
}

// ---------- API ----------
/** 이 목록 밖에서 이미 승인된 한도 합계 (상품 전체 한도 집계용) */
const OTHER_APPROVED_LIMIT = 800_000_000;

/** 은행 역할 공통 집계. 운영 대시보드에서도 씁니다. */
export function bankSummary(): BankSummary {
  const approved = applications.filter((a) => a.status === 'APPROVED');
  return {
    counts: {
      reviewPending: applications.filter((a) => isOpenApplication(a.status)).length,
      loanPending: loanCounts().loanPending,
      alertCompanies: loanCounts().alertCompanies,
      signupPending: signupApps.filter((s) => s.status === 'PENDING').length,
    },
    product: {
      guaranteeTotal: 20_000_000_000,
      approvedLimitSum: OTHER_APPROVED_LIMIT + approved.reduce((s, a) => s + (a.amount ?? 0), 0),
      loanBalanceSum: loanCounts().loanBalance,
    },
  };
}

export function mockReviewDashboard(): Promise<ReviewDashboard> {
  const today = nowStamp().slice(0, 10);
  const open = applications.filter((a) => isOpenApplication(a.status));
  return mockDelay({
    asOf: AS_OF,
    ...bankSummary(),
    koditPending: applications.filter((a) => a.status === 'PENDING_GUARANTEE').length,
    todayDone: auditLogs.filter(
      (l) => l.actor === REVIEWER && l.kind === '처리' && l.at.startsWith(today),
    ).length,
    alerts: computeAlerts().map((al) => ({
      id: al.id,
      companyName: al.companyName,
      stage: al.stage,
      score: al.score,
      signals: al.signals.map((x) => ({ label: x.label, points: x.points })),
      lastAction: al.actions[0] && `${al.actions[0].type} · ${al.actions[0].at.slice(5)}`,
      applicationId: open.find((a) => a.companyName === al.companyName)?.id,
    })),
    recentLogs: auditLogs.filter((l) => l.actor === REVIEWER).slice(0, 4),
    today: withRisk(applications.filter((a) => isOpenApplication(a.status))),
  });
}

export function mockReviewApplications(): Promise<ReviewApplications> {
  return mockDelay({
    asOf: AS_OF,
    pending: withRisk(applications.filter((a) => isOpenApplication(a.status))),
    done: withRisk(applications.filter((a) => a.status === 'APPROVED' || isRejected(a.status))),
  });
}

export function mockReviewDetail(id: string, reason: ViewReason): Promise<ReviewDetail> {
  try {
    const a = find(id);
    addAudit({
      actor: REVIEWER,
      kind: '조회',
      content: `심사 상세 조회 (사유: ${reason})`,
      target: `${a.id} ${a.companyName}`,
    });
    return mockDelay(toDetail(a));
  } catch (e) {
    return Promise.reject(e);
  }
}

/** 신용보증기금에 신청 기업 데이터 보내기: 심사 중(REVIEW)인 신청만, 보내면 신보 심사 중 */
export function mockSendToKodit(id: string): Promise<ReviewDetail> {
  try {
    const a = find(id);
    if (!isBankReview(a.status))
      throw new ApiError('이미 신용보증기금에 보낸 신청입니다.', 409, 'ALREADY_SENT');
    a.status = 'PENDING_GUARANTEE';
    addAudit({
      actor: REVIEWER,
      kind: '처리',
      content: '신용보증기금에 기업 데이터 제출',
      target: `${a.id} ${a.companyName}`,
    });
    markMessageHandled('review', `review-${a.id}`);
    return mockDelay(toDetail(a));
  } catch (e) {
    return Promise.reject(e);
  }
}

export function mockReviewDecision(id: string, req: ReviewDecisionRequest): Promise<ReviewDetail> {
  try {
    const a = find(id);
    const d = toDetail(a);
    if (!isBankReview(a.status))
      throw new ApiError('이미 판정한 신청입니다.', 409, 'ALREADY_DECIDED');
    if (req.result !== d.systemDecision && !req.reason?.trim())
      throw new ApiError(
        '시스템 판정과 다르게 확정하려면 사유를 입력해 주세요.',
        400,
        'REASON_REQUIRED',
      );
    const decision = {
      result: req.result,
      reason: req.reason?.trim() || undefined,
      by: REVIEWER,
      at: today(),
    };
    extras[id] = {
      ...(extras[id] ?? {
        account: d.account,
        factors: [],
        order: d.order,
        chainPath: d.chainPath,
      }),
      decision,
    };
    addAudit({
      actor: REVIEWER,
      kind: '처리',
      content: `한도 심사 ${req.result === 'PASS' ? '통과' : '제외'}로 확정`,
      target: `${a.id} ${a.companyName}`,
    });
    // 판정을 확정하면 이 신청의 알림은 처리한 것으로 봅니다. 신보 결과는 신보 회신이 온 뒤 목록에서 입력합니다.
    markMessageHandled('review', `review-${a.id}`);
    if (req.result === 'PASS') {
      a.status = 'PENDING_GUARANTEE';
    } else {
      a.status = 'BANK_REJECTED';
      a.excludeReason =
        req.reason?.trim() || d.checks.find((c) => !c.ok)?.label || `예측 부실확률 ${a.pd}%`;
    }
    return mockDelay(toDetail(a));
  } catch (e) {
    return Promise.reject(e);
  }
}

export function mockKoditResult(id: string, req: KoditResultRequest): Promise<ReviewDetail> {
  try {
    const a = find(id);
    if (a.status !== 'PENDING_GUARANTEE')
      throw new ApiError('신보 심사 중인 신청이 아닙니다.', 409, 'INVALID_STATE');
    if (req.approved) {
      if (!req.amount || req.amount <= 0)
        throw new ApiError('승인 한도를 입력해 주세요.', 400, 'INVALID');
      a.status = 'APPROVED';
      a.amount = req.amount;
      a.expireAt = req.expireAt || addYear(today());
    } else {
      a.status = 'GUARANTEE_REJECTED';
      a.excludeReason = req.reason?.trim() || undefined;
    }
    addAudit({
      actor: REVIEWER,
      kind: '처리',
      content: req.approved ? `신보 승인 결과 입력: ${won(a.amount)}` : '신보 거절 입력',
      target: `${a.id} ${a.companyName}`,
    });
    return mockDelay(toDetail(a));
  } catch (e) {
    return Promise.reject(e);
  }
}

export function mockCompanyReviews(): Promise<CompanyReviewOverview> {
  return mockDelay({ asOf: AS_OF, companies });
}

/** 수정 이력: 기업명·수정자는 이름 일부로, 기간은 일자 앞뒤 포함 */
export function mockCompanyReviewLogs(
  q: CompanyReviewLogQuery = {},
): Promise<CompanyReviewLogView> {
  const company = q.company?.trim();
  const actor = q.actor?.trim();
  const logs = editLogs.filter(
    (l) =>
      (!company || l.companyName.includes(company)) &&
      (!actor || l.actor.includes(actor)) &&
      (!q.from || l.date >= q.from) &&
      (!q.to || l.date <= q.to),
  );
  const actors = [...new Set(editLogs.map((l) => l.actor))].sort((a, b) =>
    a.localeCompare(b, 'ko'),
  );
  return mockDelay({ asOf: AS_OF, logs, actors });
}

const FIELD_LABEL: Record<keyof CompanyReviewPatch, string> = {
  years: '업력',
  revenue: '매출',
  totalDebt: '부채총계',
  totalEquity: '자본총계',
  overdue: '현재 연체',
  taxArrears: '세금 체납',
  closed: '휴·폐업',
  bankruptcy: '부도·회생',
};

function show(key: keyof CompanyReviewPatch, v: number | boolean) {
  if (typeof v === 'boolean') return v ? '있음' : '없음';
  if (key === 'years') return `${v}년`;
  return `${Math.round(v / 1e8).toLocaleString()}억`;
}

export function mockUpdateCompanyReview(
  id: string,
  patch: CompanyReviewPatch,
  reason?: string,
): Promise<CompanyReviewOverview> {
  const c = companies.find((x) => x.id === id);
  const why = reason?.trim() ? ` (사유: ${reason.trim()})` : '';
  if (!c) return Promise.reject(new ApiError('기업을 찾을 수 없습니다.', 404, 'NOT_FOUND'));
  if (patch.totalEquity !== undefined && patch.totalEquity <= 0)
    return Promise.reject(new ApiError('자본총계는 0보다 커야 합니다.', 400, 'INVALID_EQUITY'));
  const changes: string[] = [];
  const oldDebt = c.debtRatio;
  for (const k of Object.keys(patch) as (keyof CompanyReviewPatch)[]) {
    const v = patch[k];
    if (v === undefined || v === c[k]) continue;
    changes.push(`${FIELD_LABEL[k]} ${show(k, c[k])} → ${show(k, v)}`);
    (c as unknown as Record<string, unknown>)[k] = v;
  }
  if (changes.length) {
    // 부채비율은 부채총계 ÷ 자본총계로 다시 계산합니다.
    c.debtRatio = Math.round((c.totalDebt / c.totalEquity) * 100);
    if (c.debtRatio !== oldDebt) changes.push(`부채비율 ${oldDebt}% → ${c.debtRatio}%`);
    // 데모: 부채비율이 바뀌면 그만큼 부실확률도 조금 움직입니다 (100%p당 0.5%p).
    if (c.debtRatio !== oldDebt) {
      c.pd = Math.max(0.5, Math.round((c.pd + (c.debtRatio - oldDebt) / 200) * 10) / 10);
      applications.filter((a) => a.companyId === id).forEach((a) => (a.pd = c.pd));
    }
    c.grade = gradeOf(c.pd);
    addAudit({
      actor: REVIEWER,
      kind: '처리',
      content: `기업 심사 정보 수정: ${changes.join(', ')}${why}`,
      target: c.name,
    });
    editLogs.unshift({
      date: today(),
      actor: REVIEWER,
      companyId: c.id,
      companyName: c.name,
      text: changes.join(', '),
      reason: reason?.trim() || undefined,
    });
  }
  return mockDelay({ asOf: AS_OF, companies });
}

// ---------- 체인 ----------
type Order = [
  orderId: string,
  amount: number,
  status: OrderStatus,
  loan?: [string, number, string],
];

/** 기업 이름과 경보 단계, 그 사이 발주로 체인 하나를 만듭니다. 구분은 순서대로 시작 기업·1차·2차·3차. */
function chain(id: string, nodes: [string, AlertStage][], orders: Order[]): Chain {
  const tiers: ChainTier[] = ['시작 기업', '1차', '2차', '3차'];
  return {
    id,
    rootName: nodes[0][0],
    orderTotal: orders[0][1],
    loanBalance: orders.reduce((s, o) => s + (o[3]?.[1] ?? 0), 0),
    nodes: nodes.map(([name, stage], i) => ({ name, tier: tiers[i], stage })),
    links: orders.map(([orderId]) => ({ orderId })),
    rows: orders.map(([orderId, amount, status, loan], i) => ({
      orderId,
      from: nodes[i][0],
      to: nodes[i + 1][0],
      amount,
      status,
      loan: loan && { id: loan[0], amount: loan[1], statusLabel: loan[2] },
    })),
  };
}

const HS = '한성모터스(주)';
const chains: Chain[] = [
  chain(
    'CH-1',
    [
      [HS, '정상'],
      ['에이스정밀(주)', '정상'],
      ['청운테크(주)', '관심'],
      ['동진산업(주)', '주의'],
    ],
    [
      ['PO-1001', 1_000_000_000, 'ACCEPTED', ['LN-1', 500_000_000, '실행']],
      ['PO-1002', 400_000_000, 'PENDING', ['LN-14', 320_000_000, '승인 대기']],
      ['PO-1003', 100_000_000, 'ACCEPTED', ['LN-7', 80_000_000, '연체']],
    ],
  ),
  chain(
    'CH-2',
    [
      [HS, '정상'],
      ['대광금속(주)', '정상'],
      ['세림소재(주)', '정상'],
    ],
    [
      ['PO-1012', 240_000_000, 'ACCEPTED', ['LN-21', 150_000_000, '실행']],
      ['PO-1019', 90_000_000, 'DELIVERED'],
    ],
  ),
  chain(
    'CH-3',
    [
      ['미래모빌리티(주)', '정상'],
      [HS, '정상'],
      ['대광금속(주)', '정상'],
    ],
    [
      ['PO-2018', 600_000_000, 'RECEIVED', ['LN-9', 300_000_000, '실행']],
      ['PO-2044', 200_000_000, 'ACCEPTED'],
    ],
  ),
  chain(
    'CH-4',
    [
      ['대한오토(주)', '정상'],
      [HS, '정상'],
      ['세진테크(주)', '관심'],
      ['우진정공(주)', '정상'],
    ],
    [
      ['PO-2031', 600_000_000, 'DELIVERED', ['LN-12', 600_000_000, '실행']],
      ['PO-2052', 200_000_000, 'ACCEPTED', ['LN-17', 80_000_000, '실행']],
      ['PO-2060', 80_000_000, 'PENDING'],
    ],
  ),
  chain(
    'CH-5',
    [
      ['그린EV(주)', '정상'],
      [HS, '정상'],
      ['청운테크(주)', '관심'],
      ['동진산업(주)', '주의'],
    ],
    [
      ['PO-2071', 900_000_000, 'ACCEPTED', ['LN-22', 400_000_000, '실행']],
      ['PO-2075', 300_000_000, 'ACCEPTED', ['LN-23', 200_000_000, '실행']],
      ['PO-2079', 60_000_000, 'PENDING'],
    ],
  ),
  chain(
    'CH-6',
    [
      ['동방모빌리티(주)', '정상'],
      ['에이스정밀(주)', '정상'],
      [HS, '정상'],
    ],
    [
      ['PO-3002', 500_000_000, 'ACCEPTED', ['LN-25', 250_000_000, '실행']],
      ['PO-3008', 150_000_000, 'DELIVERED'],
    ],
  ),
  chain(
    'CH-7',
    [
      ['서해조선(주)', '정상'],
      ['남부중공업(주)', '관심'],
      ['에이스정밀(주)', '정상'],
      [HS, '정상'],
    ],
    [
      ['PO-3101', 1_200_000_000, 'ACCEPTED', ['LN-27', 600_000_000, '실행']],
      ['PO-3105', 300_000_000, 'ACCEPTED'],
      ['PO-3110', 70_000_000, 'PENDING'],
    ],
  ),
  // 대광금속이 금형·지그를 한성모터스 공구사업부에 맡긴 역방향 발주
  chain(
    'CH-8',
    [
      ['대광금속(주)', '정상'],
      [HS, '정상'],
    ],
    [['PO-3204', 120_000_000, 'ACCEPTED', ['LN-29', 60_000_000, '실행']]],
  ),
];

/**
 * 체인 조회: 기업을 검색하면 그 기업이 들어 있는 체인을 모두, 구분을 고르면 그 구분으로 들어 있는 체인만.
 * 기업을 둘 이상 검색하면 그 기업들끼리 주고받은 발주가 있는 체인만 (A → B, B → A 모두).
 */
export function mockChains(q: ChainQuery = {}): Promise<ChainView> {
  const names = new Set((q.companies ?? []).map((c) => c.trim()).filter(Boolean));
  const inTier = (c: Chain) =>
    c.nodes.some((n) => names.has(n.name) && (!q.tier || n.tier === q.tier));
  const list =
    names.size === 0
      ? chains
      : names.size === 1
        ? chains.filter(inTier)
        : chains.filter(
            (c) => inTier(c) && c.rows.some((r) => names.has(r.from) && names.has(r.to)),
          );
  const companies = [...new Set(chains.flatMap((c) => c.nodes.map((n) => n.name)))].sort((a, b) =>
    a.localeCompare(b, 'ko'),
  );
  return mockDelay({ asOf: AS_OF, companies, chains: list });
}

/** 은행 공통 집계 (단말 메뉴의 대기 건수) */
export function mockBankSummary(): Promise<BankSummary> {
  return mockDelay(bankSummary());
}

const ROLE_NAME: Record<BankRole, BankRoleName> = { review: '심사', loan: '여신', ops: '운영' };

/** 이 역할이 처리할 일 (누르면 그 건의 화면으로 갑니다) */
function workMessages(role: BankRole): BankMessage[] {
  if (role === 'review') {
    const alerted = new Map(computeAlerts().map((a) => [a.companyName, a]));
    return applications
      .filter((a) => isOpenApplication(a.status))
      .map((a) => {
        const al = alerted.get(a.companyName);
        return {
          id: `review-${a.id}`,
          at: a.appliedAt,
          tag: isBankReview(a.status) ? '심사 대기' : '신보 결과 입력',
          urgent: !!al,
          title: `${a.id} ${a.companyName}`,
          detail: `한도 신청 · 발주처 ${a.counterpartyName}${al ? ` · 리스크 ${al.stage}` : ''}`,
          to: `/bank/review/applications/${a.id}`,
        };
      });
  }
  if (role === 'loan') {
    return [
      ...computeAlerts().map((a) => ({
        id: `alert-${a.id}`,
        at: a.actions[0]?.at ?? AS_OF,
        tag: `리스크 ${a.stage}`,
        urgent: a.stage !== '관심',
        title: a.companyName,
        detail: `${a.score}점 · ${a.signals.map((s) => s.label).join(', ')}`,
        to: `/bank/loan/alerts/${a.id}`,
      })),
      ...loans
        .filter((l) => l.status === 'OVERDUE')
        .map((l) => ({
          id: `overdue-${l.id}`,
          at: l.dueDate ?? l.appliedAt,
          tag: '상환 지연',
          urgent: true,
          readOnOpen: true,
          title: `${l.id} ${l.companyName}`,
          detail: `만기 ${l.dueDate} · ${won(l.amount)}`,
          to: `/bank/loan/loans/${l.id}`,
        })),
      ...paymentDelays.map((d) => ({
        id: `delay-${d.orderId}`,
        at: d.payDueDate,
        tag: '대금 지급 지연',
        urgent: true,
        readOnOpen: true,
        title: `${d.orderId} ${d.item}`,
        detail: `${d.from} → ${d.to} · 지급 예정일 ${d.payDueDate}`,
        to: '/bank/loan/delays',
      })),
      // 승인하거나 보류하면 처리한 것이므로 승인 대기만 알립니다.
      ...loans
        .filter((l) => l.status === 'REQUESTED')
        .map((l) => ({
          id: `loan-${l.id}`,
          at: l.appliedAt,
          tag: '승인 대기',
          title: `${l.id} ${l.companyName}`,
          detail: `${l.orderItem} · ${won(l.amount)}${l.flags.length ? ` · 확인 항목 ${l.flags.length}건` : ''}`,
          to: `/bank/loan/loans/${l.id}`,
        })),
    ];
  }
  return signupApps
    .filter((s) => s.status === 'PENDING')
    .map((s) => ({
      id: `signup-${s.id}`,
      at: s.appliedAt,
      tag: '가입 승인 대기',
      title: s.companyName,
      detail: `${s.industry} · 대표 ${s.ceoName}${s.consents.creditInfo ? '' : ' · 신용정보 동의 없음'}`,
      to: `/bank/ops/signups/${s.id}`,
    }));
}

/**
 * 단말 오른쪽 알림메시지: 로그인한 담당자의 역할(심사·여신·운영)이 볼 알림만.
 * 처리할 일(급한 것 먼저)과 이 역할 대상 공지를 모읍니다. 백엔드는 토큰으로 역할을 압니다.
 * 처리한 알림(판정·승인·보류·반려·경보 조치)과 열어 본 확인용 알림(공지·지연)은 빠집니다.
 */
export function mockBankMessages(role: BankRole): Promise<BankMessages> {
  const work = workMessages(role).sort(
    (a, b) => Number(!!b.urgent) - Number(!!a.urgent) || b.at.localeCompare(a.at),
  );
  const notices: BankMessage[] = noticesFor(ROLE_NAME[role])
    .slice(0, 3)
    .map((n) => ({
      id: `notice-${n.id}`,
      at: n.postedAt,
      tag: n.kind,
      title: n.title,
      detail: `${n.author} 게시`,
      to: `/bank/${role}/notices?id=${n.id}`,
      readOnOpen: true,
    }));
  return mockDelay({
    messages: [...work, ...notices].filter((m) => !isMessageHandled(role, m.id)),
  });
}

/** 확인용 알림(공지·지연)을 열어 봤다고 기록합니다. 다음부터 알림메시지에서 빠집니다. */
export function mockReadBankMessage(role: BankRole, id: string): Promise<void> {
  markMessageHandled(role, id);
  return mockDelay(undefined);
}

/** 로그인한 뒤(since 'YYYY-MM-DD HH:mm' 이후) 이 직원이 한 처리·조회 */
export function mockMyActivity(employeeNo: string, since: string): Promise<MyActivity> {
  const acc = MOCK_BANK_ACCOUNTS.find((a) => a.employeeNo === employeeNo);
  const short = acc ? `${acc.name}(${acc.roleLabel.replace(' 담당', '')})` : '';
  return mockDelay({
    since,
    items: auditLogs.filter((l) => l.actor === short && l.at >= since),
  });
}
