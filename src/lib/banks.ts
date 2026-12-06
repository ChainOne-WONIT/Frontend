/** 대금 수령 계좌를 고를 때 쓰는 금융기관 (금융결제원 기관 코드) */
export const BANKS: { code: string; name: string }[] = [
  { code: '004', name: 'KB국민은행' },
  { code: '088', name: '신한은행' },
  { code: '020', name: '우리은행' },
  { code: '081', name: '하나은행' },
  { code: '011', name: 'NH농협은행' },
  { code: '003', name: 'IBK기업은행' },
  { code: '023', name: 'SC제일은행' },
  { code: '031', name: 'iM뱅크(대구)' },
  { code: '032', name: '부산은행' },
  { code: '039', name: '경남은행' },
  { code: '090', name: '카카오뱅크' },
  { code: '089', name: '케이뱅크' },
  { code: '092', name: '토스뱅크' },
];

/** '020' → '우리은행'. 모르는 코드는 코드 그대로 */
export function bankName(code: string | null | undefined): string {
  if (!code) return '';
  return BANKS.find((b) => b.code === code)?.name ?? code;
}

/** 계좌번호: 숫자와 '-'만, 숫자 10~14자리 */
export function isAccountNo(v: string): boolean {
  const digits = v.replace(/-/g, '');
  return /^[\d-]+$/.test(v) && /^\d{10,14}$/.test(digits) && v.length <= 20;
}
