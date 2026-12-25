import React, { useRef, useState, useCallback, useEffect, useMemo } from 'react';
import {
  View,
  FlatList,
  Dimensions,
  StyleSheet,
  TouchableOpacity,
  ListRenderItemInfo,
  Animated,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { useOnboardingStore } from '../store/onboardingStore';
import { Button } from '../components/Button';
import { Typography } from '../components/Typography';
import { PeekingPet } from '../components/PetArt';
import { styling } from '../theme';
import { useTheme } from '../context/ThemeContext';
import { useTones } from '../hooks/usePetTone';
import { useTranslation } from '../i18n';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

type IconName = React.ComponentProps<typeof Ionicons>['name'];
type ScenePet = { type: 'dog' | 'cat' | 'other'; breed: string };

interface Slide {
  id: string;
  title: string;
  subtitle: string;
  /** Index into the pet tones. */
  tone: number;
  pets: ScenePet[];
  /** What the pet is thinking about. */
  thought?: IconName;
}

type TFunc = (key: import('../i18n').TranslationKey) => string;

const GOLDEN: ScenePet = { type: 'dog', breed: 'golden' };
const HUSKY: ScenePet = { type: 'dog', breed: 'husky' };
const TABBY: ScenePet = { type: 'cat', breed: 'tabby' };
const VAN: ScenePet = { type: 'cat', breed: 'van' };

const buildSlides = (t: TFunc): Slide[] => [
  { id: '1', title: t('onboarding1Title'), subtitle: t('onboarding1Subtitle'), tone: 0, pets: [TABBY, GOLDEN] },
  { id: '2', title: t('onboarding2Title'), subtitle: t('onboarding2Subtitle'), tone: 2, pets: [VAN], thought: 'medkit' },
  { id: '3', title: t('onboarding3Title'), subtitle: t('onboarding3Subtitle'), tone: 1, pets: [HUSKY], thought: 'restaurant' },
  { id: '4', title: t('onboarding4Title'), subtitle: t('onboarding4Subtitle'), tone: 3, pets: [{ type: 'other', breed: '' }], thought: 'stats-chart' },
];

// ── Dot ──────────────────────────────────────────────────────────────────────

const Dot = React.memo<{ isActive: boolean }>(({ isActive }) => {
  const { colors } = useTheme();
  const width = useRef(new Animated.Value(isActive ? 26 : 8)).current;

  useEffect(() => {
    Animated.spring(width, { toValue: isActive ? 26 : 8, friction: 7, tension: 40, useNativeDriver: false }).start();
  }, [isActive, width]);

  return <Animated.View style={[styles.dot, { width, backgroundColor: isActive ? colors.text : colors.neutral[300] }]} />;
});
Dot.displayName = 'Dot';

// ── SlideContent ─────────────────────────────────────────────────────────────

const SlideContent = React.memo<{ item: Slide; bottomSpace: number }>(({ item, bottomSpace }) => {
  const { colors } = useTheme();
  const tone = useTones()[item.tone];
  const pair = item.pets.length > 1;
  const size = Math.min(SCREEN_WIDTH, 440) * (pair ? 0.55 : 0.74);
  return (
    <View style={[styles.slide, { backgroundColor: tone.bg }]}>
      <View style={styles.scene}>
        {item.thought ? (
          <View style={styles.thought}>
            <View style={[styles.bubble, { backgroundColor: colors.card }]}>
              <Ionicons name={item.thought} size={42} color={colors.primary[500]} />
            </View>
            <View style={[styles.bubbleDot, { backgroundColor: colors.card }]} />
          </View>
        ) : null}
        {item.pets.map((pet, i) => (
          <PeekingPet key={pet.breed} pet={pet} size={i === 0 && pair ? size * 0.88 : size} style={pair ? { marginHorizontal: -10 } : undefined} />
        ))}
      </View>
      <View style={[styles.shelf, { backgroundColor: colors.background, paddingBottom: bottomSpace }]}>
        <Typography variant="heading" style={styles.slideTitle} accessibilityRole="header">{item.title}</Typography>
        <Typography style={[styles.slideSubtitle, { color: colors.subtext }]}>{item.subtitle}</Typography>
      </View>
    </View>
  );
});
SlideContent.displayName = 'SlideContent';

// ── OnboardingScreen ──────────────────────────────────────────────────────────

export const OnboardingScreen: React.FC = () => {
  const insets = useSafeAreaInsets();
  const flatListRef = useRef<FlatList<Slide>>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const completeOnboarding = useOnboardingStore((s) => s.completeOnboarding);
  const { t } = useTranslation();
  const { isDark } = useTheme();

  const slides = useMemo(() => buildSlides(t), [t]);

  const isLastSlide = currentIndex === slides.length - 1;
  const tones = useTones();
  const bottomPad = Math.max(insets.bottom, 20) + 12;

  const onViewableItemsChangedRef = useRef(
    ({ viewableItems }: { viewableItems: Array<{ index?: number | null }> }) => {
      if (viewableItems.length > 0 && viewableItems[0].index != null) {
        setCurrentIndex(viewableItems[0].index);
      }
    }
  );

  const viewabilityConfig = useRef({ itemVisiblePercentThreshold: 50 });

  const handleNext = useCallback(() => {
    if (isLastSlide) {
      completeOnboarding();
    } else {
      flatListRef.current?.scrollToIndex({ index: currentIndex + 1, animated: true });
    }
  }, [currentIndex, isLastSlide, completeOnboarding]);

  const handleSkip = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    completeOnboarding();
  }, [completeOnboarding]);

  const renderItem = useCallback(
    ({ item }: ListRenderItemInfo<Slide>) => <SlideContent item={item} bottomSpace={bottomPad + CONTROLS_HEIGHT} />,
    [bottomPad]
  );

  const getItemLayout = useCallback(
    (_: unknown, index: number) => ({
      length: SCREEN_WIDTH,
      offset: SCREEN_WIDTH * index,
      index,
    }),
    []
  );

  return (
    <View style={[styles.container, { backgroundColor: tones[slides[currentIndex].tone].bg }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />

      {/* Slides */}
      <FlatList
        ref={flatListRef}
        data={slides}
        renderItem={renderItem}
        keyExtractor={(item) => item.id}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        bounces={false}
        scrollEventThrottle={16}
        onViewableItemsChanged={onViewableItemsChangedRef.current}
        viewabilityConfig={viewabilityConfig.current}
        getItemLayout={getItemLayout}
        style={StyleSheet.absoluteFill}
      />

      {/* Skip button — top right, hidden on last slide */}
      {!isLastSlide && (
        <TouchableOpacity
          style={[styles.skipButton, { top: insets.top + 12 }]}
          onPress={handleSkip}
          accessibilityRole="button"
          accessibilityLabel={t('onboardingSkip')}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        >
          <Typography style={[styles.skipText, { color: tones[slides[currentIndex].tone].ink }]}>{t('onboardingSkip')}</Typography>
        </TouchableOpacity>
      )}

      {/* Bottom controls overlay */}
      <View
        style={[
          styles.bottomControls,
          { paddingBottom: bottomPad },
        ]}
      >
        {/* Pagination dots */}
        <View style={styles.dotsRow}>
          {slides.map((_, i) => (
            <Dot key={i} isActive={i === currentIndex} />
          ))}
        </View>

        {/* Next / Get Started */}
        <Button
          title={isLastSlide ? t('onboardingGetStarted') : t('onboardingNext')}
          onPress={handleNext}
          style={styles.nextButton}
        />
      </View>
    </View>
  );
};

// ── Styles ────────────────────────────────────────────────────────────────────

/** Room the dots and the button take above the bottom inset. */
const CONTROLS_HEIGHT = 96;

const styles = StyleSheet.create({
  container: { flex: 1 },
  slide: { width: SCREEN_WIDTH, height: SCREEN_HEIGHT },
  scene: { flex: 1, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', zIndex: 1 },
  shelf: {
    minHeight: '45%',
    borderTopLeftRadius: styling.radius.xl,
    borderTopRightRadius: styling.radius.xl,
    paddingHorizontal: 28,
    paddingTop: 68,
  },
  slideTitle: { fontSize: 38, lineHeight: 44, fontWeight: '700', letterSpacing: -0.8, marginBottom: 12 },
  slideSubtitle: { fontSize: 17, lineHeight: 26 },

  thought: { position: 'absolute', top: '13%', right: '7%', alignItems: 'flex-start' },
  bubble: { width: 92, height: 92, borderRadius: 46, alignItems: 'center', justifyContent: 'center' },
  bubbleDot: { width: 18, height: 18, borderRadius: 9, marginTop: -2, marginLeft: 0 },

  skipButton: { position: 'absolute', right: 20, zIndex: 10, minHeight: 44, minWidth: 44, justifyContent: 'center', alignItems: 'center' },
  skipText: { fontSize: 16, fontWeight: '600' },

  bottomControls: { position: 'absolute', bottom: 0, left: 0, right: 0, paddingHorizontal: 28, gap: 20 },
  dotsRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { height: 8, borderRadius: 4 },
  nextButton: { width: '100%' },
});
