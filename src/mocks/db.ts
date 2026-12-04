/* 백엔드 연결 전까지 쓰는 목업 데이터와 동작. 모든 기업·거래 데이터는 가상입니다. */
import { ApiError, mockDelay } from '../api/client';
import type {
  AlertsOverview,
  BankNetworkStatus,
  CorpHome,
  CompanyPublicDetail,
  CompanyPublicInfo,
  CorpLimitApplication,
  GradeStatus,
  Counterparty,
  CreateOrderRequest,
  FundOverview,
  LoginResponse,
  MyInfo,
  OrderAction,
  OrderDetail,
  OrderDirection,
  OrderStatus,
  OrderSummary,
  SignupRequest,
  SignupResponse,
} from '../api/types';
import { addSignupApplication } from './shared';

const ME = { id: 'X', name: '한성모터스(주)' };
const today = () => new Date().toISOString().slice(0, 10);
const addDays = (d: string, n: number) => {
  const t = new Date(d + 'T00:00:00Z');
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
};

// ---------- 로그인 ----------
export const MOCK_ACCOUNT = { loginId: 'hansung', password: 'chainone1!' };
const failCount: Record<string, number> = {};

export function mockLoginCorp(loginId: string, password: string): Promise<LoginResponse> {
  const id = loginId.trim();
  if ((failCount[id] ?? 0) >= 5) {
    return Promise.reject(
      new ApiError(
        '비밀번호를 5회 잘못 입력해 계정이 잠겼습니다. 은행 담당자에게 문의해 주세요.',
        423,
        'LOCKED',
      ),
    );
  }
  if (id === 'daegwang01') {
    return Promise.reject(
      new ApiError(
        '가입 승인 전입니다. 은행 승인 후 로그인할 수 있습니다.',
        403,
        'PENDING_APPROVAL',
      ),
    );
  }
  if (id !== MOCK_ACCOUNT.loginId || password !== MOCK_ACCOUNT.password) {
    failCount[id] = (failCount[id] ?? 0) + 1;
    const left = 5 - failCount[id];
    return Promise.reject(
      new ApiError(
        left > 0
          ? '아이디 또는 비밀번호가 맞지 않습니다.'
          : '비밀번호를 5회 잘못 입력해 계정이 잠겼습니다. 은행 담당자에게 문의해 주세요.',
        401,
        left > 0 ? 'INVALID_CREDENTIALS' : 'LOCKED',
      ),
    );
  }
  failCount[id] = 0;
  return mockDelay({
    accessToken: 'mock-token-hansung',
    user: {
      type: 'corp',
      loginId: id,
      companyId: ME.id,
      companyName: ME.name,
      companyRole: '원청기업',
      userName: '기업 관리자',
    },
  });
}

/** 목업에서는 주소에 ?network=internal 을 붙이면 내부망 접속으로 봅니다. */
export function mockBankNetwork(): Promise<BankNetworkStatus> {
  const internal = new URLSearchParams(location.search).get('network') === 'internal';
  return mockDelay(
    internal
      ? { allowed: true, networkName: '우리은행 내부망', ip: '10.24.118.52' }
      : { allowed: false, networkName: '외부망 (인터넷)', ip: '211.234.15.87' },
    500,
  );
}

// ---------- 회원가입 ----------
const takenIds = new Set(['hansung', 'ace', 'chungwoon', 'dongjin', 'daegwang01']);

export function mockCheckLoginId(loginId: string) {
  return mockDelay({ available: !takenIds.has(loginId) });
}

export function mockSignup(req: SignupRequest): Promise<SignupResponse> {
  if (takenIds.has(req.account.loginId)) {
    return Promise.reject(new ApiError('이미 쓰이는 아이디입니다.', 409, 'DUPLICATE_LOGIN_ID'));
  }
  if (req.company.bizNo === '101-81-10001') {
    return Promise.reject(
      new ApiError(
        '이미 가입된 사업자등록번호입니다. 기업당 하나의 계정만 만들 수 있습니다.',
        409,
        'DUPLICATE_BIZ_NO',
      ),
    );
  }
  takenIds.add(req.account.loginId);
  addSignupApplication(
    {
      loginId: req.account.loginId,
      companyName: req.company.name,
      bizNo: req.company.bizNo,
      ceoName: req.company.ceoName,
      industry: req.company.industry,
      email: req.manager.email,
      consents: {
        financialInfo: req.consents.financialInfo,
        creditInfo: req.consents.creditInfo,
      },
    },
    {
      zipCode: req.company.postalCode,
      address: req.company.address,
      addressDetail: req.company.addressDetail,
      manager: req.manager,
      notifications: req.notifications,
    },
  );
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return mockDelay(
    {
      loginId: req.account.loginId,
      companyName: req.company.name,
      bizNo: req.company.bizNo,
      appliedAt: `${today().replaceAll('-', '.')}  ${pad(now.getHours())}:${pad(now.getMinutes())}`,
      status: 'PENDING',
    },
    600,
  );
}

