import { useState } from 'react';
import { USE_MOCK } from '../../../api/client';
import { cancelEvent, getRiskEvents, registerEvent, searchEventCompanies } from '../../../api/loan';
import type { EventCompany, RiskEvents, RiskEventType } from '../../../api/types';
import {
  TError,
  TFKeys,
  TKV,
  TLoading,
  TSection,
  TTitle,
  TWarn,
} from '../../../components/terminal';
import { useAsync } from '../../../lib/useAsync';
import './loan.css';

const TYPES: RiskEventType[] = ['체납', '신용등급 하락', '부도', '회생 신청', '휴·폐업'];
const todayStr = () => {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

/** [L0400] 이벤트 신호 등록 (단말형) */
export function EventsPage() {
  const { data, error, loading, reload, setData } = useAsync(getRiskEvents, []);
  return (
    <>
      <TTitle code="L0400" num="4100" title="이벤트 신호 등록" asOf={data?.asOf} />
      {loading && !data ? (
        <TLoading />
      ) : error || !data ? (
        <TError error={error ?? new Error('데이터가 없습니다.')} onRetry={reload} />
      ) : (
        <EventsBody data={data} onChange={setData} />
      )}
    </>
  );
}

function EventsBody({ data, onChange }: { data: RiskEvents; onChange: (d: RiskEvents) => void }) {
  const [keyword, setKeyword] = useState('');
  const [results, setResults] = useState<EventCompany[] | null>(null);
  const [company, setCompany] = useState<EventCompany | null>(null);
  const [type, setType] = useState<RiskEventType>('체납');
  const [occurredAt, setOccurredAt] = useState(todayStr);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const search = async () => {
    setBusy(true);
    setMsg(null);
    try {
      setResults(await searchEventCompanies(keyword));
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };
  const register = async () => {
    if (!company) {
      setMsg({ ok: false, text: '기업을 검색해서 골라 주세요.' });
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      onChange(await registerEvent({ company, type, occurredAt }));
      setMsg({
        ok: true,
        text: `${company.companyName} · ${type} 이벤트를 등록했습니다. 리스크 경보에 반영됩니다.`,
      });
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };
  const cancel = async (id: string) => {
    setBusy(true);
    setMsg(null);
    try {
      onChange(await cancelEvent(id));
      setMsg({ ok: true, text: '등록을 취소했습니다. 리스크 경보에서도 빠집니다.' });
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <TSection title="새 이벤트" right="노란 칸은 꼭 입력" />
      <TKV
        labelWidth={110}
        rows={[
          [
            {
              label: '기업 검색',
              req: true,
              value: (
                <form
                  className="ev-search"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void search();
                  }}
                >
                  <input
                    className="tf tf--req"
                    aria-label="기업 검색"
                    placeholder="기업명 또는 사업자번호"
                    value={keyword}
                    onChange={(e) => setKeyword(e.target.value)}
                  />
                  <button type="submit" className="tb tb--sm" disabled={busy}>
                    검색
                  </button>
                </form>
              ),
            },
            {
              label: '선택한 기업',
              value: company ? (
                <b>
                  {company.companyName}
                  {company.businessNo && ` (${company.businessNo})`}
                </b>
              ) : (
                <span className="tt-muted">검색 결과에서 골라 주세요</span>
              ),
            },
          ],
          [
            {
              label: '이벤트 종류',
              req: true,
              value: (
                <select
                  className="tf tf--req"
                  aria-label="이벤트 종류"
                  value={type}
                  onChange={(e) => setType(e.target.value as RiskEventType)}
                >
                  {TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              ),
            },
            {
              label: '발생일',
              req: true,
              value: (
                <input
                  className="tf tf--req"
                  type="date"
                  aria-label="발생일"
                  value={occurredAt}
                  onChange={(e) => setOccurredAt(e.target.value)}
                />
              ),
            },
          ],
        ]}
      />
      {results && (
        <table className="tt-table" aria-label="기업 검색 결과">
          <thead>
            <tr>
              <th>순번</th>
              <th>기업명</th>
              <th>사업자번호</th>
              <th>선택</th>
            </tr>
          </thead>
          <tbody>
            {results.length === 0 && (
              <tr className="tt-empty">
                <td colSpan={4}>검색어와 맞는 기업이 없습니다.</td>
              </tr>
            )}
            {results.map((c, i) => (
              <tr
                key={c.companyId}
                className={`is-link${company?.companyId === c.companyId ? ' is-hl' : ''}`}
                onClick={() => setCompany(c)}
              >
                <td className="c">{i + 1}</td>
                <td>
                  <b>{c.companyName}</b>
                </td>
                <td className="c">{c.businessNo || '—'}</td>
                <td className="act">
                  <button type="button" className="tb tb--sm" onClick={() => setCompany(c)}>
                    선택
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <TFKeys
        keys={[
          {
            label: '등록',
            fkey: 'F7',
            kind: 'primary',
            disabled: busy || !company,
            onClick: register,
          },
        ]}
      />
      <TWarn>
        부도, 회생 신청, 휴·폐업은 점수와 관계없이 바로 경보가 됩니다. 체납과 신용등급 하락은 이벤트
        점수가 더해집니다.
      </TWarn>
      {msg && (
        <p className={msg.ok ? 'tt-note tt-c--ok' : 'tt-warn'} role={msg.ok ? 'status' : 'alert'}>
          {msg.ok ? '● ' : '✕ '}
          {msg.text}
        </p>
      )}

      <TSection title="등록된 이벤트" right={`${data.events.length}건 · 취소된 이벤트는 흐리게`} />
      <table className="tt-table">
        <thead>
          <tr>
            <th>순번</th>
            <th>기업</th>
            <th>이벤트</th>
            <th>발생일</th>
            <th>등록자</th>
            <th>처리</th>
          </tr>
        </thead>
        <tbody>
          {data.events.length === 0 && (
            <tr className="tt-empty">
              <td colSpan={6}>등록된 이벤트가 없습니다.</td>
            </tr>
          )}
          {data.events.map((e, i) => (
            <tr key={e.id} className={e.cancelled ? 'tt-dim' : undefined}>
              <td className="c">{i + 1}</td>
              <td>
                <b>{e.companyName}</b>
              </td>
              <td>{e.type}</td>
              <td className="c">{e.occurredAt}</td>
              <td>{e.registeredBy}</td>
              <td className="act">
                {e.cancelled ? (
                  <span className="tt-muted">취소됨</span>
                ) : !USE_MOCK ? (
                  // 이벤트 테이블에 취소 칸이 없어 등록한 이벤트는 취소할 수 없습니다.
                  <span className="tt-muted">-</span>
                ) : (
                  <button
                    type="button"
                    className="tb tb--sm tb--danger"
                    disabled={busy}
                    onClick={() => cancel(e.id)}
                  >
                    등록 취소
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
