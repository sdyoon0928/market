# 장따라 AI — ERD v2.3

> 기준: PRD 1인 **v3.3** · Figma `01-1_워크플로우`(W) · `01-2_프로세스플로우`(P) · 2026-11-23
> 원본 파일: `docs/solo_mvp/schema_v2.3.sql`(실제 DB) · `docs/solo_mvp/erd_v2.3.mmd`(그림 원본)
> 이전 버전: `ERD.md` v1.0(7월, 4인 팀·SQLite·기능 56개 기준) → 참고용으로만 보관

## 한눈에 보기

- 테이블 **28개** = Must 19 · Should 6 · Could 3 (v2.3: 테이블 변화 없음, 시간대에 오전 추가 / v2.2: 권한 관리 `access_grant`·`access_audit_log` 추가 / v2.1: `store_notice` 추가, `notice` Must → Should) (Must 테이블 안의 Could 컬럼: `place.parcel_ok`, `local_event.is_partner` 등)
- **10월에 만든 개발용 스키마(`docs/solo_mvp/schema.sql`)를 이어받아 확장**했습니다. `app_user`, `market`, `place`, `trip_plan` 같은 기존 이름을 그대로 써서, 이미 있는 API 코드(`apps/api/app/models.py`의 Market 모델)가 그대로 동작합니다.
- Could 기능(축제·빈손 투어)도 **테이블은 미리 만들어 두고**, 주석·이 표에 `Could`로 표시했습니다. 나중에 기능을 켤 때 구조를 바꿀 필요가 없습니다.
- 임시 PostgreSQL 16에서 스키마를 실제로 실행해 확인했습니다(pgvector만 빼고). 하루 1회 인증·축제 쿠폰 1인 1회·지자체 쿠폰 정산 금액 필수 같은 규칙은 **DB 제약으로 막히는 것까지 테스트**했습니다.

## 테이블 목록