// ---------- 발주 ----------
interface MockOrder extends OrderDetail {
  limitBalance?: number;
}

const ACCOUNT = '우리은행 1005-301-882200';

function order(
  id: string,
  direction: OrderDirection,
  item: string,
  counterpartyName: string,
  amount: number,
  dueDate: string,
  status: OrderStatus,
  extra: Partial<MockOrder> = {},
): MockOrder {
  const received = direction === 'received';
  const sender = received ? counterpartyName : ME.name;
  const receiver = received ? ME.name : counterpartyName;
  // 목업 날짜가 오늘보다 미래로 가지 않게 맞춥니다.
  const created = [addDays(dueDate, -60), addDays(today(), -40)].sort()[0];
  const cap = (d: string) => (d > today() ? today() : d);
  const history = [{ date: created, action: '발주 등록', actor: sender }];
  const steps: [OrderStatus, string, string][] = [
    ['ACCEPTED', '수락', receiver],
    ['DELIVERED', '납품 등록', receiver],
    ['RECEIVED', '수령 확인', sender],
    ['PAID', '지급 등록', sender],
    ['COMPLETED', '받았음 확인 · 지급 완료', receiver],
  ];
  const order: OrderStatus[] = [
    'PENDING',
    'ACCEPTED',
    'DELIVERED',
    'RECEIVED',
    'PAID',
    'COMPLETED',
  ];
  const reached = order.indexOf(status);
  steps.forEach(([s, action, actor], i) => {
    if (reached >= order.indexOf(s))
      history.push({ date: cap(addDays(created, 1 + i * 8)), action, actor });
  });
  return {
    id,
    item,
    direction,
    counterpartyName,
    amount,
    dueDate,
    status,
    senderName: sender,
    receiverName: receiver,
    quantity: Math.round(amount / 155000),
    unit: '개',
    place: received
      ? `${counterpartyName.replace('(주)', '')} 울산 2공장`
      : '한성모터스(주) 화성 1공장',
    payDueDate: addDays(dueDate, 50),
    account: received ? ACCOUNT : '우리은행 1005-402-221100',
    deliveredQuantity: 0, // 납품 등록 이후 단계는 toDetail에서 전량으로 채웁니다.
    deliveredAt: reached >= 2 ? history[2]?.date : undefined,
    receivedAt: reached >= 3 ? history[3]?.date : undefined,
    paidAt: reached >= 4 ? history[4]?.date : undefined,
    completedAt: reached >= 5 ? history[5]?.date : undefined,
    history,
    ...extra,
  };
}

const orders: MockOrder[] = [
  order(
    'PO-2051',
    'received',
    '시트 프레임 어셈블리',
    '대한오토(주)',
    1_240_000_000,
    '2027-01-28',
    'PENDING',
    {
      quantity: 8000,
      unit: '세트',
      limitBalance: 840_000_000,
    },
  ),
  order(
    'PO-2047',
    'received',
    '전장 하네스 모듈',
    '대한오토(주)',
    680_000_000,
    '2027-01-15',
    'PENDING',
    {
      limitBalance: 840_000_000,
    },
  ),
  order(
    'PO-2039',
    'received',
    '브레이크 캘리퍼',
    '미래모빌리티(주)',
    320_000_000,
    '2026-12-30',
    'PENDING',
    {
      limitBalance: 400_000_000,
    },
  ),
  order(
    'PO-2026',
    'received',
    '도어 트림 패널',
    '대한오토(주)',
    900_000_000,
    '2026-12-18',
    'DELIVERED',
    {
      loan: {
        id: 'LN-12',
        amount: 600_000_000,
        status: 'EXECUTED',
        executedAt: '2026-11-06',
        dueDate: '2027-02-16',
      },
    },
  ),
  order(
    'PO-2018',
    'received',
    '스티어링 브래킷',
    '미래모빌리티(주)',
    410_000_000,
    '2026-12-05',
    'RECEIVED',
    {
      loan: {
        id: 'LN-9',
        amount: 320_000_000,
        status: 'EXECUTED',
        executedAt: '2026-10-02',
        dueDate: '2027-02-03',
      },
    },
  ),
  order(
    'PO-1996',
    'received',
    '범퍼 마운트',
    '대한오토(주)',
    550_000_000,
    '2026-11-10',
    'COMPLETED',
    {
      loan: {
        id: 'LN-4',
        amount: 440_000_000,
        status: 'REPAID',
        executedAt: '2026-08-21',
        repaidAt: '2026-11-12',
      },
    },
  ),
  order(
    'PO-1001',
    'sent',
    '도어 모듈 브래킷',
    '에이스정밀(주)',
    1_000_000_000,
    '2027-01-20',
    'ACCEPTED',
  ),
  order(
    'PO-1004',
    'sent',
    '와이어 하네스 커넥터',
    '청운테크(주)',
    450_000_000,
    '2026-12-26',
    'DELIVERED',
  ),
  order(
    'PO-1007',
    'sent',
    '알루미늄 다이캐스팅',
    '동진산업(주)',
    720_000_000,
    '2026-12-12',
    'RECEIVED',
  ),
  order(
    'PO-1009',
    'sent',
    '고무 실링 부품',
    '에이스정밀(주)',
    180_000_000,
    '2027-02-05',
    'PENDING',
  ),
  order('PO-1012', 'sent', '프레스 패널', '청운테크(주)', 560_000_000, '2027-02-14', 'PENDING'),
];

