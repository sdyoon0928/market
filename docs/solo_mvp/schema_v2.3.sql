-- =====================================================================
-- 장따라 AI — PostgreSQL 스키마 v2.3 (재구성본)
-- 기준: ERD_v2.3.md (PRD 1인 v3.3) · 테이블 28개 = Must 19 · Should 6 · Could 3
-- v2.3 (2026-12-22): course_slot에 오전(MORNING) 추가 — 오전 장보기 코스 FR-095(Should). 테이블 수 변화 없음
--
-- ※ 재구성본 안내 (2026-12-10)
--   원래 schema_v2.2.sql은 이전 노트북에만 있어 사라졌습니다.
--   이 파일은 ERD_v2.2.md(테이블 목록·DB 규칙·권한 구조·Mermaid 컬럼)와
--   10월 schema.sql(기존 컬럼 이름)을 기준으로 다시 만든 것입니다.
--   테이블 이름·관계·DB 규칙은 ERD 문서와 같고, 문서에 없던 세부 컬럼·값 목록은
--   새로 정한 것이라 원본과 다를 수 있습니다. (값 목록 중 '재구성'이라 적은 곳)
--
-- 필요한 것: PostgreSQL 16 + pgvector (Docker 이미지 예: pgvector/pgvector:pg16)
-- 우선순위 표시: [Must] [Should] [Could] — PRD MoSCoW와 같음
-- =====================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;   -- gen_random_uuid()
CREATE EXTENSION IF NOT EXISTS vector;     -- pgvector: 점포 추천 검색용 임베딩

-- ---------------------------------------------------------------------
-- 값 목록 (ENUM)
-- ---------------------------------------------------------------------
-- 역할: 여행자·상인·상인회 매니저·지자체 담당자·관리자·최고관리자(1명)
CREATE TYPE user_role AS ENUM ('TRAVELER', 'MERCHANT', 'MANAGER', 'GOV', 'ADMIN', 'SUPER_ADMIN');
-- 장소 종류 (10월 스키마 그대로)
CREATE TYPE place_type AS ENUM (
  'MARKET_STALL', 'ATTRACTION', 'RESTAURANT', 'CAFE',
  'PARKING', 'TOILET', 'CULTURE', 'ETC'
);
CREATE TYPE unit_type AS ENUM ('STORE', 'STALL');                       -- 점포 / 좌판
CREATE TYPE plan_status AS ENUM ('DRAFT', 'SAVED', 'COMPLETED', 'DELETED');
CREATE TYPE source_status AS ENUM ('ACTIVE', 'SUSPECTED_CLOSED', 'CLOSED', 'HIDDEN');
-- 오늘 영업 상태: 평소대로·일찍 닫음·늦게까지·오늘 쉼·확인 필요
CREATE TYPE daily_status AS ENUM ('NORMAL', 'EARLY_CLOSE', 'LATE_OPEN', 'DAY_OFF', 'NEEDS_CHECK');
CREATE TYPE status_setter AS ENUM ('MERCHANT', 'MANAGER', 'ADMIN', 'SYSTEM');   -- 재구성
CREATE TYPE course_slot AS ENUM ('MORNING', 'AFTERNOON', 'EVENING');    -- 오전 9~12시(v2.3, FR-095) / 오후 14~18시 / 저녁 19시~
-- 이미 v2.2로 만든 DB라면: ALTER TYPE course_slot ADD VALUE 'MORNING' BEFORE 'AFTERNOON';
CREATE TYPE qr_type AS ENUM ('STORE', 'MARKET', 'FESTIVAL');            -- FESTIVAL = 지자체 발급 [Could]
CREATE TYPE verification_method AS ENUM ('QR', 'URL');                  -- QR 인식 실패 시 주소로 열기
CREATE TYPE coin_reason AS ENUM ('VISIT', 'MARKET_STAMP', 'COUPON_EXCHANGE', 'ADMIN_ADJUST');  -- 재구성
CREATE TYPE coupon_kind AS ENUM ('SERVICE_MENU', 'DISCOUNT', 'REVISIT', 'FESTIVAL');           -- 재구성
CREATE TYPE coupon_funder AS ENUM ('MERCHANT', 'LOCAL_GOV');            -- 상인 현물 / 지자체 부담
-- 쿠폰을 받은 이유: 코인 교환 · 시간대 쿠폰(저녁 인증 → 다음 날 오전) · 축제장 QR
CREATE TYPE issue_reason AS ENUM ('COIN_EXCHANGE', 'TIME_SLOT', 'FESTIVAL_QR');                -- 재구성
CREATE TYPE settle_status AS ENUM ('PENDING', 'CONFIRMED', 'PAID');                             -- 재구성
-- 개선 요청 처리: 접수 · 검토 중 · 완료 · 반영 어려움
CREATE TYPE improve_status AS ENUM ('RECEIVED', 'IN_REVIEW', 'DONE', 'NOT_POSSIBLE');
CREATE TYPE storage_type AS ENUM ('LOCKER', 'CENTER', 'PARCEL_DESK');   -- 보관함 · 고객지원센터 · 택배 접수처
-- 권한 메뉴 4개 (v2.2)
CREATE TYPE grant_menu AS ENUM ('DASHBOARD', 'CSV_EXPORT', 'STALL_CHECK', 'MERCHANT_NOTICE');
CREATE TYPE audit_action AS ENUM ('GRANT', 'REVOKE', 'ROLE_CHANGE', 'ACCOUNT_INVITE', 'CSV_EXPORT');

