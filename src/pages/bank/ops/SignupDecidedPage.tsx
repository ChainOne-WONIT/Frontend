import { useState } from 'react';
import { getSignupApprovals } from '../../../api/ops';
import type { SignupApplication } from '../../../api/types';
import {
  TCond,
  TError,
  TField,
  TFKeys,
  TLoading,
  TSection,
  TTitle,
} from '../../../components/terminal';
import { downloadCsv } from '../../../lib/csv';
import { useAsync } from '../../../lib/useAsync';
import { SignupReasonWindow } from './OpsReason';

type Kind = 'rejected' | 'approved';

/** 화면마다 다른 것: 화면 번호·제목·결과 칸 */
const VIEW: Record<
  Kind,
  {
    code: string;
    num: string;
    title: string;
    empty: string;
    csv: string;
    dateLabel: string;
    extraLabel: string;
    extra: (s: SignupApplication) => string;
  }
> = {
  rejected: {
    code: 'O0230',
    num: '2300',
    title: '반려',
    empty: '반려한 가입 신청이 없습니다.',
    csv: '가입반려.csv',
    dateLabel: '반려일',
    extraLabel: '반려 사유',
    extra: (s) => s.rejectReason ?? '',
  },
  approved: {
    code: 'O0240',
    num: '2400',
    title: '최근 승인',
    empty: '승인한 가입 신청이 없습니다.',
    csv: '가입승인.csv',
    dateLabel: '승인일',
    extraLabel: '처리자',
    extra: (s) => s.decidedBy ?? '',
  },
};

/** [O0230] 반려 · [O0240] 최근 승인 — 처리가 끝난 가입 신청 (단말형) */
export function SignupDecidedPage({ kind }: { kind: Kind }) {
  const view = VIEW[kind];
  const { data, error, loading, reload } = useAsync(getSignupApprovals, [], {
    refreshOnChange: true,
  });
  const [nameDraft, setNameDraft] = useState('');
  const [name, setName] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const [viewing, setViewing] = useState<SignupApplication | null>(null);

  // 처리일 최근 순
  const list = (data?.[kind] ?? [])
    .filter((s) => !name || s.companyName.includes(name.trim()))
    .sort((a, b) => (b.decidedAt ?? '').localeCompare(a.decidedAt ?? ''));
  const sel = list.find((s) => s.id === selected) ?? list[0];

  return (
    <>
      <TTitle code={view.code} num={view.num} title={view.title} asOf={data?.asOf} />
      <TCond
        onSearch={() => {
          setName(nameDraft);
          reload();
        }}
        onReset={() => setNameDraft('')}
      >
        <TField label="기업명">
          <input className="tf" value={nameDraft} onChange={(e) => setNameDraft(e.target.value)} />
        </TField>
      </TCond>

      {loading && !data ? (
        <TLoading />
      ) : error || !data ? (
        <TError error={error ?? new Error('데이터가 없습니다.')} onRetry={reload} />
      ) : (
        <>
          <TSection
            title={view.title}
            right={`총 ${list.length}건 · 기업명을 누르면 가입 신청 상세`}
          />
          <table className="tt-table">
            <thead>
              <tr>
                <th>순번</th>
                <th>기업명</th>
                <th>아이디</th>
                <th>사업자번호</th>
                <th>대표</th>
                <th>신청일</th>
                <th>{view.dateLabel}</th>
                <th>{view.extraLabel}</th>
                <th>처리</th>
              </tr>
            </thead>
            <tbody>
              {list.length === 0 && (
                <tr className="tt-empty">
                  <td colSpan={9}>{name ? '조건에 맞는 가입 신청이 없습니다.' : view.empty}</td>
                </tr>
              )}
              {list.map((s, i) => (
                <tr
                  key={s.id}
                  className={`is-link${sel?.id === s.id ? ' is-hl' : ''}`}
                  onClick={() => setSelected(s.id)}
                  onDoubleClick={() => setViewing(s)}
                >
                  <td className="c">{i + 1}</td>
                  <td>
                    <button type="button" className="tt-link" onClick={() => setViewing(s)}>
                      {s.companyName}
                    </button>
                  </td>
                  <td>{s.loginId}</td>
                  <td className="c">{s.bizNo}</td>
                  <td>{s.ceoName}</td>
                  <td className="c">{s.appliedAt}</td>
                  <td className="c">{s.decidedAt ?? '—'}</td>
                  <td>{view.extra(s) || '—'}</td>
                  <td className="act">
                    <button type="button" className="tb tb--sm" onClick={() => setViewing(s)}>
                      상세
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <TFKeys
            keys={[
              {
                label: '엑셀 저장',
                fkey: 'F9',
                onClick: () =>
                  downloadCsv(view.csv, [
                    [
                      '신청번호',
                      '기업명',
                      '아이디',
                      '사업자번호',
                      '대표',
                      '신청일',
                      view.dateLabel,
                      view.extraLabel,
                    ],
                    ...list.map((s) => [
                      s.id,
                      s.companyName,
                      s.loginId,
                      s.bizNo,
                      s.ceoName,
                      s.appliedAt,
                      s.decidedAt ?? '',
                      view.extra(s),
                    ]),
                  ]),
              },
              {
                label: '상세 조회',
                fkey: 'F4',
                kind: 'primary',
                disabled: !sel,
                onClick: () => sel && setViewing(sel),
              },
            ]}
          />
        </>
      )}

      {viewing && <SignupReasonWindow app={viewing} onClose={() => setViewing(null)} />}
    </>
  );
}
