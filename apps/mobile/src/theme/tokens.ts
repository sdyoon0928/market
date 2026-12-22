// 장따라 AI 디자인 토큰 — Figma '02_디자인시스템 v1.0 (A. 쪽빛 밤시장)' 변수와 같은 값
// Figma 변수 이름 color/bg/brand → 여기서는 colors.bg.brand 처럼 같은 구조로 씁니다.
// 색을 바꿀 때는 Figma 변수와 이 파일을 함께 고치세요. 화면 코드에 색 코드(#...)를 직접 쓰지 않습니다.

export const colors = {
  // 배경
  bg: {
    brand: "#2B3A67", //        쪽빛 — 기본 버튼·선택된 탭
    brandSubtle: "#EEF0F7", //  쪽빛 옅게 — 선택 배경·택배 배지
    accent: "#F2B33D", //       등불 노랑 — 장날·혜택·쿠폰 (한 화면에 1~2곳만)
    accentSubtle: "#FDF5E3", // 등불 옅게 — 스탬프·축제 배지
    canvas: "#F7F3EA", //       한지 바탕 — 화면 바탕
    surface: "#FFFFFF", //      카드·탭바
    subtle: "#FBF9F4", //       카드 안 옅은 칸
    overlay: "#00000073", //    아래 시트 뒤 어두운 막 (Figma SC-06 바꾸기 후보 값, 변수 아님)
  },
  // 글자
  text: {
    primary: "#1F1D1A", //   본문
    secondary: "#6E685F", // 설명·꺼진 탭
    brand: "#2B3A67", //     쪽빛 글자(보조 버튼·켜진 탭)
    onBrand: "#FFFFFF", //   쪽빛 위 글자
    onAccent: "#6B4A06", //  노랑 위 글자
    disabled: "#B9B2A3",
  },
  // 선
  border: {
    default: "#ECE6D8", // 카드 테두리
    strong: "#B9B2A3", //  기본 스탬프 점선 등
    brand: "#2B3A67", //   보조 버튼 테두리
  },
  // 오늘 영업 상태 전용 색 (브랜드 색으로 상태를 표시하지 않음)
  status: {
    open: { bg: "#E8F4EC", fg: "#1D5134" }, //  영업 중·평소대로
    early: { bg: "#FDF0E1", fg: "#7A3C06" }, // 일찍 닫음
    late: { bg: "#EEF0F7", fg: "#2B3A67" }, //  늦게까지
    off: { bg: "#ECE6D8", fg: "#6E685F" }, //   오늘 쉼
    check: { bg: "#FBEAEA", fg: "#7E241A" }, // 확인 필요 (상인·관리자 화면 전용)
  },
  // Could 기능 표시
  could: { bg: "#E2F3F2", fg: "#0A5B5B" },
} as const;

// 간격 — Figma Spacing 변수 (xs 4 · sm 8 · md 12 · lg 16 · xl 20 · 2xl 24 · 3xl 32)
export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;

// 모서리 — Figma Radius 변수 (sm 6 배지 · md 10 버튼 · lg 16 카드·상인 버튼 · full 칩·원)
export const radius = {
  sm: 6,
  md: 10,
  lg: 16,
  full: 999,
} as const;

// 화면 기준 크기 — Figma 프레임 (여행자·상인 모바일 390×844, 관리자 PC 1440)
export const layout = {
  mobileWidth: 390,
  mobileHeight: 844,
  adminWidth: 1440,
  screenPadding: spacing.lg, // 화면 좌우 여백 16
} as const;
