import { decodeJwt, mockOnly, request, USE_MOCK } from './client';
import type { BankLoginResponse, BankNetworkStatus, BankRole, LoginResponse } from './types';
import * as mock from '../mocks/db';
import { MOCK_BANK_ACCOUNTS, mockLoginBank } from '../mocks/bank';

/** 백엔드 LoginResponse */
interface TokenResult {
  accessToken: string;
}

/** JWT sub = 'COMPANY:12' | 'EMPLOYEE:3' → '12' */
const subjectId = (claims: Record<string, unknown>) => String(claims.sub ?? '').split(':')[1] ?? '';

/**
 * 백엔드 직원 역할(EmployeeRole) → 화면 역할.
 * 백엔드에는 아직 여신 담당 역할이 없어 REVIEWER=심사, ADMIN=운영으로 둡니다.
 * (직원번호가 loan으로 시작하면 여신 화면 — loginBank 참고)
 */
const BANK_ROLE: Record<string, { role: BankRole; roleLabel: string }> = {
  REVIEWER: { role: 'review', roleLabel: '심사 담당' },
  ADMIN: { role: 'ops', roleLabel: '운영 담당' },
};

/** 기업 로그인 — POST /api/v1/auth/companies/login */
export async function loginCorp(loginId: string, password: string): Promise<LoginResponse> {
  // 실서버 모드에서도 목업 계정으로 로그인하면 그 세션은 목업 데이터로 동작합니다.
  const mockAccount =
    loginId.trim() === mock.MOCK_ACCOUNT.loginId && password === mock.MOCK_ACCOUNT.password;
  if (USE_MOCK || mockAccount) return mock.mockLoginCorp(loginId, password);
  const { accessToken } = await request<TokenResult>('POST', '/api/v1/auth/companies/login', {
    loginId,
    password,
  });
  const claims = decodeJwt(accessToken);
  // 토큰에는 기업 ID만 들어 있습니다. 기업명 등은 '내 정보' API가 생기면 채웁니다.
  return {
    accessToken,
    user: {
      type: 'corp',
      loginId,
      companyId: subjectId(claims),
      companyName: loginId,
      companyRole: '협력사',
      userName: loginId,
    },
  };
}

/**
 * 은행 로그인 전 접속 망 확인 — 백엔드 미구현.
 * 백엔드가 접속 망을 막지 않으므로 실서버 모드에서는 통과로 둡니다.
 */
export function checkBankNetwork(): Promise<BankNetworkStatus> {
  if (USE_MOCK) return mock.mockBankNetwork();
  return mockOnly('GET 접속 망 확인', () =>
    Promise.resolve({ allowed: true, networkName: '확인 안 함 (백엔드 미구현)', ip: '-' }),
  );
}

/** 은행 직원 로그인 — POST /api/v1/auth/employees/login (loginId = 직원번호) */
export async function loginBank(employeeNo: string, password: string): Promise<BankLoginResponse> {
  // 실서버에 직원 계정이 없을 때도 목업 직원 계정으로 들어가 볼 수 있습니다. (그 세션은 목업 데이터)
  const mockAccount = MOCK_BANK_ACCOUNTS.some(
    (a) => a.employeeNo === employeeNo.trim() && a.password === password,
  );
  if (USE_MOCK || mockAccount) return mockLoginBank(employeeNo.trim(), password);
  const { accessToken } = await request<TokenResult>('POST', '/api/v1/auth/employees/login', {
    loginId: employeeNo,
    password,
  });
  const role = String(decodeJwt(accessToken).role ?? '');
  // 백엔드에 여신 역할이 생기기 전까지: 직원번호가 loan으로 시작하면 여신 화면으로 보냅니다.
  const mapped: { role: BankRole; roleLabel: string } = /^loan/i.test(employeeNo)
    ? { role: 'loan', roleLabel: '여신 담당' }
    : (BANK_ROLE[role] ?? { role: 'review', roleLabel: role || '직원' });
  return {
    accessToken,
    user: { type: 'bank', employeeNo, name: employeeNo, ...mapped },
  };
}

/** 로그아웃 — POST /api/v1/auth/logout */
export async function logout(): Promise<void> {
  if (USE_MOCK) return;
  await request('POST', '/api/v1/auth/logout');
}

/** 로그인한 직원의 백엔드 역할 (REVIEWER | ADMIN). 없으면 '' */
export function currentEmployeeRole(token: string | null): string {
  return token ? String(decodeJwt(token).role ?? '') : '';
}
