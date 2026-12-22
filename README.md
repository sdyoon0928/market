# 장따라 AI (길따라 장따라)

광주·전남 전통시장 안까지 안내하는 **AI 맞춤 여행 플래너** 모바일 앱 MVP입니다.
여행자는 챗봇과 대화해 오후·저녁 시장 코스를 받고, 점포 QR로 방문을 인증해 코인·쿠폰을 받습니다.
상인은 '오늘 영업 상태'와 가게 소식을 올리고, 인증 리뷰로 개선 요청을 받습니다.

> 2026년 7월 4인 팀 프로젝트 **길따라 장따라**를 2026년 11월부터 1인으로 다시 기획·개발하는 저장소입니다.

## 핵심 차별점

- **시장 안 점포 단위 코스**: 도시 단위 AI 플래너가 못 들어가는 시장 내부 점포까지 추천
- **QR 인증 피드백 루프**: 방문 인증 → 코인·쿠폰 → 인증 리뷰 → 상인 개선
- **헛걸음 방지**: 상인이 누르는 '오늘 영업 상태' + 장날 정보
- **역할별 화면**: 여행자(모바일) · 상인(큰 글씨 모바일) · 관리자(PC 웹)

## 기술 구성

- 모바일: Expo, React Native, TypeScript, Expo Router
- API: FastAPI, SQLAlchemy, Pydantic
- 데이터베이스: PostgreSQL 16 (+ pgvector, 추천 검색용)
- 로컬/배포: Docker Compose → NAVER Cloud Platform Server

## 폴더 구조

```text
apps/
  mobile/            Expo 모바일 앱
  api/               FastAPI 백엔드
docs/solo_mvp/       기획·설계 문서 (아래 '문서 목록')
infra/               배포 환경 예시
data/                DB에 넣을 원본 파일 (GitHub에는 안내만)
scripts/             데이터 적재 스크립트 위치
작업로그_장따라AI.md   버전별 작업 기록 · 최신 파일 목록 · 다음 할 일 (작업 전에 먼저 읽기)
```

## 문서 목록 (`docs/solo_mvp/`)

| 문서 | 내용 | 시기 |
|---|---|---|
| `ERD_v2.3.md` | 최신 ERD 설명 — 테이블 28개, DB 규칙, 권한 구조 | 2026-12 |
| `schema_v2.3.sql` | 최신 DB 스키마 (PostgreSQL 16 + pgvector, v2.2에 오전 코스 값 추가) | 2026-12 |
| `erd_v2.3.mmd` | ERD 그림 원본 (Mermaid) | 2026-12 |
| `시장조사_2026-11.md` | 시장·정책·경쟁 서비스 조사, 점포 정보 수집의 어려움 | 2026-11 |
| `타깃_페르소나_2026-11.md` | 타깃 정의, 페르소나 2명(여행자·상인), 가설 H1~H5 | 2026-11 |
| `시간대별수요조사_2026-11.md` | 시간대별 고객층, 저녁 영업 베네핏, 광주 시장 방문객 | 2026-11 |
| `상권분석_업종비교_2026-11.md` | 소상공인365 상권분석 — 4개 시장 업종별 비교 | 2026-11 |
| `PRD.md`, `schema.sql`, `erd.mmd`, `screen_flow.mmd` 등 | 10월 첫 MVP 기준 문서 (참고용) | 2026-10 |

### 저장소에 없는 파일 (따로 보관)

- PRD 엑셀 v3.3, PRD 문서형 v3.3, 사업계획서 v2.8 (엑셀·워드) — GitHub에 올리지 않음(`.gitignore`), 로컬 `docs/solo_mvp`에만 보관
- 화면설계: Figma `길따라장따라_화면설계` (v3.0, 디자인시스템 'A. 쪽빛 밤시장')
- 정보공개청구 회신 자료 — 개인정보가 있을 수 있어 저장소에 올리지 않음

## 빠른 시작

