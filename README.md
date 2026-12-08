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

| 이름                | 설명                                                                                                                                                                                                                      |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `VITE_API_BASE_URL` | 백엔드 API 주소. 비워 두면 같은 출처(`/api/...`)로 부르고 개발 서버가 프록시로 넘김 (백엔드에 CORS 설정이 없어 개발 중에는 비워 두기를 권장)                                                                              |
| `VITE_PROXY_TARGET` | 개발 서버 프록시가 `/api` 요청을 넘길 백엔드 주소 (기본 `http://localhost:8080`)                                                                                                                                          |
| `VITE_USE_MOCK`     | `true`면 모든 화면이 목업 데이터로 동작. 비우거나 `false`면 실제 백엔드를 호출(배포 기본값). 이때도 목업 계정으로 로그인한 세션은 목업으로 동작하고, 백엔드에 아직 없는 기능은 목업으로 동작하며 콘솔에 `[mock]`으로 표시 |

## 화면

| 경로                              | 화면                                                                                |
| --------------------------------- | ----------------------------------------------------------------------------------- |
| `/login`                          | 기업 로그인                                                                         |
| `/login?type=bank`                | 은행 로그인 (내부망이 아니면 접속 차단 화면)                                        |
| `/signup`                         | 기업 회원가입 (약관동의 → 업체정보·주소검색 → 가입완료)                             |
| `/corp`                           | 기업 홈                                                                             |
| `/corp/orders`                    | 발주 목록 (수주 / 발주)                                                             |
| `/corp/orders/:id`                | 발주 상세 (진행 단계별 버튼: 수락·납품 등록·수령 확인 등)                           |
| `/corp/orders/new`                | 발주 등록                                                                           |
| `/corp/fund`                      | 생산자금 신청                                                                       |
| `/corp/fund/limits`               | 기업 한도 신청 → 심사 중 → 심사 완료(한도·사용 한도·대출 현황·신용위험 평가·재신청) |
| `/corp/fund/loans`                | (없앰) `/corp/fund/limits`로 이동. 대출 현황은 기업 한도 카드 안에 있음             |
| `/corp/alerts`                    | 현재 경보                                                                           |
| `/corp/alerts/resolved`           | 해제된 경보                                                                         |
| `/corp/me`                        | 내 정보                                                                             |
| `/bank/review`                    | 심사 대시보드                                                                       |
| `/bank/review/applications`       | 심사 대기 — 건수 요약·심사 대기 목록 (상세는 확인 창을 거쳐 열림)                   |
| `/bank/review/applications/:id`   | 심사 상세 (자격 확인·신용위험 평가·진행 중 체인·과거 발주·신보 제출)                |
| `/bank/review/done`               | 심사 완료 — 승인·제외로 끝난 신청                                                   |
| `/bank/review/companies`          | 기업 심사 정보 (검색, [수정] 버튼으로 수정 창)                                      |
| `/bank/review/companies/logs`     | 수정 이력 조회 (기업명·수정자·수정일 검색)                                          |
| `/bank/review/chain`              | 발주 체인 조회 (기업 검색 + 체인 그림)                                              |
| `/bank/review/chain-loans`        | 체인 대출 현황 (같은 검색 + 체인 안의 발주와 대출)                                  |
| `/bank/ops`                       | 운영 대시보드                                                                       |
| `/bank/ops/signups`               | 기업 가입 승인 — 승인 대기 목록 (승인·반려)                                         |
| `/bank/ops/signups/:id`           | 가입 신청 상세 (조회 사유를 고른 뒤 열림, 승인·반려)                                |
| `/bank/ops/rejected`              | 반려 — 반려한 가입 신청 (기업명 검색)                                               |
| `/bank/ops/approved`              | 최근 승인 — 승인한 가입 신청 (기업명 검색)                                          |
| `/bank/ops/logs`                  | 처리·조회 기록 (열람만)                                                             |
| `/bank/loan`                      | 여신 대시보드                                                                       |
| `/bank/loan/pending`              | 승인 대기 (승인 대기·보류 신청, 확인 항목)                                          |
| `/bank/loan/loans`                | 대출 현황 (실행·연체·상환 완료, 대출 잔액)                                          |
| `/bank/loan/loans/:id`            | 대출 상세 (조회 사유를 고른 뒤 열림, 승인하고 실행·보류)                            |
| `/bank/loan/delays`               | 대금 지급 지연 (지연 일수, 받는 기업의 대출)                                        |
| `/bank/loan/alerts`               | 리스크 경보                                                                         |
| `/bank/loan/alerts/:id`           | 경보 상세 (점수와 신호·조치 기록·전이 계산)                                         |
| `/bank/loan/events`               | 이벤트 신호 등록 (체납·신용등급 하락·부도·회생 신청·휴폐업)                         |
| `/bank/loan/chain`                | 발주 체인 조회 (심사와 같은 화면)                                                   |
| `/bank/loan/chain-loans`          | 체인 대출 현황 (심사와 같은 화면)                                                   |
| `/bank/{review,loan,ops}/notices` | 공지·규정 (역할별 공지와 업무 규정, `?id=`로 공지 바로 열기)                        |

