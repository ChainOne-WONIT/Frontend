/* 여신 목업 상태: 대출, 리스크 경보, 이벤트 신호. 모두 가상 데이터입니다.
 * 심사 목업(bank.ts)도 집계에 쓰므로 여기서는 공통 상태(shared.ts)만 가져옵니다. */
import type { AlertStage, LoanDetail, RiskAlert, RiskEvent, RiskSignalKind } from '../api/types';
import { settings } from './shared';

type LoanRecord = Omit<LoanDetail, 'flagCount'>;

export const loans: LoanRecord[] = [];

export const paymentDelays: {
  orderId: string;
  item: string;
  from: string;
  to: string;
  amount: number;
  payDueDate: string;
}[] = [];

/** 신호의 기본 내용. 점수는 운영 설정의 경보 가중치로 매번 계산합니다. */
export type BaseSignal = { kind: RiskSignalKind; label: string; detail: string; eventId?: string };

export const alertBase: (Omit<RiskAlert, 'signals' | 'score' | 'stage' | 'immediate'> & {
  signals: BaseSignal[];
  /** 부도·회생 신청·휴폐업 이벤트로 바로 경보 */
  immediate?: string;
})[] = [];

/** 이번 주(목업 기준일 주간) 이전에 이미 끝낸 조치 수 */
export const DONE_BEFORE = 0;

/* 등록된 이벤트. 이 목록의 예전 이벤트는 이미 위 신호에 반영된 것으로 보고,
 * 이 화면에서 새로 등록한 이벤트만 신호(이벤트 +점수 또는 즉시 경보)로 더해집니다. */
export const events: RiskEvent[] = [];

export const STAGE_ORDER: AlertStage[] = ['정상', '관심', '주의', '경보'];

/** 여신 대시보드·공통 집계에 쓰는 숫자 */
export function loanCounts() {
  const balance = loans
    .filter((l) => l.status === 'EXECUTED' || l.status === 'OVERDUE')
    .reduce((s, l) => s + l.amount, 0);
  return {
    loanPending: loans.filter((l) => l.status === 'REQUESTED').length,
    alertCompanies: computeAlerts().length,
    loanBalance: balance,
  };
}

/** 신호 점수와 경보 단계를 운영 설정값으로 계산합니다. 정상 단계인 기업은 빠집니다. */
export function computeAlerts(): RiskAlert[] {
  const w = settings.weights;
  const st = settings.stages;
  return alertBase
    .map((a) => {
      const signals = a.signals.map(({ kind, label, detail }) => ({
        kind,
        label,
        detail,
        points: w[kind],
      }));
      const score = signals.reduce((s, x) => s + x.points, 0);
      const stage: AlertStage = a.immediate
        ? '경보'
        : score >= st.alert
          ? '경보'
          : score >= st.caution
            ? '주의'
            : score >= st.watch
              ? '관심'
              : '정상';
      return { ...a, signals, score, stage };
    })
    .filter((a) => a.stage !== '정상')
    .sort(
      (x, y) => STAGE_ORDER.indexOf(y.stage) - STAGE_ORDER.indexOf(x.stage) || y.score - x.score,
    );
}
