import { useNavigate } from 'react-router';
import type { ReviewApplication, ViewReason } from '../../../api/types';
import { TKV, TSection, TTag, TWindow } from '../../../components/terminal';
import { pendingLabel, pendingTone, REVIEW_STATUS_LABEL } from './review-format';
import { isBankReview, isOpenApplication } from '../../../lib/status';

/**
 * 한도 신청 상세를 열기 전 확인 창.
 * 조회 사유는 고르지 않고, 신청 상태에 맞는 사유로 조회 기록을 남깁니다.
 */
export function ReviewReasonWindow({
  app,
  onClose,
}: {
  app: ReviewApplication;
  onClose: () => void;
}) {
  const navigate = useNavigate();
  const reason: ViewReason =
    app.status === 'PENDING_GUARANTEE'
      ? '신보 승인 결과 입력'
      : isBankReview(app.status)
        ? '한도 심사'
        : '사후 점검';
  // 현재 상태: 심사 대기 건은 표와 같이 신규 심사·재심사, 심사가 끝난 건은 승인·제외
  const pending = isOpenApplication(app.status);
  const statusTag = pending ? (
    <TTag tone={pendingTone(app)}>{pendingLabel(app)}</TTag>
  ) : (
    <TTag tone={app.status === 'APPROVED' ? 'ok' : 'bad'}>{REVIEW_STATUS_LABEL[app.status]}</TTag>
  );
  const open = () => {
    // 탭은 화면을 살려 두므로, 창을 먼저 닫아야 목록으로 돌아왔을 때 창이 다시 뜨지 않습니다.
    onClose();
    navigate(`/bank/review/applications/${app.id}`, { state: { reason } });
  };
  return (
    <TWindow
      title="[R0220] 상세 조회 확인"
      onClose={onClose}
      actions={
        <>
          <button type="button" className="tb" onClick={onClose}>
            취소[Esc]
          </button>
          <button type="button" className="tb tb--primary" onClick={open}>
            확인[Enter]
          </button>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          open();
        }}
      >
        <TSection title="조회 대상" />
        <TKV
          labelWidth={100}
          rows={[
            [{ label: '신청번호', value: <b>{app.id}</b> }],
            [{ label: '대상', value: app.companyName }],
            [{ label: '현재 상태', value: statusTag }],
          ]}
        />
        <p style={{ margin: '14px 0 4px', fontWeight: 700 }}>심사를 진행하겠습니까?</p>
        {/* Enter로 확인되도록 숨은 제출 버튼 */}
        <button type="submit" hidden />
      </form>
    </TWindow>
  );
}
