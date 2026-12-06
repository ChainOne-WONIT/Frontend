/* 은행 역할들이 함께 쓰는 목업 상태: 설정값, 처리·조회 기록, 기업 가입 신청. 모두 가상 데이터입니다. */
import type { AuditLog, OpsSettings, SignupApplication, SignupExtra } from '../api/types';

const pad = (n: number) => String(n).padStart(2, '0');

/** 'YYYY-MM-DD HH:mm' (지금 시각) */
export function nowStamp() {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// ---------- 등급·한도·경보 기준 ----------
export const settings: OpsSettings = {
  grade: { stableBelow: 4, excludeFrom: 8, perOrderRatio: 80 },
  weights: { payDelay: 40, repayDelay: 20, orderDrop: 20, deliveryDelay: 10, event: 10 },
  stages: { watch: 40, caution: 50, alert: 60 },
};

// ---------- 처리·조회 기록 (고치거나 지울 수 없음) ----------
let seq = 100;
export const auditLogs: AuditLog[] = [];

export function addAudit(entry: Omit<AuditLog, 'id' | 'at'>) {
  auditLogs.unshift({ id: `AU-${++seq}`, at: nowStamp(), ...entry });
}

// ---------- 단말 알림메시지: 처리했거나 확인한 알림 ----------
/** '역할:알림 id' 모음. 여기 들어간 알림은 그 역할의 알림메시지에서 빠집니다. */
const handledMessages = new Set<string>();
export function markMessageHandled(role: string, messageId: string) {
  handledMessages.add(`${role}:${messageId}`);
}
export function isMessageHandled(role: string, messageId: string) {
  return handledMessages.has(`${role}:${messageId}`);
}

// ---------- 기업 가입 신청 ----------
export const signupApps: SignupApplication[] = [];

/** 가입 신청서의 나머지 내용 (주소·담당자·알림 설정) */
export const signupExtras: Record<string, SignupExtra> = {};

/** 기업 회원가입 신청이 들어오면 운영 담당의 승인 대기 목록에 올립니다. */
export function addSignupApplication(
  app: Omit<SignupApplication, 'id' | 'status' | 'appliedAt'>,
  detail: Omit<SignupExtra, 'appliedTime'>,
) {
  const id = `SU-${++seq}`;
  const now = nowStamp();
  signupApps.unshift({ id, status: 'PENDING', appliedAt: now.slice(0, 10), ...app });
  signupExtras[id] = { appliedTime: now, ...detail };
}
