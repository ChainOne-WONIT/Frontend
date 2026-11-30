import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Link,
  NavLink,
  UNSAFE_LocationContext as LocationContext,
  useLocation,
  useNavigate,
  useNavigationType,
  useOutlet,
} from 'react-router';
import {
  FavoritesContext,
  loadFavs,
  saveFavs,
  type Favorites,
  type FavScreen,
} from '../lib/favorites';
import { ScreenActiveContext } from '../lib/screen-active';
import { getBankMessages, getBankSummary, getMyActivity, readBankMessage } from '../api/bank';
import type { BankSummary } from '../api/types';
import { Icon } from '../components/Icon';
import { TWindow } from '../components/terminal';
import { CalculatorPanel, MemoPanel } from '../components/TerminalTools';
import { useAuth } from '../lib/auth-context';
import { pressFKey } from '../lib/useFKeys';
import { DATA_CHANGED, useAsync } from '../lib/useAsync';
import { TERMINAL_ROLES, type TerminalScreen } from './terminal-config';
import './TerminalLayout.css';

/** path는 검색 조건까지 담은 주소 (/bank/review/chain?company=…) */
type Tab = { code: string; title: string; path: string };
type LocationValue = {
  location: ReturnType<typeof useLocation>;
  navigationType: ReturnType<typeof useNavigationType>;
};
/** 뒤에 숨긴 탭: 마지막으로 보던 화면과 그때의 주소 */
type Kept = { el: ReactNode; loc: LocationValue };

type ToolAct = 'search' | 'print' | 'memo' | 'calc';
const TOOLS: { label: string; act: ToolAct; hint: string }[] = [
  { label: '조회', act: 'search', hint: '지금 화면을 다시 조회합니다 (F2)' },
  { label: '인쇄', act: 'print', hint: '지금 화면을 인쇄합니다' },
  { label: '메모', act: 'memo', hint: '메모 창을 엽니다' },
  { label: '계산기', act: 'calc', hint: '계산기 창을 엽니다' },
];

/** '심사 상세 조회 (사유: 한도 심사)' → 제목 '심사 상세 조회', 자세히 '사유: 한도 심사' */
function activityTitle(content: string) {
  return content.replace(/\s*\(.*\)$/, '').split(':')[0];
}
function activityDetail(content: string) {
  const paren = content.match(/\((.*)\)$/)?.[1];
  const colon = content
    .replace(/\s*\(.*\)$/, '')
    .split(':')
    .slice(1)
    .join(':')
    .trim();
  return [colon, paren].filter(Boolean).join(' · ');
}

function screenOf(screens: TerminalScreen[], pathname: string) {
  return screens.find((s) => s.match.test(pathname)) ?? screens[0];
}