function todoOf(o: OrderDetail): string | undefined {
  if (o.direction === 'sent')
    return { DELIVERED: '수령 확인', RECEIVED: '대금 지급' }[o.status as string];
  return { PENDING: '수락', ACCEPTED: '납품 등록', PAID: '입금 확인' }[o.status as string];
}

/** 이 발주로 빌릴 수 있는 최대 금액: 발주금액의 80%와 거래 상대별 한도 잔액 중 작은 금액 */
function loanCap(o: MockOrder): number {
  const max = o.amount * 0.8;
  return Math.min(max, o.limitBalance ?? max);
}

/** 수락된 뒤 대금을 받기 전까지(수락·납품 등록·수령 확인) 신청·추가 실행할 수 있습니다. */
const LOAN_OPEN: OrderStatus[] = ['ACCEPTED', 'DELIVERED', 'RECEIVED'];

/** 이미 실행한 대출에 대출 가능 금액이 남아 있어 추가로 실행할 수 있는지 */
function canIncreaseLoan(o: MockOrder): boolean {
  return (
    !!o.loan &&
    o.loan.status === 'EXECUTED' &&
    LOAN_OPEN.includes(o.status) &&
    o.loan.amount < loanCap(o)
  );
}

function availableLoan(o: MockOrder): OrderDetail['loanAvailable'] {
  if (o.direction !== 'received' || o.loan) return null;
  if (!LOAN_OPEN.includes(o.status)) return null;
  const max = o.amount * 0.8;
  const amount = loanCap(o);
  return {
    amount,
    reason:
      amount < max
        ? `발주금액의 80%와 ${o.counterpartyName} 거래용 한도 잔액 중 작은 금액`
        : '발주금액의 80%',
  };
}

function toSummary(o: MockOrder): OrderSummary {
  return {
    id: o.id,
    item: o.item,
    direction: o.direction,
    counterpartyName: o.counterpartyName,
    amount: o.amount,
    dueDate: o.dueDate,
    status: o.status,
    todo: todoOf(o),
  };
}

function toDetail(o: MockOrder): OrderDetail {
  const { limitBalance: _lb, ...rest } = o;
  void _lb;
  const full = !['PENDING', 'ACCEPTED', 'REJECTED', 'CANCELED'].includes(o.status);
  return {
    ...rest,
    deliveredQuantity: full ? o.quantity : o.deliveredQuantity,
    loan: o.loan && { ...o.loan, maxAmount: loanCap(o), canIncrease: canIncreaseLoan(o) },
    todo: todoOf(o),
    loanAvailable: availableLoan(o),
  };
}

export function mockOrders(direction?: OrderDirection) {
  return mockDelay(orders.filter((o) => !direction || o.direction === direction).map(toSummary));
}

export function mockOrder(id: string) {
  const o = orders.find((x) => x.id === id);
  if (!o) return Promise.reject(new ApiError('발주를 찾을 수 없습니다.', 404, 'NOT_FOUND'));
  return mockDelay(toDetail(o));
}

