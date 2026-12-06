import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { USE_MOCK } from '../../api/client';
import {
  applyCorpLimit,
  completeCorpLimitReviewDemo,
  getFund,
  reapplyCorpLimit,
  increaseLoan,
  requestLoan,
} from '../../api/corp';
import type { CorpLimitApplication, GradeStatus, FundOverview } from '../../api/types';
import { Icon } from '../../components/Icon';
import { RiskGauge } from '../../components/RiskGauge';
import { Card, ErrorBox, Loading, Note, Pill } from '../../components/ui';
import { PageHead } from '../../layouts/CorpLayout';
import { won, type PillTone } from '../../lib/format';
import { CORP_GRADE_LABEL } from '../../lib/status';
import { useAsync } from '../../lib/useAsync';
import { LoanApplyModal } from './LoanApplyModal';

const GRADE_TONE: Record<GradeStatus, PillTone> = {
  STABLE: 'ok',
  WATCH: 'warn',
  EXCLUDED: 'bad',
};

/** 신용위험 평가 카드: 게이지, 등급, 추정 부실확률, 판정 근거 */
function RiskCard({ grade }: { grade: NonNullable<FundOverview['grade']> }) {
  return (
    <Card title="신용위험 평가" className="risk-card">
      <RiskGauge score={grade.score} />
      <div className="risk__summary">
        <Pill tone={GRADE_TONE[grade.label]}>{CORP_GRADE_LABEL[grade.label]}</Pill>
        <span>
          추정 부실확률 <b>{grade.pd}%</b>
        </span>
      </div>
      <ul className="risk__reasons">
        {grade.reasons.map((r) => (
          <li key={r.text} className={`risk__reason risk__reason--${r.kind}`}>
            <Icon name={r.kind === 'warn' ? 'alert' : 'check'} size={17} />
            {r.text}
          </li>
        ))}
      </ul>
      <div style={{ marginTop: 14 }}>
        <Note>등급은 본인과 은행만 봅니다. 거래처에는 보이지 않습니다.</Note>
      </div>
    </Card>
  );
}

