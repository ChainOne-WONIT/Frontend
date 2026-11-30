import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import logoMark from '../assets/logo-mark.svg';
import { CorpBell } from '../components/CorpBell';
import { Icon } from '../components/Icon';
import { useAuth } from '../lib/auth-context';
import './CorpLayout.css';

type MenuLink = { to: string; label: string; end?: boolean };
/** sub가 있으면 메뉴 바 아래 흰 줄에 하위 메뉴가 탭처럼 나옵니다. */
const MENU: (MenuLink & { sub?: MenuLink[] })[] = [
  { to: '/corp', label: '홈', end: true },
  {
    to: '/corp/orders',
    label: '발주',
    sub: [
      { to: '/corp/orders', label: '발주 현황', end: true },
      { to: '/corp/orders/new', label: '발주 등록' },
    ],
  },
  {
    to: '/corp/fund',
    label: '생산자금',
    sub: [
      { to: '/corp/fund', label: '생산자금 신청', end: true },
      { to: '/corp/fund/loans', label: '대출 현황' },
      { to: '/corp/fund/limits', label: '거래 상대별 한도' },
    ],
  },
  {
    to: '/corp/alerts',
    label: '경보',
    sub: [
      { to: '/corp/alerts', label: '현재 경보', end: true },
      { to: '/corp/alerts/resolved', label: '해제된 경보' },
    ],
  },
];

/** 기업 화면 틀: 위쪽 파란 메뉴 바 + 하늘색 바탕의 본문 */
export function CorpLayout() {
  const { user: authUser, signOut } = useAuth();
  const user = authUser?.type === 'corp' ? authUser : null;
  const navigate = useNavigate();
  const { pathname } = useLocation();
  // 홈은 메뉴 바 바로 아래에 같은 파란색 히어로가 이어집니다.
  const isHome = pathname === '/corp' || pathname === '/corp/';
  // 지금 보고 있는 화면이 속한 메뉴 (하위 메뉴 줄을 늘 보여 줌)
  const current = MENU.find((m) => m.sub && pathname.startsWith(m.to));
  // 마우스를 올리거나 키보드로 들어간 메뉴. 있으면 그 메뉴의 하위 메뉴를 대신 보여 줍니다.
  const [peek, setPeek] = useState<string | null>(null);
  const shown = MENU.find((m) => m.sub && m.to === peek) ?? current;
  // 하위 메뉴가 없는 화면(홈 등)에서는 하위 메뉴 줄을 본문 위에 겹쳐 띄워 화면이 밀리지 않게 합니다.
  // 이미 하위 메뉴 줄이 있는 화면에서는 그 줄 안에서 탭만 바뀝니다.
  const overlay = !!shown && !current;

  // 하위 메뉴 탭 묶음의 가운데를 그 메뉴(예: 발주)의 가운데에 맞춥니다. 메뉴 위치를 재서 맞춥니다.
  const headerRef = useRef<HTMLElement>(null);
  const linkRefs = useRef<Record<string, HTMLAnchorElement | null>>({});
  const [tabsLeft, setTabsLeft] = useState<number | null>(null);
  const shownTo = shown?.to;
  useLayoutEffect(() => {
    const place = () => {
      const link = shownTo ? linkRefs.current[shownTo] : null;
      const head = headerRef.current;
      if (!link || !head) return setTabsLeft(null);
      const r = link.getBoundingClientRect();
      setTabsLeft(r.left + r.width / 2 - head.getBoundingClientRect().left);
    };
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [shownTo]);

  const logout = async () => {
    await signOut();
    navigate('/login', { replace: true });
  };

  return (
    <div className={`corp${isHome ? ' corp--home' : ''}`}>
      <header
        ref={headerRef}
        className={`gnb${current ? ' gnb--sub' : ''}`}
        onMouseLeave={() => setPeek(null)}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setPeek(null);
        }}
      >
        <div className="gnb__bar">
          <div className="gnb__inner">
            <Link to="/corp" className="gnb__brand" onMouseEnter={() => setPeek(null)}>
              <span className="gnb__logo">
                <img src={logoMark} alt="" width={26} height={20} />
              </span>
              Chain-One
            </Link>
            <nav className="gnb__menu" aria-label="기업 메뉴">
              {MENU.map((m) => (
                <NavLink
                  key={m.to}
                  ref={(el) => {
                    linkRefs.current[m.to] = el;
                  }}
                  to={m.to}
                  end={m.end}
                  className={`gnb__link${m.to === shown?.to ? ' is-peek' : ''}`}
                  onMouseEnter={() => setPeek(m.sub ? m.to : null)}
                  onFocus={() => setPeek(m.sub ? m.to : null)}
                  onClick={() => setPeek(null)}
                >
                  {m.label}
                </NavLink>
              ))}
            </nav>
            <span className="spacer" onMouseEnter={() => setPeek(null)} />
            <CorpBell className="gnb__bell" />
            {/* 기업명을 누르면 내 정보 화면으로 갑니다 (상단 메뉴에는 내 정보를 두지 않음) */}
            <NavLink to="/corp/me" className="gnb__me" title="내 정보">
              <span className="gnb__avatar">{user?.companyName.slice(0, 1)}</span>
              <span className="gnb__who">
                <b>{user?.companyName}</b>
                <small>{user?.userName}</small>
              </span>
            </NavLink>
            <button type="button" className="gnb__logout" onClick={logout}>
              <Icon name="logout" size={16} />
              로그아웃
            </button>
          </div>
        </div>
        {shown?.sub && (
          <nav
            className={`gnb__subbar${overlay ? ' is-overlay' : ''}`}
            aria-label={`${shown.label} 하위 메뉴`}
          >
            <div className="gnb__tabs" style={tabsLeft === null ? undefined : { left: tabsLeft }}>
              {shown.sub.map((x) => (
                <NavLink
                  key={x.to}
                  to={x.to}
                  end={x.end}
                  className="gnb__tab"
                  onClick={() => setPeek(null)}
                >
                  {x.label}
                </NavLink>
              ))}
            </div>
          </nav>
        )}
      </header>
      <main className="corp__body">
        <Outlet />
        <footer className="corp__foot">© Chain-One</footer>
      </main>
    </div>
  );
}

export function PageHead({
  title,
  sub,
  right,
}: {
  title: ReactNode;
  sub?: ReactNode;
  right?: ReactNode;
}) {
  return (
    <div className="page-head">
      <div>
        <h1>{title}</h1>
        {sub && <p className="muted">{sub}</p>}
      </div>
      {right && <div className="page-head__right">{right}</div>}
    </div>
  );
}
