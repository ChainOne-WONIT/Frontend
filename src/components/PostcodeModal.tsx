import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { fullAddress, loadPostcode } from '../lib/postcode';
import { Icon } from './Icon';
import './postcode-modal.css';

/** 우편번호 검색 창: 카카오 우편번호 서비스를 창 안에 띄우고, 고른 주소를 넘겨줍니다. */
export function PostcodeModal({
  onSelect,
  onClose,
}: {
  onSelect: (v: { postalCode: string; address: string }) => void;
  onClose: () => void;
}) {
  const titleId = useId();
  const areaRef = useRef<HTMLDivElement>(null);
  const [error, setError] = useState('');
  const cbRef = useRef({ onSelect, onClose });
  useEffect(() => {
    cbRef.current = { onSelect, onClose };
  }, [onSelect, onClose]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && cbRef.current.onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    let alive = true;
    loadPostcode()
      .then((daum) => {
        if (!alive || !areaRef.current) return;
        new daum.Postcode({
          width: '100%',
          height: '100%',
          oncomplete: (d) =>
            cbRef.current.onSelect({ postalCode: d.zonecode, address: fullAddress(d) }),
        }).embed(areaRef.current, { autoClose: false });
      })
      .catch((e: Error) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, []);

  return createPortal(
    <div className="modal" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal__box pc" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <div className="pc__head">
          <h2 id={titleId} className="modal__title">
            우편번호 검색
          </h2>
          <span className="spacer" />
          <button type="button" className="pc__close" aria-label="닫기" onClick={onClose}>
            <Icon name="close" size={18} />
          </button>
        </div>
        {error ? (
          <p className="pc__error" role="alert">
            {error}
          </p>
        ) : (
          <div ref={areaRef} className="pc__area" />
        )}
      </div>
    </div>,
    document.body,
  );
}
