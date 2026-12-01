import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { getFund, increaseLoan, requestLoan } from '../../api/corp';
import type { FundOverview, LimitStatus } from '../../api/types';
import { Icon } from '../../components/Icon';
import { RiskGauge } from '../../components/RiskGauge';
import { Card, ErrorBox, Loading, Note, Pill } from '../../components/ui';
import { PageHead } from '../../layouts/CorpLayout';
import { won, type PillTone } from '../../lib/format';
import { useAsync } from '../../lib/useAsync';
import { LoanApplyModal } from './LoanApplyModal';

const LIMIT_LABEL: Record<LimitStatus, [string, PillTone]> = {
  APPROVED: ['승인', 'ok'],
  KODIT_REVIEW: ['신보 심사 중', 'warn'],
  REVIEW: ['심사 중', 'warn'],
  EXCLUDED: ['제외', 'bad'],
  NONE: ['미신청', 'gray'],
};

const GRADE_TONE: Record<FundOverview['grade']['label'], PillTone> = {
  안정: 'ok',
  관찰: 'warn',
  제외: 'bad',
};

export type FundView = 'apply' | 'loans' | 'limits';

const VIEW_HEAD: Record<FundView, { title: string; sub: string }> = {
  apply: {
    title: '생산자금 신청',
    sub: '수락된 발주를 근거로, 거래 상대별 한도 안에서 발주금액의 80%까지 빌릴 수 있습니다.',
  },
  loans: { title: '대출 현황', sub: '실행된 생산자금 대출과 만기·상환 상태를 확인합니다.' },
  limits: {
    title: '거래 상대별 한도',
    sub: '발주처마다 신용보증기금 보증으로 정해진 한도와, 우리 회사의 신용위험 평가를 봅니다.',
  },
};