은행 화면은 심사·여신·운영 담당 모두 만들었습니다.

공지·규정 내용은 백엔드를 부르지 않고 `src/api/notices-data.ts`에 고정해 두었습니다 (목업·실서버 같은 내용). 공지를 바꾸려면 이 파일을 고치면 됩니다.

은행 화면(심사·여신·운영)은 모두 영업점 단말 느낌의 촘촘한 화면(상단 툴바·메뉴 트리·화면 번호 탭·알림메시지·상태 줄)으로 되어 있습니다. 화면 번호는 심사 R, 여신 L, 운영 O로 시작합니다. 기능키로도 움직일 수 있고, 키 안내는 왼쪽 [도움말]에 있습니다.

오른쪽 알림메시지에는 로그인한 담당자의 역할에 맞는 알림만 나옵니다. 알림을 누르면 그 건의 화면으로 갑니다 (상세 화면은 조회 사유를 고른 뒤 열림).

- 심사: 한도 심사 대기·신보 결과 입력 대기 건 → 심사 상세 (리스크 경보 기업은 먼저)
- 여신: 리스크 경보 → 경보 상세, 상환 지연·승인 대기·보류 → 대출 상세, 대금 지급 지연 → 지급 지연 화면
- 운영: 가입 승인 대기 → 가입 신청 상세
- 공통: 그 역할 대상 최근 공지 3건 → 공지·규정 화면의 그 공지

처리한 알림은 바로 빠집니다. 심사 판정 확정, 대출 승인·보류, 경보 조치 기록, 가입 승인·반려를 하면 그 알림이 사라집니다. 따로 처리할 일이 없는 확인용 알림(공지, 상환 지연, 대금 지급 지연)은 눌러서 열어 보면 사라집니다.

## 목업 모드

`VITE_USE_MOCK=true`로 실행하면 백엔드 없이 화면을 확인할 수 있습니다.
실서버 모드(값이 없거나 `false`, 배포 기본값)에서도 아래 목업 계정으로 로그인하면 그 세션만 목업 데이터로 동작합니다. 실서버에 아직 없는 직원 계정 대신 은행 화면을 둘러볼 때 씁니다. 로그아웃하면 다시 실서버로 돌아가고, 실서버 모드의 로그인 화면에는 목업 계정 안내가 나오지 않습니다.
데이터는 `src/mocks/db.ts`에 있고, 새로고침하면 처음 상태로 돌아갑니다.
처음에는 로컬 백엔드 시드처럼 계정만 있고 발주·한도·대출·경보·기록·공지는 비어 있습니다. 화면에서 직접 만들어 확인합니다.
(발주를 주고받을 상대 기업은 회원가입 → 운영 담당 가입 승인으로 만들 수 있습니다. 새로고침 없이 이어서 해야 합니다.)

- 기업 시연 계정: `chungwoon01` / `chainone1!` 청운도금(주) (5회 틀리면 잠김 메시지 확인 가능)
- 은행 로그인은 처음에 외부망 차단 화면(`/login?type=bank`)입니다. 화면 오른쪽 아래 아주 작은 버튼을 누르면 내부망 접속 화면(`/login?type=bank&network=internal`)으로 바뀌어 로그인할 수 있고, 다시 누르면 차단 화면으로 돌아갑니다. (목업·실서버 모드 모두 같음)
- 은행 직원 계정 (내부망 접속 화면에서 로그인, 데이터는 `src/mocks/bank.ts`·`ops.ts`·`loan.ts`·`shared.ts`)
  - 심사 담당: `review01` / `chainone1!` 김하늘
  - 운영 담당: `ops01` / `chainone1!` 박서연
  - 여신 담당: `loan01` / `chainone1!` 정여신

## 백엔드 API

호출 함수는 `src/api/`에, 화면에서 쓰는 데이터 형태는 `src/api/types.ts`에 있습니다. 각 함수가 백엔드 응답을 화면 타입으로 바꿉니다.
인증 토큰은 `Authorization: Bearer <accessToken>` 헤더로 보내고, 응답은 `{ isSuccess, code, message, result }` 형태입니다.