export function mockOrderAction(id: string, action: OrderAction): Promise<OrderDetail> {
  const o = orders.find((x) => x.id === id);
  if (!o) return Promise.reject(new ApiError('발주를 찾을 수 없습니다.', 404, 'NOT_FOUND'));
  const d = today();
  const push = (a: string, actor = ME.name) => o.history.push({ date: d, action: a, actor });
  const rules: Record<OrderAction, [OrderDirection, OrderStatus, () => void]> = {
    accept: ['received', 'PENDING', () => ((o.status = 'ACCEPTED'), push('수락'))],
    reject: ['received', 'PENDING', () => ((o.status = 'REJECTED'), push('반려'))],
    deliver: [
      'received',
      'ACCEPTED',
      () => {
        const rest = o.quantity - o.deliveredQuantity;
        o.deliveredQuantity = o.quantity;
        o.status = 'DELIVERED';
        o.deliveredAt = d;
        push(`납품 등록 (${rest.toLocaleString()}${o.unit} · 전량 납품)`);
      },
    ],
    confirmPayment: [
      'received',
      'PAID',
      () => {
        o.status = 'COMPLETED';
        o.completedAt = d;
        push('받았음 확인 · 지급 완료');
        if (o.loan) Object.assign(o.loan, { status: 'REPAID', repaidAt: d });
      },
    ],
    reportUnpaid: ['received', 'PAID', () => push('받지 못함 신고')],
    cancel: ['sent', 'PENDING', () => ((o.status = 'CANCELED'), push('발주 취소'))],
    receive: [
      'sent',
      'DELIVERED',
      () => ((o.status = 'RECEIVED'), (o.receivedAt = d), push('수령 확인')),
    ],
    pay: ['sent', 'RECEIVED', () => ((o.status = 'PAID'), (o.paidAt = d), push('지급 등록'))],
  };
  const [dir, from, run] = rules[action];
  if (o.direction !== dir || o.status !== from) {
    return Promise.reject(
      new ApiError('지금 상태에서는 처리할 수 없습니다.', 409, 'INVALID_STATE'),
    );
  }
  run();
  return mockDelay(toDetail(o));
}

/** 생산자금 추가 실행: 이미 실행한 대출에 대출 가능 금액의 남은 만큼까지 더 빌립니다. */
export function mockIncreaseLoan(loanId: string, amount: number): Promise<OrderDetail> {
  const o = orders.find((x) => x.loan?.id === loanId);
  if (!o || !canIncreaseLoan(o))
    return Promise.reject(new ApiError('지금은 추가 실행할 수 없습니다.', 409, 'NOT_ELIGIBLE'));
  const rest = loanCap(o) - o.loan!.amount;
  if (!(amount > 0) || amount > rest)
    return Promise.reject(
      new ApiError(
        '추가 실행 금액은 남은 대출 가능 금액 안에서 입력해 주세요.',
        400,
        'INVALID_AMOUNT',
      ),
    );
  o.loan!.amount += amount;
  o.history.push({
    date: today(),
    action: `생산자금 추가 실행 (${o.loan!.id} · ${(amount / 1e4).toLocaleString()}만 원)`,
    actor: '우리은행',
  });
  return mockDelay(toDetail(o));
}

/** 납품 등록: 남은 수량 안에서 나눠 등록. 다 채우면 DELIVERED로 넘어갑니다. */
export function mockDeliverOrder(id: string, quantity: number): Promise<OrderDetail> {
  const o = orders.find((x) => x.id === id);
  if (!o) return Promise.reject(new ApiError('발주를 찾을 수 없습니다.', 404, 'NOT_FOUND'));
  if (o.direction !== 'received' || o.status !== 'ACCEPTED')
    return Promise.reject(
      new ApiError('지금 상태에서는 처리할 수 없습니다.', 409, 'INVALID_STATE'),
    );
  const remaining = o.quantity - o.deliveredQuantity;
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > remaining)
    return Promise.reject(
      new ApiError(
        `납품 수량은 남은 수량(${remaining.toLocaleString()}${o.unit}) 안에서 입력해 주세요.`,
        400,
        'INVALID_QUANTITY',
      ),
    );
  const d = today();
  o.deliveredQuantity += quantity;
  const done = o.deliveredQuantity === o.quantity;
  if (done) {
    o.status = 'DELIVERED';
    o.deliveredAt = d;
  }
  o.history.push({
    date: d,
    action: `납품 등록 (${quantity.toLocaleString()}${o.unit} · ${
      done
        ? '전량 납품'
        : `누적 ${o.deliveredQuantity.toLocaleString()}/${o.quantity.toLocaleString()}${o.unit}`
    })`,
    actor: ME.name,
  });
  return mockDelay(toDetail(o));
}