/** 생산자금: 상단 메뉴의 하위 메뉴마다 한 화면 (신청 · 대출 현황 · 한도와 신용위험 평가) */
export function FundPage({ view }: { view: FundView }) {
  const navigate = useNavigate();
  const { data, error, loading, reload } = useAsync(getFund, []);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const [query, setQuery] = useState('');
  const [increasing, setIncreasing] = useState('');

  // 신청·추가 실행 완료 알림은 3초 동안만 보여 주고 지웁니다.
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(''), 3000);
    return () => clearTimeout(t);
  }, [msg]);

  if (loading && !data) return <Loading />;
  if (error || !data)
    return <ErrorBox error={error ?? new Error('데이터가 없습니다.')} onRetry={reload} />;

  const applying = data.applicable.find((a) => a.orderId === busy);
  const increasingLoan = data.loans.find((l) => l.id === increasing);
  // 상환 완료를 뺀, 지금 진행 중인 대출 (합계는 현재 대출 금액 기준)
  const activeLoans = data.loans.filter((l) => l.status !== 'REPAID');
  const q = query.trim().replace(/\s/g, '').toLowerCase();
  const shown = q
    ? data.applicable.filter((a) => a.counterpartyName.replace(/\s/g, '').toLowerCase().includes(q))
    : data.applicable;

  const apply = async (orderId: string, amount: number) => {
    setMsg('');
    const o = await requestLoan(orderId, amount);
    setMsg(`${o.loan?.id} 생산자금 ${won(o.loan?.amount)}이 실행되었습니다.`);
    reload();
  };

  return (
    <>
      <PageHead title={VIEW_HEAD[view].title} sub={VIEW_HEAD[view].sub} />
      {/* 화면 위에 떠 있다가 사라지는 알림: 표 등 아래 내용의 자리를 밀어내지 않습니다. */}
      {msg && (
        <div className="corp-toast" role="status" key={msg}>
          <Note tone="ok">{msg}</Note>
        </div>
      )}

      {view === 'limits' && (
        <div className="grid-side">
          <Card title="거래 상대별 한도">
            <ul className="list">
              {data.limits.map((l) => {
                const [label, tone] = LIMIT_LABEL[l.status];
                return (
                  <li key={l.counterpartyId} className="list__item">
                    <div className="list__main">
                      <div className="list__title">
                        {l.counterpartyName} 거래용 한도{' '}
                        {l.status !== 'NONE' && <Pill tone={tone}>{label}</Pill>}
                      </div>
                      {l.status === 'APPROVED' ? (
                        <>
                          <div className="list__sub">
                            신보 승인 한도 <b>{won(l.amount)}</b>
                            {l.approvedRate != null && (
                              <>
                                {' '}
                                · 승인 비율 발주금액의{' '}
                                <b style={{ color: 'var(--blue)' }}>{l.approvedRate}%</b> (최대 80%)
                              </>
                            )}
                          </div>
                          <div className="list__sub">
                            사용 {won(l.used)} · 잔액 <b>{won((l.amount ?? 0) - (l.used ?? 0))}</b>{' '}
                            · 보증 만료 {l.expireAt}
                          </div>
                          <div className="bar" style={{ marginTop: 8 }}>
                            <i
                              style={{
                                width: `${Math.round(((l.used ?? 0) / (l.amount || 1)) * 100)}%`,
                              }}
                            />
                          </div>
                        </>
                      ) : l.status === 'NONE' ? (
                        <div className="list__sub">
                          수락된 발주가 있어 한도를 신청할 수 있습니다.
                        </div>
                      ) : (
                        <div className="list__sub">
                          신청일 {l.appliedAt} · 신용보증기금 보증 심사 중
                        </div>
                      )}
                    </div>
                    {l.status === 'NONE' && (
                      <button
                        type="button"
                        className="btn btn--primary btn--sm"
                        onClick={() => alert('한도 신청 화면은 백엔드 연결 후 이어서 만듭니다.')}
                      >
                        한도 신청
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          </Card>

          <Card title="신용위험 평가" className="risk-card">
            <RiskGauge score={data.grade.score} />
            <div className="risk__summary">
              <Pill tone={GRADE_TONE[data.grade.label]}>{data.grade.label}</Pill>
              <span>
                추정 부실확률 <b>{data.grade.pd}%</b>
              </span>
            </div>
            <ul className="risk__reasons">
              {data.grade.reasons.map((r) => (
                <li key={r.text} className={`risk__reason risk__reason--${r.kind}`}>
                  <Icon name={r.kind === 'warn' ? 'alert' : 'check'} size={17} />
                  {r.text}
                </li>
              ))}
            </ul>
            <div style={{ marginTop: 14 }}>
              <Note>
                등급은 본인과 은행만 봅니다. 거래처에는 보이지 않고, 대출 금액을 깎지 않습니다.
              </Note>
            </div>
          </Card>
        </div>
      )}

      {view === 'apply' && (
        <Card
          title="생산자금 신청"
          right={
            <span className="small muted">
              수락 및 납품 등록 단계에서 아직 신청하지 않은 받은 발주
            </span>
          }
        >
          <label className="search-input" style={{ marginBottom: 12 }}>
            <Icon name="search" size={18} />
            <span className="sr-only">보낸 기업 검색</span>
            <input
              className="input"
              placeholder="보낸 기업 이름으로 검색"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          {shown.length === 0 && (
            <p className="empty">
              {data.applicable.length === 0
                ? '지금 생산자금을 신청할 수 있는 발주가 없습니다.'
                : '검색어와 맞는 기업이 없습니다.'}
            </p>
          )}
          <ul className="list">
            {shown.map((a) => (
              <li key={a.orderId} className="list__item">
                <div className="list__main">
                  <div className="list__title">
                    {a.orderId} · {a.item} · {a.counterpartyName}
                  </div>
                  <div className="list__sub">발주금액 {won(a.amount)}</div>
                </div>
                {a.availableAmount ? (
                  <>
                    <span className="small muted">신청 가능 금액</span>
                    <b className="num" style={{ color: 'var(--blue)' }}>
                      {won(a.availableAmount)}
                    </b>
                    <button
                      type="button"
                      className="btn btn--primary btn--sm"
                      onClick={() => setBusy(a.orderId)}
                    >
                      신청
                    </button>
                  </>
                ) : (
                  <span className="small" style={{ color: 'var(--amber)', fontWeight: 500 }}>
                    {a.blockedReason}
                  </span>
                )}
                <button
                  type="button"
                  className="btn btn--outline btn--sm"
                  onClick={() => navigate(`/corp/orders/${a.orderId}`)}
                >
                  발주 보기
                </button>
              </li>
            ))}
          </ul>
          {applying?.availableAmount && (
            <LoanApplyModal
              orderLabel={`${applying.orderId} · ${applying.item} · ${applying.counterpartyName}`}
              maxAmount={applying.availableAmount}
              onClose={() => setBusy('')}
              onSubmit={(amount) => apply(applying.orderId, amount)}
            />
          )}
        </Card>
      )}

      {view === 'loans' && (
        <Card
          title="대출 현황"
          right={
            <span className="muted" style={{ fontSize: 15 }}>
              진행 중인 대출 {activeLoans.length}건 · 합계{' '}
              <b className="num" style={{ color: 'var(--blue)', fontSize: 22, marginLeft: 4 }}>
                {won(activeLoans.reduce((sum, l) => sum + l.amount, 0))}
              </b>
            </span>
          }
        >
          <table className="table">
            <thead>
              <tr>
                <th style={{ width: 100 }}>대출번호</th>
                <th>근거 발주</th>
                <th style={{ width: 140 }}>대출 가능 금액</th>
                <th style={{ width: 140 }}>현재 대출 금액</th>
                <th style={{ width: 120 }}>실행일</th>
                <th style={{ width: 120 }}>만기 · 상환</th>
                <th style={{ width: 110 }}>상태</th>
              </tr>
            </thead>
            <tbody>
              {data.loans.map((l) => (
                <tr
                  key={l.id}
                  className="is-link"
                  onClick={() => navigate(`/corp/orders/${l.orderId}`)}
                >
                  <td>
                    <b>{l.id}</b>
                  </td>
                  <td>{l.orderLabel}</td>
                  <td className="num">{won(l.maxAmount)}</td>
                  <td className="num">
                    <b>{won(l.amount)}</b>
                  </td>
                  <td className="num">{l.executedAt}</td>
                  <td className="num">{l.status === 'REPAID' ? l.repaidAt : l.dueDate}</td>
                  <td>
                    {l.status === 'REPAID' ? (
                      <Pill tone="ok">상환 완료</Pill>
                    ) : l.canIncrease ? (
                      <button
                        type="button"
                        className="btn btn--primary btn--sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          setIncreasing(l.id);
                        }}
                      >
                        추가 실행
                      </button>
                    ) : l.amount >= l.maxAmount ? (
                      <Pill tone="default">실행 완료</Pill>
                    ) : (
                      <Pill tone="default">실행</Pill>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {increasingLoan && (
            <LoanApplyModal
              orderLabel={`${increasingLoan.id} · ${increasingLoan.orderLabel}`}
              maxAmount={increasingLoan.maxAmount - increasingLoan.amount}
              increase={{ limit: increasingLoan.maxAmount, current: increasingLoan.amount }}
              onClose={() => setIncreasing('')}
              onSubmit={async (amount) => {
                setMsg('');
                const o = await increaseLoan(increasingLoan.id, amount);
                setMsg(
                  `${increasingLoan.id} 생산자금 ${won(amount)}이 추가 실행되었습니다. 현재 대출 금액 ${won(o.loan?.amount)}`,
                );
                reload();
              }}
            />
          )}
        </Card>
      )}
    </>
  );
}
