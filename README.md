# ChainOne Frontend

ChainOne 프론트엔드 레포지토리입니다.

## 기술 스택

- React 19 + TypeScript
- Vite
- ESLint + Prettier
- Husky + lint-staged (커밋 전 자동 린트/포맷)

## 시작하기

Node.js 20 이상이 필요합니다.

```bash
npm install
cp .env.example .env   # 환경 변수 설정
npm run dev            # http://localhost:5173
```

## 스크립트

| 명령어                 | 설명                       |
| ---------------------- | -------------------------- |
| `npm run dev`          | 개발 서버 실행             |
| `npm run build`        | 타입 체크 및 프로덕션 빌드 |
| `npm run preview`      | 빌드 결과물 미리보기       |
| `npm run lint`         | ESLint 검사                |
| `npm run lint:fix`     | ESLint 자동 수정           |
| `npm run format`       | Prettier 포맷 적용         |
| `npm run format:check` | Prettier 포맷 검사         |

## 환경 변수

| 이름                | 설명                                                            |
| ------------------- | --------------------------------------------------------------- |
| `VITE_API_BASE_URL` | 백엔드 API 주소                                                 |
| `VITE_USE_MOCK`     | `true`(기본)면 목업 데이터로 동작, `false`면 실제 백엔드를 호출 |

## 화면

| 경로                              | 화면                                                                      |
| --------------------------------- | ------------------------------------------------------------------------- |
| `/login`                          | 기업 로그인                                                               |
| `/login?type=bank`                | 은행 로그인 (내부망이 아니면 접속 차단 화면)                              |
| `/signup`                         | 기업 회원가입 (약관동의 → 업체정보·주소검색 → 가입완료)                   |
| `/corp`                           | 기업 홈                                                                   |
| `/corp/orders`                    | 발주 목록 (수주 / 발주)                                                   |
| `/corp/orders/:id`                | 발주 상세 (진행 단계별 버튼: 수락·납품 등록·수령 확인 등)                 |
| `/corp/orders/new`                | 발주 등록                                                                 |
| `/corp/fund`                      | 생산자금 신청                                                             |
| `/corp/fund/loans`                | 대출 현황                                                                 |
| `/corp/fund/limits`               | 기업 한도 신청 → 심사 중 → 심사 완료(한도·사용 한도·신용위험 평가·재신청) |
| `/corp/alerts`                    | 현재 경보                                                                 |
| `/corp/alerts/resolved`           | 해제된 경보                                                               |
| `/corp/me`                        | 내 정보                                                                   |
| `/bank/review`                    | 심사 대시보드                                                             |
| `/bank/review/applications`       | 한도 신청 심사 (상세는 확인 창에서 진행을 확인한 뒤 열림)                 |
| `/bank/review/applications/:id`   | 심사 상세 (자격 확인·신용위험 평가·진행 중 체인·과거 발주·신보 제출)      |
| `/bank/review/companies`          | 기업 심사 정보 (검색, [수정] 버튼으로 수정 창)                            |
| `/bank/review/companies/logs`     | 수정 이력 조회 (기업명·수정자·수정일 검색)                                |
| `/bank/review/chain`              | 발주 체인 조회 (기업 검색 + 체인 그림)                                    |
| `/bank/review/chain-loans`        | 체인 대출 현황 (같은 검색 + 체인 안의 발주와 대출)                        |
| `/bank/ops`                       | 운영 대시보드                                                             |
| `/bank/ops/signups`               | 기업 가입 승인 (승인·반려)                                                |
| `/bank/ops/signups/:id`           | 가입 신청 상세 (조회 사유를 고른 뒤 열림, 승인·반려)                      |
| `/bank/ops/logs`                  | 처리·조회 기록 (열람만)                                                   |
| `/bank/loan`                      | 여신 대시보드                                                             |
| `/bank/loan/pending`              | 승인 대기 (승인 대기·보류 신청, 확인 항목)                                |
| `/bank/loan/loans`                | 대출 현황 (실행·연체·상환 완료, 대출 잔액)                                |
| `/bank/loan/loans/:id`            | 대출 상세 (조회 사유를 고른 뒤 열림, 승인하고 실행·보류)                  |
| `/bank/loan/delays`               | 대금 지급 지연 (지연 일수, 받는 기업의 대출)                              |
| `/bank/loan/alerts`               | 리스크 경보                                                               |
| `/bank/loan/alerts/:id`           | 경보 상세 (점수와 신호·조치 기록·전이 계산)                               |
| `/bank/loan/events`               | 이벤트 신호 등록 (체납·신용등급 하락·부도·회생 신청·휴폐업)               |
| `/bank/loan/chain`                | 발주 체인 조회 (심사와 같은 화면)                                         |
| `/bank/loan/chain-loans`          | 체인 대출 현황 (심사와 같은 화면)                                         |
| `/bank/{review,loan,ops}/notices` | 공지·규정 (역할별 공지와 업무 규정, `?id=`로 공지 바로 열기)              |