-- =====================================================================
-- 1. 계정
-- =====================================================================
-- [Must] app_user: 모든 사용자를 role 하나로 구분 (상인·관리자 별도 테이블 없음)
CREATE TABLE app_user (
  user_id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  role             user_role NOT NULL DEFAULT 'TRAVELER',
  email            VARCHAR(255) UNIQUE,
  nickname         VARCHAR(50) NOT NULL,
  auth_provider    VARCHAR(20),                 -- kakao / email
  auth_provider_id VARCHAR(255),
  password_hash    VARCHAR(255),                -- 이메일 로그인용 (카카오는 NULL)
  preferences      JSONB NOT NULL DEFAULT '{}'::jsonb,   -- 여행 스타일
  invited_by       UUID REFERENCES app_user(user_id) ON DELETE SET NULL,  -- [Should] 초대한 관리자 (FR-011)
  status           VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (auth_provider, auth_provider_id)
);
-- 규칙: 최고관리자는 1명만
CREATE UNIQUE INDEX uq_app_user_one_super_admin ON app_user ((true)) WHERE role = 'SUPER_ADMIN';

-- =====================================================================
-- 2. 시장·점포
-- =====================================================================
-- [Must] market: 전통시장 (시범 4개 시장 표시·스탬프 그림 추가)
CREATE TABLE market (
  market_id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name                VARCHAR(200) NOT NULL,
  market_type         VARCHAR(50),
  open_cycle          VARCHAR(50),              -- 장날 규칙 (예: 2·7일)
  road_address        VARCHAR(255),
  jibun_address       VARCHAR(255),
  latitude            NUMERIC(10,7) NOT NULL,
  longitude           NUMERIC(10,7) NOT NULL,
  phone               VARCHAR(30),
  item_categories     TEXT,
  parking_summary     TEXT,
  toilet_summary      TEXT,
  is_pilot            BOOLEAN NOT NULL DEFAULT FALSE,   -- 시범 4개 시장
  symbol_name         VARCHAR(50),                      -- 상징 시안 (기차표·부엉이·말·통닭)
  stamp_image_url     TEXT,
  source_name         VARCHAR(100) NOT NULL,
  source_record_id    VARCHAR(150),
  source_url          TEXT,
  data_reference_date DATE,
  fetched_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  verified_at         TIMESTAMPTZ,
  status              source_status NOT NULL DEFAULT 'ACTIVE',
  UNIQUE (source_name, source_record_id)
);
CREATE INDEX idx_market_location ON market (latitude, longitude);

