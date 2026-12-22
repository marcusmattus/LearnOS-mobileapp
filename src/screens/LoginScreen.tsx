/**
 * LoginScreen — Firebase Email/Password · Google · Apple · Passkey
 *
 * Shown to anonymous users coming from Splash or the Paywall. After any
 * successful sign-in the screen navigates to `returnTo` (defaults to 'Home').
 *
 * Social sign-in uses expo-auth-session for Google and expo-apple-authentication
 * for Apple. Passkey is stubbed until the native module is wired in a bare build.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as AuthSession from 'expo-auth-session';
import * as Crypto from 'expo-crypto';
import * as WebBrowser from 'expo-web-browser';
import * as AppleAuthentication from 'expo-apple-authentication';
import { LinearGradient } from 'expo-linear-gradient';

import { useAuth, describeAuthError } from '../auth/AuthContext';
import { googleClientIds } from '../auth/firebase';
import { LogoMark } from '../components/Logo';
import { C, F, G, angle } from '../theme';
import type { RootStackParamList } from '../navigation/types';

WebBrowser.maybeCompleteAuthSession();

type Nav = NativeStackNavigationProp<RootStackParamList>;
type Route = RouteProp<RootStackParamList, 'Login'>;

// ─── Google OAuth discovery ───────────────────────────────────────────────────
const GOOGLE_DISCOVERY = {
  authorizationEndpoint: 'https://accounts.google.com/o/oauth2/v2/auth',
  tokenEndpoint: 'https://oauth2.googleapis.com/token',
  revocationEndpoint: 'https://oauth2.googleapis.com/revoke',
};

type Mode = 'signin' | 'signup';
type Loading = null | 'email' | 'google' | 'apple' | 'passkey';

// ─── Sub-components ───────────────────────────────────────────────────────────

function SocialButton({
  onPress,
  loading,
  icon,
  label,
  style,
}: {
  onPress: () => void;
  loading: boolean;
  icon: React.ReactNode;
  label: string;
  style?: object;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={loading}
      style={({ pressed }) => [styles.socialBtn, style, pressed && styles.pressed]}
    >
      {loading ? (
        <ActivityIndicator color={C.text} size="small" />
      ) : (
        <>
          <View style={styles.socialIcon}>{icon}</View>
          <Text style={styles.socialLabel}>{label}</Text>
        </>
      )}
    </Pressable>
  );
}

function Divider() {
  return (
    <View style={styles.divider}>
      <View style={styles.dividerLine} />
      <Text style={styles.dividerText}>or</Text>
      <View style={styles.dividerLine} />
    </View>
  );
}

// ─── Main screen ──────────────────────────────────────────────────────────────

export function LoginScreen() {
  const nav = useNavigation<Nav>();
  const route = useRoute<Route>();
  const insets = useSafeAreaInsets();
  const { status, signInWithGoogleIdToken, signInWithApple, signInWithPasskey, signUpWithEmail, signInWithEmail } =
    useAuth();

  const returnTo = route.params?.returnTo ?? 'Home';

  // ── State ──────────────────────────────────────────────────────────────────
  const [mode, setMode] = useState<Mode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState<Loading>(null);
  const [error, setError] = useState<string | null>(null);

  // ── Animation: logo float ──────────────────────────────────────────────────
  const floatAnim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(floatAnim, { toValue: -8, duration: 2200, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(floatAnim, { toValue: 0, duration: 2200, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    ).start();
  }, [floatAnim]);

  // ── Animation: fade in ─────────────────────────────────────────────────────
  const fadeAnim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(fadeAnim, { toValue: 1, duration: 500, delay: 100, useNativeDriver: true }).start();
  }, [fadeAnim]);

  // ── Navigate on signed-in ─────────────────────────────────────────────────
  useEffect(() => {
    if (status === 'signed-in') nav.replace(returnTo as any);
  }, [status, nav, returnTo]);

  const done = useCallback(() => {
    nav.replace(returnTo as any);
  }, [nav, returnTo]);

  const wrap = useCallback(
    async (key: Loading, fn: () => Promise<void>) => {
      setLoading(key);
      setError(null);
      try {
        await fn();
        // Navigation handled by the useEffect above or done()
      } catch (e) {
        setError(describeAuthError(e));
      } finally {
        setLoading(null);
      }
    },
    [],
  );

  // ── Email / password ───────────────────────────────────────────────────────
  const handleEmail = () =>
    wrap('email', async () => {
      if (mode === 'signup') {
        await signUpWithEmail(email.trim(), password);
      } else {
        await signInWithEmail(email.trim(), password);
      }
    });

  // ── Google ─────────────────────────────────────────────────────────────────
  const clientId = Platform.select({
    ios: googleClientIds.ios,
    android: googleClientIds.android,
    default: googleClientIds.web,
  });

  const [googleRequest, googleResponse, promptGoogle] = AuthSession.useAuthRequest(
    {
      clientId: clientId ?? '',
      redirectUri: AuthSession.makeRedirectUri({ scheme: 'learnos' }),
      responseType: AuthSession.ResponseType.Token,
      scopes: ['openid', 'profile', 'email'],
    },
    GOOGLE_DISCOVERY,
  );

  // Handle Google response
  useEffect(() => {
    if (googleResponse?.type !== 'success') return;
    const token = googleResponse.params.id_token ?? googleResponse.params.access_token;
    if (!token) return;
    wrap('google', () => signInWithGoogleIdToken(token));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [googleResponse]);

  const handleGoogle = () => {
    setError(null);
    setLoading('google');
    promptGoogle().catch(() => setLoading(null));
  };

  // ── Apple ──────────────────────────────────────────────────────────────────
  // Apple's native request takes the SHA-256 *hash* of the nonce (it embeds
  // that hash, unmodified, in the identity token's `nonce` claim). Firebase's
  // OAuthProvider.credential() takes the *raw*, pre-hash nonce as `rawNonce`
  // and hashes it again itself to compare against that claim — so the two
  // calls below must each get a different one of the pair, never the same
  // value twice, or every sign-in fails Firebase's nonce check.
  const handleApple = () =>
    wrap('apple', async () => {
      const rawNonce = Crypto.randomUUID();
      const hashedNonce = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, rawNonce);
      const credential = await AppleAuthentication.signInAsync({
        requestedScopes: [
          AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
          AppleAuthentication.AppleAuthenticationScope.EMAIL,
        ],
        nonce: hashedNonce,
      });
      if (!credential.identityToken) throw new Error('No identity token from Apple.');
      await signInWithApple(credential.identityToken, rawNonce);
    });

  // ── Passkey ────────────────────────────────────────────────────────────────
  const handlePasskey = () =>
    wrap('passkey', () => signInWithPasskey());

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      {/* Ambient glow */}
      <LinearGradient
        colors={['rgba(124,92,255,0.18)', 'transparent']}
        style={styles.glow}
        {...angle(160)}
      />

      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          { paddingTop: insets.top + 20, paddingBottom: insets.bottom + 32 },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Animated.View style={[styles.content, { opacity: fadeAnim }]}>
          {/* ── Logo ─────────────────────────────────────────────────────── */}
          <Animated.View style={[styles.logoWrap, { transform: [{ translateY: floatAnim }] }]}>
            <LinearGradient
              colors={['rgba(124,92,255,0.22)', 'rgba(0,212,200,0.12)']}
              style={styles.logoGlow}
              {...angle(135)}
            />
            <LogoMark size={44} />
          </Animated.View>

          <Text style={styles.wordmark}>LearnOS</Text>
          <Text style={styles.tagline}>
            {mode === 'signup' ? 'Create your account' : 'Welcome back'}
          </Text>

          {/* ── Error banner ─────────────────────────────────────────────── */}
          {error && (
            <View style={styles.errorBanner}>
              <Text style={styles.errorText}>{error}</Text>
            </View>
          )}

          {/* ── Email form ───────────────────────────────────────────────── */}
          <View style={styles.form}>
            <View style={styles.inputWrap}>
              <Text style={styles.inputLabel}>Email</Text>
              <TextInput
                style={styles.input}
                value={email}
                onChangeText={setEmail}
                placeholder="you@example.com"
                placeholderTextColor={C.faint}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="next"
                editable={!loading}
              />
            </View>

            <View style={styles.inputWrap}>
              <Text style={styles.inputLabel}>Password</Text>
              <View style={styles.passRow}>
                <TextInput
                  style={[styles.input, styles.passInput]}
                  value={password}
                  onChangeText={setPassword}
                  placeholder="••••••••"
                  placeholderTextColor={C.faint}
                  secureTextEntry={!showPass}
                  autoCapitalize="none"
                  returnKeyType="done"
                  onSubmitEditing={handleEmail}
                  editable={!loading}
                />
                <Pressable onPress={() => setShowPass(v => !v)} hitSlop={8} style={styles.eyeBtn}>
                  <Text style={styles.eyeIcon}>{showPass ? '🙈' : '👁'}</Text>
                </Pressable>
              </View>
            </View>

            {/* Primary CTA */}
            <Pressable
              onPress={handleEmail}
              disabled={!!loading}
              style={({ pressed }) => [styles.primaryBtn, pressed && styles.pressed]}
            >
              <LinearGradient colors={G.cta} style={styles.primaryGrad} {...angle(135)}>
                {loading === 'email' ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.primaryLabel}>
                    {mode === 'signup' ? 'Create account' : 'Sign in'}
                  </Text>
                )}
              </LinearGradient>
            </Pressable>

            {/* Mode toggle */}
            <Pressable
              onPress={() => { setMode(m => m === 'signin' ? 'signup' : 'signin'); setError(null); }}
              hitSlop={6}
              style={styles.modeToggle}
            >
              <Text style={styles.modeToggleText}>
                {mode === 'signin'
                  ? "Don't have an account? "
                  : 'Already have an account? '}
                <Text style={styles.modeToggleAccent}>
                  {mode === 'signin' ? 'Sign up' : 'Sign in'}
                </Text>
              </Text>
            </Pressable>
          </View>

          <Divider />

          {/* ── Social buttons ───────────────────────────────────────────── */}
          <View style={styles.socials}>
            {/* Passkey */}
            <SocialButton
              onPress={handlePasskey}
              loading={loading === 'passkey'}
              icon={<Text style={styles.passkeyIcon}>🔑</Text>}
              label="Continue with Passkey"
              style={styles.passkeyBtn}
            />

            {/* Google */}
            <SocialButton
              onPress={handleGoogle}
              loading={loading === 'google'}
              icon={<GoogleG />}
              label="Continue with Google"
              style={styles.googleBtn}
            />

            {/* Apple — iOS only */}
            {Platform.OS === 'ios' && (
              <SocialButton
                onPress={handleApple}
                loading={loading === 'apple'}
                icon={<AppleLogo />}
                label="Continue with Apple"
                style={styles.appleBtn}
              />
            )}
          </View>

          {/* ── Guest skip ───────────────────────────────────────────────── */}
          <Pressable onPress={done} hitSlop={8} style={styles.guestBtn}>
            <Text style={styles.guestText}>Skip — continue as guest →</Text>
          </Pressable>
        </Animated.View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