| 메서드 | 경로                                                              | 용도                                                                               |
| ------ | ----------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| POST   | `/api/v1/auth/companies/login`                                    | 기업 로그인                                                                        |
| POST   | `/api/v1/auth/employees/login`                                    | 은행 직원 로그인 (`loginId` = 직원번호)                                            |
| POST   | `/api/v1/auth/logout`                                             | 로그아웃                                                                           |
| GET    | `/api/v1/companies/signup/login-id-availability?loginId=`         | 아이디 중복 확인                                                                   |
| GET    | `/api/v1/companies/signup/business-number-availability`           | 사업자등록번호 등록 가능 여부                                                      |
| GET    | `/api/v1/companies/signup/terms`                                  | 가입 약관                                                                          |
| GET    | `/api/v1/companies/signup/industries`                             | 업종 선택지                                                                        |
| POST   | `/api/v1/companies/signup`                                        | 기업 회원가입 신청 (대금 수령 계좌 `payoutAccount { bankCode, accountCode }` 포함) |
| GET    | `/api/v1/companies/orders?direction=received\|sent`               | 발주 목록                                                                          |
| GET    | `/api/v1/companies/orders/{id}`                                   | 발주 상세 (`receiptStatus`: 입금 확인 전·입금 확인·미입금 신고)                    |
| GET    | `/api/v1/companies/orders/{id}/loan`                              | 이 발주의 생산자금 (대출 또는 신청 가능 금액)                                      |
| POST   | `/api/v1/companies/orders`                                        | 발주 등록                                                                          |
| POST   | `/api/v1/companies/orders/{id}/accept · reject`                   | 수락 · 반려 (받는 기업)                                                            |
| POST   | `/api/v1/companies/orders/{id}/deliveries`                        | 납품 등록 (받는 기업, 전량 납품)                                                   |
| POST   | `/api/v1/companies/orders/{id}/payments/confirm`                  | 입금 확인 (받는 기업). 이 발주의 생산자금을 대금으로 자동 상환                     |
| POST   | `/api/v1/companies/orders/{id}/payments/not-received`             | 미입금 신고 (받는 기업)                                                            |
| POST   | `/api/v1/companies/orders/{id}/cancel`                            | 발주 취소 (낸 기업)                                                                |
| POST   | `/api/v1/companies/orders/{id}/deliveries/confirm`                | 수령 확인 (낸 기업)                                                                |
| POST   | `/api/v1/companies/orders/{id}/payments`                          | 대금 지급 등록 (낸 기업)                                                           |
| GET    | `/api/v1/companies/counterparties`                                | 발주 가능 기업 목록                                                                |
| GET    | `/api/v1/companies/counterparties/search?query=`                  | 기업 검색 (공개 정보만)                                                            |
| GET    | `/api/v1/companies/counterparties/{id}`                           | 기업 공개 정보 상세                                                                |
| GET    | `/api/v1/companies/fund`                                          | 생산자금 현황 (기업 한도·등급·신청 가능한 발주·대출)                               |
| POST   | `/api/v1/companies/limit-applications`                            | 기업 한도 신청 (기업 하나에 한 건, 은행 심사 대기로 들어감)                        |
| POST   | `/api/v1/companies/limit-applications/reapply`                    | 기업 한도 재신청 (같은 기업 한도를 다시 심사)                                      |
| POST   | `/api/v1/companies/orders/{orderId}/loans`                        | 생산자금 신청 `{ amount }` (발주금액 80%와 기업 한도 잔액 중 작은 금액 이하)       |
| POST   | `/api/v1/companies/loans/{loanId}/increase`                       | 생산자금 추가 실행 `{ amount }`                                                    |
| GET    | `/api/v1/companies/alerts`                                        | 거래처 경보                                                                        |
| GET    | `/api/v1/companies/me`                                            | 내 정보 (대금 수령 계좌 포함)                                                      |
| PATCH  | `/api/v1/companies/me/consents/{termId}`                          | 선택 동의 변경                                                                     |
| GET    | `/api/v1/employees/summary/{review\|loan\|operation}`             | 역할별 집계 (단말 메뉴 건수)                                                       |
| GET    | `/api/v1/employees/messages`                                      | 단말 알림메시지                                                                    |
| POST   | `/api/v1/employees/messages/{id}/read`                            | 확인용 알림을 열어 봄                                                              |
| GET    | `/api/v1/employees/logs/me?size=`                                 | 내 처리·조회 기록 (운영 처리·조회 기록 중 본인 것)                                 |
| GET    | `/api/v1/employees/review/dashboard`                              | 심사 대시보드                                                                      |
| GET    | `/api/v1/employees/review/applications`                           | 한도 신청 목록 (`reviewKind`: NEW 신규 심사 · RE 재심사)                           |
| POST   | `/api/v1/employees/review/applications/{id}/view`                 | 한도 신청 상세 `{ reasonCode }` (조회 사유 기록)                                   |
| POST   | `/api/v1/employees/review/applications/{id}/decision`             | 판정 확정 `{ result, reason }`                                                     |
| POST   | `/api/v1/employees/review/applications/{id}/guarantee-submission` | 신용보증기금에 신청 기업 데이터 보내기                                             |
| POST   | `/api/v1/employees/limit-applications/{id}/guarantee`             | 신보 승인 결과 입력                                                                |
| GET    | `/api/v1/credit-infos`                                            | 기업 심사 정보                                                                     |
| POST   | `/api/v1/companies/{id}/credit-infos`                             | 기업 심사 정보 수정 `{ ...바뀐 값, reason }`                                       |
| GET    | `/api/v1/credit-infos/logs?companyName=&from=&to=`                | 기업 심사 정보 수정 이력                                                           |
| GET    | `/api/v1/employees/orders/chains?companyName=&tier=`              | 발주 체인 조회                                                                     |
| GET    | `/api/v1/loans`                                                   | 생산자금 대출 목록                                                                 |
| GET    | `/api/v1/loans/{id}?reason=`                                      | 대출 상세 (조회 사유 기록)                                                         |
| POST   | `/api/v1/employees/loans/{id}/approve`                            | 승인하고 실행                                                                      |
| POST   | `/api/v1/employees/loans/{id}/hold`                               | 보류 `{ reason }`                                                                  |
| GET    | `/api/v1/employees/orders/payments?receiptStatus=NOT_RECEIVED`    | 대금 지급 지연 (미입금 신고된 발주)                                                |
| GET    | `/api/v1/employees/alerts`                                        | 리스크 경보                                                                        |
| GET    | `/api/v1/employees/alerts/{id}?reason=`                           | 경보 상세 (조회 사유 기록)                                                         |
| POST   | `/api/v1/employees/alerts/{id}/actions`                           | 경보 조치 기록 `{ actionType }`                                                    |
| GET    | `/api/v1/employees/company-events`                                | 이벤트 신호 목록                                                                   |
| GET    | `/api/v1/employees/company-events/companies?keyword=`             | 이벤트 등록 기업 검색 (가입 승인 기업, 기업명·사업자번호, 최대 20곳)               |
| POST   | `/api/v1/employees/company-events`                                | 이벤트 등록 `{ companyId, eventType, occurredOn }`                                 |
| GET    | `/api/v1/employees/companies/signups`                             | 기업 가입 신청 목록 (운영 담당)                                                    |
| GET    | `/api/v1/employees/companies/{id}/signup?reason=`                 | 가입 신청 상세 (조회 사유 기록)                                                    |
| POST   | `/api/v1/employees/companies/{id}/approve`                        | 가입 승인                                                                          |
| POST   | `/api/v1/employees/companies/{id}/reject`                         | 가입 반려 `{ reason }`                                                             |
| GET    | `/api/v1/employees/logs?from=&to=&employeeName=&actionType=`      | 처리·조회 기록 (운영 담당)                                                         |