export function mockRequestLoan(orderId: string, amount: number) {
  const o = orders.find((x) => x.id === orderId);
  const avail = o && availableLoan(o);
  if (!o || !avail)
    return Promise.reject(new ApiError('지금은 신청할 수 없습니다.', 409, 'NOT_ELIGIBLE'));
  if (!(amount > 0) || amount > avail.amount)
    return Promise.reject(
      new ApiError('신청 금액은 신청 가능 금액 안에서 입력해 주세요.', 400, 'INVALID_AMOUNT'),
    );
  o.loan = {
    id: 'LN-' + (16 + orders.filter((x) => x.loan).length),
    amount,
    status: 'EXECUTED',
    executedAt: today(),
    dueDate: addDays(o.dueDate, 60),
  };
  o.history.push({ date: today(), action: `생산자금 실행 (${o.loan.id})`, actor: '우리은행' });
  return mockDelay(toDetail(o));
}

/**
 * 체인원에 가입 승인된 회원 기업(우리 회사 제외). 기업 검색에서 보이는 공개 정보만 담습니다.
 * 발주를 낼 수 있는 기업 목록도 여기서 만듭니다.
 */
const directory: CompanyPublicInfo[] = [
  {
    id: 'A',
    name: '에이스정밀(주)',
    ceoName: '김정밀',
    industry: '자동차 부품 정밀 가공',
    bizNo: '124-81-20011',
    establishedOn: '2012-03-15',
    address: '경기도 안산시 단원구 신원로 55',
    phone: '031-490-1200',
    url: 'www.aceprecision.example',
  },
  {
    id: 'C',
    name: '청운테크(주)',
    ceoName: '박청운',
    industry: '표면 처리 (도금·코팅)',
    bizNo: '135-86-30022',
    establishedOn: '2019-06-01',
    address: '경기도 시흥시 공단1대로 204, 3층',
    phone: '031-499-7700',
  },
  {
    id: 'E',
    name: '동진산업(주)',
    ceoName: '이동진',
    industry: '강판 절단·소재 가공',
    bizNo: '140-81-40033',
    establishedOn: '2023-02-10',
    address: '경기도 시흥시 엠티브이북로 30',
    phone: '031-433-5100',
  },
  {
    id: 'F',
    name: '세진테크(주)',
    ceoName: '한세진',
    industry: '전장 부품',
    bizNo: '214-81-77003',
    establishedOn: '2015-09-01',
    address: '충청남도 아산시 탕정면 탕정로 88',
    phone: '041-541-2200',
    url: 'www.sejintech.example',
  },
  {
    id: 'G',
    name: '우진정공(주)',
    ceoName: '오우진',
    industry: '정밀 공구·금형',
    bizNo: '305-86-11020',
    establishedOn: '2010-04-20',
    address: '대구광역시 달서구 성서공단로 120',
    phone: '053-581-3300',
  },
  {
    id: 'H',
    name: '미래모빌리티(주)',
    ceoName: '서미래',
    industry: '완성차 제조',
    bizNo: '110-81-55501',
    establishedOn: '1998-07-01',
    address: '서울특별시 강남구 테헤란로 300',
    phone: '02-3456-7000',
    url: 'www.miraemobility.example',
    stockCode: '123450',
  },
  {
    id: 'I',
    name: '대한오토(주)',
    ceoName: '강대한',
    industry: '완성차 제조',
    bizNo: '107-81-30002',
    establishedOn: '1987-11-11',
    address: '경기도 화성시 남양읍 남양로 500',
    phone: '031-350-1000',
    url: 'www.daehanauto.example',
    stockCode: '004560',
  },
  {
    id: 'J',
    name: '그린EV(주)',
    ceoName: '윤그린',
    industry: '전기차 제조',
    bizNo: '220-88-61234',
    establishedOn: '2018-01-22',
    address: '경기도 평택시 포승읍 평택항로 77',
    phone: '031-680-4400',
    url: 'www.greenev.example',
  },
];

const counterparties: Counterparty[] = directory.map(({ id, name, bizNo }) => ({
  id,
  name,
  bizNo,
}));

export function mockCounterparties() {
  return mockDelay(counterparties);
}

/** 기업 검색 — 기업명·업종·사업자등록번호로 찾기 */
export function mockSearchCompanies(query: string) {
  const q = query.trim().replace(/-/g, '');
  const list = directory.filter(
    (c) =>
      !q || c.name.includes(q) || c.industry.includes(q) || c.bizNo.replace(/-/g, '').includes(q),
  );
  return mockDelay(list);
}

