import { useState } from 'react';
import { useNavigate } from 'react-router';
import { getReviewDashboard } from '../../../api/bank';
import type { ReviewApplication } from '../../../api/types';
import {
  TError,
  TFKeys,
  TKV,
  TLoading,
  TSection,
  TTag,
  TTitle,
} from '../../../components/terminal';
import { downloadCsv } from '../../../lib/csv';
import { useAsync } from '../../../lib/useAsync';
import { useFKeys } from '../../../lib/useFKeys';
import { ReviewReasonWindow } from './ReviewReason';
import { pendingLabel, pendingTone, stageText, stageTone } from './review-format';
import { share } from '../../../lib/format';

const eok = (n: number) => (n / 1e8).toFixed(1);
/** 대시보드에 보여 줄 심사 대기·경보 기업 수 (백엔드도 3건씩 보냄) */
const DASHBOARD_TOP = 3;

/** [R0100] 심사 대시보드 (단말형) */
export function ReviewDashboardPage() {
  const navigate = useNavigate();
  const { data, error, loading, reload } = useAsync(getReviewDashboard, [], {
    refreshOnChange: true,
  });
  const [selected, setSelected] = useState<string | null>(null);
  const [target, setTarget] = useState<ReviewApplication | null>(null);

  // 대시보드에는 심사 대기(최근 신청 순)와 경보 기업(점수 높은 순)을 위에서 3개씩만 보여 줍니다. 전체는 [전체 목록]에서.
  const list = (data?.today ?? []).slice(0, DASHBOARD_TOP);
  const alerts = (data?.alerts ?? []).slice(0, DASHBOARD_TOP);
  const sel = list.find((a) => a.id === selected) ?? list[0];

  // 검색 조건 줄이 없으므로, 툴바 [조회]와 F2는 화면을 다시 불러옵니다.
  useFKeys({ F2: reload });

  return (
    <>
      <TTitle
        code="R0100"
        num="1100"
        title="심사 대시보드 (심사역)"
        asOf={data?.asOf}
        right={
          <button
            type="button"
            className="tb"
            onClick={() => navigate('/bank/review/applications')}
          >
            전체 목록
          </button>
        }
      />

      {loading && !data ? (
        <TLoading />
      ) : error || !data ? (
        <TError error={error ?? new Error('데이터가 없습니다.')} onRetry={reload} />
      ) : (
        <>
          <TSection title="업무 현황" right="(단위: 건 · 억원)" />
          <TKV
            rows={[
              [
                {
                  label: '가입 승인 대기',
                  value: `${data.counts.signupPending}건`,
                  right: true,
                  strong: true,
                },
                {
                  label: '심사 대기',
                  value: `${data.counts.reviewPending}건`,
                  right: true,
                  strong: true,
                  tone: 'warn',
                },
                {
                  label: '승인 대기 대출',
                  value: `${data.counts.loanPending}건`,
                  right: true,
                  strong: true,
                },
                {
                  label: '경보 기업 (관심 이상)',
                  value: `${data.counts.alertCompanies}곳`,
                  right: true,
                  strong: true,
                  tone: 'bad',
                },
              ],
              [
                {
                  label: '보증 공급 총액',
                  value: eok(data.product.guaranteeTotal),
                  right: true,
                  strong: true,
                },
                {
                  label: '승인 한도 합계',
                  value: `${eok(data.product.approvedLimitSum)} (${share(data.product.approvedLimitSum, data.product.guaranteeTotal)})`,
                  right: true,
                  strong: true,
                },
                {
                  label: '신보 심사 중',
                  value: `${data.koditPending}건`,
                  right: true,
                  strong: true,
                },
                { label: '오늘 처리', value: `${data.todayDone}건`, right: true, strong: true },
              ],
            ]}
          />

          <TSection
            title="심사 대기 목록"
            right={`전체 ${data.counts.reviewPending}건 중 최근 ${list.length}건 · 행을 두 번 누르면 상세`}
          />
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
              {list.length === 0 && (
                <tr className="tt-empty">
                  <td colSpan={7}>조건에 맞는 신청이 없습니다.</td>
                </tr>
              )}
              {list.map((a, i) => (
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

          <TSection
            title="경보 기업 (심사 참고)"
            right={`전체 ${data.counts.alertCompanies}곳 중 점수 높은 ${alerts.length}곳 · 여신 담당 경보와 연동 · 자동으로 한도를 줄이지 않음`}
          />
          <table className="tt-table">
            <thead>
              <tr>
                <th>기업</th>
                <th>단계</th>
                <th>점수</th>
                <th>신호</th>
                <th>최근 조치</th>
                <th>진행 중 신청</th>
              </tr>
            </thead>
            <tbody>
              {alerts.length === 0 && (
                <tr className="tt-empty">
                  <td colSpan={6}>경보 기업이 없습니다.</td>
                </tr>
              )}
              {alerts.map((a) => (
                <tr key={a.id}>
                  <td>
                    <b>{a.companyName}</b>
                  </td>
                  <td className="c">
                    <TTag tone={a.stage === '관심' ? 'warn' : 'bad'}>{a.stage}</TTag>
                  </td>
                  <td className="r">{a.score}점</td>
                  <td>{a.signals.map((s) => `${s.label} +${s.points}`).join(' · ')}</td>
                  <td>{a.lastAction ?? '—'}</td>
                  <td className="c">{a.applicationId ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="tt-halves">
            <div>
              <TSection title="상품 한도 현황" right="(단위: 억원)" />
              <table className="tt-table">
                <thead>
                  <tr>
                    <th>구분</th>
                    <th>금액</th>
                    <th>비율</th>
                  </tr>
                </thead>
                <tbody>
                  {(
                    [
                      ['보증 공급 총액', data.product.guaranteeTotal],
                      ['승인된 업체별 한도 합계', data.product.approvedLimitSum],
                      ['대출 잔액 합계', data.product.loanBalanceSum],
                      [
                        '잔여 보증 여력',
                        data.product.guaranteeTotal - data.product.approvedLimitSum,
                      ],
                    ] as const
                  ).map(([k, v]) => (
                    <tr key={k}>
                      <td>{k}</td>
                      <td className="r">{eok(v)}</td>
                      <td className="r">{share(v, data.product.guaranteeTotal)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="tt-note">※ 누계 기준이라 기업이 상환해도 소진율은 내려가지 않습니다.</p>
            </div>
            <div>
              <TSection title="최근 처리 내역" right="이 담당자" />
              <table className="tt-table">
                <thead>
                  <tr>
                    <th>일시</th>
                    <th>구분</th>
                    <th>내용</th>
                  </tr>
                </thead>
                <tbody>
                  {data.recentLogs.map((l) => (
                    <tr key={l.id}>
                      <td className="c">{l.at.slice(5)}</td>
                      <td className="c">{l.kind}</td>
                      <td>
                        {l.target} · {l.content}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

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
                  downloadCsv('심사대기목록.csv', [
                    ['신청번호', '신청기업', '신청일', '현재 등급', '상태'],
                    ...list.map((a) => [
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