// ─── Brand icon components ────────────────────────────────────────────────────

function GoogleG() {
  return (
    <View style={styles.gIconWrap}>
      <Text style={styles.gIcon}>G</Text>
    </View>
  );
}

function AppleLogo() {
  return <Text style={styles.appleIcon}></Text>;
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: C.bg },
  glow: {
    position: 'absolute',
    top: 0,
    left: '-30%',
    width: '160%',
    height: 420,
    borderBottomLeftRadius: 200,
    borderBottomRightRadius: 200,
  },
  scroll: { flexGrow: 1, paddingHorizontal: 24 },
  content: { flex: 1, alignItems: 'center' },

  // Logo
  logoWrap: {
    width: 88,
    height: 88,
    borderRadius: 26,
    backgroundColor: 'rgba(255,255,255,0.03)',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: C.border2,
  },
  logoGlow: { ...StyleSheet.absoluteFill },

  wordmark: {
    fontFamily: F.bold,
    fontSize: 34,
    letterSpacing: -0.9,
    color: C.text,
    marginTop: 18,
  },
  tagline: {
    fontFamily: F.regular,
    fontSize: 14,
    color: C.muted,
    marginTop: 4,
    marginBottom: 24,
  },

  // Error
  errorBanner: {
    backgroundColor: 'rgba(255,100,124,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255,100,124,0.30)',
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 16,
    width: '100%',
    marginBottom: 16,
  },
  errorText: { fontFamily: F.regular, fontSize: 13, color: C.red, lineHeight: 18 },

  // Form
  form: { width: '100%', gap: 14 },
  inputWrap: { gap: 6 },
  inputLabel: { fontFamily: F.medium, fontSize: 12, color: C.muted, paddingLeft: 2 },
  input: {
    flex: 1,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border2,
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 16,
    fontFamily: F.regular,
    fontSize: 15,
    color: C.text,
  },
  passRow: { flexDirection: 'row', alignItems: 'center', gap: 0 },
  passInput: { flex: 1, paddingRight: 44 },
  eyeBtn: {
    position: 'absolute',
    right: 14,
    top: 0,
    bottom: 0,
    justifyContent: 'center',
  },
  eyeIcon: { fontSize: 17 },

  // Primary button
  primaryBtn: { borderRadius: 18, overflow: 'hidden' },
  primaryGrad: {
    height: 54,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 18,
  },
  primaryLabel: { fontFamily: F.semibold, fontSize: 16, color: '#fff' },

  modeToggle: { alignSelf: 'center' },
  modeToggleText: { fontFamily: F.regular, fontSize: 13, color: C.muted },
  modeToggleAccent: { fontFamily: F.semibold, color: C.purpleLight },

  // Divider
  divider: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    width: '100%',
    marginVertical: 4,
  },
  dividerLine: { flex: 1, height: 1, backgroundColor: C.border2 },
  dividerText: { fontFamily: F.regular, fontSize: 12, color: C.faint },

  // Social
  socials: { width: '100%', gap: 11 },
  socialBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    height: 52,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: C.border2,
    backgroundColor: C.surface,
  },
  socialIcon: { width: 24, height: 24, alignItems: 'center', justifyContent: 'center' },
  socialLabel: { fontFamily: F.medium, fontSize: 14.5, color: C.text },
  passkeyBtn: { borderColor: C.purpleA35, backgroundColor: C.purpleA08 },
  googleBtn: {},
  appleBtn: { backgroundColor: '#1A1A1A', borderColor: C.border2 },

  // Google/Apple icons
  passkeyIcon: { fontSize: 18 },
  gIconWrap: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  gIcon: { fontFamily: F.bold, fontSize: 13, color: '#4285F4', lineHeight: 14 },
  appleIcon: { fontSize: 20, color: '#fff', lineHeight: 22 },

  // Guest
  guestBtn: { marginTop: 20 },
  guestText: { fontFamily: F.regular, fontSize: 13, color: C.dim },

  // Shared
  pressed: { opacity: 0.72 },
});