-- [Must] market_calendar: 날짜별 장날 여부 (장날 규칙으로 계산해 저장)
CREATE TABLE market_calendar (
  calendar_id   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  market_id     UUID NOT NULL REFERENCES market(market_id) ON DELETE CASCADE,
  calendar_date DATE NOT NULL,
  is_open       BOOLEAN NOT NULL,
  source        VARCHAR(100) NOT NULL,
  note          VARCHAR(255),
  UNIQUE (market_id, calendar_date)
);

-- [Must] place: 시장 안 점포·좌판 + 주변 관광지
CREATE TABLE place (
  place_id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  market_id           UUID REFERENCES market(market_id) ON DELETE SET NULL,
  owner_user_id       UUID REFERENCES app_user(user_id) ON DELETE SET NULL,  -- 상인
  place_type          place_type NOT NULL,
  unit_type           unit_type,                       -- 점포/좌판 (시장 안일 때)
  name                VARCHAR(200) NOT NULL,
  category_large      VARCHAR(100),
  category_mid        VARCHAR(100),
  category_small      VARCHAR(100),
  road_address        VARCHAR(255),
  latitude            NUMERIC(10,7) NOT NULL,
  longitude           NUMERIC(10,7) NOT NULL,
  phone               VARCHAR(30),
  opening_hours       JSONB NOT NULL DEFAULT '{}'::jsonb,
  closed_days         VARCHAR(255),
  representative_menu JSONB NOT NULL DEFAULT '[]'::jsonb, -- 대표 메뉴·가격
  payment_methods     TEXT[] NOT NULL DEFAULT '{}',       -- 카드·온누리·현금
  parcel_ok           BOOLEAN NOT NULL DEFAULT FALSE,     -- [Could] 택배 가능 (FR-092)
  description         TEXT,
  image_url           TEXT,
  tags                JSONB NOT NULL DEFAULT '[]'::jsonb,
  embedding           vector(1536),                       -- 추천 검색용 (차원은 임베딩 모델에 맞게)
  source_name         VARCHAR(100) NOT NULL,
  source_record_id    VARCHAR(150),
  source_url          TEXT,
  data_reference_date DATE,
  fetched_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  verified_at         TIMESTAMPTZ,
  status              source_status NOT NULL DEFAULT 'ACTIVE',
  UNIQUE (source_name, source_record_id)
);
CREATE INDEX idx_place_location    ON place (latitude, longitude);
CREATE INDEX idx_place_market_type ON place (market_id, place_type);

-- [Must] store_daily_status: 오늘 영업 상태 (점포 1곳·하루 1행, 행이 없으면 '평소대로')
CREATE TABLE store_daily_status (
  status_id   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  place_id    UUID NOT NULL REFERENCES place(place_id) ON DELETE CASCADE,
  status_date DATE NOT NULL,
  status      daily_status NOT NULL,
  close_time  TIME,                                  -- 일찍 닫음·늦게까지일 때 닫는 시간
  set_by      status_setter NOT NULL,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (place_id, status_date)                     -- 규칙: 점포·하루 1행
);

-- [Should] closed_report: '닫혀 있어요' 확인 요청 (FR-088)
CREATE TABLE closed_report (
  report_id   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  place_id    UUID NOT NULL REFERENCES place(place_id) ON DELETE CASCADE,
  user_id     UUID NOT NULL REFERENCES app_user(user_id) ON DELETE CASCADE,
  report_date DATE NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, place_id, report_date)            -- 규칙: 1인 1점포 하루 1회
);

-- =====================================================================
-- 3. 축제 (데이터는 Must, 축제 QR·정산은 Could) — 코스·QR·쿠폰이 참조하므로 먼저 만듦
-- =====================================================================
-- [Must(데이터)·Could(축제 QR)] local_event: TourAPI 행사정보
CREATE TABLE local_event (
  event_id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name             VARCHAR(200) NOT NULL,
  start_date       DATE NOT NULL,
  end_date         DATE NOT NULL,
  venue            VARCHAR(255),
  road_address     VARCHAR(255),
  latitude         NUMERIC(10,7),
  longitude        NUMERIC(10,7),
  description      TEXT,
  homepage_url     TEXT,
  is_partner       BOOLEAN NOT NULL DEFAULT FALSE,   -- [Could] 협약 축제
  booth_location   TEXT,                              -- [Could] 부스 위치
  source_name      VARCHAR(100) NOT NULL,
  source_record_id VARCHAR(150),
  fetched_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (source_name, source_record_id),
  CHECK (end_date >= start_date)
);

