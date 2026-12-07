import type { OrderSummary } from '../../api/types';

/**
 * 내가 처리해야 남은 일. 발주 상세에서 누를 버튼과 같습니다.
 * 받은 발주(수주)는 수락·납품 등록·입금 확인, 낸 발주는 수령 확인·대금 지급 등록입니다.
 * 낸 발주의 수락 대기(발주 취소만 할 수 있음)는 넣지 않습니다.
 * 발주 화면의 작업중 탭, 홈의 내가 할 일, 알림 버튼이 같은 기준을 씁니다.
 */
export function workTodo(o: OrderSummary): string | null {
  if (o.direction === 'received') {
    if (o.status === 'PENDING') return '수락';
    if (o.status === 'ACCEPTED') return '납품 등록';
    if (o.status === 'PAID') return '입금 확인';
    return null;
  }
  if (o.status === 'DELIVERED') return '수령 확인';
  if (o.status === 'RECEIVED') return '대금 지급 등록';
  return null;
}

/** 홈의 내가 할 일에 보여 줄 순서 (진행 순서대로) */
export const WORK_TODOS = [
  '수락',
  '납품 등록',
  '수령 확인',
  '대금 지급 등록',
  '입금 확인',
] as const;
