import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Image, View, ViewStyle, StyleProp } from 'react-native';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';
import type { Pet } from '../types/PetCare';

type PetLook = Pick<Pet, 'type'> & Partial<Pick<Pet, 'breed' | 'name'>>;

interface Coat { main: string; shade: string; light: string }

const INK = '#2B1D16';
const COLLAR = '#E4572E';

const DOG_COATS: Coat[] = [
  { main: '#F2B35A', shade: '#D8893A', light: '#FFF0D4' },
  { main: '#A9714B', shade: '#7F4D2F', light: '#F5DFCB' },
  { main: '#FFF6EA', shade: '#B98256', light: '#FFFFFF' },
  { main: '#56606E', shade: '#3A424E', light: '#F1F3F6' },
];
const CAT_COATS: Coat[] = [
  { main: '#F5A052', shade: '#D97830', light: '#FFF0DD' },
  { main: '#A3ADB9', shade: '#77838F', light: '#F4F6F8' },
  { main: '#FFF3E3', shade: '#D9A877', light: '#FFFFFF' },
  { main: '#4C4A57', shade: '#33313D', light: '#EFEDF4' },
];
const PAW_COAT: Coat = { main: '#FFF3E3', shade: '#E9CFB2', light: '#F79C86' };

/** Breeds whose colour people expect; anything else gets a steady pick from its name. */
const KNOWN: [RegExp, 'dog' | 'cat', number][] = [
  [/golden|labrador|retriever/i, 'dog', 0],
  [/husky|border|schnauzer/i, 'dog', 3],
  [/tekir|tabby|british|scottish|russian/i, 'cat', 1],
  [/van|angora|ankara|persian|siam/i, 'cat', 2],
];

function coatFor({ type, breed = '', name = '' }: PetLook): Coat {
  if (type === 'other') return PAW_COAT;
  const coats = type === 'cat' ? CAT_COATS : DOG_COATS;
  const known = KNOWN.find(([re, kind]) => kind === type && re.test(breed));
  if (known) return coats[known[2]];
  let sum = 0;
  for (const ch of name + breed) sum += ch.charCodeAt(0);
  return coats[sum % coats.length];
}

const Eye: React.FC<{ x: number; y: number }> = ({ x, y }) => (
  <G>
    <Ellipse cx={x} cy={y} rx={7} ry={8.5} fill={INK} />
    <Circle cx={x + 2.4} cy={y - 3} r={2.6} fill="#FFFFFF" />
  </G>
);

const Dog: React.FC<{ c: Coat }> = ({ c }) => (
  <G>
    <Path d="M40 200C40 162 62 138 100 138S160 162 160 200Z" fill={c.main} />
    <Path d="M72 200C72 172 82 156 100 156S128 172 128 200Z" fill={c.light} />
    <Path d="M100 26C137 26 156 52 156 90C156 128 134 150 100 150S44 128 44 90C44 52 63 26 100 26Z" fill={c.main} />
    <Path d="M100 26C109 26 112 44 112 62C112 84 134 92 134 116C134 138 119 148 100 148S66 138 66 116C66 92 88 84 88 62C88 44 91 26 100 26Z" fill={c.light} />
    <Path d="M66 34C42 26 22 46 18 80C15 106 22 128 36 128C50 128 54 108 56 88C58 68 64 52 74 42C74 38 70 35 66 34Z" fill={c.shade} />
    <Path d="M134 34C158 26 178 46 182 80C185 106 178 128 164 128C150 128 146 108 144 88C142 68 136 52 126 42C126 38 130 35 134 34Z" fill={c.shade} />
    <Eye x={75} y={83} />
    <Eye x={125} y={83} />
    <Path d="M91 122C91 138 95 143 100 143S109 138 109 122Z" fill="#F27C76" />
    <Path d="M80 117C84 126 95 127 100 119C105 127 116 126 120 117" stroke={INK} strokeWidth={3.6} fill="none" strokeLinecap="round" />
    <Path d="M100 118V108" stroke={INK} strokeWidth={3.6} strokeLinecap="round" />
    <Path d="M87 98C87 93 93 91 100 91S113 93 113 98C113 105 105 110 100 110S87 105 87 98Z" fill={INK} />
    <Path d="M60 143C82 160 118 160 140 143L143 154C118 172 82 172 57 154Z" fill={COLLAR} />
    <Circle cx={100} cy={172} r={9} fill="#FFCF5C" />
  </G>
);