1. `.env.example`을 `.env`로 복사합니다.
2. API와 DB를 실행합니다: `docker compose up --build`
   - 예전(10월 스키마)에 한 번이라도 실행했다면 먼저 `docker compose down -v`로 옛 DB를 지웁니다 (**DB 데이터가 모두 삭제**됨). 새 스키마는 DB가 비어 있을 때만 적용됩니다.
3. 시장·점포 데이터를 넣습니다 (처음 한 번): `docker compose exec api python -m app.tools.load_data` — 파일 준비는 `data/README.md`
4. 점포 QR을 만듭니다: `docker compose exec api python -m app.tools.make_qr` → `apps/api/out/점포QR.html`
   - 실제 가게에 붙일 QR은 `.env`의 `QR_SECRET`을 먼저 바꾸고 만듭니다. 나중에 바꾸면 인쇄한 QR을 못 쓰게 됩니다.
5. 모바일 앱을 실행합니다: `cd apps/mobile && npm install && npm run start`
6. 실제 휴대폰에서는 PC와 **같은 Wi-Fi**에 연결하고 Expo Go로 QR을 찍습니다. 서버 주소는 앱이 PC 주소로 자동으로 맞춥니다.
   - 연결이 안 되면 Windows 방화벽에서 8000번 포트(API)를 허용했는지 확인합니다. 주소를 직접 정하려면 `apps/mobile/.env`에 `EXPO_PUBLIC_API_URL`을 적습니다.

API 문서: `http://localhost:8000/docs`  
상태 확인: `http://localhost:8000/api/v1/health`

## 현재 구현 범위

- 모바일: 여행자 5탭·상인 4탭 틀, 챗봇(SC-05)·코스 결과(SC-06) — 실제 점포로 만든 코스를 서버에서 받아 보여 줌, 점포 미니 홈(SC-22, 카카오맵 연결), QR 인증(SC-08), 인증 리뷰(SC-19), 나머지 화면은 자리만 있음
- FastAPI 상태 확인 · 시장 목록 · 코스 추천(`POST /api/v1/courses/recommend`) · 점포 상세(`GET /api/v1/places/{id}`) · 방문 인증(`POST /api/v1/visits`) · 인증 리뷰(`POST /api/v1/reviews`) API
  - 로그인 전까지는 휴대폰마다 임시 여행자 계정(`POST /api/v1/auth/guest`)으로 코인을 모음
  - 코스 추천은 아직 AI가 아니라 규칙(영업시간·휴무일·장날·거리)으로 만들고, 저장은 앱 메모리에만 됨
- PostgreSQL 16 + pgvector, 초기 스키마 자동 적용 (`schema_v2.3.sql`, 테이블 28개)
- DB 모델 28개 + 뷰 2개 (`apps/api/app/models.py`), 실제 DB와 비교하는 테스트 (`docker compose exec api pytest`)
- Docker 기반 로컬 개발 환경

## 다음 할 일

- [x] `docker-compose.yml`의 초기 스키마를 `schema_v2.3.sql`로 교체 (DB 이미지를 `pgvector/pgvector:pg16`으로)
- [x] `apps/api/app/models.py`를 ERD v2.3 기준으로 확장 (테이블 28개)
- [x] 시장·점포 데이터 넣기 (`data/README.md` 참고)
- [x] 코스 추천 API를 만들어 앱의 예시 점포를 실제 점포로 교체
- [x] 점포 상세 조회 API와 점포 미니 홈
- [ ] 챗봇·코스 저장 API(로그인 뒤)
- [x] `apps/mobile` 임시 색을 디자인시스템 토큰(theme.ts)으로 교체
- [ ] 챗봇 코스 추천(RAG + pgvector), 코인 지갑·쿠폰, 카카오 로그인 구현

## Cursor 사용

Cursor에서 이 저장소 루트를 열고 `.cursor/rules/project.mdc`의 규칙을 기준으로 작업합니다.

---
AICA 인공지능융합사업단 | 인공지능사관학교 AI서비스 기획반