-- [Could] event_market: 축제 쿠폰을 쓸 수 있는 근처 시장
CREATE TABLE event_market (
  event_id  UUID NOT NULL REFERENCES local_event(event_id) ON DELETE CASCADE,
  market_id UUID NOT NULL REFERENCES market(market_id) ON DELETE CASCADE,
  PRIMARY KEY (event_id, market_id)
);

-- =====================================================================
-- 4. 대화·코스
-- =====================================================================
-- [Must] conversation: 대화 세션
CREATE TABLE conversation (
  conversation_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         UUID NOT NULL REFERENCES app_user(user_id) ON DELETE CASCADE,
  title           VARCHAR(100),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- [Must] chat_message: 대화 메시지 + 추출한 조건
CREATE TABLE chat_message (
  message_id      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES conversation(conversation_id) ON DELETE CASCADE,
  sender          VARCHAR(10) NOT NULL CHECK (sender IN ('USER', 'AI')),
  content         TEXT NOT NULL,
  extracted_slots JSONB,                            -- 날짜·시간대·도착 거점·인원 등 (도착 거점·동행은 같은 대화의 다음 코스에 이어 씀, FR-021)
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_chat_message_conv ON chat_message (conversation_id, created_at);

-- [Must] trip_plan: 저장한 코스 (오전/오후/저녁, 도착 거점, 축제 연계 Could)
CREATE TABLE trip_plan (
  plan_id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id                UUID REFERENCES app_user(user_id) ON DELETE CASCADE,
  conversation_id        UUID REFERENCES conversation(conversation_id) ON DELETE SET NULL,
  event_id               UUID REFERENCES local_event(event_id) ON DELETE SET NULL,  -- [Could] FR-089
  title                  VARCHAR(200) NOT NULL,
  travel_date            DATE NOT NULL,
  slot                   course_slot NOT NULL,
  arrival_hub            VARCHAR(100),             -- 광주송정역·유스퀘어 등
  start_address          VARCHAR(255),
  start_latitude         NUMERIC(10,7),
  start_longitude        NUMERIC(10,7),
  conditions             JSONB NOT NULL,
  total_distance_m       INTEGER,
  total_duration_min     INTEGER,
  status                 plan_status NOT NULL DEFAULT 'DRAFT',
  recommendation_version VARCHAR(50),
  created_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- [Must] trip_plan_item: 코스 안 방문 순서 (빼기·바꾸기·순서 ▲▼ 모두 이 테이블을 고침)
CREATE TABLE trip_plan_item (
  item_id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id                    UUID NOT NULL REFERENCES trip_plan(plan_id) ON DELETE CASCADE,
  market_id                  UUID REFERENCES market(market_id) ON DELETE SET NULL,
  place_id                   UUID REFERENCES place(place_id) ON DELETE SET NULL,
  event_id                   UUID REFERENCES local_event(event_id) ON DELETE SET NULL,
  visit_order                SMALLINT NOT NULL,
  arrival_at                 TIMESTAMPTZ,
  stay_minutes               SMALLINT,
  distance_from_previous_m   INTEGER,
  duration_from_previous_min INTEGER,
  recommendation_reason      TEXT,
  UNIQUE (plan_id, visit_order) DEFERRABLE INITIALLY IMMEDIATE,  -- 순서 바꿀 때 잠깐 겹쳐도 되게
  CHECK (num_nonnulls(market_id, place_id, event_id) = 1)
);

-- [Should] favorite: 찜하기
CREATE TABLE favorite (
  favorite_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES app_user(user_id) ON DELETE CASCADE,
  target_type VARCHAR(20) NOT NULL CHECK (target_type IN ('MARKET', 'PLACE', 'PLAN')),
  target_id   UUID NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, target_type, target_id)
);

-- =====================================================================
-- 5. QR·혜택
-- =====================================================================
-- [Must] qr_code: 점포 QR / 시장 QR / 축제장 QR(지자체 발급, Could)
CREATE TABLE qr_code (
  qr_id      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  qr_type    qr_type NOT NULL,
  market_id  UUID REFERENCES market(market_id) ON DELETE CASCADE,
  place_id   UUID REFERENCES place(place_id) ON DELETE CASCADE,
  event_id   UUID REFERENCES local_event(event_id) ON DELETE CASCADE,
  issued_by  VARCHAR(20) NOT NULL DEFAULT 'ADMIN' CHECK (issued_by IN ('ADMIN', 'LOCAL_GOV')),
  token_hash VARCHAR(255) NOT NULL UNIQUE,
  is_active  BOOLEAN NOT NULL DEFAULT TRUE,
  issued_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- 규칙: QR 유형과 대상이 맞아야 함 (점포 QR ↔ 점포 하나만)
  CHECK (
    (qr_type = 'STORE'    AND place_id  IS NOT NULL AND market_id IS NULL AND event_id IS NULL) OR
    (qr_type = 'MARKET'   AND market_id IS NOT NULL AND place_id  IS NULL AND event_id IS NULL) OR
    (qr_type = 'FESTIVAL' AND event_id  IS NOT NULL AND place_id  IS NULL AND market_id IS NULL
                          AND issued_by = 'LOCAL_GOV')
  )
);

-- [Must] visit: 방문 인증 기록
CREATE TABLE visit (
  visit_id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id             UUID NOT NULL REFERENCES app_user(user_id) ON DELETE CASCADE,
  qr_id               UUID REFERENCES qr_code(qr_id) ON DELETE SET NULL,
  market_id           UUID REFERENCES market(market_id) ON DELETE SET NULL,
  place_id            UUID REFERENCES place(place_id) ON DELETE SET NULL,
  visit_date          DATE NOT NULL DEFAULT ((now() AT TIME ZONE 'Asia/Seoul')::date),
  verification_method verification_method NOT NULL DEFAULT 'QR',
  visited_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (market_id IS NOT NULL OR place_id IS NOT NULL)
);
-- 규칙: 같은 점포는 하루 1번만 인증(코인)
CREATE UNIQUE INDEX uq_visit_once_a_day ON visit (user_id, place_id, visit_date) WHERE place_id IS NOT NULL;

-- [Must] market_stamp: 한 시장 하루 점포 3곳 인증 시 시장 스탬프
CREATE TABLE market_stamp (
  stamp_id   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID NOT NULL REFERENCES app_user(user_id) ON DELETE CASCADE,
  market_id  UUID NOT NULL REFERENCES market(market_id) ON DELETE CASCADE,
  stamp_date DATE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, market_id, stamp_date)            -- 규칙: 시장·하루 1개
);

-- [Should] user_badge: 4개 시장 완주 배지 (보상 없음, FR-093)
CREATE TABLE user_badge (
  badge_id   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID NOT NULL REFERENCES app_user(user_id) ON DELETE CASCADE,
  badge_code VARCHAR(50) NOT NULL,                   -- 예: PILOT_4_MARKETS
  earned_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, badge_code)                       -- 규칙: 1인 1회
);