/** 기업 상세 — 공개 정보와, 내 발주 기록으로 센 우리 회사와의 거래 건수 */
export function mockCompanyDetail(id: string): Promise<CompanyPublicDetail> {
  const c = directory.find((x) => x.id === id);
  if (!c) return Promise.reject(new ApiError('기업을 찾을 수 없습니다.', 404, 'NOT_FOUND'));
  const mine = orders.filter((o) => o.counterpartyName === c.name);
  return mockDelay({
    ...c,
    myOrders: {
      received: mine.filter((o) => o.direction === 'received').length,
      sent: mine.filter((o) => o.direction === 'sent').length,
    },
  });
}

export function mockCreateOrder(req: CreateOrderRequest) {
  const cp = counterparties.find((c) => c.id === req.receiverId);
  if (!cp) return Promise.reject(new ApiError('받는 기업을 선택해 주세요.', 400, 'INVALID'));
  const id = 'PO-' + (1013 + orders.filter((o) => o.direction === 'sent').length);
  const o = order(id, 'sent', req.item, cp.name, req.amount, req.dueDate, 'PENDING', {
    quantity: req.quantity,
    place: req.place,
    payDueDate: req.payDueDate,
    history: [{ date: today(), action: '발주 등록', actor: ME.name }],
  });
  orders.push(o);
  return mockDelay(toDetail(o));
}

// ---------- 홈 ----------
export function mockHome(): Promise<CorpHome> {
  const received = orders.filter((o) => o.direction === 'received' && o.status !== 'COMPLETED');
  const sent = orders.filter(
    (o) => o.direction === 'sent' && !['COMPLETED', 'CANCELED'].includes(o.status),
  );
  const toDeliver = sent.filter((o) => o.status === 'DELIVERED').length;
  const toPay = sent.filter((o) => o.status === 'RECEIVED').length;
  // 한도는 생산자금 > 기업 한도 신청 화면과 같은 값 (심사 완료 전이면 0)
  const limit = corpLimitView();
  const limitApproved = limit.approvedAmount ?? 0;
  const limitUsed = limit.usedAmount ?? 0;
  return mockDelay({
    company: {
      name: ME.name,
      industry: '자동차 부품 조립',
      ceoName: '이한성',
      bizNo: '101-81-10001',
    },
    asOf: today(),
    summary: {
      receivedPending: received.filter((o) => o.status === 'PENDING').length,
      sentTodo: toDeliver + toPay,
      sentTodoDetail: `수령 확인 ${toDeliver}건 · 대금 지급 등록 ${toPay}건`,
      limitBalance: Math.max(0, limitApproved - limitUsed),
      limitApproved,
      limitUsed,
      limitMax: limit.maxAmount,
      alertCount: 1,
    },
    received: received.map(toSummary),
    sent: sent.map(toSummary),
  });
}

// ---------- 생산자금 ----------
/** 기업 한도 최대 금액 (시연용 기준값) */
const CORP_LIMIT_MAX = 3_000_000_000;

/** 신용위험 점수에 반비례하는 지원 가능 한도: 최대 금액 × (100 − 점수)%, 천만 원 단위 반올림 */
function corpLimitByScore(score: number) {
  const s = Math.max(0, Math.min(100, score));
  return Math.round((CORP_LIMIT_MAX * (100 - s)) / 100 / 10_000_000) * 10_000_000;
}

/** 심사 근거: 지금 시점의 받은 발주 (반려·취소 제외) 건수와 금액 합 */
function corpLimitBasis(): NonNullable<CorpLimitApplication['basis']> {
  const live = orders.filter(
    (o) => o.direction === 'received' && !['REJECTED', 'CANCELED'].includes(o.status),
  );
  return {
    orderCount: live.length,
    orderAmount: live.reduce((sum, o) => sum + o.amount, 0),
    asOf: today(),
  };
}

