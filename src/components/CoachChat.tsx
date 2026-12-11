/**
 * Czat z trenerem AI w aplikacji (K39–K42, tylko PWA z zapisaną konfiguracją):
 * pływający przycisk z licznikiem nieprzeczytanych i arkusz od dołu.
 * Wiadomości to czysty tekst (ChatMessageText). Objawy alarmowe → lokalna
 * ramka „112” zanim cokolwiek pójdzie do trenera, także gdy jest offline.
 */
import React, { useEffect, useRef, useState } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text } from "@/components/ui";
import { Icon } from "@/components/Icon";
import { ChatMessageText } from "@/components/ChatMessageText";
import { useTheme, Spacing, Radius } from "@/theme";
import {
  CHAT_MAX_LEN,
  chatLength,
  cleanChatInput,
  isValidChatText,
  redFlagHint,
  type ChatOutboxItem,
} from "@/lib/coach-core";
import {
  coachSupported,
  retryCoachChat,
  sendCoachChat,
  setCoachChatOpen,
  useCoachChat,
  useCoachChatUnread,
  useCoachConfigured,
} from "@/lib/coach-sync";

const QUICK = [
  "Boli mnie…",
  "Słaby dzień",
  "Za lekko",
  "Za ciężko",
  "Co dalej?",
];
const RED_FLAG_TEXT =
  "Ból w klatce, duszność, zawroty lub omdlenie: przerwij trening. W nagłym przypadku dzwoń 112.";

/** Wysokość klawiatury iOS w PWA (visualViewport); natywnie 0. */
function useKeyboardInset(): number {
  const [inset, setInset] = useState(0);
  useEffect(() => {
    const vv = typeof window !== "undefined" ? window.visualViewport : null;
    if (!vv) return;
    const update = () =>
      setInset(
        Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)),
      );
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    update();
    return () => {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
    };
  }, []);
  return inset;
}

/**
 * Przycisk „Czat z trenerem AI”. `fab` = pływający w prawym dolnym rogu (`bottom` = odstęp od dołu
 * ekranu); `header` = 44 pt w górnym pasku — na ekranie treningu, żeby nie zasłaniał ✓ serii (K39).
 */
