import { Fragment, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { getChains, getReviewDetail, sendToKodit } from '../../../api/bank';
import type {
  Chain,
  GradeStatus,
  ReviewDetail,
  ReviewStatus,
  ViewReason,
} from '../../../api/types';
import {
  TError,
  TFKeys,
  TKV,
  TLoading,
  TReasonGate,
  TSection,
  TTag,
  TTitle,
  TWindow,
  type TTone,
} from '../../../components/terminal';
import { flowLabel, VIEW_REASONS, won } from '../../../lib/format';
import { useAsync } from '../../../lib/useAsync';
import { NodeDetail } from './TerminalChainPage';
import {
  REVIEW_KIND_LABEL,
  REVIEW_KIND_TONE,
  REVIEW_STATUS_LABEL,
  STAGE_KEY,
} from './review-format';
import './terminal-chain.css';
import { CORP_GRADE_LABEL, isBankReview, UNRATED_LABEL } from '../../../lib/status';

const LIST = '/bank/review/applications';
const RS_TONE: Record<ReviewStatus, TTone> = {
  SUBMITTED: 'warn',
  REVIEWING: 'warn',
  PENDING_GUARANTEE: 'warn',
  APPROVED: 'ok',
  BANK_REJECTED: 'bad',
  GUARANTEE_REJECTED: 'bad',
};
const CHECK_SOURCE: Record<string, string> = {
  '현재 연체': '신용정보원',
  '세금 체납': '국세청',
  '휴·폐업': '국세청',
  '부도·회생 이력': '법원 공고',
  '수락된 발주': '발주 상태',
};
const RISK_TONE: Record<GradeStatus, TTone> = { STABLE: 'ok', WATCH: 'warn', EXCLUDED: 'bad' };
/** 신용위험 점수 구간: 0~39 안정(초록) · 40~69 주의(주황) · 70~100 위험(빨강) */
const SCORE_BANDS = [
  { from: 0, to: 40, color: '#5cb85c' },
  { from: 40, to: 70, color: '#e8a33d' },
  { from: 70, to: 100, color: '#d9534f' },
];
const DONE_STATUSES = ['COMPLETED', 'REJECTED', 'CANCELED'];

/** [R0220] 심사 상세 (단말형). 목록에서 확인 창을 거쳐 열립니다. */
export function ReviewDetailPage() {
  const { id = '' } = useParams();
  return (
    <TReasonGate reasons={VIEW_REASONS} back={LIST}>
      {(reason) => <DetailView id={id} reason={reason} />}
    </TReasonGate>
  );
}

/** 신용위험 점수 막대: 세 구간 색 위에 현재 점수 위치를 표시합니다. */
function ScoreBar({ score }: { score: number }) {
  return (
    <div style={{ margin: '8px 0 4px' }}>
      <div
        style={{
          position: 'relative',
          display: 'flex',
          height: 12,
          border: '1px solid #9aa7b8',
        }}
        role="img"
        aria-label={`신용위험 점수 ${score}점 (100점 만점)`}
      >
        {SCORE_BANDS.map((b) => (
          <span
            key={b.from}
            style={{ width: `${b.to - b.from}%`, background: b.color, opacity: 0.75 }}
          />
        ))}
        <span
          style={{
            position: 'absolute',
            left: `calc(${score}% - 2px)`,
            top: -4,
            bottom: -4,
            width: 4,
            background: '#1f2937',
          }}
        />
      </div>
      <div className="tt-muted" style={{ display: 'flex', justifyContent: 'space-between' }}>
        <span>0 안정</span>
        <span>40 주의</span>
        <span>70 위험</span>
        <span>100</span>
      </div>
    </div>
  );
}

/** 신청 기업이 들어 있는 진행 중 체인: 발주 체인 조회와 같은 그림, 상자를 누르면 앞뒤 발주 */
function CompanyChains({ company }: { company: string }) {
  const { data, error, loading, reload } = useAsync(
    () => getChains({ companies: [company] }),
    [company],
  );
  const [picked, setPicked] = useState<{ chainId: string; name: string } | null>(null);
  const pick = (chainId: string, name: string) =>
    setPicked((p) => (p?.chainId === chainId && p.name === name ? null : { chainId, name }));

  if (loading && !data) return <TLoading />;
  if (error || !data)
    return <TError error={error ?? new Error('데이터가 없습니다.')} onRetry={reload} />;

  // 신청 기업이 주고받은 발주 중 아직 끝나지 않은 것이 있는 체인만
  const live = (c: Chain) =>
    c.rows.some(
      (r) => (r.from === company || r.to === company) && !DONE_STATUSES.includes(r.status),
    );
  const chains = data.chains.filter(live);
  const mark = (n: string) =>
    n === company ? (
      <mark className="tc-hit" aria-label={`${n} (신청 기업)`}>
        {n}
      </mark>
    ) : (
      n
    );

  return (
    <>
      <TSection
        title={`진행 중인 체인 ${chains.length}개`}
        right="노란 칸 = 신청 기업 · 상자를 누르면 앞뒤 발주와 대출"
      />
      <div className="tc-grid">
        {chains.length === 0 ? (
          <p className="tt-state">신청 기업이 들어 있는 진행 중인 체인이 없습니다.</p>
        ) : (
          chains.map((c) => {
            const sel = picked?.chainId === c.id ? picked.name : null;
            const selNode = sel ? c.nodes.find((n) => n.name === sel) : undefined;
            return (
              <div key={c.id} className="tc-row">
                <div className="tc-label">
                  <b>{c.id}</b>
                  <span>{c.rootName} 시작</span>
                  <small>
                    발주 {(c.orderTotal / 1e8).toFixed(1)} · 대출 {(c.loanBalance / 1e8).toFixed(1)}
                  </small>
                </div>
                <div className="tc-flow">
                  {c.nodes.map((n, i) => {
                    const hit = n.name === company;
                    return (
                      <Fragment key={n.name}>
                        {i > 0 && (
                          <span className="tc-link">
                            <b>{c.links[i - 1]?.orderId}</b>
                            <span aria-hidden="true">────▶</span>
                          </span>
                        )}
                        <button
                          type="button"
                          className={`tc-node tc-node--${STAGE_KEY[n.stage]}${hit ? ' is-focus' : ''}${sel === n.name ? ' is-picked' : ''}`}
                          aria-current={hit || undefined}
                          aria-expanded={sel === n.name}
                          title="눌러서 앞뒤 발주와 대출 보기"
                          onClick={() => pick(c.id, n.name)}
                        >
                          <b>{n.name}</b>
                          <small>
                            {n.tier === '시작 기업' ? '시작' : n.tier} · {n.stage}
                            {hit && ' · 신청 기업'}
                          </small>
                        </button>
                      </Fragment>
                    );
                  })}
                </div>
                {selNode && (
                  <NodeDetail
                    chain={c}
                    node={selNode}
                    name={mark}
                    onClose={() => setPicked(null)}
                  />
                )}
              </div>
            );
          })
        )}
      </div>
    </>
  );
}

function DetailView({ id, reason }: { id: string; reason: ViewReason }) {
  const navigate = useNavigate();
  const { data, error, loading, reload, setData } = useAsync(
    () => getReviewDetail(id, reason),
    [id, reason],
  );
  const [confirming, setConfirming] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const d: ReviewDetail | undefined = data ?? undefined;
  const canSend = !!d && isBankReview(d.status);

  const send = async () => {
    if (!d) return;
    setBusy(true);
    setMsg(null);
    try {
      setData(await sendToKodit(d.id));
      setMsg({ ok: true, text: '신용보증기금에 기업 데이터를 보냈습니다. 상태: 신보 심사 중' });
      setConfirming(false);
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
      setConfirming(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <TTitle
        code="R0220"
        num="2200"
        title={d ? `심사 상세 · ${d.companyName}` : '심사 상세'}
        right={
          <>
            {d && <TTag tone={RS_TONE[d.status]}>{REVIEW_STATUS_LABEL[d.status]}</TTag>}
            <button type="button" className="tb" onClick={() => navigate(LIST)}>
              목록[F3]
            </button>
          </>
        }
      />
      {loading && !d ? (
        <TLoading />
      ) : error || !d ? (
        <TError error={error ?? new Error('데이터가 없습니다.')} onRetry={reload} />
      ) : (
        <>
          <TSection title="신청 정보" right="조회 기록 저장됨" />
          <TKV
            labelWidth={110}
            rows={[
              [
                { label: '신청번호', value: d.id, strong: true },
                { label: '신청기업', value: d.companyName, strong: true },
                {
                  label: '상태',
                  value: (
                    <>
                      {/* 심사 구분(신규 심사·재심사)은 은행 심사 중일 때만 붙입니다. */}
                      {isBankReview(d.status) && (
                        <>
                          <TTag tone={REVIEW_KIND_TONE[d.reviewKind]}>
                            {REVIEW_KIND_LABEL[d.reviewKind]}
                          </TTag>{' '}
                        </>
                      )}
                      <TTag tone={RS_TONE[d.status]}>{REVIEW_STATUS_LABEL[d.status]}</TTag>
                    </>
                  ),
                },
              ],
              [
                { label: '신청일', value: d.appliedAt },
                { label: '대금 수령 계좌', value: d.account },
                { label: '약정 동의', value: `${d.consentCount}개 항목 · ${d.consentAt}` },
              ],
            ]}
          />

          <div className="tt-halves">
            <div>
              <TSection title="① 자격 확인 (규칙)" right={`${d.checks.length}개 항목`} />
              <table className="tt-table">
                <thead>
                  <tr>
                    <th>항목</th>
                    <th>결과</th>
                    <th>근거</th>
                  </tr>
                </thead>
                <tbody>
                  {d.checks.map((c) => (
                    <tr key={c.label} className={c.ok ? undefined : 'is-hl'}>
                      <td>{c.label}</td>
                      <td className="c">
                        <TTag tone={c.ok ? 'ok' : 'bad'}>{c.ok ? '문제 없음' : '문제 있음'}</TTag>
                      </td>
                      <td>{CHECK_SOURCE[c.label] ?? '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div>
              <TSection
                title="② 신용위험 평가 (모델)"
                right="0~39 안정 · 40~69 주의 · 70~100 위험"
              />
              <TKV
                labelWidth={100}
                rows={[
                  [
                    {
                      label: '신용위험 점수',
                      value:
                        d.grade.score == null || !d.grade.riskLabel ? (
                          <TTag tone="gray">{UNRATED_LABEL}</TTag>
                        ) : (
                          <>
                            <b
                              className={`tt-c--${RISK_TONE[d.grade.riskLabel]}`}
                              style={{ fontSize: 16 }}
                            >
                              {d.grade.score}
                            </b>{' '}
                            / 100{' '}
                            <TTag tone={RISK_TONE[d.grade.riskLabel]}>
                              {CORP_GRADE_LABEL[d.grade.riskLabel]}
                            </TTag>
                          </>
                        ),
                    },
                    { label: '추정 부실확률', value: `${d.pd}%`, strong: true },
                  ],
                ]}
              />
              {d.grade.score != null && <ScoreBar score={d.grade.score} />}
              <table className="tt-table">
                <thead>
                  <tr>
                    <th>평가 근거</th>
                    <th>방향</th>
                    <th>기여</th>
                  </tr>
                </thead>
                <tbody>
                  {d.grade.factors.length === 0 && (
                    <tr className="tt-empty">
                      <td colSpan={3}>평가 근거가 없습니다.</td>
                    </tr>
                  )}
                  {d.grade.factors.map((f) => (
                    <tr key={f.text}>
                      <td>{f.text}</td>
                      <td className="c">
                        <TTag tone={f.delta > 0 ? 'bad' : 'ok'}>
                          {f.delta > 0 ? '위험 ↑' : '위험 ↓'}
                        </TTag>
                      </td>
                      <td className="r">{f.delta > 0 ? `+${f.delta}` : f.delta}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="tt-note">
                ※ 등급은 신청 기업과 은행만 봅니다. 거래처에는 보이지 않습니다.
              </p>
            </div>
          </div>

          <TSection title="근거 발주와 체인" />
          <CompanyChains company={d.companyName} />

          <TSection title="과거 발주 내역" right={`끝난 발주 ${d.pastOrders.length}건`} />
          <table className="tt-table">
            <thead>
              <tr>
                <th>발주</th>
                <th>구분</th>
                <th>거래 기업</th>
                <th>품목</th>
                <th>발주금액</th>
                <th>납기</th>
                <th>종료일</th>
                <th>납품 지연</th>
                <th>결과</th>
              </tr>
            </thead>
            <tbody>
              {d.pastOrders.length === 0 && (
                <tr className="tt-empty">
                  <td colSpan={9}>과거에 끝난 발주가 없습니다.</td>
                </tr>
              )}
              {d.pastOrders.map((o) => (
                <tr key={o.orderId}>
                  <td className="c">
                    <b>{o.orderId}</b>
                  </td>
                  <td className="c">
                    <TTag tone={o.direction === '수주' ? 'blue' : 'violet'}>{o.direction}</TTag>
                  </td>
                  <td>{o.counterparty}</td>
                  <td>{o.item}</td>
                  <td className="r">{won(o.amount)}</td>
                  <td className="c">{o.dueDate}</td>
                  <td className="c">{o.closedAt}</td>
                  <td className={`c${o.delayDays > 0 ? ' tt-c--bad' : ''}`}>
                    {o.status === 'COMPLETED'
                      ? o.delayDays > 0
                        ? `${o.delayDays}일`
                        : '없음'
                      : '—'}
                  </td>
                  <td className="c">
                    <TTag tone={o.status === 'COMPLETED' ? 'ok' : 'gray'}>
                      {flowLabel(o.status)}
                    </TTag>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {msg && (
            <p
              className={msg.ok ? 'tt-note tt-c--ok' : 'tt-warn'}
              role={msg.ok ? 'status' : 'alert'}
            >
              {msg.ok ? '● ' : '✕ '}
              {msg.text}
            </p>
          )}

          <TFKeys
            keys={[
              { label: '목록', fkey: 'F3', onClick: () => navigate(LIST) },
              {
                label: canSend ? '제출' : '제출 완료',
                fkey: 'F7',
                kind: 'primary',
                disabled: busy || !canSend,
                onClick: () => setConfirming(true),
              },
            ]}
          />

          {confirming && (
            <TWindow
              title="[R0221] 신용보증기금 제출 확인"
              onClose={() => setConfirming(false)}
              actions={
                <>
                  <button type="button" className="tb" onClick={() => setConfirming(false)}>
                    취소[Esc]
                  </button>
                  <button type="button" className="tb tb--primary" disabled={busy} onClick={send}>
                    보내기[Enter]
                  </button>
                </>
              }
            >
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  send();
                }}
              >
                <TSection title="제출 대상" />
                <TKV
                  labelWidth={100}
                  rows={[
                    [{ label: '신청번호', value: <b>{d.id}</b> }],
                    [{ label: '대상', value: d.companyName }],
                    [
                      {
                        label: '신용위험 평가',
                        value:
                          d.grade.score == null || !d.grade.riskLabel
                            ? `${UNRATED_LABEL} · 추정 부실확률 ${d.pd}%`
                            : `${d.grade.score}점 · ${CORP_GRADE_LABEL[d.grade.riskLabel]} · 추정 부실확률 ${d.pd}%`,
                      },
                    ],
                  ]}
                />
                <p style={{ margin: '14px 0 4px', fontWeight: 700 }}>
                  신청 기업의 데이터를 신용보증기금에 보내겠습니까?
                </p>
                <button type="submit" hidden />
              </form>
            </TWindow>
          )}
        </>
      )}
    </>
  );
}
