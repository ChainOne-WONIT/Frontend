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
import { won } from '../../../lib/format';
import { useAsync } from '../../../lib/useAsync';
import { ReviewReasonWindow } from './ReviewReason';
import {
  REVIEW_KIND_LABEL,
  pendingLabel,
  pendingTone,
  stageText,
  stageTone,
  REVIEW_STATUS_LABEL,
} from './review-format';

/** 심사 완료 결과: 승인은 신보 심사 결과에 따른 한도 금액(1억~30억), 은행 제외·신보 거절은 사유 */
const resultText = (a: ReviewApplication) =>
  a.status === 'APPROVED'
    ? won(a.amount)
    : `${REVIEW_STATUS_LABEL[a.status]}${a.excludeReason ? ` · ${a.excludeReason}` : ''}`;
const resultCell = (a: ReviewApplication) =>
  a.status === 'APPROVED' ? <b>{won(a.amount)}</b> : <TTag tone="bad">{resultText(a)}</TTag>;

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

type Period = { from: string; to: string; name: string };
type PendingFilter = Period & { scope: PendingScope; value: string };
const EMPTY_PERIOD: Period = { from: '2026-08-01', to: '', name: '' };
const EMPTY_PENDING: PendingFilter = { ...EMPTY_PERIOD, scope: '', value: '' };

const matchPeriod = (a: ReviewApplication, f: Period) =>
  (!f.from || a.appliedAt >= f.from) &&
  (!f.to || a.appliedAt <= f.to) &&
  (!f.name || a.companyName.includes(f.name.trim()));
const matchPending = (a: ReviewApplication, f: PendingFilter) =>
  matchPeriod(a, f) &&
  (!f.scope ||
    !f.value ||
    (f.scope === 'stage'
      ? (a.riskStage ?? NO_STAGE) === f.value
      : f.value === KODIT
        ? a.status === 'PENDING_GUARANTEE'
        : isBankReview(a.status) && a.reviewKind === f.value));

/** 신청기간 + 신청기업 입력 (심사 대기·심사 완료 공용) */
function PeriodFields<T extends Period>({ draft, set }: { draft: T; set: (v: T) => void }) {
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

/** [R0210] 한도 신청 심사 (단말형) */
export function ReviewApplicationsPage() {
  const navigate = useNavigate();
  const { data, error, loading, reload } = useAsync(getReviewApplications, [], {
    refreshOnChange: true,
  });
  const [pendingDraft, setPendingDraft] = useState<PendingFilter>(EMPTY_PENDING);
  const [pendingFilter, setPendingFilter] = useState<PendingFilter>(EMPTY_PENDING);
  const [doneDraft, setDoneDraft] = useState<Period>(EMPTY_PERIOD);
  const [doneFilter, setDoneFilter] = useState<Period>(EMPTY_PERIOD);
  const [selected, setSelected] = useState<string | null>(null);
  const [target, setTarget] = useState<ReviewApplication | null>(null);

  const pending = (data?.pending ?? []).filter((a) => matchPending(a, pendingFilter));
  const done = (data?.done ?? []).filter((a) => matchPeriod(a, doneFilter));
  const all = [...pending, ...done];
  const sel = all.find((a) => a.id === selected) ?? pending[0];
  // 건수 요약은 검색 조건과 관계없이 전체 건수를 보여 줍니다.
  // 신규 심사·재심사는 은행 심사 중인 건만, 신보에 보낸 건은 신보 심사 중으로 따로 셉니다.
  const countKind = (k: ReviewKind) =>
    (data?.pending ?? []).filter((a) => isBankReview(a.status) && a.reviewKind === k).length;
  const countKodit = (data?.pending ?? []).filter((a) => a.status === 'PENDING_GUARANTEE').length;
  const countDone = (s: ReviewStatus) => (data?.done ?? []).filter((a) => a.status === s).length;

  const row = (a: ReviewApplication, i: number, result: boolean) => (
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
      {result ? (
        <td className="c">{resultCell(a)}</td>
      ) : (
        <>
          <td className="c">
            <TTag tone={stageTone(a.riskStage)}>{stageText(a.riskStage)}</TTag>
          </td>
          <td className="c">
            <TTag tone={pendingTone(a)}>{pendingLabel(a)}</TTag>
          </td>
        </>
      )}
      <td className="act">
        <button type="button" className="tb tb--sm" onClick={() => setTarget(a)}>
          상세
        </button>
      </td>
    </tr>
  );

  return (
    <>
      <TTitle code="R0210" num="2100" title="한도 신청 심사" asOf={data?.asOf} />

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
            onSearch={() => (setPendingFilter(pendingDraft), reload())}
            onReset={() => setPendingDraft(EMPTY_PENDING)}
          >
            <TField label="조회구분">
              <select
                className="tf"
                value={pendingDraft.scope}
                onChange={(e) =>
                  setPendingDraft({
                    ...pendingDraft,
                    scope: e.target.value as PendingScope,
                    value: '',
                  })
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
                value={pendingDraft.value}
                disabled={!pendingDraft.scope}
                onChange={(e) => setPendingDraft({ ...pendingDraft, value: e.target.value })}
              >
                <option value="">전체</option>
                {pendingDraft.scope &&
                  KIND_OPTIONS[pendingDraft.scope].map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
              </select>
            </TField>
            <PeriodFields draft={pendingDraft} set={setPendingDraft} />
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
              {pending.map((a, i) => row(a, i, false))}
            </tbody>
          </table>

          <TSection title="심사 완료" right={`${done.length}건`} />
          <TCond
            fkey={false}
            onSearch={() => (setDoneFilter(doneDraft), reload())}
            onReset={() => setDoneDraft(EMPTY_PERIOD)}
          >
            <PeriodFields draft={doneDraft} set={setDoneDraft} />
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
              {done.map((a, i) => row(a, i, true))}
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
                  downloadCsv('한도신청심사.csv', [
                    ['신청번호', '신청기업', '신청일', '구분', '현재 등급', '상태·결과'],
                    ...pending.map((a) => [
                      a.id,
                      a.companyName,
                      a.appliedAt,
                      '심사 대기',
                      stageText(a.riskStage),
                      pendingLabel(a),
                    ]),
                    ...done.map((a) => [
                      a.id,
                      a.companyName,
                      a.appliedAt,
                      '심사 완료',
                      '',
                      resultText(a),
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
