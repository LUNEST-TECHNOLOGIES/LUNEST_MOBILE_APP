import React, { useEffect, useState } from "react";
import { Modal, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { WEB_ALERT_EVENT } from "../../lib/webAlertFix";

const WebAlertHost = () => {
  const [dialog, setDialog] = useState(null);

  useEffect(() => {
    if (Platform.OS !== "web" || typeof window === "undefined") return undefined;

    const handleAlert = (event) => setDialog(event.detail || null);
    window.addEventListener(WEB_ALERT_EVENT, handleAlert);
    return () => window.removeEventListener(WEB_ALERT_EVENT, handleAlert);
  }, []);

  if (Platform.OS !== "web" || !dialog) return null;

  const buttons = dialog.buttons.length > 0 ? dialog.buttons : [{ text: "OK" }];
  const dismiss = () => {
    setDialog(null);
    dialog.onDismiss?.();
  };

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      onRequestClose={dialog.cancelable ? dismiss : undefined}
    >
      <View style={styles.overlay}>
        {dialog.cancelable && <Pressable style={StyleSheet.absoluteFill} onPress={dismiss} />}
        <View style={styles.card} accessibilityRole="alert" accessibilityViewIsModal>
          {!!dialog.title && <Text style={styles.title}>{dialog.title}</Text>}
          {!!dialog.message && <Text style={styles.message}>{dialog.message}</Text>}
          <View style={[styles.actions, buttons.length > 2 && styles.stackedActions]}>
            {buttons.map((button, index) => {
              const isCancel = button.style === "cancel";
              const isDestructive = button.style === "destructive";
              return (
                <Pressable
                  key={`${button.text || "action"}-${index}`}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    styles.action,
                    isCancel && styles.cancelAction,
                    isDestructive && styles.destructiveAction,
                    buttons.length > 2 && styles.stackedAction,
                    pressed && styles.pressedAction,
                  ]}
                  onPress={() => {
                    setDialog(null);
                    button.onPress?.();
                  }}
                >
                  <Text
                    style={[
                      styles.actionText,
                      isCancel && styles.cancelText,
                      isDestructive && styles.destructiveText,
                    ]}
                  >
                    {button.text || "OK"}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
    backgroundColor: "rgba(15, 23, 42, 0.48)",
  },
  card: {
    width: "100%",
    maxWidth: 420,
    padding: 24,
    borderRadius: 24,
    backgroundColor: "#FFFFFF",
    shadowColor: "#010135",
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.18,
    shadowRadius: 24,
    elevation: 12,
  },
  title: {
    color: "#010135",
    fontSize: 18,
    fontWeight: "700",
    marginBottom: 8,
  },
  message: {
    color: "#475569",
    fontSize: 14,
    lineHeight: 21,
  },
  actions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    flexWrap: "wrap",
    gap: 10,
    marginTop: 24,
  },
  stackedActions: {
    flexDirection: "column-reverse",
  },
  action: {
    minWidth: 96,
    minHeight: 44,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#010135",
  },
  stackedAction: {
    width: "100%",
  },
  cancelAction: {
    backgroundColor: "#F1F5F9",
  },
  destructiveAction: {
    backgroundColor: "#FEF2F2",
  },
  actionText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },
  cancelText: {
    color: "#334155",
  },
  destructiveText: {
    color: "#B91C1C",
  },
  pressedAction: {
    opacity: 0.82,
    transform: [{ scale: 0.98 }],
  },
});

export default WebAlertHost;