은행 화면은 심사·여신·운영 담당 모두 만들었습니다.

은행 화면(심사·여신·운영)은 모두 영업점 단말 느낌의 촘촘한 화면(상단 툴바·메뉴 트리·화면 번호 탭·알림메시지·상태 줄)으로 되어 있습니다. 화면 번호는 심사 R, 여신 L, 운영 O로 시작합니다. 기능키로도 움직일 수 있고, 키 안내는 왼쪽 [도움말]에 있습니다.

오른쪽 알림메시지에는 로그인한 담당자의 역할에 맞는 알림만 나옵니다. 알림을 누르면 그 건의 화면으로 갑니다 (상세 화면은 조회 사유를 고른 뒤 열림).

- 심사: 한도 심사 대기·신보 결과 입력 대기 건 → 심사 상세 (리스크 경보 기업은 먼저)
- 여신: 리스크 경보 → 경보 상세, 상환 지연·승인 대기·보류 → 대출 상세, 대금 지급 지연 → 지급 지연 화면
- 운영: 가입 승인 대기 → 가입 신청 상세
- 공통: 그 역할 대상 최근 공지 3건 → 공지·규정 화면의 그 공지

처리한 알림은 바로 빠집니다. 심사 판정 확정, 대출 승인·보류, 경보 조치 기록, 가입 승인·반려를 하면 그 알림이 사라집니다. 따로 처리할 일이 없는 확인용 알림(공지, 상환 지연, 대금 지급 지연)은 눌러서 열어 보면 사라집니다.

## 목업 모드

백엔드 없이 화면을 확인할 수 있습니다. 데이터는 `src/mocks/db.ts`에 있고, 새로고침하면 처음 상태로 돌아갑니다.

- 기업 시연 계정: `hansung` / `chainone1!` (5회 틀리면 잠김 메시지 확인 가능)
- 은행 내부망 접속 화면: `/login?type=bank&network=internal`
- 은행 외부망 차단 화면: `/login?type=bank`
- 은행 직원 계정 (내부망 접속 화면에서 로그인, 데이터는 `src/mocks/bank.ts`·`ops.ts`·`loan.ts`·`shared.ts`)
  - 심사 담당: `review01` / `chainone1!`
  - 운영 담당: `ops01` / `chainone1!`
  - 여신 담당: `loan01` / `chainone1!`

## 백엔드 API

호출 함수는 `src/api/`에, 주고받는 데이터 형태는 `src/api/types.ts`에 있습니다. 백엔드 스펙이 정해지면 경로와 타입만 맞추면 됩니다.
인증 토큰은 `Authorization: Bearer <accessToken>` 헤더로 보냅니다. 오류 응답은 `{ "message": string, "code": string }` 형태를 기대합니다.

