import type { GradeStatus, LimitStatus } from '../api/types';

/**
 * 백엔드 상태값(enum)을 화면 문구로 바꾸는 표와 상태 묶음.
 * API는 백엔드와 같은 영문 코드를 주고받고, 화면에는 여기 문구를 보여 줍니다.
 */

/** 신용 등급 문구. 위험 단계(AlertStage)와 같은 이름을 씁니다: 안정 0~39 · 주의 40~69 · 위험 70~100 */
export const GRADE_LABEL: Record<GradeStatus, string> = {
  STABLE: '안정',
  WATCH: '주의',
  EXCLUDED: '위험',
};

/** 신용 등급: 기업 화면 문구 (은행 화면과 같습니다) */
export const CORP_GRADE_LABEL: Record<GradeStatus, string> = GRADE_LABEL;

/** AI 위험평가를 아직 받지 않아 등급·점수가 없는 기업(null)의 문구 */
export const UNRATED_LABEL = '미평가';

/** 등급 문구. 평가 전(null)이면 '미평가' */
export const gradeText = (grade: GradeStatus | null) =>
  grade ? GRADE_LABEL[grade] : UNRATED_LABEL;

/** 은행이 심사하고 있는 한도 신청 (신보로 보내기 전): 심사 대기 + 심사 중 */
export const isBankReview = (s: LimitStatus) => s === 'SUBMITTED' || s === 'REVIEWING';

/** 아직 결과가 나지 않은 한도 신청: 은행 심사 + 신보 심사 중 */
export const isOpenApplication = (s: LimitStatus) => isBankReview(s) || s === 'PENDING_GUARANTEE';

/** 은행 제외 또는 신보 거절 */
export const isRejected = (s: LimitStatus) => s === 'BANK_REJECTED' || s === 'GUARANTEE_REJECTED';