export function CoachChatFab({
  bottom = Spacing.lg,
  variant = "fab",
}: {
  bottom?: number;
  variant?: "fab" | "header";
}) {
  const configured = useCoachConfigured();
  const unread = useCoachChatUnread();
  const insets = useSafeAreaInsets();
  const { c } = useTheme();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    setCoachChatOpen(true);
    return () => setCoachChatOpen(false);
  }, [open]);

  if (!coachSupported || !configured) return null;
  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel="Czat z trenerem AI"
        accessibilityHint={unread ? `Nieprzeczytane: ${unread}` : undefined}
        style={({ pressed }) =>
          variant === "header"
            ? [
                styles.headerBtn,
                { backgroundColor: c.surface, opacity: pressed ? 0.7 : 1 },
              ]
            : [
                styles.fab,
                {
                  bottom: bottom + insets.bottom,
                  right: Spacing.lg + insets.right,
                  backgroundColor: c.primary,
                  opacity: pressed ? 0.85 : 1,
                },
              ]
        }
      >
        <Icon
          name="chatbubbles"
          size={variant === "header" ? 22 : 26}
          color={variant === "header" ? c.primary : c.onPrimary}
        />
        {unread > 0 ? (
          <View
            style={[
              styles.badge,
              { backgroundColor: c.danger, borderColor: c.bg },
            ]}
          >
            <Text variant="caption" weight="800" color="#FFFFFF">
              {unread > 9 ? "9+" : unread}
            </Text>
          </View>
        ) : null}
      </Pressable>
      {open ? <CoachChatSheet onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function CoachChatSheet({ onClose }: { onClose: () => void }) {
  const { store, pending, trainer, rateLimited } = useCoachChat();
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardInset();
  const { c } = useTheme();
  const [draft, setDraft] = useState("");
  const [flagged, setFlagged] = useState(false);
  const [full, setFull] = useState(false);
  const input = useRef<TextInput>(null);
  const scroll = useRef<ScrollView>(null);

  // „online” tylko po GET /v1/chat z trainer.online === true; brak odpowiedzi czatu = niedostępny.
  const offline = trainer?.online !== true;
  const unavailable = trainer === null;
  const length = chatLength(draft);
  const canSend = isValidChatText(draft) && !offline;
  const showFlag = flagged || redFlagHint(draft);

  const send = (text: string) => {
    if (!isValidChatText(text) || offline) return;
    if (redFlagHint(text)) setFlagged(true);
    const r = sendCoachChat(text);
    setFull(r === "full");
    if (r === "ok") setDraft("");
  };

  const quick = (q: string) => {
    if (q.endsWith("…")) {
      setDraft((d) => (d ? `${d.trimEnd()} ` : "") + q.slice(0, -1) + " ");
      input.current?.focus();
    } else send(q);
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityLabel="Zamknij czat"
        />
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: c.surface,
              borderColor: c.border,
              paddingBottom: Math.max(insets.bottom, keyboard) + Spacing.md,
              marginTop: insets.top + Spacing.xl,
            },
          ]}
        >
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text variant="heading" accessibilityRole="header">
                Trener AI · {offline ? "offline" : "online"}
              </Text>
              <Text variant="caption" color={c.textMuted}>
                Rozmawiasz z AI — to nie lekarz ani trener.
              </Text>
            </View>
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Zamknij czat"
              style={styles.iconBtn}
            >
              <Icon name="close" size={24} />
            </Pressable>
          </View>

          {offline ? (
            <View
              style={[
                styles.notice,
                { backgroundColor: c.surfaceAlt, borderColor: c.border },
              ]}
            >
              <Text variant="label" color={c.textSecondary}>
                {unavailable
                  ? "Czat niedostępny — trener offline. Spróbuj, gdy trener prowadzi trening."
                  : "Trener offline — czat działa, gdy trener prowadzi trening."}
              </Text>
            </View>
          ) : null}

          <ScrollView
            ref={scroll}
            style={styles.thread}
            contentContainerStyle={{
              gap: Spacing.sm,
              paddingVertical: Spacing.sm,
            }}
            onContentSizeChange={() =>
              scroll.current?.scrollToEnd({ animated: false })
            }
            keyboardShouldPersistTaps="handled"
          >
            {store.messages.length === 0 && pending.length === 0 ? (
              <Text
                variant="label"
                color={c.textMuted}
                center
                style={{ marginTop: Spacing.lg }}
              >
                Napisz, jak idzie trening — trener odpowie tutaj.
              </Text>
            ) : null}
            {store.messages.map((m) => (
              <Bubble key={m.seq} mine={m.from === "user"} text={m.text} />
            ))}
            {pending.map((p) => (
              <PendingBubble key={p.clientId} item={p} />
            ))}
          </ScrollView>

          {showFlag ? (
            <View
              style={[
                styles.flag,
                { borderColor: c.danger, backgroundColor: c.surfaceAlt },
              ]}
              accessibilityRole="alert"
              accessibilityLiveRegion="assertive"
            >
              <Icon name="warning" size={20} color={c.danger} />
              <Text
                variant="label"
                weight="700"
                color={c.text}
                style={{ flex: 1 }}
              >
                {RED_FLAG_TEXT}
              </Text>
            </View>
          ) : null}
          {rateLimited ? (
            <Text variant="caption" color={c.warning}>
              Za dużo wiadomości naraz — wyślemy za chwilę.
            </Text>
          ) : null}
          {full ? (
            <Text variant="caption" color={c.warning}>
              Kolejka pełna — poczekaj, aż wyjdą poprzednie wiadomości.
            </Text>
          ) : null}

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: Spacing.sm }}
            keyboardShouldPersistTaps="handled"
          >
            {QUICK.map((q) => {
              const disabled = !q.endsWith("…") && offline;
              return (
                <Pressable
                  key={q}
                  onPress={() => quick(q)}
                  disabled={disabled}
                  accessibilityRole="button"
                  accessibilityState={{ disabled }}
                  style={[
                    styles.chip,
                    {
                      borderColor: c.border,
                      backgroundColor: c.surfaceAlt,
                      opacity: disabled ? 0.45 : 1,
                    },
                  ]}
                >
                  <Text variant="label" weight="700" color={c.text}>
                    {q}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <View style={styles.inputRow}>
            <View style={{ flex: 1 }}>
              <TextInput
                ref={input}
                value={draft}
                onChangeText={(t) => setDraft(cleanChatInput(t))}
                placeholder="Wiadomość do trenera…"
                placeholderTextColor={c.textMuted}
                multiline
                accessibilityLabel="Wiadomość do trenera"
                style={[
                  styles.input,
                  {
                    color: c.text,
                    backgroundColor: c.inputBg,
                    borderColor: c.border,
                  },
                ]}
              />
              <Text
                variant="caption"
                color={length > CHAT_MAX_LEN ? c.danger : c.textMuted}
                style={{ alignSelf: "flex-end" }}
              >
                {length}/{CHAT_MAX_LEN}
              </Text>
            </View>
            <Pressable
              onPress={() => send(draft)}
              disabled={!canSend}
              accessibilityRole="button"
              accessibilityLabel="Wyślij"
              accessibilityState={{ disabled: !canSend }}
              style={[
                styles.send,
                { backgroundColor: canSend ? c.primary : c.surfaceAlt },
              ]}
            >
              <Text
                variant="label"
                weight="800"
                color={canSend ? c.onPrimary : c.textMuted}
              >
                Wyślij
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

function Bubble({
  mine,
  text,
  children,
}: {
  mine: boolean;
  text: string;
  children?: React.ReactNode;
}) {
  const { c } = useTheme();
  return (
    <View
      style={[
        styles.bubble,
        mine
          ? { alignSelf: "flex-end", backgroundColor: c.primaryMuted }
          : {
              alignSelf: "flex-start",
              backgroundColor: c.surfaceAlt,
              borderColor: c.border,
              borderWidth: StyleSheet.hairlineWidth,
            },
      ]}
    >
      {!mine ? (
        <Text variant="caption" weight="800" color={c.primary}>
          Trener AI
        </Text>
      ) : null}
      <ChatMessageText text={text} color={c.text} />
      {children}
    </View>
  );
}

function PendingBubble({ item }: { item: ChatOutboxItem }) {
  const { c } = useTheme();
  const status = !item.failed
    ? "Wysyłanie…"
    : item.failed === "offline"
      ? "Nie wysłano — trener offline"
      : "Nie wysłano";
  return (
    <Bubble mine text={item.text}>
      <View style={styles.pendingRow}>
        <Text variant="caption" color={item.failed ? c.danger : c.textMuted}>
          {status}
        </Text>
        {item.failed ? (
          <Pressable
            onPress={() => retryCoachChat(item.clientId)}
            accessibilityRole="button"
            accessibilityLabel="Ponów wysłanie"
            style={styles.retry}
          >
            <Text variant="label" weight="800" color={c.primary}>
              Ponów
            </Text>
          </Pressable>
        ) : null}
      </View>
    </Bubble>
  );
}

const styles = StyleSheet.create({
  fab: {
    position: "absolute",
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOpacity: 0.3,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  headerBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  badge: {
    position: "absolute",
    top: -4,
    right: -4,
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    paddingHorizontal: 5,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  backdrop: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(0,0,0,0.5)",
  },
  sheet: {
    maxHeight: "100%",
    flexShrink: 1,
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
    gap: Spacing.sm,
  },
  header: { flexDirection: "row", alignItems: "center", gap: Spacing.sm },
  iconBtn: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  notice: { borderWidth: 1, borderRadius: Radius.md, padding: Spacing.sm },
  thread: { flexGrow: 0, flexShrink: 1, minHeight: 160 },
  bubble: {
    maxWidth: "85%",
    borderRadius: Radius.lg,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    gap: 2,
  },
  pendingRow: { flexDirection: "row", alignItems: "center", gap: Spacing.sm },
  retry: {
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: Spacing.sm,
  },
  flag: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    borderWidth: 2,
    borderRadius: Radius.md,
    padding: Spacing.md,
  },
  chip: {
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.pill,
    borderWidth: 1,
  },
  inputRow: { flexDirection: "row", alignItems: "flex-start", gap: Spacing.sm },
  input: {
    minHeight: 44,
    maxHeight: 120,
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: 10,
    fontSize: 16,
  },
  send: {
    minHeight: 44,
    minWidth: 72,
    borderRadius: Radius.md,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: Spacing.md,
  },
});
