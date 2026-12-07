import type { ReviewApplication } from '../../../api/types';
import { TField, TTag } from '../../../components/terminal';
import { won } from '../../../lib/format';
import { resultText, type Period } from './review-list';

/** 심사 완료 결과 칸: 승인은 금액, 제외·거절은 빨간 표시 */
export function ResultCell({ app }: { app: ReviewApplication }) {
  return app.status === 'APPROVED' ? (
    <b>{won(app.amount)}</b>
  ) : (
    <TTag tone="bad">{resultText(app)}</TTag>
  );
}

/** 신청기간 + 신청기업 입력 (심사 대기·심사 완료 공용) */
export function PeriodFields<T extends Period>({ draft, set }: { draft: T; set: (v: T) => void }) {
  return (
    <>
      <TField label="신청기간">
        <input
          className="tf"
          type="date"
          value={draft.from}
          onChange={(e) => set({ ...draft, from: e.target.value })}
        />
        ~
        <input
          className="tf"
          type="date"
          value={draft.to}
          onChange={(e) => set({ ...draft, to: e.target.value })}
        />
      </TField>
      <TField label="신청기업">
        <input
          className="tf"
          value={draft.name}
          onChange={(e) => set({ ...draft, name: e.target.value })}
        />
      </TField>
    </>
  );
}
