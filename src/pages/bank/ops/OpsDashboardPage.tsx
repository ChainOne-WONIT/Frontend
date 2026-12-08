import { useState } from 'react';
import { useNavigate } from 'react-router';
import { getOpsDashboard } from '../../../api/ops';
import type { SignupApplication } from '../../../api/types';
import {
  TError,
  TFKeys,
  TKV,
  TLoading,
  TSection,
  TTag,
  TTitle,
} from '../../../components/terminal';
import { useAsync } from '../../../lib/useAsync';
import { SignupReasonWindow } from './OpsReason';
import { share } from '../../../lib/format';

const eok = (n: number) => (n / 1e8).toFixed(1);
/** 대시보드에 보여 줄 가입 승인 대기·최근 처리 기록 수 (전체는 가입 승인·처리 기록 화면에서) */
const DASHBOARD_TOP = 5;

/** [O0100] 운영 대시보드 (단말형) */
export function OpsDashboardPage() {
  const navigate = useNavigate();
  const { data, error, loading, reload } = useAsync(getOpsDashboard, [], { refreshOnChange: true });
  const [selected, setSelected] = useState<string | null>(null);
  const [target, setTarget] = useState<SignupApplication | null>(null);
  // 가입 승인 대기는 최근 신청 순, 처리 기록은 최근 순으로 위에서 5개씩만 보여 줍니다.
  const signups = [...(data?.pendingSignups ?? [])]
    .sort((a, b) => b.appliedAt.localeCompare(a.appliedAt))
    .slice(0, DASHBOARD_TOP);
  const logs = [...(data?.recentLogs ?? [])]
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, DASHBOARD_TOP);
  const sel = signups.find((s) => s.id === selected) ?? signups[0];

  return (
    <>
      <TTitle
        code="O0100"
        num="1100"
        title="운영 대시보드 (운영역)"
        asOf={data?.asOf}
        right={
          <button type="button" className="tb" onClick={() => navigate('/bank/ops/logs')}>
            처리 기록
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
                  tone: 'warn',
                },
                {
                  label: '심사 대기',
                  value: `${data.counts.reviewPending}건`,
                  right: true,
                  strong: true,
                },
                {
                  label: '승인 대기 대출',
                  value: `${data.counts.loanPending}건`,
                  right: true,
                  strong: true,
                },
                {
                  label: '경보 기업 (주의 이상)',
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
                  label: '대출 잔액 합계',
                  value: eok(data.product.loanBalanceSum),
                  right: true,
                  strong: true,
                },
                {
                  label: '잔여 보증 여력',
                  value: eok(data.product.guaranteeTotal - data.product.approvedLimitSum),
                  right: true,
                  strong: true,
                },
              ],
            ]}
          />

          <TSection
            title="가입 승인 대기"
            right={`전체 ${data.counts.signupPending}건 중 최근 ${signups.length}건 · 행을 두 번 누르면 상세(조회 사유 입력)`}
          />
          <table className="tt-table">
            <thead>
              <tr>
                <th>순번</th>
                <th>신청번호</th>
                <th>기업명</th>
                <th>업종</th>
                <th>신청일</th>
                <th>선택 동의</th>
                <th>상태</th>
                <th>처리</th>
              </tr>
            </thead>
            <tbody>
              {signups.length === 0 && (
                <tr className="tt-empty">
                  <td colSpan={8}>승인을 기다리는 가입 신청이 없습니다.</td>
                </tr>
              )}
              {signups.map((s, i) => (
                <tr
                  key={s.id}
                  className={`is-link${sel?.id === s.id ? ' is-hl' : ''}`}
                  onClick={() => setSelected(s.id)}
                  onDoubleClick={() => setTarget(s)}
                >
                  <td className="c">{i + 1}</td>
                  <td className="c">{s.id}</td>
                  <td>
                    <b>{s.companyName}</b>
                  </td>
                  <td>{s.industry}</td>
                  <td className="c">{s.appliedAt}</td>
                  <td>
                    금융{' '}
                    <TTag tone={s.consents.financialInfo ? 'ok' : 'gray'}>
                      {s.consents.financialInfo ? '동의' : '미동의'}
                    </TTag>{' '}
                    신용{' '}
                    <TTag tone={s.consents.creditInfo ? 'ok' : 'gray'}>
                      {s.consents.creditInfo ? '동의' : '미동의'}
                    </TTag>
                  </td>
                  <td className="c">
                    <TTag tone="warn">승인 대기</TTag>
                  </td>
                  <td className="act">
                    <button type="button" className="tb tb--sm" onClick={() => setTarget(s)}>
                      상세
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <TSection
            title="최근 처리 기록"
            right={`모든 역할 · 최근 ${logs.length}건 (전체는 [처리 기록])`}
          />
          <table className="tt-table">
            <thead>
              <tr>
                <th>일시</th>
                <th>처리자</th>
                <th>구분</th>
                <th>내용</th>
                <th>대상</th>
              </tr>
            </thead>
            <tbody>
              {logs.length === 0 && (
                <tr className="tt-empty">
                  <td colSpan={5}>오늘 처리 기록이 없습니다.</td>
                </tr>
              )}
              {logs.map((l) => (
                <tr key={l.id}>
                  <td className="c">{l.at.slice(5)}</td>
                  <td>{l.actor}</td>
                  <td className="c">
                    <TTag tone={l.kind === '조회' ? 'blue' : 'ok'}>{l.kind}</TTag>
                  </td>
                  <td>{l.content}</td>
                  <td>{l.target}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <TFKeys
            keys={[
              { label: '처리·조회 기록', fkey: 'F6', onClick: () => navigate('/bank/ops/logs') },
              {
                label: '가입 승인',
                fkey: 'F4',
                kind: 'primary',
                onClick: () => navigate('/bank/ops/signups'),
              },
            ]}
          />
        </>
      )}

      {target && <SignupReasonWindow app={target} onClose={() => setTarget(null)} />}
    </>
  );
}
