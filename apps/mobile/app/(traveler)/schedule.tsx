// SC-10 일정표 — 저장한 코스 목록 + 새 코스 만들기 (날짜별 화면은 다음 단계에서 Figma대로)
import { useState } from "react";
import { useRouter } from "expo-router";
import { Pressable, ScrollView, StyleSheet } from "react-native";
import { AppText, Button, ComingSoon, Screen } from "@/components";
import { courseTitle, useCourse, type SavedCourse } from "@/features/course/CourseContext";
import { formatDate } from "@/features/course/logic";
import { UnsavedDialog } from "@/features/course/UnsavedDialog";
import { colors, radius, spacing } from "@/theme";

export default function ScheduleScreen() {
  const router = useRouter();
  const { trip, saved, openSaved, setChatIntent } = useCourse();
  const [waiting, setWaiting] = useState<SavedCourse | null>(null); // 저장 안내창 때문에 기다리는 일정

  const open = (item: SavedCourse) => {
    setWaiting(null);
    openSaved(item);
    router.push({ pathname: "/course", params: { slot: item.slot } });
  };

  const newCourse = () => {
    setChatIntent("new");
    router.navigate("/chat");
  };

  return (
    <Screen title="일정표">
      <ScrollView contentContainerStyle={styles.list}>
        <Button label="+ 새 코스 만들기" fullWidth onPress={newCourse} />
        {saved.length === 0 && (
          <ComingSoon code="SC-10" title="저장한 코스가 없어요" description="만든 코스를 저장하면 여기에 모여요." />
        )}
        {saved.map((item) => (
          <Pressable
            key={item.key}
            accessibilityRole="button"
            style={({ pressed }) => [styles.card, pressed && { opacity: 0.9 }]}
            // 다른 코스를 보다가 저장하지 않았으면 먼저 물어봄
            onPress={() => (trip && trip.unsaved.length > 0 ? setWaiting(item) : open(item))}
          >
            <AppText variant="heading18">{courseTitle(item.trip, item.slot)}</AppText>
            <AppText variant="caption13" color={colors.text.secondary}>
              {[formatDate(item.trip.travelDate), `${item.trip.conditions.hub} 도착`, item.trip.conditions.party].filter(Boolean).join(" · ")}
            </AppText>
            <AppText variant="caption13" color={colors.text.secondary}>
              {item.trip.slots[item.slot].market?.name} · {item.trip.courses[item.slot].map((s) => s.name).join(" → ")}
            </AppText>
          </Pressable>
        ))}
      </ScrollView>
      <UnsavedDialog
        visible={!!waiting}
        onContinue={() => waiting && open(waiting)}
        onCancel={() => setWaiting(null)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { flexGrow: 1, padding: spacing.lg, gap: spacing.md },
  card: {
    gap: spacing.xs,
    padding: spacing.lg,
    backgroundColor: colors.bg.surface,
    borderWidth: 1,
    borderColor: colors.border.default,
    borderRadius: radius.lg,
  },
});
