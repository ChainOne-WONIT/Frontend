import type { AlertStage, GradeStatus, ReviewKind, ReviewStatus } from '../../../api/types';
import type { TTone } from '../../../components/terminal';
import type { PillTone } from '../../../lib/format';

export const REVIEW_STATUS_LABEL: Record<ReviewStatus, string> = {
  SUBMITTED: '심사 대기',
  REVIEWING: '심사 중',
  PENDING_GUARANTEE: '신보 심사 중',
  APPROVED: '승인',
  BANK_REJECTED: '제외',
  GUARANTEE_REJECTED: '신보 거절',
};

export const REVIEW_STATUS_TONE: Record<ReviewStatus, PillTone> = {
  SUBMITTED: 'warn',
  REVIEWING: 'warn',
  PENDING_GUARANTEE: 'violet',
  APPROVED: 'ok',
  BANK_REJECTED: 'bad',
  GUARANTEE_REJECTED: 'bad',
};

export const GRADE_TONE: Record<GradeStatus, PillTone> = {
  STABLE: 'ok',
  WATCH: 'warn',
  EXCLUDED: 'bad',
};

/** 등급 색. 평가 전(null)이면 회색 */
export const gradeTone = (grade: GradeStatus | null): TTone =>
  grade ? (GRADE_TONE[grade] as TTone) : 'gray';

/** 심사 구분: 처음 신청한 기업은 신규 심사, 한도를 재신청한 기업은 재심사 */
export const REVIEW_KIND_LABEL: Record<ReviewKind, string> = { NEW: '신규 심사', RE: '재심사' };
export const REVIEW_KIND_TONE: Record<ReviewKind, TTone> = { NEW: 'blue', RE: 'violet' };

/**
 * 심사 대기 건의 상태: 은행 심사 중이면 심사 구분(신규 심사·재심사),
 * 신용보증기금에 보낸 뒤에는 신보 심사 중만 보여 줍니다.
 */
type PendingLike = { status: ReviewStatus; reviewKind: ReviewKind };
export const pendingLabel = (a: PendingLike) =>
  a.status === 'PENDING_GUARANTEE'
    ? REVIEW_STATUS_LABEL.PENDING_GUARANTEE
    : REVIEW_KIND_LABEL[a.reviewKind];
export const pendingTone = (a: PendingLike): TTone =>
  a.status === 'PENDING_GUARANTEE' ? 'warn' : REVIEW_KIND_TONE[a.reviewKind];

/** 기업의 현재 위험 단계 표시 색 */
export const STAGE_TONE: Record<AlertStage, TTone> = {
  안정: 'ok',
  주의: 'warn',
  위험: 'bad',
};

/** 심사 대기 표의 등급 칸: 신규 심사처럼 등급이 없으면 "없음" */
export const stageText = (stage: AlertStage | null) => stage ?? '없음';
export const stageTone = (stage: AlertStage | null): TTone => (stage ? STAGE_TONE[stage] : 'gray');

export const STAGE_KEY: Record<AlertStage, string> = {
  안정: 'ok',
  주의: 'watch',
  위험: 'alert',
};

/** 164_000_000_000 → '1,640억' */
export const eok = (n: number) => `${Math.round(n / 1e8).toLocaleString()}억`;
