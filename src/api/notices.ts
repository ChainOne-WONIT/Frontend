import { mockDelay } from './client';
import { bankNoticesFor } from './notices-data';
import type { BankNotices, BankRoleName } from './types';

/**
 * 공지·규정 — 백엔드를 부르지 않고 프론트에 고정한 내용(notices-data.ts)을 씁니다.
 * 목업·실서버 모두 같은 내용이 나오며, 로그인한 직원 역할로 공지를 거릅니다.
 */
export function getBankNotices(role: BankRoleName): Promise<BankNotices> {
  return mockDelay(bankNoticesFor(role));
}