| # | 그룹 | 테이블 | 우선순위 | 하는 일 (쉬운 설명) | FR | 흐름 번호 |
|---|---|---|---|---|---|---|
| 1 | 계정 | `app_user` | Must | 여행자·상인·상인회 매니저·**지자체 담당자·관리자·최고관리자(1명)**를 `role` 하나로 구분, 초대한 관리자(`invited_by`, Should) | 001·005·006·008·010·011 | P1 |
| 2 | 시장·점포 | `market` | Must | 전통시장. **시범 4개 시장 표시(`is_pilot`)와 스탬프 그림(`symbol_name`·`stamp_image_url`)** 추가 | 015·060·066·070·093 | W1, P8 |
| 3 | 시장·점포 | `market_calendar` | Must | 날짜별 장날 여부 (장날 규칙으로 계산해 저장) | 066·068 | P2-07 |
| 4 | 시장·점포 | `place` | Must | 시장 안 **점포·좌판**(`place_type = MARKET_STALL`)과 주변 관광지. 영업시간·대표 메뉴·결제수단·임베딩·**택배 가능(Could)** | 023·024·080·082·092 | P2·P8 |
| 5 | 시장·점포 | `store_daily_status` | Must | **오늘 영업 상태** (점포 1곳·하루 1행). 행이 없으면 '평소대로' | 012·088 | W3, P5 |
| 6 | 시장·점포 | `closed_report` | Should | '닫혀 있어요' 확인 요청 (1인 1점포 하루 1회) | 088 | P5-07~11 |
| 7 | 대화·코스 | `conversation` | Must | 대화 세션 | 018~020 | P2-02 |
| 8 | 대화·코스 | `chat_message` | Must | 대화 메시지 + 추출한 조건(`extracted_slots`) | 017·021 | P2-02~03 |
| 9 | 대화·코스 | `trip_plan` | Must | 저장한 코스. 오전(Should)/오후/저녁(`slot`), 도착 거점, **축제 연계(Could)** | 013·027·079·089·095 | P2-12 |
| 10 | 대화·코스 | `trip_plan_item` | Must | 코스 안 방문 순서 | 027·036 | P2-12 |
| 11 | 대화·코스 | `favorite` | Should | 찜하기 | 059 | — |
| 12 | QR·혜택 | `qr_code` | Must | 점포 QR. 유형 `STORE`/`MARKET`/**`FESTIVAL`(지자체 발급, Could)** | 041·090 | P3-03, P7-02 |
| 13 | QR·혜택 | `visit` | Must | 방문 인증 기록. **같은 점포 하루 1회**는 DB가 막음 | 042 | P3-06~07 |
| 14 | QR·혜택 | `coin_ledger` | Must | 코인 입출금 내역 (+100 방문, +200 스탬프, −300 교환). 잔액 = 합계 | 070 | P3-07·11, P4-03 |
| 15 | QR·혜택 | `market_stamp` | Must | 한 시장 하루 점포 3곳 인증 시 시장 스탬프 | 070 | P3-10~11 |
| 16 | QR·혜택 | `user_badge` | Should | **4개 시장 완주 배지** (1인 1회, 보상 없음) | 093 | P3-12~13 |
| 17 | 쿠폰·정산 | `coupon` | Must | 쿠폰 종류. **`funded_by`로 상인 부담 / 지자체 부담 구분** | 072·090 | P4, P7 |
| 18 | 쿠폰·정산 | `user_coupon` | Must | 받은 쿠폰과 사용 처리(6자리 코드, 사용한 점포) | 071·072 | P3-09, P4 |
| 19 | 쿠폰·정산 | `settlement` | Could | 지자체 부담 쿠폰 정산 (점포·금액·정산 월) | 090 | W4-09~11, P7-09~11 |
| 20 | 리뷰·운영 | `review` | Must | 인증 리뷰 (`qr_verified`) | 043 | P6-03 |
| 21 | 리뷰·운영 | `improvement_request` | Must | 개선 요청과 상인 처리 상태·코멘트 | 044·045 | P6-05~07 |
| 22 | 리뷰·운영 | `notice` | Should | **상인회·관리자 → 상인** 공지 (상인 홈 SC-13에 표시, 관리자 SC-18에서 씀) | 061 | — |
| 23 | 리뷰·운영 | `store_notice` | Must | **상인 → 여행자** 가게 소식 한 줄 (점포 미니 홈 SC-22, 기간 끝나면 자동 숨김) | 049 | — |
| 24 | 축제 | `local_event` | Must(데이터)·Could(축제 QR) | TourAPI 행사정보. 협약 축제·부스 위치는 Could | 023·089·090 | P2-06, P7 |
| 25 | 축제 | `event_market` | Could | 축제 쿠폰을 쓸 수 있는 근처 시장 | 090 | P7-01 |
| 26 | 빈손 투어 | `storage_point` | Could | 보관함·고객지원센터 보관소·택배 접수처 (운영시간·확인일) | 091 | W5, P8-04 |
| 27 | 권한 | `access_grant` | Should | **권한 부여**: 사람 1명 × 시장 1곳 = 1행, 체크한 메뉴(대시보드·CSV·좌판 체크·상인회 공지)만. 회수해도 행은 남김 | 050 | SC-31 |
| 28 | 권한 | `access_audit_log` | Should | **권한 변경 기록**: 누가·언제·누구에게·무엇을. 관리자 전원 열람, 고치기·지우기 불가 | 050·011 | SC-31 |

**관리자 KPI(SC-15)는 별도 테이블 없이** `visit`·`coin_ledger`·`user_coupon`·`trip_plan`·`settlement`를 집계해서 보여 줍니다.

## 꼭 지켜지는 규칙 (DB가 직접 막는 것)

| 규칙 | 어떻게 막나 | 흐름 |
|---|---|---|
| 같은 점포는 하루 1번만 코인 | `visit (user_id, place_id, visit_date)` 부분 유니크 인덱스 | P3-06 |
| 시장 스탬프는 시장·하루 1개 | `market_stamp (user_id, market_id, stamp_date)` 유니크 | P3-10 |
| 완주 배지는 1인 1회 | `user_badge (user_id, badge_code)` 유니크 | P3-12 |
| 축제 쿠폰은 1인 1축제 1회 | `user_coupon` 부분 유니크 (`issue_reason = FESTIVAL_QR`) | P7-05 |
| 점포 쿠폰은 점포가 있어야, 지자체 쿠폰은 축제·정산 금액이 있어야 | `coupon` CHECK | P4-08 |
| QR 유형과 대상이 맞아야 (점포 QR ↔ 점포) | `qr_code` CHECK | P3-04 |
| 오늘 영업 상태는 점포·하루 1행 | `store_daily_status (place_id, status_date)` 유니크 | P5-04 |
| '닫혀 있어요'는 1인 1점포 하루 1회 | `closed_report` 유니크 | P5-08 |
| 가게 소식은 끝나는 때가 시작보다 뒤 · 100자 이내 | `store_notice` CHECK · VARCHAR(100) | — |
| 최고관리자는 1명만 | `app_user` 부분 유니크 (`role = SUPER_ADMIN`) | SC-31 |
| 권한은 지자체 담당자·상인회 매니저만 받고, 관리자만 줄 수 있음 | `access_grant` 트리거 `check_access_grant()` | SC-31 |
| 같은 사람·같은 시장에 살아 있는 권한은 1개, 메뉴는 1개 이상 | `access_grant` 부분 유니크 · CHECK | SC-31 |
| 권한 변경 기록은 고치거나 지울 수 없음 | `access_audit_log` 트리거 `block_audit_change()` | SC-31 |

## v2.3에서 바뀐 점 (2026-12-22) — 오전 코스

| 무엇 | v2.2 | v2.3 |
|---|---|---|
| `trip_plan.slot` 값 목록(`course_slot`) | `AFTERNOON` · `EVENING` | **`MORNING`** · `AFTERNOON` · `EVENING` |

- 오전 장보기 코스(9~12시, **FR-095 Should**)를 저장하기 위한 값 하나만 추가했습니다. 테이블 수(28개)와 다른 규칙은 그대로입니다.
- **도착지·동행 기억(FR-021)** 은 새 컬럼이 필요 없습니다. 이미 있는 `chat_message.extracted_slots`(문장에서 뽑은 조건)에서 같은 대화의 마지막 도착 거점·동행을 읽어 다음 코스에 씁니다.
- 이미 v2.2로 DB를 만들었다면 `ALTER TYPE course_slot ADD VALUE 'MORNING' BEFORE 'AFTERNOON';` 한 줄이면 됩니다.

## v2.2에서 바뀐 점 (2026-12-08) — 권한 관리

| 누가 | 볼 수 있는 것 | 할 수 있는 것 |
|---|---|---|
| **최고관리자** `SUPER_ADMIN` (1명) | 모든 시장·모든 메뉴 | 관리자와 같음 + **관리자로 올리기·내리기** |
| **관리자** `ADMIN` (여러 명) | 모든 시장·모든 메뉴 | 지자체 담당자·상인회 매니저 초대, **권한 주기·회수**, 권한 변경 기록 보기 |
| **지자체 담당자** `GOV` (새 역할) | 권한 받은 시장만 | 체크받은 메뉴만 (보통 대시보드·CSV 내려받기) |
| **상인회 매니저** `MANAGER` | 권한 받은 시장만 | 체크받은 메뉴만 (보통 좌판 체크·상인회 공지) |

- 메뉴 4개(`grant_menu`): `DASHBOARD` 운영 대시보드(그 시장만) · `CSV_EXPORT` 지자체 보고용 CSV · `STALL_CHECK` 좌판 체크 SC-30 · `MERCHANT_NOTICE` 상인회 공지 쓰기
- API는 `v_user_scope` 뷰 하나만 보고 화면·데이터를 거릅니다 (관리자 = 전체, 나머지 = 살아 있는 권한만).
- **'혼자 다 정하는 구조' 막는 장치**: 관리자로 올리기만 최고관리자가 하고 권한 주기는 관리자 모두 가능 · 모든 변경은 `access_audit_log`에 남고 관리자 전원이 봄 · 기록은 DB가 수정·삭제를 막음
- 관리자로 올리기·내리기(`ROLE_CHANGE`)가 최고관리자만 가능한지는 **API에서 확인**합니다(DB는 최고관리자 1명만 막음).
- 임시 PostgreSQL 16 + pgvector에서 실행 확인, 규칙 10개 테스트 통과(최고관리자 2명 차단·여행자에게 권한 차단·지자체 담당자가 권한 주기 차단·중복 권한 차단·메뉴 0개 차단·회수 후 범위 0 → 다시 주기 가능·기록 수정/삭제 차단 등)

## v2.1에서 바뀐 점 (2026-12-08)

| 무엇 | v2.0 | v2.1 |
|---|---|---|
| 공지 방향 | `notice` 하나가 FR-049(상인 공지)로 적혀 있었지만 실제는 관리자·상인회 → 상인 | 두 갈래로 나눔 |
| 상인 → 여행자 | 없음 | **`store_notice` (Must, FR-049)** — 상인 홈 SC-13에서 쓰고 점포 미니 홈 SC-22에 한 줄 |
| 관리자·상인회 → 상인 | `notice` Must, FR-049 | `notice` **Should, FR-061** — 관리자 SC-18(시장별)에서 쓰고 상인 홈 SC-13에 표시 |

## 이전 버전과 달라진 점 (v2.0)

| 이전 (7월 ERD v1.0 · 10월 schema.sql) | v2.0 |
|---|---|
| `USER`·`MERCHANT`·`ADMIN` 3개 테이블 | `app_user` 하나 + `role` (상인회 매니저 `MANAGER` 추가) |
| `MARKET_STALL` (7월) / `place` (10월) | `place` 유지 + 점포·좌판(`unit_type`), 결제수단·대표 메뉴·임베딩·택배 가능 |
| `STAMP_TOUR` (JSON에 스탬프 몰아 넣기) | `market_stamp` (스탬프 1개 = 1행) + `user_badge` |
| `COUPON` (기간·할인 정보만) | `coupon`(종류·부담 주체·코인 가격) + `user_coupon`(받은 쿠폰·사용 처리) + `settlement` |
| 없음 | `store_daily_status`, `closed_report`, `coin_ledger`, `improvement_request`, `notice`, `event_market`, `storage_point` |
| 빠짐 (Won't) | `RESERVATION`(예약주문), `MARKET_FLOOR_MAP`(배치도), `INQUIRY`·`FEEDBACK`, `ITINERARY_HISTORY`(되돌리기) |

## 프로세스 플로우 이름 → 실제 테이블

프로세스 플로우 1차본에 대문자로 적었던 이름을 이 ERD의 실제 이름으로 바꿨습니다(Figma도 같이 수정).

`USER → app_user` · `MARKET_STALL → place` · `STALL_STATUS → store_daily_status` · `QR_VISIT_LOG → visit` · `CONVERSATION·MESSAGE → conversation·chat_message` · `ITINERARY·ITINERARY_PLACE → trip_plan·trip_plan_item` · `IMPROVEMENT → improvement_request` · `FESTIVAL → local_event` · 나머지(`coin_ledger`, `market_stamp`, `user_badge`, `coupon`, `user_coupon`, `settlement`, `closed_report`, `storage_point`, `qr_code`, `review`)는 소문자로만 바뀜

## Mermaid ERD

```mermaid
%% 장따라 AI ERD v2.3 (PRD 1인 v3.3 기준) — schema_v2.3.sql 과 같은 구조
%% 관계 이름 뒤 (Should)/(Could) = PRD 우선순위, 표시 없으면 Must
erDiagram
  %% ---------- 계정 ----------
  app_user ||--o{ conversation : "대화"
  app_user ||--o{ trip_plan : "코스 저장"
  app_user ||--o{ place : "상인이 운영"
  app_user ||--o{ visit : "QR 인증"
  app_user ||--o{ coin_ledger : "코인"
  app_user ||--o{ market_stamp : "시장 스탬프"
  app_user ||--o{ user_badge : "완주 배지 (Should)"
  app_user ||--o{ user_coupon : "쿠폰 보유"
  app_user ||--o{ review : "리뷰"
  app_user ||--o{ closed_report : "닫혀 있어요 (Should)"
  app_user ||--o{ favorite : "찜 (Should)"
  app_user ||--o{ access_grant : "받은 권한 (Should)"
  app_user ||--o{ access_audit_log : "권한 변경 기록 (Should)"

  %% ---------- 시장·점포 ----------
  market ||--o{ market_calendar : "장날"
  market ||--o{ place : "점포·좌판"
  market ||--o{ market_stamp : "스탬프 그림"
  market ||--o{ notice : "상인회 공지 (Should)"
  market ||--o{ access_grant : "볼 수 있는 시장 (Should)"
  market ||--o{ event_market : "근처 축제 (Could)"
  market ||--o{ storage_point : "보관함 (Could)"
  place ||--o{ store_daily_status : "오늘 영업 상태"
  place ||--o{ closed_report : "확인 요청"
  place ||--o{ store_notice : "가게 소식"
  place ||--o{ qr_code : "점포 QR"
  place ||--o{ coupon : "점포 쿠폰"
  place ||--o{ review : "리뷰"
  place ||--o{ improvement_request : "개선 요청"
  place ||--o{ settlement : "정산 받을 점포 (Could)"

  %% ---------- 대화·코스 ----------
  conversation ||--o{ chat_message : "멀티턴"
  conversation ||--o{ trip_plan : "생성"
  trip_plan ||--o{ trip_plan_item : "방문 순서"
  place ||--o{ trip_plan_item : "방문 점포"

  %% ---------- QR·혜택 ----------
  qr_code ||--o{ visit : "스캔"
  visit ||--o{ review : "인증 리뷰"
  visit ||--o{ coin_ledger : "+100"
  visit ||--o{ user_coupon : "시간대 쿠폰"
  market_stamp ||--o{ coin_ledger : "+200"
  coupon ||--o{ user_coupon : "발급"
  user_coupon ||--o{ coin_ledger : "교환 차감"
  user_coupon ||--o| settlement : "지자체 쿠폰 정산 (Could)"
  review ||--o{ improvement_request : "개선 요청"

  %% ---------- 축제 (Could) ----------
  local_event ||--o{ event_market : "쿠폰 쓸 시장"
  local_event ||--o{ qr_code : "축제장 QR 지자체 발급"
  local_event ||--o{ coupon : "축제 쿠폰"
  local_event ||--o{ trip_plan : "축제 연계 코스"
  local_event ||--o{ settlement : "정산"

  app_user {
    uuid user_id PK
    user_role role "TRAVELER MERCHANT MANAGER GOV ADMIN SUPER_ADMIN"
    uuid invited_by FK "초대한 관리자 (Should)"
    string auth_provider "kakao email"
    jsonb preferences "여행 스타일"
  }
  market {
    uuid market_id PK
    string name
    string open_cycle "장날 규칙"
    boolean is_pilot "시범 4개 시장"
    string symbol_name "상징 시안"
    string stamp_image_url
  }
  market_calendar {
    uuid calendar_id PK
    uuid market_id FK
    date calendar_date
    boolean is_open
  }
  place {
    uuid place_id PK
    uuid market_id FK
    uuid owner_user_id FK "상인"
    place_type place_type "MARKET_STALL 등"
    unit_type unit_type "STORE STALL"
    jsonb opening_hours
    text_array payment_methods
    boolean parcel_ok "Could 택배 가능"
    vector embedding "pgvector"
  }
  store_daily_status {
    uuid status_id PK
    uuid place_id FK
    date status_date
    daily_status status "NORMAL EARLY_CLOSE LATE_OPEN DAY_OFF NEEDS_CHECK"
    status_setter set_by
  }
  closed_report {
    uuid report_id PK
    uuid place_id FK
    uuid user_id FK
    date report_date "1인 1점포 하루 1회"
  }
  conversation {
    uuid conversation_id PK
    uuid user_id FK
  }
  chat_message {
    uuid message_id PK
    uuid conversation_id FK
    string sender "USER AI"
    jsonb extracted_slots
  }
  trip_plan {
    uuid plan_id PK
    uuid user_id FK
    uuid conversation_id FK
    uuid event_id FK "Could"
    course_slot slot "MORNING AFTERNOON EVENING"
    string arrival_hub "도착 거점"
  }
  trip_plan_item {
    uuid item_id PK
    uuid plan_id FK
    uuid place_id FK
    int visit_order
  }
  favorite {
    uuid favorite_id PK
    uuid user_id FK
    string target_type
  }
  qr_code {
    uuid qr_id PK
    qr_type qr_type "STORE MARKET FESTIVAL"
    uuid place_id FK
    uuid event_id FK "Could"
    string issued_by "ADMIN LOCAL_GOV"
  }
  visit {
    uuid visit_id PK
    uuid user_id FK
    uuid qr_id FK
    uuid place_id FK
    uuid market_id FK
    date visit_date "같은 점포 하루 1회"
    verify_method verification_method "QR URL"
  }
  coin_ledger {
    uuid ledger_id PK
    uuid user_id FK
    int delta "+100 +200 -300"
    coin_reason reason
  }
  market_stamp {
    uuid stamp_id PK
    uuid user_id FK
    uuid market_id FK
    date stamp_date
  }
  user_badge {
    uuid badge_id PK
    uuid user_id FK
    string badge_code "PILOT_4_MARKETS"
  }
  coupon {
    uuid coupon_id PK
    coupon_kind kind
    coupon_funder funded_by "MERCHANT LOCAL_GOV"
    uuid place_id FK
    uuid event_id FK "Could"
    int coin_price
    int face_value_won "Could 정산 금액"
  }
  user_coupon {
    uuid user_coupon_id PK
    uuid user_id FK
    uuid coupon_id FK
    issue_reason issue_reason
    string use_code "6자리"
    timestamptz redeemed_at
    uuid redeemed_place_id FK
  }
  settlement {
    uuid settlement_id PK
    uuid user_coupon_id FK
    uuid place_id FK
    uuid event_id FK
    int amount_won
    date settle_month
    settle_status status
  }
  review {
    uuid review_id PK
    uuid user_id FK
    uuid visit_id FK
    uuid place_id FK
    int rating
    boolean qr_verified
  }
  improvement_request {
    uuid request_id PK
    uuid review_id FK
    uuid place_id FK
    improve_status status
    string merchant_comment
  }
  notice {
    uuid notice_id PK
    uuid market_id FK
    uuid author_id FK
  }
  access_grant {
    uuid grant_id PK
    uuid user_id FK "GOV MANAGER"
    uuid market_id FK
    grant_menu_array menus "DASHBOARD CSV_EXPORT STALL_CHECK MERCHANT_NOTICE"
    uuid granted_by FK "ADMIN SUPER_ADMIN"
    timestamptz expires_at
    timestamptz revoked_at
  }
  access_audit_log {
    bigint log_id PK
    uuid actor_id FK
    audit_action action "GRANT REVOKE ROLE_CHANGE ACCOUNT_INVITE CSV_EXPORT"
    uuid target_user_id FK
    jsonb detail
  }
  store_notice {
    uuid store_notice_id PK
    uuid place_id FK
    uuid author_id FK
    string content "100자"
    timestamptz ends_at
  }
  local_event {
    uuid event_id PK
    string name
    date start_date
    date end_date
    boolean is_partner "Could"
  }
  event_market {
    uuid event_id PK
    uuid market_id PK
  }
  storage_point {
    uuid storage_id PK
    storage_type storage_type "LOCKER CENTER PARCEL_DESK"
    uuid market_id FK
    jsonb opening_hours
    date verified_at "확인일"
  }
```
