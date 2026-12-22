// 부품 모음 (개발용) — Figma 02_디자인시스템 '컴포넌트 원본'과 같은 순서로 모두 보여 줌
// 새 부품을 만들거나 고치면 여기서 Figma와 나란히 비교해 확인합니다.
import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import {
  AppHeader,
  AppText,
  Badge,
  Button,
  ChatBubble,
  CourseEditBar,
  MerchantTabBar,
  MerchantTile,
  StampChip,
  StatusChip,
  StoreCard,
  TabBar,
  type MerchantTab,
  type TravelerTab,
} from "@/components";
import { colors, spacing, textStyles, type TextStyleName } from "@/theme";

/** 섹션 제목 + 내용 */
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <AppText variant="heading18" color={colors.text.brand}>
        {title}
      </AppText>
      {children}
    </View>
  );
}

// 색 견본 (Figma 색 섹션과 같은 순서)
const SWATCHES: [string, string][] = [
  ["bg.brand", colors.bg.brand],
  ["bg.brandSubtle", colors.bg.brandSubtle],
  ["bg.accent", colors.bg.accent],
  ["bg.accentSubtle", colors.bg.accentSubtle],
  ["bg.canvas", colors.bg.canvas],
  ["bg.surface", colors.bg.surface],
  ["text.primary", colors.text.primary],
  ["text.secondary", colors.text.secondary],
  ["border.default", colors.border.default],
  ["could.bg", colors.could.bg],
];

export default function ComponentsScreen() {
  const [tab, setTab] = useState<TravelerTab>("schedule");
  const [mTab, setMTab] = useState<MerchantTab>("home");

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Section title="색">
        <View style={styles.wrap}>
          {SWATCHES.map(([name, hex]) => (
            <View key={name} style={styles.swatch}>
              <View style={[styles.swatchColor, { backgroundColor: hex }]} />
              <AppText variant="label12">{name}</AppText>
              <AppText variant="label12" color={colors.text.secondary}>
                {hex}
              </AppText>
            </View>
          ))}
        </View>
      </Section>

      <Section title="글자 스타일 9개">
        {(Object.keys(textStyles) as TextStyleName[]).map((k) => (
          <AppText key={k} variant={k}>
            {k} · 오늘 저녁, 대인시장 어때요?
          </AppText>
        ))}
      </Section>

      <Section title="Button (M 여행자 · L 상인)">
        <View style={styles.row}>
          <Button label="코스 만들기" />
          <Button label="코스 만들기" variant="accent" />
        </View>
        <View style={styles.row}>
          <Button label="코스 만들기" variant="secondary" />
          <Button label="코스 만들기" variant="ghost" />
        </View>
        <Button label="코스 만들기" size="L" fullWidth />
        <Button label="코스 만들기" size="L" variant="accent" fullWidth />
        <Button label="코스 만들기" size="L" variant="secondary" fullWidth />
      </Section>

      <Section title="StatusChip · Badge">
        <View style={styles.wrap}>
          <StatusChip status="open" />
          <StatusChip status="early" />
          <StatusChip status="late" />
          <StatusChip status="off" />
          <StatusChip status="check" />
        </View>
        <View style={styles.wrap}>
          <Badge type="장날" />
          <Badge type="택배 가능" />
          <Badge type="축제" />
          <Badge type="방문 인증" />
          <Badge type="Could" />
        </View>
      </Section>

      <Section title="StoreCard">
        <StoreCard
          name="순자네 전집"
          status="open"
          badges={["장날", "방문 인증"]}
          menu="대표 메뉴 모둠전 · 1만 원 · 카드·온누리"
          hours="평소 07:00–19:00 · 대인시장 2동"
        />
        <CourseEditBar position="first" />
        <CourseEditBar position="middle" />
        <CourseEditBar position="last" />
      </Section>

      <Section title="ChatBubble">
        <ChatBubble sender="traveler" text="금요일 저녁 송정역 도착, 애인이랑 야시장 가고 싶어요" />
        <ChatBubble sender="ai" text="좋아요! 저녁 7시 대인시장 코스로 만들어 볼게요." />
      </Section>

      <Section title="StampChip">
        <View style={styles.wrap}>
          <StampChip market="1913송정역" />
          <StampChip market="대인" />
          <StampChip market="말바우" />
          <StampChip market="양동" />
          <StampChip market="기본" />
        </View>
      </Section>

      <Section title="MerchantTile (상인 빠른 화면 SC-28)">
        <View style={styles.row}>
          <MerchantTile status="normal" />
          <MerchantTile status="early" />
        </View>
        <View style={styles.row}>
          <MerchantTile status="late" />
          <MerchantTile status="off" />
        </View>
      </Section>

      <Section title="AppHeader · TabBar · MerchantTabBar">
        <View style={styles.frame}>
          <AppHeader title="화면 제목" onBack={() => {}} />
          <AppHeader title="화면 제목" />
          <TabBar active={tab} onChange={setTab} />
          <MerchantTabBar active={mTab} onChange={setMTab} />
        </View>
      </Section>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg.canvas },
  content: { padding: spacing.lg, gap: spacing.xxxl, maxWidth: 420, width: "100%", alignSelf: "center" },
  section: { gap: spacing.md },
  row: { flexDirection: "row", gap: spacing.md, alignItems: "center" },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  swatch: { width: 110, gap: 2 },
  swatchColor: { height: 40, borderRadius: 8, borderWidth: 1, borderColor: colors.border.default },
  // 탭바는 화면 폭 390 기준이라 바깥 여백을 없애고 보여 줌
  frame: { marginHorizontal: -spacing.lg, gap: spacing.sm },
});