const Cat: React.FC<{ c: Coat }> = ({ c }) => (
  <G>
    <Path d="M46 200C46 164 66 140 100 140S154 164 154 200Z" fill={c.main} />
    <Path d="M76 200C76 174 84 160 100 160S124 174 124 200Z" fill={c.light} />
    <Path d="M42 88L36 32C35 23 44 20 51 26L86 52Z" fill={c.main} />
    <Path d="M158 88L164 32C165 23 156 20 149 26L114 52Z" fill={c.main} />
    <Path d="M50 68L46 41L68 56Z" fill="#F7A79A" />
    <Path d="M150 68L154 41L132 56Z" fill="#F7A79A" />
    <Path d="M100 42C142 42 164 66 164 98C164 130 138 150 100 150S36 130 36 98C36 66 58 42 100 42Z" fill={c.main} />
    <Path d="M100 43V66M84 45L87 62M116 45L113 62" stroke={c.shade} strokeWidth={7} strokeLinecap="round" />
    <Path d="M38 100L52 103M41 116L54 115M162 100L148 103M159 116L146 115" stroke={c.shade} strokeWidth={6} strokeLinecap="round" />
    <Path d="M100 104C116 100 132 108 132 124C132 140 118 148 100 148S68 140 68 124C68 108 84 100 100 104Z" fill={c.light} />
    <Eye x={72} y={94} />
    <Eye x={128} y={94} />
    <Path d="M92 109H108C109 115 104 118 100 118S91 115 92 109Z" fill="#E8776C" />
    <Path d="M84 124C88 131 97 131 100 124C103 131 112 131 116 124" stroke={INK} strokeWidth={3.4} fill="none" strokeLinecap="round" />
    <Path d="M62 144C84 159 116 159 138 144L141 154C116 170 84 170 59 154Z" fill={COLLAR} />
    <Circle cx={100} cy={170} r={8.5} fill="#FFCF5C" />
  </G>
);

/** Any other animal: a big friendly paw waving, so a bird or a turtle is never drawn as a dog. */
const Wave: React.FC<{ c: Coat }> = ({ c }) => (
  <G rotation={8} origin="100, 200">
    <Path d="M58 210V104C58 74 76 58 100 58S142 74 142 104V210Z" fill={c.main} />
    <Circle cx={57} cy={84} r={21} fill={c.main} />
    <Circle cx={84} cy={56} r={22} fill={c.main} />
    <Circle cx={116} cy={56} r={22} fill={c.main} />
    <Circle cx={143} cy={84} r={21} fill={c.main} />
    <Ellipse cx={56} cy={82} rx={10} ry={12} fill={c.light} />
    <Ellipse cx={84} cy={53} rx={10.5} ry={13} fill={c.light} />
    <Ellipse cx={116} cy={53} rx={10.5} ry={13} fill={c.light} />
    <Ellipse cx={144} cy={82} rx={10} ry={12} fill={c.light} />
    <Path d="M100 86C116 86 128 102 128 116C128 129 116 130 100 127C84 130 72 129 72 116C72 102 84 86 100 86Z" fill={c.light} />
  </G>
);

