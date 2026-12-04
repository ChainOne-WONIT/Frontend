import type { AlertStage, GradeLabel, ReviewKind, ReviewStatus } from '../../../api/types';
import type { TTone } from '../../../components/terminal';
import type { PillTone } from '../../../lib/format';

export const REVIEW_STATUS_LABEL: Record<ReviewStatus, string> = {
  REVIEW: '심사 중',
  KODIT_REVIEW: '신보 심사 중',
  APPROVED: '승인',
  EXCLUDED: '제외',
};

export const REVIEW_STATUS_TONE: Record<ReviewStatus, PillTone> = {
  REVIEW: 'warn',
  KODIT_REVIEW: 'violet',
  APPROVED: 'ok',
  EXCLUDED: 'bad',
};

export const GRADE_TONE: Record<GradeLabel, PillTone> = { 안정: 'ok', 관찰: 'warn', 제외: 'bad' };

/** 심사 구분: 처음 신청한 기업은 신규 심사, 한도를 재신청한 기업은 재심사 */
export const REVIEW_KIND_LABEL: Record<ReviewKind, string> = { NEW: '신규 심사', RE: '재심사' };
export const REVIEW_KIND_TONE: Record<ReviewKind, TTone> = { NEW: 'blue', RE: 'violet' };

/**
 * 심사 대기 건의 상태: 은행 심사 중이면 심사 구분(신규 심사·재심사),
 * 신용보증기금에 보낸 뒤에는 신보 심사 중만 보여 줍니다.
 */
type PendingLike = { status: ReviewStatus; reviewKind: ReviewKind };
export const pendingLabel = (a: PendingLike) =>
  a.status === 'KODIT_REVIEW' ? REVIEW_STATUS_LABEL.KODIT_REVIEW : REVIEW_KIND_LABEL[a.reviewKind];
export const pendingTone = (a: PendingLike): TTone =>
  a.status === 'KODIT_REVIEW' ? 'warn' : REVIEW_KIND_TONE[a.reviewKind];

/** 기업의 현재 위험 단계 표시 색 */
export const STAGE_TONE: Record<AlertStage, TTone> = {
  정상: 'ok',
  관심: 'blue',
  주의: 'warn',
  경보: 'bad',
};

/** 심사 대기 표의 등급 칸: 신규 심사처럼 등급이 없으면 "없음" */
export const stageText = (stage: AlertStage | null) => stage ?? '없음';
export const stageTone = (stage: AlertStage | null): TTone => (stage ? STAGE_TONE[stage] : 'gray');

export const STAGE_KEY: Record<AlertStage, string> = {
  정상: 'ok',
  관심: 'watch',
  주의: 'caution',
  경보: 'alert',
};

/** 164_000_000_000 → '1,640억' */
export const eok = (n: number) => `${Math.round(n / 1e8).toLocaleString()}억`;