| 메서드 | 경로                                                        | 용도                                                                                                                            |
| ------ | ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| POST   | `/api/auth/corp/login`                                      | 기업 로그인                                                                                                                     |
| GET    | `/api/auth/bank/network`                                    | 은행 접속 망 확인                                                                                                               |
| POST   | `/api/auth/bank/login`                                      | 은행 직원 로그인                                                                                                                |
| POST   | `/api/auth/logout`                                          | 로그아웃                                                                                                                        |
| GET    | `/api/signup/check-id?loginId=`                             | 아이디 중복 확인                                                                                                                |
| POST   | `/api/signup/corp`                                          | 기업 회원가입 신청                                                                                                              |
| GET    | `/api/corp/home`                                            | 기업 홈 (한도 `summary.limitApproved·limitUsed·limitBalance·limitMax`: 기업 한도 화면과 같은 값, 심사 전이면 0)                 |
| GET    | `/api/orders?direction=received\|sent`                      | 발주 목록                                                                                                                       |
| GET    | `/api/orders/{id}`                                          | 발주 상세                                                                                                                       |
| POST   | `/api/orders`                                               | 발주 등록                                                                                                                       |
| POST   | `/api/orders/{id}/accept`                                   | 수락 (받는 기업)                                                                                                                |
| POST   | `/api/orders/{id}/reject`                                   | 반려 (받는 기업)                                                                                                                |
| POST   | `/api/orders/{id}/deliver`                                  | 납품 등록 (받는 기업) `{ quantity }` — 남은 수량 안에서 나눠 등록, 다 채우면 수령 확인 단계로                                   |
| POST   | `/api/orders/{id}/payment/confirm`                          | 받았음 (받는 기업)                                                                                                              |
| POST   | `/api/orders/{id}/payment/unpaid`                           | 받지 못함 (받는 기업)                                                                                                           |
| POST   | `/api/orders/{id}/cancel`                                   | 발주 취소 (낸 기업)                                                                                                             |
| POST   | `/api/orders/{id}/receive`                                  | 수령 확인 (낸 기업)                                                                                                             |
| POST   | `/api/orders/{id}/payment`                                  | 대금 지급 등록                                                                                                                  |
| GET    | `/api/companies/counterparties`                             | 발주 가능 기업 목록                                                                                                             |
| GET    | `/api/companies?query=`                                     | 기업 검색 (공개 정보만)                                                                                                         |
| GET    | `/api/companies/{id}`                                       | 기업 공개 정보 상세                                                                                                             |
| POST   | `/api/funds/loans/{loanId}/increase`                        | 생산자금 추가 실행 `{ amount }` (남은 대출 가능 금액 이하)                                                                      |
| GET    | `/api/funds`                                                | 생산자금 현황 (`limitApplication.usedAmount`: 심사 완료 뒤 실행 중인 대출 합계)                                                 |
| POST   | `/api/funds/limit-applications`                             | 기업 한도 신청 (신청하면 은행 심사 대기로 들어감)                                                                               |
| POST   | `/api/funds/limit-applications/reapply`                     | 기업 한도 재신청 (현재 발주 데이터로 신용평가를 다시 받음)                                                                      |
| POST   | `/api/funds/loans`                                          | 생산자금 신청 `{ orderId, amount }` (amount는 원 단위, 신청 가능 금액 이하)                                                     |
| GET    | `/api/alerts`                                               | 거래처 경보                                                                                                                     |
| GET    | `/api/corp/me`                                              | 내 정보                                                                                                                         |
| PATCH  | `/api/corp/me/consents/{key}`                               | 선택 동의 변경                                                                                                                  |
| GET    | `/api/bank/summary`                                         | 은행 공통 집계 (단말 메뉴의 심사·승인·가입 대기 건수)                                                                           |
| GET    | `/api/bank/messages`                                        | 단말 알림메시지 (토큰의 역할에 맞는 알림만, 항목마다 이동할 화면 `to`, 처리한 알림은 빠짐)                                      |
| POST   | `/api/bank/messages/{id}/read`                              | 확인용 알림(공지·지연)을 열어 봄 → 다음부터 빠짐                                                                                |
| GET    | `/api/bank/review/dashboard`                                | 심사 대시보드                                                                                                                   |
| GET    | `/api/bank/review/applications`                             | 한도 신청 목록                                                                                                                  |
| GET    | `/api/bank/review/applications/{id}?reason=`                | 한도 신청 상세 (조회 사유 기록)                                                                                                 |
| POST   | `/api/bank/review/applications/{id}/decision`               | 판정 확정                                                                                                                       |
| POST   | `/api/bank/review/applications/{id}/kodit`                  | 신보 승인 결과 입력                                                                                                             |
| POST   | `/api/bank/review/applications/{id}/kodit/submit`           | 신용보증기금에 신청 기업 데이터 제출 (상태 → 신보 심사 중)                                                                      |
| GET    | `/api/bank/review/companies`                                | 기업 심사 정보                                                                                                                  |
| PATCH  | `/api/bank/review/companies/{id}`                           | 기업 심사 정보 수정                                                                                                             |
| GET    | `/api/bank/review/companies/logs?company=&actor=&from=&to=` | 기업 심사 정보 수정 이력 (최근 순)                                                                                              |
| GET    | `/api/bank/ops/dashboard`                                   | 운영 대시보드                                                                                                                   |
| GET    | `/api/bank/ops/signups`                                     | 기업 가입 신청 목록                                                                                                             |
| GET    | `/api/bank/ops/signups/{id}?reason=`                        | 가입 신청 상세 (조회 사유 기록)                                                                                                 |
| POST   | `/api/bank/ops/signups/{id}/approve`                        | 가입 승인                                                                                                                       |
| POST   | `/api/bank/ops/signups/{id}/reject`                         | 가입 반려 { reason }                                                                                                            |
| GET    | `/api/bank/ops/audit-logs?from=&to=&actor=&kind=`           | 처리·조회 기록                                                                                                                  |
| GET    | `/api/bank/chains?company=&tier=`                           | 발주 체인 조회 (검색한 기업이 들어 있는 체인 모두. `company`를 여러 번 주면 그 기업끼리 주고받은 발주가 있는 체인만, 양쪽 방향) |
| GET    | `/api/bank/loan/dashboard`                                  | 여신 대시보드                                                                                                                   |
| GET    | `/api/bank/loans`                                           | 생산자금 대출 목록                                                                                                              |
| GET    | `/api/bank/loans/{id}?reason=`                              | 대출 상세 (조회 사유 기록)                                                                                                      |
| POST   | `/api/bank/loans/{id}/flags/{flagId}/check`                 | 확인 항목 확인 표시                                                                                                             |
| POST   | `/api/bank/loans/{id}/approve`                              | 승인하고 실행                                                                                                                   |
| POST   | `/api/bank/loans/{id}/hold`                                 | 보류 { reason }                                                                                                                 |
| GET    | `/api/bank/alerts`                                          | 리스크 경보                                                                                                                     |
| GET    | `/api/bank/alerts/{id}?reason=`                             | 경보 상세 (조회 사유 기록)                                                                                                      |
| POST   | `/api/bank/alerts/{id}/actions`                             | 경보 조치 기록 { type }                                                                                                         |
| GET    | `/api/bank/events`                                          | 이벤트 신호 목록                                                                                                                |
| POST   | `/api/bank/events`                                          | 이벤트 등록                                                                                                                     |
| POST   | `/api/bank/events/{id}/cancel`                              | 이벤트 등록 취소                                                                                                                |
| GET    | `/api/bank/notices?role=`                                   | 공지·규정                                                                                                                       |

