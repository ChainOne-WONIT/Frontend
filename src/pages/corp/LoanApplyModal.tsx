import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { won } from '../../lib/format';

/**
 * 생산자금 신청 창: 신청 가능 금액 안에서 빌릴 금액(만원 단위)을 입력받습니다.
 * [신청]을 누르면 onSubmit(금액, 원 단위)을 부르고, 성공하면 창을 닫습니다.
 * increase를 주면 이미 실행한 대출에 더 빌리는 "추가 실행" 창이 됩니다 (maxAmount = 남은 금액).
 */
export function LoanApplyModal({
  orderLabel,
  maxAmount,
  increase,
  onClose,
  onSubmit,
}: {
  orderLabel: string;
  /** 신청 가능 금액 (원). 추가 실행이면 대출 가능 금액에서 현재 대출 금액을 뺀 남은 금액 */
  maxAmount: number;
  /** 추가 실행일 때: 대출 가능 금액과 현재 대출 금액 (원) */
  increase?: { limit: number; current: number };
  onClose: () => void;
  onSubmit: (amount: number) => Promise<void>;
}) {
  const titleId = useId();
  const word = increase ? '추가 실행' : '신청';
  const capLabel = increase ? '추가 가능 금액' : '신청 가능 금액';
  const maxMan = Math.floor(maxAmount / 10_000);
  const [man, setMan] = useState(String(maxMan));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && closeRef.current();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const value = Number(man || 0);
  const invalid = !value
    ? `${word}할 금액을 입력해 주세요.`
    : value > maxMan
      ? `${capLabel}(${won(maxMan * 10_000)})을 넘을 수 없습니다.`
      : '';

  const submit = async () => {
    if (invalid) {
      setError(invalid);
      return;
    }
    setBusy(true);
    setError('');
    try {
      await onSubmit(value * 10_000);
      onClose();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  return createPortal(
    <div className="modal" onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <form
        className="modal__box"
        style={{ maxWidth: 440 }}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <h2 id={titleId} className="modal__title">
          생산자금 {word}
        </h2>
        <p className="modal__desc">
          {orderLabel}
          <br />
          {increase && (
            <>
              대출 가능 금액 {won(increase.limit)} 중 {won(increase.current)} 실행
              <br />
            </>
          )}
          {capLabel} <b style={{ color: 'var(--blue)' }}>{won(maxAmount)}</b> 안에서 빌릴 금액을
          입력해 주세요.
        </p>

        <label className="field modal__field">
          <span className="field__label">{word} 금액 (만원)</span>
          <input
            className="input num"
            inputMode="numeric"
            autoFocus
            value={man ? Number(man).toLocaleString() : ''}
            onChange={(e) => {
              setMan(e.target.value.replace(/\D/g, '').replace(/^0+/, ''));
              setError('');
            }}
          />
          <span className="field__help">
            {value ? `${won(value * 10_000)}` : ''}
            {value && value <= maxMan
              ? increase
                ? ` · 실행 후 대출 금액 ${won(increase.current + value * 10_000)}`
                : ` · 신청 가능 금액의 ${Math.round((value / maxMan) * 100)}%`
              : ''}
          </span>
        </label>
        <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
          {[50, 100].map((p) => (
            <button
              key={p}
              type="button"
              className="btn btn--outline btn--sm"
              onClick={() => {
                setMan(String(Math.floor((maxMan * p) / 100)));
                setError('');
              }}
            >
              {p === 100 ? '최대' : `${p}%`}
            </button>
          ))}
        </div>

        {error && (
          <p className="field__error" role="alert" style={{ marginTop: 10 }}>
            {error}
          </p>
        )}

        <div className="modal__actions">
          <button type="button" className="btn btn--outline" disabled={busy} onClick={onClose}>
            취소
          </button>
          <button type="submit" className="btn btn--primary" disabled={busy}>
            {busy ? `${word} 중…` : word}
          </button>
        </div>
      </form>
    </div>,
    document.body,
  );
}
