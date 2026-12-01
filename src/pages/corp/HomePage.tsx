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
/** 1_240_000_000 → '12.4' (억 단위, 소수 한 자리) */
function eok(n: number): string {
  return (Math.round(n / 1e7) / 10).toLocaleString();
}

/** 이 날수 안에 납기가 오면 '납기 임박'으로 봅니다. */
const SOON = 30;
/** 납기 임박 막대: 30일을 3일씩 10칸으로 나눕니다. */
const BUCKET = 3;
/** 이 날수 안이면 빨간색으로 표시합니다. */
const NEAR = 7;

/** 기업 홈: 인사 줄 + 크기가 다른 카드 묶음(한도·할 일·발주·납기·경보) + 최근 발주 목록 */
export function HomePage() {
  const navigate = useNavigate();
  const { data, error, loading, reload } = useAsync(getHome, []);
  const [tab, setTab] = useState<'received' | 'sent'>('received');

  if (loading) return <Loading />;
  if (error || !data)
    return <ErrorBox error={error ?? new Error('데이터가 없습니다.')} onRetry={reload} />;

  const { company, summary: s } = data;
  const usedPct = s.limitApproved ? Math.round((s.limitUsed / s.limitApproved) * 1000) / 10 : 0;
  const leftPct = Math.round((100 - usedPct) * 10) / 10;
  const all = [...data.received, ...data.sent];
  const total = all.reduce((sum, o) => sum + o.amount, 0);
  const soonDays = all.map((o) => daysLeft(o.dueDate)).filter((d) => d >= 0 && d <= SOON);
  const buckets = Array.from({ length: SOON / BUCKET }, (_, i) =>
    soonDays.filter((d) => Math.min(Math.floor(d / BUCKET), SOON / BUCKET - 1) === i),
  );
  const maxBucket = Math.max(1, ...buckets.map((b) => b.length));
  // 발주 화면의 작업중 탭과 같은 기준: 받은 발주 수락 + 낸 발주 수령 확인·대금 지급 등록
  const todos = [
    { label: '받은 발주 수락', count: s.receivedPending, tone: 'amber' },
    {
      label: '수령 확인',
      count: data.sent.filter((o) => o.todo === '수령 확인').length,
      tone: 'blue',
    },
    {
      label: '대금 지급 등록',
      count: data.sent.filter((o) => o.todo === '대금 지급').length,
      tone: 'green',
    },
  ];
  const todo = s.receivedPending + s.sentTodo;
  const list: OrderSummary[] = tab === 'received' ? data.received : data.sent;
  const shortName = company.name.replace(/\(주\)|주식회사/g, '').trim();

  return (
    <div className="home">
      <section className="bento">
        <article className="bcard fundcard">
          <div className="fundcard__top">
            <span className="fundcard__chip">{dot(data.asOf)} 기준</span>
            <span className="fundcard__tag">남은 한도 {Math.round(leftPct)}%</span>
          </div>
          <h1 className="fundcard__greet">
            안녕하세요, {shortName}님
            <br />
            {todo > 0 ? (
              <>
                오늘 처리할 일이 <em>{todo}건</em> 있어요
              </>
            ) : (
              '오늘은 처리할 일이 없어요'
            )}
          </h1>
          <div className="fundcard__label">생산자금 한도 잔액</div>
          <div className="fundcard__amount">
            <span className="fundcard__big">
              {eok(s.limitBalance)}
              <small>억원</small>
            </span>
            <span className="fundcard__won">{s.limitBalance.toLocaleString()}원</span>
          </div>
          <div className="fundcard__meter">
            <div className="fundcard__meter-top">
              <span>
                승인 한도 <b>{won(s.limitApproved)}</b>
              </span>
              <span>사용 {won(s.limitUsed)}</span>
            </div>
            <div className="fundcard__bar">
              <span className="is-used" style={{ flex: usedPct }} />
              <span className="is-left" style={{ flex: leftPct }} />
            </div>
            <div className="fundcard__legend">
              <span>
                <i className="is-used" />
                사용 중 {usedPct}%
              </span>
              <span>
                <i className="is-left" />
                사용 가능 {leftPct}%
              </span>
            </div>
          </div>
          <div className="fundcard__cta">
            <button
              type="button"
              className="hbtn hbtn--glass"
              onClick={() => navigate('/corp/orders/new')}
            >
              <Icon name="plus" size={16} />
              발주 등록
            </button>
            <button type="button" className="hbtn" onClick={() => navigate('/corp/fund')}>
              생산자금 신청 →
            </button>
          </div>
        </article>

        <button
          type="button"
          className="bcard bcard--todo"
          onClick={() => navigate('/corp/orders?tab=working')}
        >
          <span className="bcard__label">
            내가 할 일<span className="bcard__arrow">↗</span>
          </span>
          <span className="bcard__num">
            {todo}
            <small>건</small>
          </span>
          <span className="todo-list">
            {todos.map((t) => (
              <span key={t.label}>
                <i className={`dot dot--${t.tone}`} />
                {t.label}
                <b>{t.count}</b>
              </span>
            ))}
          </span>
        </button>

        <button
          type="button"
          className="bcard bcard--orders"
          onClick={() => navigate('/corp/orders')}
        >
          <span className="bcard__label">
            진행 중 발주<span className="bcard__arrow">↗</span>
          </span>
          <span className="bcard__num">
            {all.length}
            <small>건</small>
          </span>
          <span className="split">
            <i className="is-received" style={{ flex: data.received.length }} />
            <i className="is-sent" style={{ flex: data.sent.length }} />
          </span>
          <span className="split__legend">
            <span>
              <b>받은 발주</b> {data.received.length}
            </span>
            <span>
              <b>낸 발주</b> {data.sent.length}
            </span>
          </span>
          <span className="split__total">
            진행 금액 합계<b>{won(total)}</b>
          </span>
        </button>

        <button type="button" className="bcard bcard--due" onClick={() => navigate('/corp/orders')}>
          <span className="bcard__label">
            납기 임박 · {SOON}일<span className="bcard__arrow">↗</span>
          </span>
          <span className="bcard__num">
            {soonDays.length}
            <small>건</small>
          </span>
          <span className="duebars" aria-hidden="true">
            {buckets.map((b, i) => (
              <i
                key={i}
                className={b.length ? (i * BUCKET < NEAR ? 'is-hot' : 'is-warm') : ''}
                style={{ height: b.length ? `${30 + (b.length / maxBucket) * 70}%` : '14%' }}
              />
            ))}
          </span>
          <span className="duebars__legend">
            <span>오늘</span>
            <span>+{SOON / 2}일</span>
            <span>+{SOON}일</span>
          </span>
        </button>

        <button
          type="button"
          className={`bcard${s.alertCount ? ' bcard--alert' : ''}`}
          onClick={() => navigate('/corp/alerts')}
        >
          <span className="bcard__label">
            거래처 경보<span className="bcard__arrow">↗</span>
          </span>
          <span className="bcard__num">
            {s.alertCount}
            <small>곳</small>
          </span>
          <span className="alert-row">
            <i className={s.alertCount ? 'is-on' : ''} />
            {s.alertCount ? '살펴볼 거래처가 있어요' : '경보가 없어요'}
            <small>보기 ›</small>
          </span>
          <span className="bcard__foot">직접 거래하는 상대만 보여요</span>
        </button>
      </section>

      <section className="recent">
        <div className="recent__head">
          <h2>최근 발주</h2>
          <div className="seg" role="tablist">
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
            className="recent__more"
            onClick={() => navigate(`/corp/orders?tab=${tab}`)}
          >
            전체 보기 →
          </button>
        </div>
        {list.length === 0 && (
          <p className="recent__empty">
            진행 중인 {tab === 'received' ? '받은' : '낸'} 발주가 없어요.
          </p>
        )}
        <ul className="recent__list">
          {list.map((o, i) => {
            const d = daysLeft(o.dueDate);
            return (
              <li key={o.id}>
                <button type="button" onClick={() => navigate(`/corp/orders/${o.id}`)}>
                  <span className={`recent__ico tone-${i % 4}`}>{o.item.slice(0, 1)}</span>
                  <span className="recent__item">
                    <b>{o.item}</b>
                    <small>
                      {o.id} · {dot(o.dueDate)} 납기
                    </small>
                  </span>
                  <span className="recent__cp">{o.counterpartyName}</span>
                  <span className="recent__amt">{o.amount.toLocaleString()}원</span>
                  <span className={`recent__dd${d <= NEAR ? ' is-near' : ''}`}>{dday(d)}</span>
                  <span className="recent__status">
                    <StatusPill status={o.status} />
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