백엔드에 아직 없어 목업으로 동작하거나 막아 둔 것: 은행 접속 망 확인, 대출 확인 항목, 이벤트 상세 내용·등록 취소, 나눠서 납품.

### 상태값

API는 백엔드 enum과 같은 영문 코드를 주고받고, 화면 문구는 `src/lib/status.ts`와 각 화면의 `*-format.ts`에서 바꿔 보여 줍니다.

| 대상                               | 코드 (백엔드 enum)                                                                                                    |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| 발주 상태                          | `PENDING` · `ACCEPTED` · `DELIVERED` · `RECEIVED` · `PAID` · `COMPLETED` · `REJECTED` · `CANCELED`                    |
| 한도 신청 (LimitApplicationStatus) | `SUBMITTED` · `REVIEWING` · `PENDING_GUARANTEE` · `BANK_REJECTED` · `GUARANTEE_REJECTED` · `APPROVED`, 신청 전 `NONE` |
| 대출 (LoanStatus)                  | `REQUESTED` · `HOLD` · `EXECUTED` · `OVERDUE` · `REPAID`                                                              |
| 신용 등급 (GradeStatus)            | `STABLE` · `WATCH` · `EXCLUDED` (AI 위험평가 점수 기준, 화면 문구 안정·주의·위험)                                     |
| 가입 신청 (CompanyStatus)          | `PENDING` · `APPROVED` · `REJECTED`                                                                                   |
| 경보 단계                          | 백엔드가 한글 라벨(`안정` · `주의` · `위험`)로 보냄. 주의 40점 · 위험 70점 이상                                       |

기업 한도(`/api/funds`의 `limitApplication.status`: `NONE` · `REVIEWING` · `APPROVED` · `REAPPLYING`)는 프론트 시연용 개념이라 아직 백엔드에 같은 API가 없습니다.

## 개발 환경

VS Code 사용 시 권장 확장(ESLint, Prettier)을 설치하면 저장할 때 자동으로 포맷이 적용됩니다.
커밋 시 Husky가 변경된 파일에 ESLint/Prettier를 자동 실행합니다.
