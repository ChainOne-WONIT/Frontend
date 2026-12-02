/**
 * 카카오(다음) 우편번호 서비스 연결.
 * 별도 키 없이 쓰는 공개 스크립트이며, 처음 쓸 때 한 번만 불러옵니다.
 * 안내: https://postcode.map.kakao.com/guide
 */
// 예전 주소 t1.daumcdn.net은 2026-12-20 이후 종료 예정이라 새 주소를 씁니다.
const SCRIPT_URL = 'https://t1.kakaocdn.net/mapjsapi/bundle/postcode/prod/postcode.v2.js';

/** 주소를 고르면 넘어오는 값 중 이 화면에서 쓰는 것 */
export interface PostcodeData {
  zonecode: string;
  address: string;
  addressType: 'R' | 'J';
  bname: string;
  buildingName: string;
  apartment: 'Y' | 'N';
}

interface PostcodeOptions {
  oncomplete: (data: PostcodeData) => void;
  width?: string | number;
  height?: string | number;
}

interface PostcodeInstance {
  embed: (el: HTMLElement, opts?: { autoClose?: boolean }) => void;
}

declare global {
  interface Window {
    daum?: { Postcode: new (opts: PostcodeOptions) => PostcodeInstance };
  }
}

let loading: Promise<NonNullable<Window['daum']>> | null = null;

export function loadPostcode() {
  if (window.daum?.Postcode) return Promise.resolve(window.daum);
  loading ??= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = SCRIPT_URL;
    s.async = true;
    s.onload = () =>
      window.daum?.Postcode
        ? resolve(window.daum)
        : reject(new Error('주소 검색을 불러오지 못했습니다.'));
    s.onerror = () => {
      loading = null;
      s.remove();
      reject(new Error('주소 검색을 불러오지 못했습니다. 인터넷 연결을 확인해 주세요.'));
    };
    document.head.appendChild(s);
  });
  return loading;
}

/** 도로명 주소면 법정동·건물명을 괄호로 덧붙입니다 (예: 테헤란로 300 (역삼동, ○○빌딩)). */
export function fullAddress(d: PostcodeData) {
  if (d.addressType !== 'R') return d.address;
  const extra = [
    /[동로가]$/.test(d.bname) ? d.bname : '',
    d.buildingName && d.apartment === 'Y' ? d.buildingName : '',
  ].filter(Boolean);
  return extra.length ? `${d.address} (${extra.join(', ')})` : d.address;
}
