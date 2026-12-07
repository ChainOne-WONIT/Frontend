import { useState } from 'react';
import { useNavigate } from 'react-router';
import { getReviewApplications } from '../../../api/bank';
import type { ReviewApplication } from '../../../api/types';
import { TCond, TError, TFKeys, TLoading, TSection, TTitle } from '../../../components/terminal';
import { downloadCsv } from '../../../lib/csv';
import { useAsync } from '../../../lib/useAsync';
import { ReviewReasonWindow } from './ReviewReason';
import { PeriodFields, ResultCell } from './ReviewListParts';
import { EMPTY_PERIOD, matchPeriod, resultText, type Period } from './review-list';

/** [R0230] 심사 완료 — 승인·제외로 끝난 한도 신청 (단말형) */
export function ReviewDonePage() {
  const navigate = useNavigate();
  const { data, error, loading, reload } = useAsync(() => getReviewApplications('done'), [], {
    refreshOnChange: true,
  });
  const [draft, setDraft] = useState<Period>(EMPTY_PERIOD);
  const [filter, setFilter] = useState<Period>(EMPTY_PERIOD);
  const [selected, setSelected] = useState<string | null>(null);
  const [target, setTarget] = useState<ReviewApplication | null>(null);

  const done = (data?.done ?? []).filter((a) => matchPeriod(a, filter));
  const sel = done.find((a) => a.id === selected) ?? done[0];

  return (
    <>
      <TTitle code="R0230" num="2300" title="심사 완료" asOf={data?.asOf} />

      {loading && !data ? (
        <TLoading />
      ) : error || !data ? (
        <TError error={error ?? new Error('데이터가 없습니다.')} onRetry={reload} />
      ) : (
        <>
          <TSection title="심사 완료" right={`총 ${done.length}건 · 행을 두 번 누르면 상세`} />
          <TCond
            onSearch={() => (setFilter(draft), reload())}
            onReset={() => setDraft(EMPTY_PERIOD)}
          >
            <PeriodFields draft={draft} set={setDraft} />
          </TCond>
          <table className="tt-table">
            <thead>
              <tr>
                <th>순번</th>
                <th>신청번호</th>
                <th>신청기업</th>
                <th>신청일</th>
                <th>결과</th>
                <th>처리</th>
              </tr>
            </thead>
            <tbody>
              {done.length === 0 && (
                <tr className="tt-empty">
                  <td colSpan={6}>조건에 맞는 신청이 없습니다.</td>
                </tr>
              )}
              {done.map((a, i) => (
                <tr
                  key={a.id}
                  className={`is-link${sel?.id === a.id ? ' is-hl' : ''}`}
                  onClick={() => setSelected(a.id)}
                  onDoubleClick={() => setTarget(a)}
                >
                  <td className="c">{i + 1}</td>
                  <td className="c">{a.id}</td>
                  <td>{a.companyName}</td>
                  <td className="c">{a.appliedAt}</td>
                  <td className="c">
                    <ResultCell app={a} />
                  </td>
                  <td className="act">
                    <button type="button" className="tb tb--sm" onClick={() => setTarget(a)}>
                      상세
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <p className="tt-note">
            ※ 상세 화면은 확인 창에서 [확인]을 누르면 열립니다. 조회 기록은 처리·조회 기록에
            남습니다.
          </p>

          <TFKeys
            keys={[
              {
                label: '기업 심사 정보',
                fkey: 'F5',
                onClick: () => navigate('/bank/review/companies'),
              },
              { label: '체인 조회', fkey: 'F6', onClick: () => navigate('/bank/review/chain') },
              {
                label: '엑셀 저장',
                fkey: 'F9',
                onClick: () =>
                  downloadCsv('심사완료.csv', [
                    ['신청번호', '신청기업', '신청일', '결과'],
                    ...done.map((a) => [a.id, a.companyName, a.appliedAt, resultText(a)]),
                  ]),
              },
              {
                label: '상세 조회',
                fkey: 'F4',
                kind: 'primary',
                disabled: !sel,
                onClick: () => sel && setTarget(sel),
              },
            ]}
          />
        </>
      )}

      {target && <ReviewReasonWindow app={target} onClose={() => setTarget(null)} />}
    </>
  );
}
