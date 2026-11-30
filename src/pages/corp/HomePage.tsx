import { useState } from 'react';
import { useNavigate } from 'react-router';
import { getHome } from '../../api/corp';
import type { OrderSummary } from '../../api/types';
import { Icon } from '../../components/Icon';
import { ErrorBox, Loading, StatusPill } from '../../components/ui';
import { dot, won } from '../../lib/format';
import { useAsync } from '../../lib/useAsync';
import './home.css';

/** 납기까지 남은 날 (양수면 남음, 음수면 지남) */
function daysLeft(due: string): number {
  const today = new Date(new Date().toDateString()).getTime();
  return Math.round((new Date(due + 'T00:00:00').getTime() - today) / 86400000);
}
function dday(d: number): string {
  return d === 0 ? 'D-day' : d > 0 ? `D-${d}` : `D+${-d}`;
}

const RING_R = 54;
const RING_C = 2 * Math.PI * RING_R;
/** 이 날수 안에 납기가 오면 '납기 임박'으로 봅니다. */
const SOON = 30;

/** 기업 홈: 파란 히어로(한도) + 걸쳐 올라온 요약 카드 + 넓은 최근 발주 표 */
export function HomePage() {
  const navigate = useNavigate();
  const { data, error, loading, reload } = useAsync(getHome, []);
  const [tab, setTab] = useState<'received' | 'sent'>('received');

  if (loading) return <Loading />;
  if (error || !data)
    return <ErrorBox error={error ?? new Error('데이터가 없습니다.')} onRetry={reload} />;

  const { company, summary: s } = data;
  const left = s.limitApproved ? 1 - s.limitUsed / s.limitApproved : 0;
  const all = [...data.received, ...data.sent];
  const soon = all.filter((o) => {
    const d = daysLeft(o.dueDate);
    return d >= 0 && d <= SOON;
  }).length;
  const todo = s.receivedPending + s.sentTodo;
  const list: OrderSummary[] = tab === 'received' ? data.received : data.sent;
  const open = (id: string) => navigate(`/corp/orders/${id}`);

  return (
    <div className="home">
      <section className="hero">
        <div className="hero__inner">
          <div className="hero__left">
            <div className="hero__fund">
              <svg width="132" height="132" viewBox="0 0 132 132" aria-hidden="true">
                <circle cx="66" cy="66" r={RING_R} className="hero__ring-bg" />
                <circle
                  cx="66"
                  cy="66"
                  r={RING_R}
                  className="hero__ring"
                  strokeDasharray={`${RING_C * left} ${RING_C}`}
                  transform="rotate(-90 66 66)"
                />
                <text x="66" y="61" textAnchor="middle" className="hero__ring-label">
                  남은 한도
                </text>
                <text x="66" y="83" textAnchor="middle" className="hero__ring-value">
                  {Math.round(left * 100)}%
                </text>
              </svg>
              <div>
                <span className="hero__fund-label">
                  <b className="hero__company">{company.name}</b>
                  생산자금 한도 잔액
                </span>
                <b className="hero__fund-value">
                  {won(s.limitBalance).replace(/\s?원$/, '')}
                  <small>원</small>
                </b>
                <span className="hero__fund-meta">
                  승인 한도 {won(s.limitApproved)} · 사용 {won(s.limitUsed)}
                </span>
              </div>
            </div>
          </div>

          <div className="hero__side">
            <span className="hero__date">{dot(data.asOf)} 기준</span>
            <button
              type="button"
              className="hero__btn hero__btn--solid"
              onClick={() => navigate('/corp/fund')}
            >
              생산자금 신청
            </button>
            <button
              type="button"
              className="hero__btn"
              onClick={() => navigate('/corp/orders/new')}
            >
              <Icon name="plus" size={16} />
              발주 등록
            </button>
          </div>
        </div>
      </section>

      {/* 히어로 아래로 걸쳐 올라오는 요약 카드 */}
      <div className="home__cards">
        <button type="button" className="hcard" onClick={() => navigate('/corp/orders')}>
          <span className="hcard__head">
            <span className="hcard__icon">
              <Icon name="doc" size={16} />
            </span>
            진행 중 발주
          </span>
          <b>
            {all.length}
            <small>건</small>
          </b>
          <span className="hcard__sub">
            받은 발주 {data.received.length} · 낸 발주 {data.sent.length}
          </span>
        </button>
        <button type="button" className="hcard" onClick={() => navigate('/corp/orders')}>
          <span className="hcard__head">
            <span className="hcard__icon">
              <Icon name="clock" size={16} />
            </span>
            납기 임박
          </span>
          <b>
            {soon}
            <small>건</small>
          </b>
          <span className="hcard__sub">{SOON}일 안에 납기가 오는 발주</span>
        </button>
        {/* 발주 화면의 작업중 탭과 같은 기준: 받은 발주 수락 + 낸 발주 수령 확인·대금 지급 등록 */}
        <button
          type="button"
          className="hcard hcard--blue"
          onClick={() => navigate('/corp/orders?tab=working')}
        >
          <span className="hcard__head">
            <span className="hcard__icon">
              <Icon name="clipboardCheck" size={16} />
            </span>
            내가 할 일
          </span>
          <b>
            {todo}
            <small>건</small>
          </b>
          <span className="hcard__sub">
            수락 {s.receivedPending}건 · {s.sentTodoDetail} ›
          </span>
        </button>
        <button
          type="button"
          className="hcard hcard--alert"
          onClick={() => navigate('/corp/alerts')}
        >
          <span className="hcard__head">
            <span className="hcard__icon">
              <Icon name="alert" size={16} />
            </span>
            거래처 경보
          </span>
          <b>
            {s.alertCount}
            <small>곳</small>
          </b>
          <span className="hcard__sub">직접 거래하는 상대만 보입니다</span>
        </button>
      </div>

      <section className="home__orders">
        <div className="home__orders-head">
          <h2>최근 발주</h2>
          <div className="utabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'received'}
              className={tab === 'received' ? 'is-on' : ''}
              onClick={() => setTab('received')}
            >
              받은 발주 {data.received.length}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'sent'}
              className={tab === 'sent' ? 'is-on' : ''}
              onClick={() => setTab('sent')}
            >
              낸 발주 {data.sent.length}
            </button>
          </div>
          <span className="spacer" />
          <button
            type="button"
            className="link-more"
            onClick={() => navigate(`/corp/orders?tab=${tab}`)}
          >
            전체 보기 ›
          </button>
        </div>
        <table className="otable">
          <thead>
            <tr>
              <th>발주번호</th>
              <th>품목</th>
              <th>{tab === 'received' ? '보낸 기업' : '받는 기업'}</th>
              <th className="r">금액</th>
              <th className="c">납기</th>
              <th className="c">남은 날</th>
              <th className="c">상태</th>
            </tr>
          </thead>
          <tbody>
            {list.length === 0 && (
              <tr>
                <td colSpan={7} className="otable__empty">
                  진행 중인 {tab === 'received' ? '받은' : '낸'} 발주가 없어요.
                </td>
              </tr>
            )}
            {list.map((o) => {
              const d = daysLeft(o.dueDate);
              return (
                <tr key={o.id} onClick={() => open(o.id)}>
                  <td className="otable__id">{o.id}</td>
                  <td className="otable__item">{o.item}</td>
                  <td>{o.counterpartyName}</td>
                  <td className="r otable__amt">{o.amount.toLocaleString()}원</td>
                  <td className="c">{dot(o.dueDate)}</td>
                  <td className={`c otable__dday${d >= 0 && d <= 7 ? ' is-near' : ''}`}>
                    {dday(d)}
                  </td>
                  <td className="c">
                    <StatusPill status={o.status} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
    </div>
  );
}
