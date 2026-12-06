/* 은행 단말 공지·규정 목업. 로컬 백엔드 시드처럼 비어 있습니다. */
import { mockDelay } from '../api/client';
import type { BankNotices, BankRoleName } from '../api/types';

const NOTICES: BankNotices['notices'] = [];

const RULES: BankNotices['rules'] = [];

/** 이 역할 담당에게 보이는 공지 (단말 알림메시지에도 씁니다) */
export function noticesFor(role: BankRoleName) {
  return NOTICES.filter((n) => n.audience.includes(role));
}

export function mockBankNotices(role: BankRoleName): Promise<BankNotices> {
  return mockDelay({
    asOf: '2026-11-23',
    notices: NOTICES.filter((n) => n.audience.includes(role)),
    rules: RULES,
  });
}