/** 심사 완료 뒤 기업 한도: 신용위험 점수가 낮을수록 지원 가능 한도가 많아집니다. 옆에 한도 재신청 버튼 */
function ApprovedLimitCard({
  application,
  onChanged,
}: {
  application: CorpLimitApplication;
  onChanged: () => void;
}) {
  const [sending, setSending] = useState(false);
  const [err, setErr] = useState('');
  const approved = application.approvedAmount ?? 0;
  const score = application.approvedScore ?? 0;
  const pct = Math.round((approved / (application.maxAmount || 1)) * 100);
  const reapplying = application.status === 'REAPPLYING';
  // 사용 중인 한도와 남은 한도 (재신청으로 한도가 줄어 사용액이 넘치면 남은 한도는 0)
  const used = application.usedAmount ?? 0;
  const left = Math.max(0, approved - used);
  const usedPct = approved ? Math.min(100, Math.round((used / approved) * 100)) : 0;
  // 막대 바탕은 최대 한도. 사용 중 막대는 받은 한도 막대를 넘지 않게 그 위에 겹칩니다.
  const usedOfMaxPct = Math.min(pct, (used / (application.maxAmount || 1)) * 100);

  const reapply = async () => {
    setSending(true);
    setErr('');
    try {
      await reapplyCorpLimit();
      onChanged();
    } catch (e) {
      setErr(e instanceof Error ? e.message : '재신청하지 못했습니다.');
    } finally {
      setSending(false);
    }
  };

  return (
    <Card
      title="기업 한도"
      right={
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Pill tone="ok">심사 완료</Pill>
          <button
            type="button"
            className="btn btn--primary btn--sm"
            disabled={reapplying || sending}
            onClick={reapply}
          >
            {reapplying ? '재신청 중' : sending ? '재신청하는 중…' : '한도 재신청'}
          </button>
        </div>
      }
    >
      <div className="small muted">지원 가능 한도 · 최대 한도의 {pct}%</div>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, margin: '4px 0 16px' }}>
        <b className="num" style={{ fontSize: 40, color: 'var(--blue)' }}>
          {won(approved)}
        </b>
        <span className="muted" style={{ fontSize: 16 }}>
          / 최대 {won(application.maxAmount)}
        </span>
      </div>
      <div
        className="bar bar--stack"
        role="img"
        aria-label={`최대 ${won(application.maxAmount)} 중 지원 가능 한도 ${won(approved)}, 그중 사용 중 ${won(used)}`}
      >
        <i style={{ width: `${pct}%` }} />
        <i className="is-used" style={{ width: `${usedOfMaxPct}%` }} />
      </div>
      <div
        className="num"
        style={{ display: 'flex', justifyContent: 'space-between', marginTop: 8, fontSize: 15 }}
      >
        <span>
          <i className="bar-legend is-used" />
          <span className="muted">사용 중</span> <b>{won(used)}</b>{' '}
          <span className="small muted">({usedPct}%)</span>
        </span>
        <span>
          <i className="bar-legend" />
          <span className="muted">남은 한도</span>{' '}
          <b style={{ color: 'var(--blue)' }}>{won(left)}</b>
        </span>
      </div>

      <div
        style={{
          marginTop: 20,
          padding: '14px 16px',
          borderRadius: 12,
          background: '#f4f7fb',
          lineHeight: 1.7,
        }}
      >
        <div style={{ fontWeight: 700 }}>지원 가능 한도 산정</div>
        <div className="num">
          최대 {won(application.maxAmount)} × (100 − 신용위험 점수 <b>{score}</b>)% ={' '}
          <b style={{ color: 'var(--blue)' }}>{won(approved)}</b>
        </div>
        <div className="small muted">
          신용위험 점수가 낮을수록 지원 가능 한도가 많아집니다. (천만 원 단위 반올림)
        </div>
      </div>

      {application.basis && (
        <div className="small muted" style={{ marginTop: 12 }}>
          심사 근거 발주: 수주 {application.basis.orderCount}건 · 금액 합{' '}
          {won(application.basis.orderAmount)} ({application.basis.asOf} 기준)
        </div>
      )}

      {reapplying && (
        <div style={{ marginTop: 12 }}>
          <Note tone="warn">
            {application.reappliedAt}에 재신청했습니다. 현재 발주 데이터를 근거로 신용평가를 다시
            진행하고 있으며, 심사가 끝나면 한도가 새로 정해집니다. 그동안은 지금 한도가 그대로
            적용됩니다.
          </Note>
        </div>
      )}
      {err && (
        <div style={{ marginTop: 12 }}>
          <Note tone="bad">{err}</Note>
        </div>
      )}

      <div className="small muted" style={{ marginTop: 14 }}>
        신청 번호 {application.applicationId} · 신청일 {application.appliedAt} · 심사 완료일{' '}
        {application.approvedAt}
      </div>
    </Card>
  );
}

/** [시연용] 왼쪽 아래 고정 패널: 은행 심사가 이어지기 전까지 심사 완료를 대신 처리합니다. */
function DemoReviewPanel({ onDone }: { onDone: () => void }) {
  const [sending, setSending] = useState(false);
  const complete = async (label: GradeStatus) => {
    setSending(true);
    try {
      await completeCorpLimitReviewDemo(label);
      onDone();
    } finally {
      setSending(false);
    }
  };
  return (
    <div
      style={{
        position: 'fixed',
        left: 24,
        bottom: 24,
        zIndex: 50,
        background: '#fff',
        border: '1px dashed #9aa7b8',
        borderRadius: 12,
        boxShadow: '0 6px 20px rgba(0,0,0,.12)',
        padding: '12px 14px',
      }}
    >
      <div className="small muted" style={{ marginBottom: 8 }}>
        시연용 · 심사 완료 처리 (백엔드 연결 전까지, 등급마다 점수가 다름)
      </div>
      <div style={{ display: 'flex', gap: 6 }}>
        {(['STABLE', 'WATCH', 'EXCLUDED'] as const).map((label) => (
          <button
            key={label}
            type="button"
            className="btn btn--outline btn--sm"
            disabled={sending}
            onClick={() => complete(label)}
          >
            {CORP_GRADE_LABEL[label]}으로 완료
          </button>
        ))}
      </div>
    </div>
  );
}

