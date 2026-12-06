import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { USE_MOCK } from '../../api/client';
import type { OrderDetail } from '../../api/types';

/**
 * 납품 등록 창. 백엔드는 나눠 납품을 받지 않아 남은 수량 전부를 한 번에 등록합니다.
 * (목업 모드에서만 수량을 나눠 입력할 수 있습니다.)
 * 등록하면 보낸 기업의 수령 확인 단계로 넘어갑니다.
 */
export function DeliverModal({
  o,
  onClose,
  onSubmit,
}: {
  o: OrderDetail;
  onClose: () => void;
  onSubmit: (quantity: number) => Promise<void>;
}) {
  const titleId = useId();
  const remaining = o.quantity - o.deliveredQuantity;
  const [qty, setQty] = useState(String(remaining));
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

  const value = Number(qty || 0);
  const n = (v: number) => `${v.toLocaleString()}${o.unit}`;
  const invalid = !value
    ? '납품한 수량을 입력해 주세요.'
    : value > remaining
      ? `남은 수량(${n(remaining)})을 넘을 수 없습니다.`
      : '';
  const after = remaining - value;

  const submit = async () => {
    if (invalid) {
      setError(invalid);
      return;
    }
    setBusy(true);
    setError('');
    try {
      await onSubmit(value);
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
          {o.deliveredQuantity ? '이어서 납품 등록' : '납품 등록'}
        </h2>
        <p className="modal__desc">
          {o.id} · {o.item}
          <br />
          발주 수량 {n(o.quantity)}
          {o.deliveredQuantity ? ` 중 ${n(o.deliveredQuantity)} 납품` : ''} · 남은 수량{' '}
          <b style={{ color: 'var(--blue)' }}>{n(remaining)}</b>
        </p>

        {!USE_MOCK ? (
          <p className="modal__desc">
            발주 수량 전부(<b>{n(remaining)}</b>)를 납품으로 등록합니다. 등록하면 보낸 기업이 수령을
            확인합니다.
          </p>
        ) : (
          <>
            <label className="field modal__field">
              <span className="field__label">이번 납품 수량 ({o.unit})</span>
              <input
                className="input num"
                inputMode="numeric"
                autoFocus
                value={qty ? Number(qty).toLocaleString() : ''}
                onChange={(e) => {
                  setQty(e.target.value.replace(/\D/g, '').replace(/^0+/, ''));
                  setError('');
                }}
              />
              <span className="field__help">
                {value && !invalid
                  ? after
                    ? `등록 후 남은 수량 ${n(after)} · 나머지는 이어서 등록합니다`
                    : '전량 납품 · 등록하면 보낸 기업이 수령을 확인합니다'
                  : ''}
              </span>
            </label>
            <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
              <button
                type="button"
                className="btn btn--outline btn--sm"
                onClick={() => {
                  setQty(String(remaining));
                  setError('');
                }}
              >
                남은 수량 전부
              </button>
            </div>
          </>
        )}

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
            {busy ? '등록 중…' : '납품 등록'}
          </button>
        </div>
      </form>
    </div>,
    document.body,
  );
}
