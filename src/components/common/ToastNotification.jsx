/**
 * ToastNotification — professional notification card with swipe-up to dismiss
 */

import React, { useEffect, useRef } from 'react';
import {
  Animated,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';

// ── Public constants ────────────────────────────────────────────────────────

export const TOAST_TYPE = {
  SUCCESS: 'SUCCESS',
  ERROR:   'ERROR',
  WARNING: 'WARNING',
  INFO:    'INFO',
};

// ── Icons ───────────────────────────────────────────────────────────────────

const SuccessIcon = () => (
  <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
    <Circle cx="12" cy="12" r="10" fill="#22C55E" />
    <Path d="M8 12L11 15L16 9" stroke="#fff" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

const ErrorIcon = () => (
  <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
    <Circle cx="12" cy="12" r="10" fill="#EF4444" />
    <Line x1="15" y1="9" x2="9" y2="15" stroke="#fff" strokeWidth={2} strokeLinecap="round" />
    <Line x1="9" y1="9" x2="15" y2="15" stroke="#fff" strokeWidth={2} strokeLinecap="round" />
  </Svg>
);

const WarningIcon = () => (
  <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
    <Path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" fill="#F59E0B" />
    <Line x1="12" y1="9" x2="12" y2="13" stroke="#fff" strokeWidth={2} strokeLinecap="round" />
    <Circle cx="12" cy="17" r="1" fill="#fff" />
  </Svg>
);

const InfoIcon = () => (
  <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
    <Circle cx="12" cy="12" r="10" fill="#3B82F6" />
    <Line x1="12" y1="8" x2="12" y2="12" stroke="#fff" strokeWidth={2} strokeLinecap="round" />
    <Circle cx="12" cy="16" r="1" fill="#fff" />
  </Svg>
);

const CloseIcon = () => (
  <Svg width={15} height={15} viewBox="0 0 24 24" fill="none">
    <Line x1="18" y1="6" x2="6" y2="18" stroke="#9CA3AF" strokeWidth={2} strokeLinecap="round" />
    <Line x1="6" y1="6" x2="18" y2="18" stroke="#9CA3AF" strokeWidth={2} strokeLinecap="round" />
  </Svg>
);

// ── Config ──────────────────────────────────────────────────────────────────

const CONFIG = {
  [TOAST_TYPE.SUCCESS]: { accent: '#22C55E', Icon: SuccessIcon },
  [TOAST_TYPE.ERROR]:   { accent: '#EF4444', Icon: ErrorIcon },
  [TOAST_TYPE.WARNING]: { accent: '#F59E0B', Icon: WarningIcon },
  [TOAST_TYPE.INFO]:    { accent: '#3B82F6', Icon: InfoIcon },
};

// ── Component ───────────────────────────────────────────────────────────────

const ToastNotification = ({
  visible,
  type = TOAST_TYPE.SUCCESS,
  message,
  title,
  duration = 3500,
  onHide,
}) => {
  const translateY = useRef(new Animated.Value(-130)).current;
  const opacity    = useRef(new Animated.Value(0)).current;
  const dragY      = useRef(new Animated.Value(0)).current;
  const isVisible  = useRef(false);
  const autoTimer  = useRef(null);

  const { accent, Icon } = CONFIG[type] ?? CONFIG[TOAST_TYPE.INFO];

  const dismiss = () => {
    clearTimeout(autoTimer.current);
    Animated.parallel([
      Animated.timing(translateY, { toValue: -150, duration: 220, useNativeDriver: true }),
      Animated.timing(opacity,    { toValue: 0,    duration: 180, useNativeDriver: true }),
    ]).start(() => {
      dragY.setValue(0);
      isVisible.current = false;
      onHide?.();
    });
  };

  useEffect(() => {
    if (visible) {
      if (!isVisible.current) {
        isVisible.current = true;
        translateY.setValue(-130);
        dragY.setValue(0);
        opacity.setValue(0);
        Animated.parallel([
          Animated.spring(translateY, { toValue: 0, useNativeDriver: true, friction: 9, tension: 60 }),
          Animated.timing(opacity, { toValue: 1, duration: 220, useNativeDriver: true }),
        ]).start();
      }
      // A new message replaces the current one and gets its full display time.
      autoTimer.current = setTimeout(dismiss, duration);
    } else if (isVisible.current) {
      dismiss();
    }
    return () => clearTimeout(autoTimer.current);
  }, [visible, message, type, duration]);

  // Swipe-up to dismiss
  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, { dy }) => dy < -4,
      onPanResponderMove: (_, { dy }) => {
        if (dy < 0) dragY.setValue(dy);
      },
      onPanResponderRelease: (_, { dy, vy }) => {
        if (dy < -30 || vy < -0.5) {
          dismiss();
        } else {
          Animated.spring(dragY, { toValue: 0, useNativeDriver: true, friction: 8, tension: 80 }).start();
        }
      },
    }),
  ).current;

  if (!visible && !isVisible.current) return null;

  const topOffset = Platform.select({ ios: 54, android: 36, web: 20, default: 44 });

  return (
    <Animated.View
      {...panResponder.panHandlers}
      style={[
        styles.wrapper,
        { top: topOffset, opacity, transform: [{ translateY }, { translateY: dragY }] },
      ]}
    >
      {/* Left accent bar */}
      <View style={[styles.accentBar, { backgroundColor: accent }]} />

      {/* Body */}
      <View style={styles.body}>
        <View style={styles.iconWrap}>
          <Icon />
        </View>
        <View style={styles.textWrap}>
          {!!title && <Text style={styles.title} numberOfLines={1}>{title}</Text>}
          <Text style={styles.message} numberOfLines={3}>{message}</Text>
        </View>
        <Pressable onPress={dismiss} hitSlop={12} style={styles.closeBtn}>
          <CloseIcon />
        </Pressable>
      </View>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    left: 16,
    right: 16,
    zIndex: 99999,
    elevation: 999,
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'stretch',
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.14,
        shadowRadius: 18,
      },
      android: { elevation: 12 },
      web: { boxShadow: '0 6px 24px rgba(0,0,0,0.13)' },
    }),
  },
  accentBar: {
    width: 4,
    alignSelf: 'stretch',
  },
  body: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 14,
    gap: 12,
  },
  iconWrap: {
    width: 22,
    alignItems: 'center',
  },
  textWrap: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontSize: 14,
    fontWeight: '700',
    color: '#111827',
    letterSpacing: -0.1,
  },
  message: {
    fontSize: 13,
    fontWeight: '400',
    color: '#374151',
    lineHeight: 19,
  },
  closeBtn: {
    padding: 4,
    marginLeft: 4,
  },
});

export default ToastNotification;
