import { useState } from 'react';
import { getAlerts } from '../../api/corp';
import type { AlertStage } from '../../api/types';
import { Icon } from '../../components/Icon';
import { Card, ErrorBox, Loading, Note, Pill } from '../../components/ui';
import { PageHead } from '../../layouts/CorpLayout';
import type { PillTone } from '../../lib/format';
import { useAsync } from '../../lib/useAsync';

const STAGES: [AlertStage, string, string][] = [
  ['안정', '경보 없음 · 40점 미만', 'ok'],
  ['주의', '40점 이상', 'watch'],
  ['위험', '70점 이상 · 부도·회생 즉시', 'alert'],
];
const TONE: Record<AlertStage, PillTone> = { 안정: 'ok', 주의: 'warn', 위험: 'bad' };

export type AlertsView = 'current' | 'resolved';

const VIEW_HEAD: Record<AlertsView, { title: string; sub: string }> = {
  current: {
    title: '현재 경보',
    sub: '직접 거래하는 상대에게 생긴 경보만 보입니다. 그 너머의 기업, 등급, 대출 금액은 보이지 않습니다.',
  },
  resolved: {
    title: '해제된 경보',
    sub: '직접 거래하는 상대의 경보 가운데 최근에 안정으로 돌아온 것을 보여 줍니다.',
  },
};

/** 거래처 경보: 상단 메뉴의 하위 메뉴마다 한 화면 (현재 경보 · 해제된 경보). 두 화면 모두 위에 단계 기준을 둡니다. */
export function AlertsPage({ view }: { view: AlertsView }) {
  const { data, error, loading, reload } = useAsync(getAlerts, []);
  // 현재 경보 · 해제된 경보 화면마다 검색어를 따로 둡니다.
  const [queries, setQueries] = useState<Record<AlertsView, string>>({
    current: '',
    resolved: '',
  });
  const query = queries[view];
  const setQuery = (v: string) => setQueries((s) => ({ ...s, [view]: v }));

  // 거래처 이름이나 근거로 찾습니다. 띄어쓰기와 대소문자는 무시합니다.
  const q = query.trim().replace(/\s/g, '').toLowerCase();
  const hit = (a: { companyName: string; reasons: string[] }) =>
    !q || [a.companyName, ...a.reasons].some((t) => t.replace(/\s/g, '').toLowerCase().includes(q));
  const current = data?.current.filter(hit) ?? [];
  const resolved = data?.resolved.filter(hit) ?? [];

  const search = (
    <label className="search-input" style={{ marginBottom: 12 }}>
      <Icon name="search" size={18} />
      <span className="sr-only">경보 검색</span>
      <input
        className="input"
        placeholder="거래처 이름이나 근거로 검색"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
    </label>
  );

  return (
    <>
      <PageHead title={VIEW_HEAD[view].title} sub={VIEW_HEAD[view].sub} />
      <div className="grid-3">
        {STAGES.map(([s, d, k]) => (
          <div key={s} className={`stage stage--${k}`}>
            <b>{s}</b>
            <span className="small muted">{d}</span>
          </div>
        ))}
      </div>

      {loading ? (
        <Loading />
      ) : error || !data ? (
        <ErrorBox error={error ?? new Error('데이터가 없습니다.')} onRetry={reload} />
      ) : (
        <>
          {view === 'current' && (
            <Card
              title="현재 경보"
              right={<Pill tone={data.current.length ? 'bad' : 'ok'}>{data.current.length}곳</Pill>}
            >
              {data.current.length > 0 && search}
              {data.current.length === 0 ? (
                <p className="empty">직접 거래처에 생긴 경보가 없습니다.</p>
              ) : current.length === 0 ? (
                <p className="empty">검색어와 맞는 경보가 없습니다.</p>
              ) : (
                <ul className="list">
                  {current.map((a) => (
                    <li key={a.companyName} className="list__item">
                      <div className="list__main">
                        <div className="list__title">
                          {a.companyName} <Pill tone={TONE[a.stage]}>{a.stage}</Pill>
                        </div>
                        <p style={{ margin: '6px 0 2px', fontSize: 14 }}>
                          근거: {a.reasons.join(' · ')}
                        </p>
                        <div className="list__sub">나에게 미치는 영향: {a.impact}</div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )}
          {view === 'resolved' && (
            <Card title="해제된 경보" right={<Pill tone="ok">{data.resolved.length}곳</Pill>}>
              {data.resolved.length > 0 && search}
              {data.resolved.length === 0 ? (
                <p className="empty">최근에 해제된 경보가 없습니다.</p>
              ) : resolved.length === 0 ? (
                <p className="empty">검색어와 맞는 경보가 없습니다.</p>
              ) : (
                <ul className="list">
                  {resolved.map((a) => (
                    <li key={a.companyName} className="list__item">
                      <div className="list__main">
                        <div className="list__title">{a.companyName}</div>
                        <div className="list__sub">
                          {a.resolvedAt} 해제 · {a.reasons.join(' · ')}
                        </div>
                      </div>
                      <Pill tone="ok">{a.stage === '안정' ? '해제' : `${a.stage} → 안정`}</Pill>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )}
        </>
      )}
      <Note>
        경보는 거래를 막지 않습니다. 진행 중인 발주의 납기와 대금 일정을 미리 점검해 주세요.
      </Note>
    </>
  );
}