/** 등급별 신용위험 평가 예시 (심사 결과 시연 버튼으로 고른 등급이 화면에 나옵니다) */
const CORP_GRADE_PRESETS: Record<GradeStatus, FundOverview['grade']> = {
  STABLE: {
    label: 'STABLE',
    pd: 1.2,
    score: 28,
    reasons: [
      { text: '부채비율이 상승했습니다. (205% → 230%)', kind: 'warn' },
      { text: '최근 매출액이 전년 동기 대비 4% 감소했습니다.', kind: 'warn' },
      { text: '업력 28년, 연체 없이 거래를 이어 오고 있습니다.', kind: 'good' },
    ],
  },
  WATCH: {
    label: 'WATCH',
    pd: 4.8,
    score: 52,
    reasons: [
      { text: '부채비율이 크게 상승했습니다. (205% → 290%)', kind: 'warn' },
      { text: '최근 매출액이 전년 동기 대비 12% 감소했습니다.', kind: 'warn' },
      { text: '최근 1년 연체 기록은 없습니다.', kind: 'good' },
    ],
  },
  EXCLUDED: {
    label: 'EXCLUDED',
    pd: 9.6,
    score: 74,
    reasons: [
      { text: '부채비율이 350%를 넘었습니다.', kind: 'warn' },
      { text: '최근 6개월 안에 대금 지급 지연이 2건 있었습니다.', kind: 'warn' },
      { text: '주요 거래처와의 거래는 이어지고 있습니다.', kind: 'good' },
    ],
  },
};

/** 우리 회사의 기업 한도 신청 상태와 신용위험 평가 (새로고침하면 미신청으로 돌아갑니다) */
let corpLimitApplication: Omit<CorpLimitApplication, 'maxAmount'> = { status: 'NONE' };
let corpGrade: FundOverview['grade'] = CORP_GRADE_PRESETS.STABLE;

function corpLimitView(): CorpLimitApplication {
  const approved =
    corpLimitApplication.status === 'APPROVED' || corpLimitApplication.status === 'REAPPLYING';
  // 사용 중인 한도: 실행 중인 생산자금 대출의 현재 대출 금액 합계
  const usedAmount = orders
    .filter((o) => o.loan?.status === 'EXECUTED')
    .reduce((sum, o) => sum + o.loan!.amount, 0);
  return {
    ...corpLimitApplication,
    maxAmount: CORP_LIMIT_MAX,
    ...(approved && { usedAmount }),
  };
}

/** 기업 한도 신청: 신청하면 은행 심사 중(REVIEW) 상태가 됩니다. */
export function mockApplyCorpLimit(): Promise<CorpLimitApplication> {
  if (corpLimitApplication.status !== 'NONE') {
    return Promise.reject(
      new ApiError('이미 기업 한도를 신청했습니다.', 409, 'LIMIT_ALREADY_APPLIED'),
    );
  }
  corpLimitApplication = {
    status: 'REVIEWING',
    applicationId: `LA-${today().replaceAll('-', '')}-01`,
    appliedAt: today(),
    basis: corpLimitBasis(),
  };
  return mockDelay(corpLimitView());
}

/**
 * 기업 한도 재신청: 심사 완료 뒤 현재 발주 데이터를 근거로 신용평가를 다시 받습니다.
 * 다시 심사하는 동안(REAPPLYING)에도 이전 결과는 그대로 보입니다.
 */
export function mockReapplyCorpLimit(): Promise<CorpLimitApplication> {
  if (corpLimitApplication.status !== 'APPROVED') {
    return Promise.reject(
      new ApiError('심사가 끝난 뒤에 재신청할 수 있습니다.', 409, 'LIMIT_NOT_APPROVED'),
    );
  }
  corpLimitApplication = {
    ...corpLimitApplication,
    status: 'REAPPLYING',
    reappliedAt: today(),
    basis: corpLimitBasis(),
  };
  return mockDelay(corpLimitView());
}

/**
 * [시연용] 기업 한도 심사 완료: 고른 등급의 신용위험 평가로 승인하고,
 * 지원 가능 한도는 그 점수에 반비례해 정합니다. 신청·재신청 심사 모두 여기서 끝냅니다.
 * 은행 심사 화면이 이어지기 전까지 기업 화면에서 결과를 보기 위해 씁니다.
 */
export function mockCompleteCorpLimitReview(label: GradeStatus): Promise<CorpLimitApplication> {
  if (corpLimitApplication.status !== 'REVIEWING' && corpLimitApplication.status !== 'REAPPLYING') {
    return Promise.reject(new ApiError('심사 중인 기업 한도 신청이 없습니다.', 409, 'NO_REVIEW'));
  }
  corpGrade = CORP_GRADE_PRESETS[label];
  corpLimitApplication = {
    ...corpLimitApplication,
    status: 'APPROVED',
    approvedScore: corpGrade.score,
    approvedAmount: corpLimitByScore(corpGrade.score),
    approvedAt: today(),
  };
  return mockDelay(corpLimitView());
}