-- =====================================================================
-- 6. 쿠폰·정산
-- =====================================================================
-- [Must] coupon: 쿠폰 종류 (funded_by로 상인 부담 / 지자체 부담 구분)
CREATE TABLE coupon (
  coupon_id      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  kind           coupon_kind NOT NULL,
  funded_by      coupon_funder NOT NULL,
  place_id       UUID REFERENCES place(place_id) ON DELETE CASCADE,
  event_id       UUID REFERENCES local_event(event_id) ON DELETE CASCADE,   -- [Could]
  title          VARCHAR(100) NOT NULL,              -- 예: 전 한 장 서비스
  coin_price     INTEGER CHECK (coin_price IS NULL OR coin_price > 0),  -- 코인 교환 가격 (예: 300)
  face_value_won INTEGER CHECK (face_value_won IS NULL OR face_value_won > 0),  -- [Could] 정산 금액
  daily_limit    INTEGER CHECK (daily_limit IS NULL OR daily_limit > 0),  -- 하루 수량 (소진 시 숨김)
  valid_from     DATE,
  valid_until    DATE,
  is_active      BOOLEAN NOT NULL DEFAULT TRUE,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- 규칙: 점포 쿠폰은 점포가 있어야, 지자체 쿠폰은 축제·정산 금액이 있어야
  CHECK (
    (funded_by = 'MERCHANT'  AND place_id IS NOT NULL) OR
    (funded_by = 'LOCAL_GOV' AND event_id IS NOT NULL AND face_value_won IS NOT NULL)
  )
);

