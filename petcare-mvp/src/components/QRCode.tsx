import React, { useMemo } from 'react';
import { View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import qrcode from 'qrcode-generator';

interface QRCodeProps {
  value: string;
  size?: number;
  /** Always dark on light: scanners read that best, also in dark mode. */
  color?: string;
  background?: string;
  accessibilityLabel?: string;
}

/** Builds the module grid for a value; exported for tests. */
export function qrMatrix(value: string): boolean[][] {
  const qr = qrcode(0, 'M');
  qr.addData(value);
  qr.make();
  const n = qr.getModuleCount();
  return Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => qr.isDark(r, c)));
}

export const QRCode: React.FC<QRCodeProps> = ({ value, size = 220, color = '#1F1A17', background = '#FFFFFF', accessibilityLabel }) => {
  const { path, cells } = useMemo(() => {
    const m = qrMatrix(value);
    const quiet = 4;
    let d = '';
    m.forEach((row, r) => row.forEach((dark, c) => { if (dark) d += `M${c + quiet} ${r + quiet}h1v1h-1z`; }));
    return { path: d, cells: m.length + quiet * 2 };
  }, [value]);
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={accessibilityLabel} style={{ width: size, height: size }}>
      <Svg width={size} height={size} viewBox={`0 0 ${cells} ${cells}`}>
        <Rect x={0} y={0} width={cells} height={cells} fill={background} />
        <Path d={path} fill={color} />
      </Svg>
    </View>
  );
};