/** Drawn portrait used wherever a pet has no photo. */
export const PetPortrait: React.FC<{ pet: PetLook; size: number }> = React.memo(({ pet, size }) => {
  const c = coatFor(pet);
  return (
    <Svg width={size} height={size} viewBox="0 0 200 200">
      {pet.type === 'cat' ? <Cat c={c} /> : pet.type === 'dog' ? <Dog c={c} /> : <Wave c={c} />}
    </Svg>
  );
});
PetPortrait.displayName = 'PetPortrait';

/** The two paws that hang over the shelf edge. */
const Paws: React.FC<{ pet: PetLook; size: number }> = ({ pet, size }) => {
  const c = coatFor(pet);
  const fill = pet.type === 'dog' && c.main === '#FFF6EA' ? '#F6E3CC' : c.main;
  const paw = (x: number) => (
    <G key={x}>
      <Rect x={x} y={2} width={34} height={30} rx={15} fill={fill} />
      <Path d={`M${x + 12} 20V29M${x + 22} 20V29`} stroke={c.shade} strokeWidth={2.6} strokeLinecap="round" />
    </G>
  );
  return (
    <Svg width={size} height={size * 0.17} viewBox="0 0 200 34">
      {paw(46)}
      {paw(120)}
    </Svg>
  );
};

function useReduceMotion(): boolean {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let on = true;
    Promise.resolve(AccessibilityInfo.isReduceMotionEnabled?.())
      .then((v) => { if (on && v) setReduce(true); })
      .catch(() => {});
    return () => { on = false; };
  }, []);
  return reduce;
}

interface PeekingPetProps {
  pet: PetLook & { avatarUri?: string };
  size: number;
  /** Changes when something was logged; the pet does a small hop. */
  hopKey?: string | number;
  style?: StyleProp<ViewStyle>;
}

/**
 * A pet looking over the edge of the white shelf below it. Place it so its bottom sits on the
 * shelf's top edge; the paws hang down over the edge. A pet with a photo gets an arched frame.
 */
export const PeekingPet: React.FC<PeekingPetProps> = React.memo(({ pet, size, hopKey, style }) => {
  const [photoFailed, setPhotoFailed] = useState(false);
  const reduce = useReduceMotion();
  const hop = useRef(new Animated.Value(0)).current;
  const lastKey = useRef(hopKey);

  useEffect(() => setPhotoFailed(false), [pet.avatarUri]);

  useEffect(() => {
    if (lastKey.current === hopKey) return;
    lastKey.current = hopKey;
    if (reduce) return;
    Animated.sequence([
      Animated.timing(hop, { toValue: 1, duration: 140, useNativeDriver: true }),
      Animated.spring(hop, { toValue: 0, friction: 4, tension: 90, useNativeDriver: true }),
    ]).start();
  }, [hopKey, reduce, hop]);

  const lift = hop.interpolate({ inputRange: [0, 1], outputRange: [0, -size * 0.07] });

  if (pet.avatarUri && !photoFailed) {
    const w = size * 0.8;
    return (
      <Animated.View style={[{ width: size, height: size, alignItems: 'center', justifyContent: 'flex-end', transform: [{ translateY: lift }] }, style]}>
        <Image
          source={{ uri: pet.avatarUri }}
          onError={() => setPhotoFailed(true)}
          style={{ width: w, height: size * 0.94, borderTopLeftRadius: w / 2, borderTopRightRadius: w / 2 }}
          accessibilityIgnoresInvertColors
        />
      </Animated.View>
    );
  }

  return (
    <View style={[{ width: size, height: size }, style]} accessible={false} pointerEvents="none">
      <View style={{ width: size, height: size, overflow: 'hidden' }}>
        <Animated.View style={{ transform: [{ translateY: Animated.add(lift, size * 0.06) }] }}>
          <PetPortrait pet={pet} size={size} />
        </Animated.View>
      </View>
      {pet.type !== 'other' && (
        <View style={{ position: 'absolute', top: size * 0.93 }}>
          <Paws pet={pet} size={size} />
        </View>
      )}
    </View>
  );
});
PeekingPet.displayName = 'PeekingPet';
