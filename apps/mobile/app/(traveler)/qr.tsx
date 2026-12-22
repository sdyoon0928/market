// SC-08 QR 인증 (탭4) — 점포에 붙은 QR을 찍어 방문을 인증함 (FR-041·042)
// 흐름(P3): 찍기 또는 주소 입력 → 서버 확인 → 인증 완료 화면(visit-done)
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Linking, StyleSheet, TextInput, View } from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import { useIsFocused, useRouter } from "expo-router";
import { ApiError } from "@/api/client";
import { setLastVisit, verifyVisit } from "@/api/visits";
import { AppText, Button, Screen } from "@/components";
import { colors, radius, spacing, textStyles } from "@/theme";

const RETRY_MS = 2500; // 잘못된 QR을 찍은 뒤 다시 찍을 수 있을 때까지 (같은 안내가 계속 뜨지 않게)

export default function QrScreen() {
  const router = useRouter();
  const focused = useIsFocused(); // 다른 탭이나 화면을 보는 동안은 카메라를 끔
  const [permission, askPermission] = useCameraPermissions();

  const [checking, setChecking] = useState(false); // 서버에 확인하는 중
  const [message, setMessage] = useState<string | null>(null);
  const [typing, setTyping] = useState(false); // [주소로 열기]를 눌러 입력칸을 연 상태
  const [address, setAddress] = useState("");

  // 카메라는 같은 QR을 1초에 여러 번 읽으므로 한 번만 처리하도록 잠금
  const locked = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // 화면에 다시 들어오면 새로 찍을 수 있게 풀고, 나가면 안내를 지움
  useEffect(() => {
    if (focused) locked.current = false;
    else setMessage(null);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [focused]);

  const verify = async (code: string, method: "QR" | "URL") => {
    if (locked.current || !code.trim()) return;
    locked.current = true;
    setChecking(true);
    setMessage(null);
    try {
      setLastVisit(await verifyVisit(code, method));
      setTyping(false);
      setAddress("");
      router.push("/visit-done"); // 돌아올 때 위 useEffect가 잠금을 풂
    } catch (e) {
      const wrong = e instanceof ApiError && (e.status === 404 || e.status === 422);
      setMessage(
        wrong
          ? "유효하지 않은 QR이에요. 장따라 점포 QR인지 확인해 주세요."
          : "서버에 연결하지 못했어요. 잠시 뒤 다시 찍어 주세요.",
      );
      // 직접 입력은 바로 다시 할 수 있고, 카메라는 잠깐 쉬었다 다시 읽음
      if (method === "URL") locked.current = false;
      else timer.current = setTimeout(() => (locked.current = false), RETRY_MS);
    } finally {
      setChecking(false);
    }
  };

  return (
    <Screen title="QR 인증">
      <KeyboardAvoidingView style={styles.fill} behavior="padding">
        <View style={styles.camera}>
          {focused && permission?.granted && (
            <CameraView
              style={StyleSheet.absoluteFill}
              facing="back"
              barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
              onBarcodeScanned={({ data }) => void verify(data, "QR")}
            />
          )}
          {permission && !permission.granted ? (
            // 카메라를 아직 허용하지 않음
            <View style={styles.permission}>
              <AppText variant="body16Medium" color={colors.text.onBrand} style={styles.centerText}>
                점포 QR을 찍으려면 카메라가 필요해요
              </AppText>
              {permission.canAskAgain ? (
                <Button label="카메라 허용하기" variant="accent" onPress={() => void askPermission()} />
              ) : (
                // 거절한 뒤에는 앱에서 다시 물을 수 없어 휴대폰 설정으로 안내
                <Button label="휴대폰 설정 열기" variant="accent" onPress={() => void Linking.openSettings()} />
              )}
            </View>
          ) : (
            <>
              <View style={styles.frame}>
                {checking && <ActivityIndicator size="large" color={colors.bg.accent} />}
              </View>
              <AppText variant="body16Medium" color={colors.text.onBrand} style={styles.guide}>
                {checking ? "확인하는 중이에요" : "점포에 붙은 QR을 네모 안에 맞춰 주세요"}
              </AppText>
            </>
          )}
        </View>

        <View style={styles.bottom}>
          {message && (
            <AppText variant="body16Medium" color={colors.status.early.fg} accessibilityLiveRegion="polite">
              {message}
            </AppText>
          )}
          {typing ? (
            <>
              <AppText variant="caption13" color={colors.text.secondary}>
                QR 아래 주소에서 q/ 뒤의 10자리를 적어 주세요.
              </AppText>
              <View style={styles.typeRow}>
                <TextInput
                  style={styles.input}
                  value={address}
                  onChangeText={setAddress}
                  onSubmitEditing={() => void verify(address, "URL")}
                  submitBehavior="submit"
                  autoFocus
                  autoCapitalize="none"
                  autoCorrect={false}
                  maxLength={300}
                  placeholder="예: abcd2345ef"
                  placeholderTextColor={colors.text.secondary}
                  accessibilityLabel="QR 주소 입력"
                />
                <Button
                  label="인증하기"
                  disabled={!address.trim() || checking}
                  onPress={() => void verify(address, "URL")}
                />
              </View>
            </>
          ) : (
            <>
              <AppText variant="caption13" color={colors.text.secondary}>
                인식이 안 되면 QR 아래 주소를 직접 입력해도 인증돼요.
              </AppText>
              <Button label="주소로 열기" variant="secondary" fullWidth onPress={() => setTyping(true)} />
            </>
          )}
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  centerText: { textAlign: "center" },
  camera: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xxl,
    overflow: "hidden",
    backgroundColor: colors.text.primary, // 카메라가 켜지기 전 어두운 바탕
  },
  permission: { alignItems: "center", gap: spacing.lg, padding: spacing.xxl },
  frame: {
    width: 240, // Figma 값 240, 테두리 4, 모서리 24
    height: 240,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 4,
    borderColor: colors.bg.accent,
    borderRadius: 24,
  },
  // 밝은 곳에서도 글자가 보이게 어두운 바탕을 깔아 줌
  guide: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    overflow: "hidden",
    backgroundColor: colors.bg.overlay,
    borderRadius: radius.md,
  },
  bottom: { gap: 10, padding: spacing.lg, backgroundColor: colors.bg.canvas },
  typeRow: { flexDirection: "row", gap: spacing.sm },
  input: {
    ...textStyles.body16,
    lineHeight: undefined, // 아이폰에서 입력 글자가 위로 치우치지 않게 줄 높이는 뺌
    flex: 1,
    minWidth: 0,
    paddingHorizontal: spacing.md,
    color: colors.text.primary,
    backgroundColor: colors.bg.surface,
    borderWidth: 1,
    borderColor: colors.border.strong,
    borderRadius: radius.md,
  },
});