### 상태값

API는 백엔드 enum과 같은 영문 코드를 주고받고, 화면 문구는 `src/lib/status.ts`와 각 화면의 `*-format.ts`에서 바꿔 보여 줍니다.

| 대상                               | 코드 (백엔드 enum)                                                                                                    |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| 발주 상태                          | `PENDING` · `ACCEPTED` · `DELIVERED` · `RECEIVED` · `PAID` · `COMPLETED` · `REJECTED` · `CANCELED`                    |
| 한도 신청 (LimitApplicationStatus) | `SUBMITTED` · `REVIEWING` · `PENDING_GUARANTEE` · `BANK_REJECTED` · `GUARANTEE_REJECTED` · `APPROVED`, 신청 전 `NONE` |
| 대출 (LoanStatus)                  | `REQUESTED` · `HOLD` · `EXECUTED` · `OVERDUE` · `REPAID`                                                              |
| 신용 등급 (GradeStatus)            | `STABLE` · `WATCH` · `EXCLUDED` (은행 화면 안정·관찰·제외, 기업 화면 안정·관심·주의)                                  |
| 가입 신청 (CompanyStatus)          | `PENDING` · `APPROVED` · `REJECTED`                                                                                   |
| 경보 단계                          | 백엔드가 한글 라벨(`정상` · `관심` · `주의` · `경보`)로 보냄                                                          |

기업 한도(`/api/funds`의 `limitApplication.status`: `NONE` · `REVIEWING` · `APPROVED` · `REAPPLYING`)는 프론트 시연용 개념이라 아직 백엔드에 같은 API가 없습니다.

## 개발 환경

VS Code 사용 시 권장 확장(ESLint, Prettier)을 설치하면 저장할 때 자동으로 포맷이 적용됩니다.
커밋 시 Husky가 변경된 파일에 ESLint/Prettier를 자동 실행합니다.
