import { request, toDate, today, USE_MOCK } from './client';
import type { BankNotices, BankRoleName } from './types';
import { mockBankNotices } from '../mocks/notices';

interface NoticeListDto {
  notices: {
    noticeId: number;
    kind: string;
    title: string;
    audience: string[];
    postedAt: string;
    author: string;
    body: string[];
  }[];
  rules: { no: number; title: string; body: string[] }[];
}

/** 공지·규정 — GET /api/v1/employees/notices (백엔드가 로그인한 직원 역할로 걸러 줍니다) */
export async function getBankNotices(role: BankRoleName): Promise<BankNotices> {
  if (USE_MOCK) return mockBankNotices(role);
  const d = await request<NoticeListDto>('GET', '/api/v1/employees/notices');
  return {
    asOf: today(),
    notices: d.notices.map((n) => ({
      id: String(n.noticeId),
      kind: n.kind as BankNotices['notices'][number]['kind'],
      title: n.title,
      audience: n.audience as BankRoleName[],
      postedAt: toDate(n.postedAt),
      author: n.author,
      body: n.body ?? [],
    })),
    rules: d.rules ?? [],
  };
}
