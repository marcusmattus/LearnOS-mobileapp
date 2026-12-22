/**
 * SplashScreen — opening animation then auth-aware routing.
 *
 * After the 2.2 s animation:
 *   signed-in   → Home (restore session)
 *   anonymous   → Login (first run / guest)
 *   unconfigured → Login (no Firebase — still show login UI gracefully)
 *   loading     → stay on Splash until auth resolves
 *
 * A tap always skips the wait and navigates immediately.
 */
import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Float, Pulse } from '../components/anim';
import { LogoMark } from '../components/Logo';
import { C, F } from '../theme';
import { useAuth } from '../auth/AuthContext';
import type { RootStackParamList } from '../navigation/types';

type Nav = NativeStackNavigationProp<RootStackParamList>;

/** The opening beat: pulsing rings around the mark, then routes based on auth state. */
export function SplashScreen() {
  const nav = useNavigation<Nav>();
  const { status } = useAuth();

  // Animated progress bar (0 → 1)
  const progress = useRef(new Animated.Value(0)).current;

  // Drive the bar to 70 % immediately, then to 100 % when auth resolves
  useEffect(() => {
    Animated.timing(progress, {
      toValue: 0.7,
      duration: 1600,
      easing: Easing.out(Easing.quad),
      useNativeDriver: false,
    }).start();
  }, [progress]);

  // Navigate when auth state is known (or after 2.4 s timeout)
  const navigate = useRef(() => {});
  navigate.current = () => {
    if (status === 'signed-in') {
      nav.replace('Home');
    } else {
      nav.replace('Login');
    }
  };

  useEffect(() => {
    if (status === 'loading') return; // wait
    // Quickly finish the bar then navigate
    Animated.timing(progress, {
      toValue: 1,
      duration: 300,
      easing: Easing.out(Easing.quad),
      useNativeDriver: false,
    }).start(() => navigate.current());
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  // Hard timeout — if auth never resolves in 4 s, just go to Login
  useEffect(() => {
    const id = setTimeout(() => navigate.current(), 4000);
    return () => clearTimeout(id);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const skip = () => navigate.current();

  const barWidth = progress.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] });

  return (
    <Pressable style={styles.root} onPress={skip}>
      <View pointerEvents="none" style={styles.center}>
        <Pulse duration={2600} style={styles.ringPos}>
          <View style={[styles.ring, styles.ringOuter]} />
        </Pulse>
        <Pulse duration={2600} delay={500} style={styles.ringPos}>
          <View style={[styles.ring, styles.ringInner]} />
        </Pulse>
        <Float duration={4000} style={styles.markWrap}>
          <View style={styles.mark}>
            <LogoMark size={40} />
          </View>
        </Float>
      </View>

      <View style={styles.wordmarkWrap}>
        <Text style={styles.wordmark}>LearnOS</Text>
        <Text style={styles.tagline}>ADAPT · UNDERSTAND · GROW</Text>
      </View>

      <View style={styles.progressWrap}>
        {/* Custom gradient bar using Animated width */}
        <View style={styles.progressTrack}>
          <Animated.View
            style={[
              styles.progressFill,
              { width: barWidth },
            ]}
          />
        </View>
        <Text style={styles.progressLabel}>
          {status === 'signed-in' ? 'Restoring your session…' : 'Preparing your learning field…'}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center', gap: 26 },
  center: { width: 150, height: 150, alignItems: 'center', justifyContent: 'center' },
  ringPos: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: { borderRadius: 999 },
  ringOuter: {
    width: 150,
    height: 150,
    borderWidth: 1,
    borderColor: 'rgba(124,92,255,0.5)',
  },
  ringInner: {
    width: 106,
    height: 106,
    borderWidth: 1,
    borderColor: 'rgba(0,212,200,0.35)',
  },
  markWrap: { width: 78, height: 78, alignItems: 'center', justifyContent: 'center' },
  mark: {
    width: 78,
    height: 78,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.03)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  wordmarkWrap: { alignItems: 'center' },
  wordmark: { fontFamily: F.semibold, fontSize: 38, letterSpacing: -1, color: C.text },
  tagline: {
    fontFamily: F.medium,
    fontSize: 10.5,
    letterSpacing: 3,
    color: C.muted,
    marginTop: 6,
    textTransform: 'uppercase',
  },
  progressWrap: {
    position: 'absolute',
    bottom: 74,
    alignItems: 'center',
    gap: 14,
  },
  progressTrack: {
    width: 132,
    height: 3,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.08)',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
    backgroundColor: C.purple,
  },
  progressLabel: { fontFamily: F.regular, fontSize: 11.5, color: C.dim },
});