-- [Must] user_coupon: 받은 쿠폰과 사용 처리
CREATE TABLE user_coupon (
  user_coupon_id    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           UUID NOT NULL REFERENCES app_user(user_id) ON DELETE CASCADE,
  coupon_id         UUID NOT NULL REFERENCES coupon(coupon_id) ON DELETE CASCADE,
  issue_reason      issue_reason NOT NULL,
  source_visit_id   UUID REFERENCES visit(visit_id) ON DELETE SET NULL,  -- 시간대 쿠폰을 만든 방문
  event_id          UUID REFERENCES local_event(event_id) ON DELETE SET NULL,  -- 축제 쿠폰일 때
  use_code          CHAR(6) NOT NULL CHECK (use_code ~ '^[0-9]{6}$'),  -- 6자리 코드
  issued_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at        TIMESTAMPTZ,
  redeemed_at       TIMESTAMPTZ,
  redeemed_place_id UUID REFERENCES place(place_id) ON DELETE SET NULL,
  CHECK (issue_reason <> 'FESTIVAL_QR' OR event_id IS NOT NULL),
  CHECK ((redeemed_at IS NULL) = (redeemed_place_id IS NULL))   -- 사용 처리 시 점포 기록
);
-- 규칙: 축제 쿠폰은 1인 1축제 1회
CREATE UNIQUE INDEX uq_user_coupon_festival_once ON user_coupon (user_id, event_id) WHERE issue_reason = 'FESTIVAL_QR';
CREATE INDEX idx_user_coupon_user ON user_coupon (user_id, redeemed_at);

