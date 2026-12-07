import type { ReviewApplication } from '../../../api/types';
import { won } from '../../../lib/format';
import { REVIEW_STATUS_LABEL } from './review-format';

/** 심사 대기·심사 완료 화면 공용 검색 조건 */
export type Period = { from: string; to: string; name: string };
export const EMPTY_PERIOD: Period = { from: '2026-08-01', to: '', name: '' };

export const matchPeriod = (a: ReviewApplication, f: Period) =>
  (!f.from || a.appliedAt >= f.from) &&
  (!f.to || a.appliedAt <= f.to) &&
  (!f.name || a.companyName.includes(f.name.trim()));

/** 심사 완료 결과: 승인은 신보 심사 결과에 따른 한도 금액(1억~30억), 은행 제외·신보 거절은 사유 */
export const resultText = (a: ReviewApplication) =>
  a.status === 'APPROVED'
    ? won(a.amount)
    : `${REVIEW_STATUS_LABEL[a.status]}${a.excludeReason ? ` · ${a.excludeReason}` : ''}`;