function clock() {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** 은행 영업점 단말 느낌의 화면 틀 (심사·여신·운영 공통) */
export function TerminalLayout() {
  const { user: authUser, loginAt, signOut } = useAuth();
  const user = authUser?.type === 'bank' ? authUser : null;
  const navigate = useNavigate();
  const location = useLocation();
  const navigationType = useNavigationType();
  const { pathname } = location;
  const outlet = useOutlet();
  const conf = TERMINAL_ROLES[user?.role ?? 'review'];
  const current = screenOf(conf.screens, pathname);

  // 열어 둔 화면 탭: 화면에 들어가면 탭이 생기고, ×로 닫습니다.
  // 다른 탭으로 가도 화면을 지우지 않고 숨겨 둡니다. 돌아오면 검색 조건·펼친 상자·입력 중인 내용이 그대로입니다.
  const [tabs, setTabs] = useState<Tab[]>([]);
  const [kept, setKept] = useState<Record<string, Kept>>({});
  const [seenLoc, setSeenLoc] = useState<typeof location | null>(null);
  const liveLoc = useMemo(() => ({ location, navigationType }), [location, navigationType]);
  // 주소가 바뀐 때에만 렌더 중에 탭 목록을 맞춥니다 (effect 안에서 상태를 바꾸지 않음).
  // 탭을 닫는 순간에는 주소가 아직 그대로라서, 닫은 탭이 다시 생기지 않습니다.
  if (location !== seenLoc) {
    setSeenLoc(location);
    const path = pathname + location.search;
    setTabs((prev) =>
      prev.some((t) => t.code === current.code)
        ? prev.map((t) => (t.code === current.code ? { ...t, path } : t))
        : [...prev, { code: current.code, title: current.title, path }],
    );
    setKept((prev) => ({ ...prev, [current.code]: { el: outlet, loc: liveLoc } }));
  }

  const closeTab = (code: string) => {
    const rest = tabs.filter((t) => t.code !== code);
    if (rest.length === 0) return; // 마지막 화면은 닫지 않습니다
    setTabs(rest);
    setKept((prev) => Object.fromEntries(Object.entries(prev).filter(([k]) => k !== code)));
    if (code === current.code) navigate(rest.at(-1)?.path ?? conf.home);
  };
  /** 메뉴로 이미 열린 화면에 가면, 그 탭이 보던 주소(검색 조건 포함)로 돌아갑니다. */
  const tabPath = (to: string) => tabs.find((t) => t.path.split('?')[0] === to)?.path ?? to;

  // 탭마다 스크롤 위치를 기억했다가 돌아오면 되돌립니다.
  const screenRef = useRef<HTMLElement>(null);
  const scrolls = useRef<Record<string, number>>({});
  useLayoutEffect(() => {
    if (screenRef.current) screenRef.current.scrollTop = scrolls.current[current.code] ?? 0;
  }, [current.code]);

  const [now, setNow] = useState(clock);
  useEffect(() => {
    const t = setInterval(() => setNow(clock()), 30_000);
    return () => clearInterval(t);
  }, []);

  // 알림메시지: 로그인한 역할(심사·여신·운영)이 볼 알림만. 누르면 그 화면으로 갑니다.
  const role = user?.role ?? 'review';
  const msgs = useAsync(() => getBankMessages(role), [pathname, role]);
  // 메뉴 이름 뒤 대기 건수. 화면을 옮기거나 처리하면 새로 불러옵니다.
  const summary = useAsync(getBankSummary, [pathname]);
  const treeLabel = (label: string, count?: keyof BankSummary['counts']) => {
    const n = count ? summary.data?.counts[count] : undefined;
    return n === undefined ? label : `${label}(${n})`;
  };
  // 로그인한 뒤 내가 한 처리·조회. 화면을 옮길 때마다 새로 불러옵니다.
  const since = loginAt ?? clock().slice(0, 10) + ' 00:00';
  const activity = useAsync(
    () => getMyActivity(user?.employeeNo ?? '', since),
    [pathname, since, user?.employeeNo],
  );
  // 왼쪽 메뉴: 기본메뉴(역할 메뉴 트리) | 나의메뉴(화면 제목 앞 별로 넣은 화면)
  const [menuTab, setMenuTab] = useState<'base' | 'mine'>('base');
  const employeeNo = user?.employeeNo ?? '';
  const [favs, setFavs] = useState<FavScreen[]>(() => loadFavs(employeeNo));
  const setAndSaveFavs = (next: FavScreen[]) => {
    setFavs(next);
    saveFavs(employeeNo, next);
  };
  const favApi: Favorites = {
    isFav: (code) => favs.some((f) => f.code === code),
    toggle: (code) => {
      if (favs.some((f) => f.code === code)) {
        setAndSaveFavs(favs.filter((f) => f.code !== code));
        return;
      }
      const s = conf.screens.find((x) => x.code === code);
      if (!s) return;
      const path = tabs.find((t) => t.code === code)?.path ?? s.path;
      setAndSaveFavs([...favs, { code, title: s.title, path }]);
    },
  };
  const crumbRoot = menuTab === 'mine' && favApi.isFav(current.code) ? '나의메뉴' : '기본메뉴';

  const [panel, setPanel] = useState<'msgs' | 'mine'>('msgs');
  // 처리 기록·알림: 그 탭이 열려 있을 때 한 번 더 누르면 오른쪽 패널을 닫습니다.
  const togglePanel = (p: 'msgs' | 'mine') => {
    if (msgsOpen && panel === p) {
      setMsgsOpen(false);
      return;
    }
    setPanel(p);
    setMsgsOpen(true);
  };
  // 처리(확정·저장 등)를 하면 처리 기록과 알림을 바로 새로 불러옵니다.
  const reloadActivity = activity.reload;
  const reloadMsgs = msgs.reload;
  const reloadSummary = summary.reload;
  useEffect(() => {
    const on = () => {
      reloadActivity();
      reloadMsgs();
      reloadSummary();
    };
    window.addEventListener(DATA_CHANGED, on);
    return () => window.removeEventListener(DATA_CHANGED, on);
  }, [reloadActivity, reloadMsgs, reloadSummary]);

  const logout = async () => {
    await signOut();
    navigate('/login?type=bank', { replace: true });
  };

  const [memoOpen, setMemoOpen] = useState(false);
  const [calcOpen, setCalcOpen] = useState(false);
  const [msgsOpen, setMsgsOpen] = useState(true);
  const [helpOpen, setHelpOpen] = useState(false);
  const tool = (act: ToolAct) => {
    // 조회: 대시보드로 가고, 이미 대시보드면 다시 조회합니다.
    if (act === 'search') {
      if (current.code === conf.screens[0].code) pressFKey('F2');
      else navigate(conf.home);
    }
    if (act === 'print') window.print();
    if (act === 'memo') setMemoOpen((v) => !v);
    if (act === 'calc') setCalcOpen((v) => !v);
  };
  const pressed = (act: ToolAct) =>
    act === 'memo' ? memoOpen : act === 'calc' ? calcOpen : undefined;

  return (
    <FavoritesContext.Provider value={favApi}>
      <div className={`tm${msgsOpen ? '' : ' tm--nomsgs'}`}>
        <header className="tm-top">
          <Link to={conf.home} className="tm-logo">
            <span className="tm-logo__mark" aria-hidden="true">
              <i />
              <i />
            </span>
            Chain-One {conf.name}단말
          </Link>
          <div className="tm-tools">
            {TOOLS.map((t) => (
              <button
                key={t.label}
                type="button"
                className={`tm-tool${pressed(t.act) ? ' is-on' : ''}`}
                title={t.hint}
                aria-pressed={pressed(t.act)}
                onClick={() => tool(t.act)}
              >
                <span className="tm-tool__icon" aria-hidden="true" />
                {t.label}
              </button>
            ))}
          </div>
          <span className="tm-spacer" />
          <nav className="tm-topmenu">
            <button
              type="button"
              className={msgsOpen && panel === 'mine' ? 'is-on' : undefined}
              onClick={() => togglePanel('mine')}
            >
              처리 기록{' '}
              <b className="tm-badge tm-badge--blue">{activity.data?.items.length ?? 0}</b>
            </button>
            <button
              type="button"
              className={msgsOpen && panel === 'msgs' ? 'is-on' : undefined}
              onClick={() => togglePanel('msgs')}
            >
              알림 <b className="tm-badge">{msgs.data?.messages.length ?? 0}</b>
            </button>
            <button type="button" onClick={logout}>
              로그아웃
            </button>
          </nav>
        </header>

        <nav className="tm-rail" aria-label="바로가기">
          {conf.rail.map((r) => (
            <NavLink
              key={r.to}
              to={tabPath(r.to)}
              end={r.end}
              className={({ isActive }) =>
                `tm-rail__item${isActive || r.match?.test(pathname) ? ' active' : ''}`
              }
              title={r.hint}
            >
              <Icon name={r.icon} size={16} />
              {r.label}
            </NavLink>
          ))}
          <span className="tm-rail__sep" />
          <button
            type="button"
            className={`tm-rail__item${msgsOpen ? ' is-on' : ''}`}
            title="오른쪽 알림메시지 보기/숨기기"
            aria-pressed={msgsOpen}
            onClick={() => setMsgsOpen((v) => !v)}
          >
            <Icon name="bell" size={16} />
            알림
          </button>
          <button
            type="button"
            className="tm-rail__item"
            title="기능키·화면 사용법"
            onClick={() => setHelpOpen(true)}
          >
            <Icon name="info" size={16} />
            도움말
          </button>
          <span className="tm-spacer" />
          <button type="button" className="tm-rail__item" title="로그아웃" onClick={logout}>
            <Icon name="logout" size={16} />
            종료
          </button>
        </nav>

        <nav className="tm-tree" aria-label={`${conf.name} 메뉴`}>
          <div className="tm-tree__tabs" role="tablist" aria-label="메뉴 종류">
            {(
              [
                ['base', '기본메뉴'],
                ['mine', '나의메뉴'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={menuTab === k}
                className={menuTab === k ? 'is-on' : undefined}
                onClick={() => setMenuTab(k)}
              >
                {label}
                {k === 'mine' && favs.length > 0 && ` (${favs.length})`}
              </button>
            ))}
          </div>
          <div className="tm-tree__group">{menuTab === 'mine' ? '나의메뉴' : conf.name}</div>
          {menuTab === 'mine' ? (
            favs.length === 0 ? (
              <p className="tm-tree__empty">
                나의메뉴가 비어 있습니다.
                <br />
                화면 제목 앞 ☆을 누르면 여기에 모입니다.
              </p>
            ) : (
              <ul>
                {favs.map((f) => (
                  <li key={f.code} className="tm-tree__fav">
                    <NavLink
                      // 이미 열린 탭이면 그 탭이 보던 주소로, 아니면 넣을 때의 주소로 갑니다.
                      to={tabs.find((t) => t.code === f.code)?.path ?? f.path}
                      end
                      className="tm-tree__link"
                    >
                      <span className="tm-tree__star" aria-hidden="true">
                        ★
                      </span>{' '}
                      {f.title}
                      <small>{f.code}</small>
                    </NavLink>
                    <button
                      type="button"
                      aria-label={`${f.title} 나의메뉴에서 빼기`}
                      title="나의메뉴에서 빼기"
                      onClick={() => favApi.toggle(f.code)}
                    >
                      ×
                    </button>
                  </li>
                ))}
              </ul>
            )
          ) : (
            <ul>
              {conf.tree.map((t) =>
                t.to ? (
                  <li key={t.label} style={{ paddingLeft: 6 + t.depth * 14 }}>
                    <NavLink
                      to={tabPath(t.to)}
                      end={t.end}
                      className={`tm-tree__link${t.depth === 0 ? ' tm-tree__link--top' : ''}`}
                    >
                      {t.depth === 0 ? '■' : '·'} {treeLabel(t.label, t.count)}
                    </NavLink>
                  </li>
                ) : (
                  <li
                    key={t.label}
                    style={{ paddingLeft: 6 + t.depth * 14 }}
                    className={`${t.group ? 'tm-tree__head' : 'tm-tree__sub'}${t.match?.test(pathname) ? ' is-on' : ''}`}
                  >
                    {t.group ? `▾ ${t.label}` : `· ${t.label}`}
                  </li>
                ),
              )}
            </ul>
          )}
        </nav>

        <main className="tm-main">
          <div className="tm-crumb">
            {crumbRoot} &gt; {conf.name} &gt; {current.title}
          </div>
          <div className="tm-tabs" role="tablist" aria-label="열어 둔 화면">
            {tabs.map((t) => (
              <span
                key={t.code}
                role="tab"
                aria-selected={t.code === current.code}
                className={`tm-tab${t.code === current.code ? ' is-on' : ''}`}
              >
                <Link to={t.path} title={t.title}>
                  {t.code}
                </Link>
                <button
                  type="button"
                  aria-label={`${t.title} 닫기`}
                  onClick={() => closeTab(t.code)}
                >
                  ×
                </button>
              </span>
            ))}
          </div>
          <section
            ref={screenRef}
            className="tm-screen"
            onScroll={(e) => {
              scrolls.current[current.code] = e.currentTarget.scrollTop;
            }}
          >
            {tabs.map((t) => {
              const on = t.code === current.code;
              const el = on ? outlet : kept[t.code]?.el;
              const loc = on ? liveLoc : kept[t.code]?.loc;
              if (!el || !loc) return null;
              // 숨은 탭은 떠날 때의 주소를 그대로 보게 해서, 검색 조건이 지금 주소로 바뀌지 않게 합니다.
              return (
                <div key={t.code} className="tm-screen__pane" hidden={!on}>
                  <ScreenActiveContext.Provider value={on}>
                    <LocationContext.Provider value={loc}>{el}</LocationContext.Provider>
                  </ScreenActiveContext.Provider>
                </div>
              );
            })}
          </section>
        </main>

        {msgsOpen && (
          <aside className="tm-msgs" aria-label="알림메시지">
            <div className="tm-msgs__tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={panel === 'msgs'}
                className={panel === 'msgs' ? 'is-on' : undefined}
                onClick={() => setPanel('msgs')}
              >
                알림메시지
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={panel === 'mine'}
                className={panel === 'mine' ? 'is-on' : undefined}
                onClick={() => setPanel('mine')}
              >
                내 처리 기록
              </button>
            </div>
            {panel === 'msgs' ? (
              msgs.data && msgs.data.messages.length === 0 ? (
                <p className="tm-msgs__empty">새 알림이 없습니다.</p>
              ) : (
                <ul>
                  {msgs.data?.messages.map((m) => {
                    const here = pathname + location.search === m.to;
                    return (
                      <li key={m.id} className="tm-msg">
                        <button
                          type="button"
                          className={`tm-msg__btn${m.urgent ? ' is-urgent' : ''}${here ? ' is-here' : ''}`}
                          title={`${m.title} 화면으로 가기`}
                          aria-current={here ? 'page' : undefined}
                          onClick={() => {
                            navigate(m.to);
                            // 확인용 알림(공지·지연)은 열어 보면 확인한 것으로 보고 목록에서 뺍니다.
                            if (m.readOnOpen) void readBankMessage(role, m.id).then(reloadMsgs);
                          }}
                        >
                          <span>
                            <em>{m.at.slice(5)}</em>{' '}
                            <i className={`tm-kind tm-kind--${m.urgent ? 'warn' : 'act'}`}>
                              {m.tag}
                            </i>{' '}
                            <b>{m.title}</b>
                          </span>
                          <small>{m.detail}</small>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )
            ) : (
              <>
                <p className="tm-msgs__since">
                  로그인 {since.slice(11)} 이후 · {activity.data?.items.length ?? 0}건
                </p>
                {activity.data && activity.data.items.length === 0 ? (
                  <p className="tm-msgs__empty">
                    로그인한 뒤 처리하거나 조회한 내용이 아직 없습니다.
                  </p>
                ) : (
                  <ul>
                    {activity.data?.items.map((l) => (
                      <li key={l.id}>
                        <span>
                          <em>{l.at.slice(11)}</em>{' '}
                          <i className={`tm-kind tm-kind--${l.kind === '조회' ? 'view' : 'act'}`}>
                            {l.kind}
                          </i>{' '}
                          <b>{activityTitle(l.content)}</b>
                        </span>
                        <small>
                          {l.target}
                          {activityDetail(l.content) && ` · ${activityDetail(l.content)}`}
                        </small>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </aside>
        )}

        {helpOpen && (
          <TWindow
            title="도움말 · 기능키"
            onClose={() => setHelpOpen(false)}
            actions={
              <button type="button" className="tb tb--primary" onClick={() => setHelpOpen(false)}>
                닫기[Esc]
              </button>
            }
          >
            <table className="tt-table">
              <thead>
                <tr>
                  <th>키</th>
                  <th>동작</th>
                </tr>
              </thead>
              <tbody>
                {conf.help.map(([k, v]) => (
                  <tr key={k}>
                    <td className="c">
                      <b>{k}</b>
                    </td>
                    <td>{v}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="tt-note">
              ※ 표의 행은 한 번 누르면 선택, 두 번 누르면 상세(조회 사유 입력)로 갑니다. 상세 조회는
              모두 처리·조회 기록에 남습니다.
            </p>
          </TWindow>
        )}
        {memoOpen && (
          <MemoPanel owner={user?.employeeNo ?? 'guest'} onClose={() => setMemoOpen(false)} />
        )}
        {calcOpen && <CalculatorPanel onClose={() => setCalcOpen(false)} />}

        <footer className="tm-status">
          <span className="tm-status__ok">● 온라인</span>
          <span>내부망 접속</span>
          <span>조회 기록 저장 중</span>
          <span className="tm-spacer" />
          <span>{conf.dept}</span>
          <span>사번 {user?.employeeNo}</span>
          <b>
            {user?.name} ({user?.roleLabel})
          </b>
          <span>{now}</span>
        </footer>
      </div>
    </FavoritesContext.Provider>
  );
}
