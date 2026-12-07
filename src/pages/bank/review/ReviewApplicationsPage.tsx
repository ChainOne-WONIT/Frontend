import { useState } from 'react';
import { useNavigate } from 'react-router';
import { getReviewApplications } from '../../../api/bank';
import { isBankReview } from '../../../lib/status';
import type { AlertStage, ReviewApplication, ReviewKind, ReviewStatus } from '../../../api/types';
import {
  TCond,
  TError,
  TField,
  TFKeys,
  TKV,
  TLoading,
  TSection,
  TTag,
  TTitle,
} from '../../../components/terminal';
import { downloadCsv } from '../../../lib/csv';
import { useAsync } from '../../../lib/useAsync';
import { ReviewReasonWindow } from './ReviewReason';
import { PeriodFields } from './ReviewListParts';
import { EMPTY_PERIOD, matchPeriod, type Period } from './review-list';
import {
  REVIEW_KIND_LABEL,
  pendingLabel,
  pendingTone,
  stageText,
  stageTone,
} from './review-format';

/** 심사 대기 조회구분: 현재 등급으로 볼지, 상태(신규 심사·재심사)로 볼지 */
type PendingScope = '' | 'stage' | 'kind';
const NO_STAGE = 'NONE';
const STAGES: AlertStage[] = ['정상', '관심', '주의', '경보'];
const KINDS: ReviewKind[] = ['NEW', 'RE'];
const KODIT = 'KODIT';
/** 조회구분에 따라 [구분]에 나오는 항목 */
const KIND_OPTIONS: Record<Exclude<PendingScope, ''>, { value: string; label: string }[]> = {
  stage: [{ value: NO_STAGE, label: '없음' }, ...STAGES.map((s) => ({ value: s, label: s }))],
  kind: [
    ...KINDS.map((k) => ({ value: k, label: REVIEW_KIND_LABEL[k] })),
    { value: KODIT, label: '신보 심사 중' },
  ],
};

type PendingFilter = Period & { scope: PendingScope; value: string };
const EMPTY_PENDING: PendingFilter = { ...EMPTY_PERIOD, scope: '', value: '' };

const matchPending = (a: ReviewApplication, f: PendingFilter) =>
  matchPeriod(a, f) &&
  (!f.scope ||
    !f.value ||
    (f.scope === 'stage'
      ? (a.riskStage ?? NO_STAGE) === f.value
      : f.value === KODIT
        ? a.status === 'PENDING_GUARANTEE'
        : isBankReview(a.status) && a.reviewKind === f.value));

/** [R0210] 심사 대기 — 건수 요약 + 심사 대기 목록 (단말형) */
export function ReviewApplicationsPage() {
  const navigate = useNavigate();
  const { data, error, loading, reload } = useAsync(() => getReviewApplications(), [], {
    refreshOnChange: true,
  });
  const [draft, setDraft] = useState<PendingFilter>(EMPTY_PENDING);
  const [filter, setFilter] = useState<PendingFilter>(EMPTY_PENDING);
  const [selected, setSelected] = useState<string | null>(null);
  const [target, setTarget] = useState<ReviewApplication | null>(null);

  const pending = (data?.pending ?? []).filter((a) => matchPending(a, filter));
  const sel = pending.find((a) => a.id === selected) ?? pending[0];
  // 건수 요약은 검색 조건과 관계없이 전체 건수를 보여 줍니다.
  // 신규 심사·재심사는 은행 심사 중인 건만, 신보에 보낸 건은 신보 심사 중으로 따로 셉니다.
  const countKind = (k: ReviewKind) =>
    (data?.pending ?? []).filter((a) => isBankReview(a.status) && a.reviewKind === k).length;
  const countKodit = (data?.pending ?? []).filter((a) => a.status === 'PENDING_GUARANTEE').length;
  const countDone = (s: ReviewStatus) => (data?.done ?? []).filter((a) => a.status === s).length;

  return (
    <>
      <TTitle code="R0210" num="2100" title="심사 대기" asOf={data?.asOf} />

      {loading && !data ? (
        <TLoading />
      ) : error || !data ? (
        <TError error={error ?? new Error('데이터가 없습니다.')} onRetry={reload} />
      ) : (
        <>
          <TSection title="건수 요약" right="(단위: 건)" />
          <TKV
            rows={[
              [
                { label: '신규 심사', value: countKind('NEW'), right: true, strong: true },
                { label: '재심사', value: countKind('RE'), right: true, strong: true },
                { label: '신보 심사 중', value: countKodit, right: true, strong: true },
                {
                  label: '승인',
                  value: countDone('APPROVED'),
                  right: true,
                  strong: true,
                  tone: 'ok',
                },
                {
                  label: '제외',
                  value: countDone('BANK_REJECTED') + countDone('GUARANTEE_REJECTED'),
                  right: true,
                  strong: true,
                  tone: 'bad',
                },
              ],
            ]}
          />

          <TSection title="심사 대기" right={`총 ${pending.length}건 · 행을 두 번 누르면 상세`} />
          <TCond
            onSearch={() => (setFilter(draft), reload())}
            onReset={() => setDraft(EMPTY_PENDING)}
          >
            <TField label="조회구분">
              <select
                className="tf"
                value={draft.scope}
                onChange={(e) =>
                  setDraft({ ...draft, scope: e.target.value as PendingScope, value: '' })
                }
              >
                <option value="">전체</option>
                <option value="stage">현재 등급</option>
                <option value="kind">상태</option>
              </select>
            </TField>
            <TField label="구분">
              <select
                className="tf"
                value={draft.value}
                disabled={!draft.scope}
                onChange={(e) => setDraft({ ...draft, value: e.target.value })}
              >
                <option value="">전체</option>
                {draft.scope &&
                  KIND_OPTIONS[draft.scope].map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
              </select>
            </TField>
            <PeriodFields draft={draft} set={setDraft} />
          </TCond>
          <table className="tt-table">
            <thead>
              <tr>
                <th>순번</th>
                <th>신청번호</th>
                <th>신청기업</th>
                <th>신청일</th>
                <th>현재 등급</th>
                <th>상태</th>
                <th>처리</th>
              </tr>
            </thead>
            <tbody>
              {pending.length === 0 && (
                <tr className="tt-empty">
                  <td colSpan={7}>조건에 맞는 신청이 없습니다.</td>
                </tr>
              )}
              {pending.map((a, i) => (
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
                    <TTag tone={stageTone(a.riskStage)}>{stageText(a.riskStage)}</TTag>
                  </td>
                  <td className="c">
                    <TTag tone={pendingTone(a)}>{pendingLabel(a)}</TTag>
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
            남습니다. 끝난 심사는 [심사 완료] 화면에서 봅니다.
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
                  downloadCsv('심사대기.csv', [
                    ['신청번호', '신청기업', '신청일', '현재 등급', '상태'],
                    ...pending.map((a) => [
                      a.id,
                      a.companyName,
                      a.appliedAt,
                      stageText(a.riskStage),
                      pendingLabel(a),
                    ]),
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