-- [Must] coin_ledger: 코인 입출금 내역 (+100 방문, +200 스탬프, −300 교환). 잔액 = 합계
CREATE TABLE coin_ledger (
  ledger_id      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        UUID NOT NULL REFERENCES app_user(user_id) ON DELETE CASCADE,
  delta          INTEGER NOT NULL CHECK (delta <> 0),
  reason         coin_reason NOT NULL,
  visit_id       UUID REFERENCES visit(visit_id) ON DELETE SET NULL,
  stamp_id       UUID REFERENCES market_stamp(stamp_id) ON DELETE SET NULL,
  user_coupon_id UUID REFERENCES user_coupon(user_coupon_id) ON DELETE SET NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_coin_ledger_user ON coin_ledger (user_id, created_at);

-- [Could] settlement: 지자체 부담 쿠폰 정산 (FR-090, 월별 정산 CSV → 상인회 지급)
CREATE TABLE settlement (
  settlement_id  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_coupon_id UUID NOT NULL UNIQUE REFERENCES user_coupon(user_coupon_id) ON DELETE RESTRICT,  -- 쿠폰 1장 = 정산 1건
  place_id       UUID NOT NULL REFERENCES place(place_id) ON DELETE RESTRICT,
  event_id       UUID NOT NULL REFERENCES local_event(event_id) ON DELETE RESTRICT,
  amount_won     INTEGER NOT NULL CHECK (amount_won > 0),
  settle_month   DATE NOT NULL CHECK (settle_month = date_trunc('month', settle_month)::date),  -- 정산 월은 1일로
  status         settle_status NOT NULL DEFAULT 'PENDING',
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- =====================================================================
-- 7. 리뷰·운영
-- =====================================================================
-- [Must] review: 인증 리뷰
CREATE TABLE review (
  review_id   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES app_user(user_id) ON DELETE CASCADE,
  visit_id    UUID REFERENCES visit(visit_id) ON DELETE SET NULL,
  market_id   UUID REFERENCES market(market_id) ON DELETE SET NULL,
  place_id    UUID REFERENCES place(place_id) ON DELETE SET NULL,
  rating      SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  content     VARCHAR(1000),
  photo_urls  TEXT[] NOT NULL DEFAULT '{}',
  qr_verified BOOLEAN NOT NULL DEFAULT FALSE,        -- 방문 인증 배지
  is_reported BOOLEAN NOT NULL DEFAULT FALSE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (market_id IS NOT NULL OR place_id IS NOT NULL),
  CHECK (NOT qr_verified OR visit_id IS NOT NULL)    -- 인증 리뷰는 방문 기록이 있어야
);

-- [Must] improvement_request: 개선 요청(상인에게만 보임)과 처리 상태·코멘트
CREATE TABLE improvement_request (
  request_id       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  review_id        UUID NOT NULL REFERENCES review(review_id) ON DELETE CASCADE,
  place_id         UUID NOT NULL REFERENCES place(place_id) ON DELETE CASCADE,
  content          VARCHAR(500) NOT NULL,
  status           improve_status NOT NULL DEFAULT 'RECEIVED',
  merchant_comment VARCHAR(500),
  handled_at       TIMESTAMPTZ,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- [Should] notice: 상인회·관리자 → 상인 공지 (FR-061, 관리자 SC-18에서 쓰고 상인 홈 SC-13에 표시)
CREATE TABLE notice (
  notice_id  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  market_id  UUID NOT NULL REFERENCES market(market_id) ON DELETE CASCADE,
  author_id  UUID NOT NULL REFERENCES app_user(user_id) ON DELETE CASCADE,
  title      VARCHAR(100) NOT NULL,
  content    TEXT NOT NULL,
  is_pinned  BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- [Must] store_notice: 상인 → 여행자 가게 소식 한 줄 (FR-049, SC-22에 표시, 기간 끝나면 숨김)
CREATE TABLE store_notice (
  store_notice_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  place_id        UUID NOT NULL REFERENCES place(place_id) ON DELETE CASCADE,
  author_id       UUID NOT NULL REFERENCES app_user(user_id) ON DELETE CASCADE,
  content         VARCHAR(100) NOT NULL,             -- 규칙: 100자 이내
  starts_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  ends_at         TIMESTAMPTZ NOT NULL,              -- 오늘만·3일·7일
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (ends_at > starts_at)                        -- 규칙: 끝나는 때가 시작보다 뒤
);
CREATE INDEX idx_store_notice_place  ON store_notice (place_id, ends_at);
CREATE INDEX idx_store_notice_active ON store_notice (ends_at);

-- =====================================================================
-- 8. 빈손 투어 (Could)
-- =====================================================================
-- [Could] storage_point: 보관함·고객지원센터 보관소·택배 접수처 (FR-091)
CREATE TABLE storage_point (
  storage_id    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  storage_type  storage_type NOT NULL,
  market_id     UUID REFERENCES market(market_id) ON DELETE SET NULL,
  name          VARCHAR(200) NOT NULL,
  road_address  VARCHAR(255),
  latitude      NUMERIC(10,7),
  longitude     NUMERIC(10,7),
  opening_hours JSONB NOT NULL DEFAULT '{}'::jsonb,
  fee_info      VARCHAR(255),
  verified_at   DATE                                  -- 확인일
);

-- =====================================================================
-- 9. 권한 관리 (Should, v2.2 — FR-011·FR-050, SC-31)
-- =====================================================================
-- [Should] access_grant: 사람 1명 × 시장 1곳 = 1행, 체크한 메뉴만. 회수해도 행은 남김
CREATE TABLE access_grant (
  grant_id   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID NOT NULL REFERENCES app_user(user_id) ON DELETE CASCADE,   -- 받는 사람 (GOV·MANAGER)
  market_id  UUID NOT NULL REFERENCES market(market_id) ON DELETE CASCADE,
  menus      grant_menu[] NOT NULL CHECK (cardinality(menus) >= 1),          -- 규칙: 메뉴 1개 이상
  granted_by UUID NOT NULL REFERENCES app_user(user_id) ON DELETE RESTRICT,  -- 주는 사람 (ADMIN·SUPER_ADMIN)
  granted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ,                                                    -- 기한 (NULL = 무기한)
  revoked_at TIMESTAMPTZ,
  revoked_by UUID REFERENCES app_user(user_id) ON DELETE SET NULL,
  CHECK (expires_at IS NULL OR expires_at > granted_at)
);
-- 규칙: 같은 사람·같은 시장에 살아 있는 권한은 1개
CREATE UNIQUE INDEX uq_access_grant_live ON access_grant (user_id, market_id) WHERE revoked_at IS NULL;

-- 규칙: 권한은 지자체 담당자·상인회 매니저만 받고, 관리자만 줄 수 있음
CREATE FUNCTION check_access_grant() RETURNS trigger AS $$
DECLARE
  grantee_role user_role;
  granter_role user_role;
BEGIN
  SELECT role INTO grantee_role FROM app_user WHERE user_id = NEW.user_id;
  SELECT role INTO granter_role FROM app_user WHERE user_id = NEW.granted_by;
  IF grantee_role NOT IN ('GOV', 'MANAGER') THEN
    RAISE EXCEPTION '권한은 지자체 담당자(GOV)·상인회 매니저(MANAGER)만 받을 수 있습니다 (받는 사람: %)', grantee_role;
  END IF;
  IF granter_role NOT IN ('ADMIN', 'SUPER_ADMIN') THEN
    RAISE EXCEPTION '권한은 관리자만 줄 수 있습니다 (주는 사람: %)', granter_role;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_check_access_grant
  BEFORE INSERT OR UPDATE OF user_id, granted_by ON access_grant
  FOR EACH ROW EXECUTE FUNCTION check_access_grant();

-- [Should] access_audit_log: 권한 변경 기록 (관리자 전원 열람, 고치기·지우기 불가)
CREATE TABLE access_audit_log (
  log_id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_id       UUID NOT NULL REFERENCES app_user(user_id) ON DELETE RESTRICT,   -- 누가
  action         audit_action NOT NULL,                                          -- 무엇을
  target_user_id UUID REFERENCES app_user(user_id) ON DELETE RESTRICT,           -- 누구에게
  grant_id       UUID REFERENCES access_grant(grant_id) ON DELETE RESTRICT,
  detail         JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()                              -- 언제
);
CREATE INDEX idx_audit_created ON access_audit_log (created_at DESC);

-- 규칙: 권한 변경 기록은 고치거나 지울 수 없음
CREATE FUNCTION block_audit_change() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION '권한 변경 기록(access_audit_log)은 고치거나 지울 수 없습니다';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_block_audit_change
  BEFORE UPDATE OR DELETE ON access_audit_log
  FOR EACH ROW EXECUTE FUNCTION block_audit_change();
CREATE TRIGGER trg_block_audit_truncate
  BEFORE TRUNCATE ON access_audit_log
  FOR EACH STATEMENT EXECUTE FUNCTION block_audit_change();

-- 뷰 v_user_scope: API가 이것 하나만 보고 화면·데이터를 거름
--   관리자·최고관리자 = 모든 시장·모든 메뉴, 나머지 = 살아 있는 권한만
CREATE VIEW v_user_scope AS
SELECT u.user_id, u.role, m.market_id, enum_range(NULL::grant_menu) AS menus
FROM app_user u CROSS JOIN market m
WHERE u.role IN ('ADMIN', 'SUPER_ADMIN') AND u.status = 'ACTIVE'
UNION ALL
SELECT g.user_id, u.role, g.market_id, g.menus
FROM access_grant g JOIN app_user u ON u.user_id = g.user_id
WHERE g.revoked_at IS NULL
  AND (g.expires_at IS NULL OR g.expires_at > now())
  AND u.status = 'ACTIVE';

-- 뷰 v_coin_balance: 코인 잔액 = coin_ledger 합계
CREATE VIEW v_coin_balance AS
SELECT user_id, COALESCE(SUM(delta), 0)::INTEGER AS balance
FROM coin_ledger
GROUP BY user_id;
