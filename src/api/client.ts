/** 백엔드 호출 공통 모듈 */

/**
 * 백엔드 주소. 비워 두면 같은 출처(/api/...)로 부르고, 개발 서버에서는 vite 프록시가 백엔드로 넘깁니다.
 * (백엔드에 CORS 설정이 없어서 개발 중에는 프록시를 쓰는 편이 안전합니다.)
 */
export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '');

/** VITE_USE_MOCK=true로 빌드하면 모든 화면이 목업으로 동작합니다. 값이 없거나 false면 실제 백엔드를 호출합니다. */
const MOCK_BUILD = import.meta.env.VITE_USE_MOCK === 'true';

/** 목업 로그인이 발급하는 토큰의 앞부분. 이 토큰으로 로그인한 세션은 목업 데이터로 동작합니다. */
export const MOCK_TOKEN_PREFIX = 'mock-token-';

const TOKEN_KEY = 'chainone.accessToken';

const isMockToken = (token: string | null) => !!token?.startsWith(MOCK_TOKEN_PREFIX);

/**
 * 지금 목업 데이터로 동작하는지.
 * 목업 빌드이거나, 실서버 모드에서 목업 계정(src/mocks의 시연 계정)으로 로그인한 세션이면 true.
 * 로그인·로그아웃 때 tokenStore가 다시 정합니다.
 */
export let USE_MOCK = MOCK_BUILD || isMockToken(sessionStorage.getItem(TOKEN_KEY));

export const tokenStore = {
  get: () => sessionStorage.getItem(TOKEN_KEY),
  set: (token: string) => {
    sessionStorage.setItem(TOKEN_KEY, token);
    USE_MOCK = MOCK_BUILD || isMockToken(token);
  },
  clear: () => {
    sessionStorage.removeItem(TOKEN_KEY);
    USE_MOCK = MOCK_BUILD;
  },
};

export class ApiError extends Error {
  status: number;
  code?: string;
  data?: unknown;

  constructor(message: string, status: number, code?: string, data?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.data = data;
  }
}

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

/** 백엔드 공통 응답 (global/apiPayload/ApiResponse) */
interface ApiEnvelope<T> {
  isSuccess: boolean;
  code: string;
  message: string;
  result: T;
  error?: unknown;
}

function isEnvelope(v: unknown): v is ApiEnvelope<unknown> {
  return typeof v === 'object' && v !== null && 'isSuccess' in v && 'code' in v;
}

/** 검증 오류처럼 error 안에 필드별 메시지가 오면 첫 메시지를 꺼냅니다. */
function detailMessage(error: unknown): string | undefined {
  if (!error) return undefined;
  if (typeof error === 'string') return error;
  if (typeof error === 'object') {
    const first = Object.values(error as Record<string, unknown>).find(
      (v) => typeof v === 'string',
    );
    return first as string | undefined;
  }
  return undefined;
}

/**
 * 토큰 없이 부르는 공개 API. 남아 있던 만료·무효 토큰을 붙이면 백엔드가 공개 API도 401로 막아서
 * (로그인이 "유효하지 않은 토큰입니다"로 실패) 여기서는 토큰을 보내지 않습니다.
 */
function isPublicPath(path: string): boolean {
  return /^\/api\/v1\/(auth\/(companies|employees)\/login|companies\/signup)(\/|\?|$)/.test(path);
}

/**
 * 백엔드를 부르고 ApiResponse의 result만 돌려줍니다.
 * 실패하면 백엔드 message(·code)를 담은 ApiError를 던집니다.
 */
export async function request<T>(method: Method, path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const token = tokenStore.get();
  if (token && !isPublicPath(path)) headers.Authorization = `Bearer ${token}`;

  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: 'include',
    });
  } catch {
    throw new ApiError('서버에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.', 0, 'NETWORK');
  }

  const text = await res.text();
  const data = text ? safeJson(text) : undefined;

  if (!res.ok || (isEnvelope(data) && !data.isSuccess)) {
    const d = (data ?? {}) as Partial<ApiEnvelope<unknown>>;
    const detail = detailMessage(d.error);
    const message = d.message ?? '요청을 처리하지 못했습니다.';
    throw new ApiError(
      detail && detail !== message ? `${message} (${detail})` : message,
      res.status,
      d.code,
      data,
    );
  }
  return (isEnvelope(data) ? data.result : data) as T;
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

/** 목업 응답에 약간의 지연을 줘서 로딩 상태를 확인할 수 있게 합니다. */
export function mockDelay<T>(value: T, ms = 300): Promise<T> {
  return new Promise((resolve) => setTimeout(() => resolve(structuredClone(value)), ms));
}

// ---------- 백엔드 연동 과도기 도우미 ----------

const warned = new Set<string>();

/**
 * 백엔드에 아직 없는 API. 실서버 모드에서도 목업으로 동작시키고 콘솔에 한 번 알립니다.
 * (그 화면의 데이터가 통째로 목업 안에서만 오가는 경우에 씁니다.)
 */
export function mockOnly<T>(label: string, run: () => Promise<T>): Promise<T> {
  if (!USE_MOCK && !warned.has(label)) {
    warned.add(label);
    console.info(`[mock] ${label} — 백엔드 API가 아직 없어 목업 데이터를 씁니다.`);
  }
  return run();
}

/**
 * 실데이터(백엔드 ID)를 대상으로 하지만 백엔드에 아직 없는 처리. 목업으로 흉내 내지 않고 알립니다.
 */
export function notImplemented(label: string): Promise<never> {
  return Promise.reject(
    new ApiError(`아직 백엔드에 없는 기능입니다. (${label})`, 501, 'NOT_IMPLEMENTED'),
  );
}

/** JWT payload를 읽습니다 (서명 검증 없이, 화면 표시용). */
export function decodeJwt(token: string): Record<string, unknown> {
  try {
    const part = token.split('.')[1] ?? '';
    const b64 = part
      .replace(/-/g, '+')
      .replace(/_/g, '/')
      .padEnd(Math.ceil(part.length / 4) * 4, '=');
    const json = decodeURIComponent(
      Array.from(atob(b64), (c) => '%' + c.charCodeAt(0).toString(16).padStart(2, '0')).join(''),
    );
    return JSON.parse(json) as Record<string, unknown>;
  } catch {
    return {};
  }
}

/** 'YYYY-MM-DDTHH:mm:ss' → 'YYYY-MM-DD HH:mm' */
export function toDateTime(v?: string | null): string {
  return v ? v.replace('T', ' ').slice(0, 16) : '';
}

/** 'YYYY-MM-DDTHH:mm:ss' → 'YYYY-MM-DD' */
export function toDate(v?: string | null): string {
  return v ? v.slice(0, 10) : '';
}

/** BigDecimal(숫자·문자열) → number */
export function num(v: unknown): number {
  if (v === null || v === undefined || v === '') return 0;
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : 0;
}

/** 지금 시각 (브라우저 현지 시간) 'YYYY-MM-DD HH:mm' */
export function nowDateTime(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** 오늘 (브라우저 현지 날짜) 'YYYY-MM-DD' */
export function today(): string {
  return nowDateTime().slice(0, 10);
}

/** '1234567890' → '123-45-67890' (이미 형식이 있으면 그대로) */
export function formatBizNo(v?: string | null): string {
  const digits = (v ?? '').replace(/\D/g, '');
  return digits.length === 10
    ? `${digits.slice(0, 3)}-${digits.slice(3, 5)}-${digits.slice(5)}`
    : (v ?? '');
}
