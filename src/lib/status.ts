import type { GradeStatus, LimitStatus } from '../api/types';

/**
 * 백엔드 상태값(enum)을 화면 문구로 바꾸는 표와 상태 묶음.
 * API는 백엔드와 같은 영문 코드를 주고받고, 화면에는 여기 문구를 보여 줍니다.
 */

/** 신용 등급: 은행 화면 문구 */
export const GRADE_LABEL: Record<GradeStatus, string> = {
  STABLE: '안정',
  WATCH: '관찰',
  EXCLUDED: '제외',
};

/** 신용 등급: 기업 화면 문구 (기업에게는 '제외' 대신 '주의'로 보여 줍니다) */
export const CORP_GRADE_LABEL: Record<GradeStatus, string> = {
  STABLE: '안정',
  WATCH: '관심',
  EXCLUDED: '주의',
};

/** 은행이 심사하고 있는 한도 신청 (신보로 보내기 전): 심사 대기 + 심사 중 */
export const isBankReview = (s: LimitStatus) => s === 'SUBMITTED' || s === 'REVIEWING';

/** 아직 결과가 나지 않은 한도 신청: 은행 심사 + 신보 심사 중 */
export const isOpenApplication = (s: LimitStatus) => isBankReview(s) || s === 'PENDING_GUARANTEE';

/** 은행 제외 또는 신보 거절 */
export const isRejected = (s: LimitStatus) => s === 'BANK_REJECTED' || s === 'GUARANTEE_REJECTED';
