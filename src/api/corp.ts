import { request, USE_MOCK } from './client';
import type {
  AlertsOverview,
  CompanyPublicDetail,
  CompanyPublicInfo,
  CorpHome,
  CorpLimitApplication,
  CorpRiskLabel,
  Counterparty,
  CreateOrderRequest,
  FundOverview,
  MyInfo,
  OrderAction,
  OrderDetail,
  OrderDirection,
  OrderSummary,
} from './types';
import * as mock from '../mocks/db';

/** 기업 홈 — GET /api/corp/home */
export function getHome(): Promise<CorpHome> {
  if (USE_MOCK) return mock.mockHome();
  return request('GET', '/api/corp/home');
}

/** 발주 목록 — GET /api/orders?direction=received|sent */
export function getOrders(direction?: OrderDirection): Promise<OrderSummary[]> {
  if (USE_MOCK) return mock.mockOrders(direction);
  return request('GET', `/api/orders${direction ? `?direction=${direction}` : ''}`);
}

/** 발주 상세 — GET /api/orders/{id} */
export function getOrder(id: string): Promise<OrderDetail> {
  if (USE_MOCK) return mock.mockOrder(id);
  return request('GET', `/api/orders/${encodeURIComponent(id)}`);
}

const ACTION_PATH: Record<OrderAction, string> = {
  accept: 'accept',
  reject: 'reject',
  cancel: 'cancel',
  deliver: 'deliver',
  receive: 'receive',
  pay: 'payment',
  confirmPayment: 'payment/confirm',
  reportUnpaid: 'payment/unpaid',
};

/** 발주 진행 처리 — POST /api/orders/{id}/{action} */
export function orderAction(id: string, action: OrderAction): Promise<OrderDetail> {
  if (USE_MOCK) return mock.mockOrderAction(id, action);
  return request('POST', `/api/orders/${encodeURIComponent(id)}/${ACTION_PATH[action]}`);
}

/**
 * 납품 등록 — POST /api/orders/{id}/deliver { quantity }
 * 남은 수량 안에서 나눠 등록할 수 있고, 남은 수량을 다 채우면 납품 등록(DELIVERED) 단계로 넘어갑니다.
 */
export function deliverOrder(id: string, quantity: number): Promise<OrderDetail> {
  if (USE_MOCK) return mock.mockDeliverOrder(id, quantity);
  return request('POST', `/api/orders/${encodeURIComponent(id)}/deliver`, { quantity });
}

/** 발주 등록 — POST /api/orders */
export function createOrder(body: CreateOrderRequest): Promise<OrderDetail> {
  if (USE_MOCK) return mock.mockCreateOrder(body);
  return request('POST', '/api/orders', body);
}

/** 발주를 낼 수 있는 기업 목록 — GET /api/companies/counterparties */
export function getCounterparties(): Promise<Counterparty[]> {
  if (USE_MOCK) return mock.mockCounterparties();
  return request('GET', '/api/companies/counterparties');
}

/** 생산자금 현황 — GET /api/funds */
export function getFund(): Promise<FundOverview> {
  if (USE_MOCK) return mock.mockFund();
  return request('GET', '/api/funds');
}

/** 기업 한도 신청 — POST /api/funds/limit-applications (신청하면 은행 심사 대기로 들어감) */
export function applyCorpLimit(): Promise<CorpLimitApplication> {
  if (USE_MOCK) return mock.mockApplyCorpLimit();
  return request('POST', '/api/funds/limit-applications');
}

/** 기업 한도 재신청 — POST /api/funds/limit-applications/reapply (현재 발주 데이터로 신용평가를 다시 받음) */
export function reapplyCorpLimit(): Promise<CorpLimitApplication> {
  if (USE_MOCK) return mock.mockReapplyCorpLimit();
  return request('POST', '/api/funds/limit-applications/reapply');
}

/**
 * [시연용] 기업 한도 심사 완료 처리. 은행 심사 화면과 백엔드가 이어지기 전까지만 씁니다.
 * 목업 모드에서만 동작합니다.
 */
export function completeCorpLimitReviewDemo(label: CorpRiskLabel): Promise<CorpLimitApplication> {
  if (USE_MOCK) return mock.mockCompleteCorpLimitReview(label);
  return Promise.reject(new Error('시연용 기능은 목업 모드에서만 쓸 수 있습니다.'));
}

/** 생산자금 신청 — POST /api/funds/loans { orderId, amount } (amount: 원, 신청 가능 금액 이하) */
export function requestLoan(orderId: string, amount: number): Promise<OrderDetail> {
  if (USE_MOCK) return mock.mockRequestLoan(orderId, amount);
  return request('POST', '/api/funds/loans', { orderId, amount });
}

/** 생산자금 추가 실행 — POST /api/funds/loans/{loanId}/increase { amount } (amount: 원, 남은 대출 가능 금액 이하) */
export function increaseLoan(loanId: string, amount: number): Promise<OrderDetail> {
  if (USE_MOCK) return mock.mockIncreaseLoan(loanId, amount);
  return request('POST', `/api/funds/loans/${encodeURIComponent(loanId)}/increase`, { amount });
}

/** 거래처 경보 — GET /api/alerts */
export function getAlerts(): Promise<AlertsOverview> {
  if (USE_MOCK) return mock.mockAlerts();
  return request('GET', '/api/alerts');
}

/** 내 정보 — GET /api/corp/me */
export function getMyInfo(): Promise<MyInfo> {
  if (USE_MOCK) return mock.mockMyInfo();
  return request('GET', '/api/corp/me');
}

/** 선택 동의 변경 — PATCH /api/corp/me/consents/{key} { agreed } */
export function updateConsent(key: string, agreed: boolean): Promise<MyInfo> {
  if (USE_MOCK) return mock.mockUpdateConsent(key, agreed);
  return request('PATCH', `/api/corp/me/consents/${key}`, { agreed });
}

/** 기업 검색 (공개 정보) — GET /api/companies?query= */
export function searchCompanies(query: string): Promise<CompanyPublicInfo[]> {
  if (USE_MOCK) return mock.mockSearchCompanies(query);
  return request('GET', `/api/companies?query=${encodeURIComponent(query)}`);
}

/** 기업 공개 정보 상세 — GET /api/companies/{id} */
export function getCompanyDetail(id: string): Promise<CompanyPublicDetail> {
  if (USE_MOCK) return mock.mockCompanyDetail(id);
  return request('GET', `/api/companies/${encodeURIComponent(id)}`);
}