/** 기업 한도: 신청 전에는 큰 신청 버튼, 신청 뒤에는 심사 중 안내, 심사 완료·재신청 중에는 한도와 신용위험 평가 */
function LimitApplyPanel({
  application,
  grade,
  onChanged,
}: {
  application: CorpLimitApplication;
  grade: FundOverview['grade'];
  onChanged: () => void;
}) {
  const [sending, setSending] = useState(false);
  const [err, setErr] = useState('');

  const apply = async () => {
    setSending(true);
    setErr('');
    try {
      await applyCorpLimit();
      onChanged();
    } catch (e) {
      setErr(e instanceof Error ? e.message : '신청하지 못했습니다.');
    } finally {
      setSending(false);
    }
  };

  const box = {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    minHeight: 360,
    textAlign: 'center',
  } as const;

  if (application.status === 'APPROVED' || application.status === 'REAPPLYING') {
    return (
      <>
        <div className="grid-side">
          <ApprovedLimitCard application={application} onChanged={onChanged} />
          {grade && <RiskCard grade={grade} />}
        </div>
        {USE_MOCK && application.status === 'REAPPLYING' && <DemoReviewPanel onDone={onChanged} />}
      </>
    );
  }

  if (application.status === 'REVIEWING') {
    return (
      <>
        <Card>
          <div style={box}>
            <span style={{ color: 'var(--amber)' }}>
              <Icon name="clock" size={56} />
            </span>
            <div style={{ fontSize: 28, fontWeight: 700 }}>기업 한도 심사 중</div>
            <Pill tone="warn">심사 중</Pill>
            <p className="muted" style={{ margin: 0, fontSize: 16, lineHeight: 1.6 }}>
              우리은행이 기업 한도 신청을 심사하고 있습니다.
              <br />
              심사가 끝나면 이 화면에서 결과를 확인할 수 있습니다.
            </p>
            <div className="small muted">
              신청 번호 {application.applicationId} · 신청일 {application.appliedAt}
            </div>
          </div>
        </Card>
        {USE_MOCK && <DemoReviewPanel onDone={onChanged} />}
      </>
    );
  }

  return (
    <Card>
      <div style={box}>
        <p className="muted" style={{ margin: 0, fontSize: 16, lineHeight: 1.6 }}>
          기업 한도를 받으면 수락한 발주를 근거로 생산자금을 빌릴 수 있습니다.
        </p>
        <button
          type="button"
          className="btn btn--primary"
          style={{ fontSize: 22, fontWeight: 700, padding: '22px 56px', borderRadius: 14 }}
          disabled={sending}
          onClick={apply}
        >
          {sending ? '신청하는 중…' : '기업 한도 신청하기'}
        </button>
        {err && <Note tone="bad">{err}</Note>}
      </div>
    </Card>
  );
}

export type FundView = 'apply' | 'loans' | 'limits';

const VIEW_HEAD: Record<FundView, { title: string; sub: string }> = {
  apply: {
    title: '생산자금 신청',
    sub: '수락된 발주를 근거로, 기업 한도 잔액 안에서 발주금액의 80%까지 빌릴 수 있습니다.',
  },
  loans: { title: '대출 현황', sub: '실행된 생산자금 대출과 만기·상환 상태를 확인합니다.' },
  limits: {
    title: '기업 한도 신청',
    sub: '기업 한도를 신청하면 우리은행 심사를 거쳐 한도가 정해집니다.',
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
    setMsg(
      o.loan?.status === 'REQUESTED'
        ? `${o.loan.id} 생산자금 ${won(o.loan.amount)}을 신청했습니다. 은행 승인 뒤 실행됩니다.`
        : `${o.loan?.id} 생산자금 ${won(o.loan?.amount)}이 실행되었습니다.`,
    );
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
        <LimitApplyPanel
          application={data.limitApplication}
          grade={data.grade}
          onChanged={reload}
        />
      )}

      {view === 'apply' && (
        <Card
          title="생산자금 신청"
          right={
            <span className="small muted">수락 및 납품 등록 단계에서 아직 신청하지 않은 수주</span>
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
                    ) : l.status === 'REQUESTED' ? (
                      <Pill tone="default">승인 대기</Pill>
                    ) : l.status === 'HOLD' ? (
                      <Pill tone="warn">보류</Pill>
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