export function mockFund(): Promise<FundOverview> {
  const received = orders.filter((o) => o.direction === 'received');
  return mockDelay({
    limitApplication: corpLimitView(),
    limits: [
      {
        counterpartyId: 'D',
        counterpartyName: '대한오토(주)',
        status: 'APPROVED',
        amount: 2_200_000_000,
        approvedRate: 80,
        used: 1_360_000_000,
        expireAt: '2027-10-30',
      },
      {
        counterpartyId: 'M',
        counterpartyName: '미래모빌리티(주)',
        status: 'APPROVED',
        amount: 800_000_000,
        approvedRate: 70,
        used: 400_000_000,
        expireAt: '2027-08-14',
      },
      {
        counterpartyId: 'H',
        counterpartyName: '한빛오토텍(주)',
        status: 'PENDING_GUARANTEE',
        appliedAt: '2026-11-18',
      },
      { counterpartyId: 'S', counterpartyName: '세원기공(주)', status: 'NONE' },
    ],
    grade: corpGrade,
    // 신청 목록: "수락 및 납품 등록" 단계(ACCEPTED·DELIVERED)이면서 아직 생산자금을 한 번도 신청하지 않은 발주만
    applicable: received
      .filter((o) => ['ACCEPTED', 'DELIVERED'].includes(o.status) && !o.loan)
      .map((o) => {
        const av = availableLoan(o);
        return {
          orderId: o.id,
          item: o.item,
          counterpartyName: o.counterpartyName,
          amount: o.amount,
          status: o.status,
          availableAmount: av?.amount,
          blockedReason: av
            ? undefined
            : o.loan
              ? `이미 대출이 실행 중입니다 (${o.loan.id})`
              : '수락 전 발주입니다. 수락하면 신청할 수 있습니다.',
        };
      }),
    loans: received
      .filter((o) => o.loan)
      .map((o) => {
        const maxAmount = loanCap(o);
        return {
          ...o.loan!,
          orderId: o.id,
          orderLabel: `${o.id} · ${o.item} · ${o.counterpartyName}`,
          requestedAt: o.loan!.executedAt ?? '',
          maxAmount,
          canIncrease: canIncreaseLoan(o),
        };
      }),
  });
}

// ---------- 경보 ----------
export function mockAlerts(): Promise<AlertsOverview> {
  return mockDelay({
    current: [
      {
        companyName: '동진산업(주)',
        stage: '주의',
        reasons: ['상환 지연 12일 (+20)', '발주 급감, 전월 대비 -45% (+20)', '납품 지연 2건 (+10)'],
        impact: '진행 중인 발주 1건 7억 2,000만 원 · 내 거래의 19%',
      },
    ],
    resolved: [
      {
        companyName: '청운테크(주)',
        stage: '정상',
        reasons: ['지급 지연이 해소되었습니다.'],
        impact: '',
        resolvedAt: '2026-11-10',
      },
      {
        companyName: '에이스정밀(주)',
        stage: '정상',
        reasons: ['납품 지연이 해소되었습니다.'],
        impact: '',
        resolvedAt: '2026-10-28',
      },
    ],
  });
}

// ---------- 내 정보 ----------
const myInfo: MyInfo = {
  company: {
    name: ME.name,
    bizNo: '101-81-10001',
    ceoName: '이한성',
    industry: '자동차 부품 조립',
    address: '경기도 화성시 우정읍 화성로 1200',
    email: 'buy@hansung.example',
  },
  consents: [
    {
      key: 'terms',
      label: '이용약관, 플랫폼 정보 공유',
      required: true,
      agreed: true,
      agreedAt: '2026-03-02',
    },
    {
      key: 'financialInfo',
      label: '금융거래정보 제공 (경보 목적)',
      required: false,
      agreed: true,
      agreedAt: '2026-03-02',
    },
    {
      key: 'creditInfo',
      label: '신용정보 제공 (경보 목적)',
      required: false,
      agreed: true,
      agreedAt: '2026-03-02',
    },
  ],
  account: {
    loginId: 'hansung',
    accountType: '원청기업 (은행 발급 계정)',
    lastLogin: '2026.11.23 09:30',
    passwordChangedAt: '2026-09-01',
  },
};

export function mockMyInfo() {
  return mockDelay(myInfo);
}

export function mockUpdateConsent(key: string, agreed: boolean) {
  const c = myInfo.consents.find((x) => x.key === key);
  if (!c || c.required)
    return Promise.reject(new ApiError('필수 항목은 바꿀 수 없습니다.', 400, 'INVALID'));
  c.agreed = agreed;
  c.agreedAt = today();
  return mockDelay(myInfo);
}
