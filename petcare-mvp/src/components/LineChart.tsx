import React from 'react';
import { View, Text, StyleSheet, Platform } from 'react-native';
import Svg, { Path, Circle, Line, Text as SvgText, Defs, LinearGradient, Stop } from 'react-native-svg';
import { useTheme } from '../context/ThemeContext';
import { useTranslation } from '../i18n';

/** SVG text falls back to a serif font in browsers; use the system font like the rest of the app. */
const CHART_FONT = Platform.OS === 'web' ? 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif' : undefined;

interface DataPoint {
  x: number; // timestamp or index
  y: number;
  label?: string;
}

interface LineChartProps {
  data: DataPoint[];
  width: number;
  height?: number;
  unit?: string;
  color?: string;
}

export const LineChart: React.FC<LineChartProps> = ({
  data,
  width,
  height = 160,
  unit = '',
  color,
}) => {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const lineColor = color ?? colors.primary[500];
  const pad = { top: 20, right: 16, bottom: 32, left: 50 };
  const chartW = width - pad.left - pad.right;
  const chartH = height - pad.top - pad.bottom;

  if (data.length < 2) {
    return (
      <View style={[styles.empty, { width, height }]}>
        <Text style={{ color: colors.subtext, fontSize: 12 }}>
          {t('notEnoughData')}
        </Text>
      </View>
    );
  }

  const minX = Math.min(...data.map((d) => d.x));
  const maxX = Math.max(...data.map((d) => d.x));
  const minY = Math.min(...data.map((d) => d.y));
  const maxY = Math.max(...data.map((d) => d.y));
  const rangeX = maxX - minX || 1;
  const rangeY = (maxY - minY) * 1.2 || 1;
  const baseY = minY - rangeY * 0.1;

  const toX = (x: number) => pad.left + ((x - minX) / rangeX) * chartW;
  const toY = (y: number) => pad.top + chartH - ((y - baseY) / rangeY) * chartH;

  const pathD = data
    .map((d, i) => `${i === 0 ? 'M' : 'L'} ${toX(d.x)} ${toY(d.y)}`)
    .join(' ');

  const areaD = `${pathD} L ${toX(data[data.length - 1].x)} ${pad.top + chartH} L ${toX(data[0].x)} ${pad.top + chartH} Z`;

  const yTicks = [minY, (minY + maxY) / 2, maxY].map((v) => Math.round(v * 10) / 10);

  return (
    <Svg width={width} height={height}>
      <Defs>
        <LinearGradient id="grad" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={lineColor} stopOpacity="0.3" />
          <Stop offset="1" stopColor={lineColor} stopOpacity="0" />
        </LinearGradient>
      </Defs>

      {/* Grid lines */}
      {yTicks.map((tick, i) => (
        <React.Fragment key={i}>
          <Line
            x1={pad.left} y1={toY(tick)}
            x2={pad.left + chartW} y2={toY(tick)}
            stroke={colors.border} strokeWidth={1} strokeDasharray="4,4"
          />
          <SvgText
            x={pad.left - 6} y={toY(tick) + 4}
            fill={colors.subtext} fontSize={11} fontFamily={CHART_FONT} textAnchor="end"
          >
            {tick}{unit}
          </SvgText>
        </React.Fragment>
      ))}

      {/* Area fill */}
      <Path d={areaD} fill="url(#grad)" />

      {/* Line */}
      <Path d={pathD} stroke={lineColor} strokeWidth={2.5} fill="none" strokeLinecap="round" strokeLinejoin="round" />

      {/* Points + x labels (throttled for dense series) */}
      {data.map((d, i) => {
        const maxLabels = 6;
        const step = Math.max(1, Math.ceil(data.length / maxLabels));
        const showLabel = Boolean(d.label) && (i % step === 0 || i === data.length - 1);
        return (
          <React.Fragment key={i}>
            <Circle cx={toX(d.x)} cy={toY(d.y)} r={data.length > 15 ? 2.5 : 4} fill={lineColor} />
            {showLabel ? (
              <SvgText x={toX(d.x)} y={pad.top + chartH + 16} fill={colors.subtext} fontSize={10} fontFamily={CHART_FONT} textAnchor="middle">
                {d.label}
              </SvgText>
            ) : null}
          </React.Fragment>
        );
      })}
    </Svg>
  );
};

const styles = StyleSheet.create({ empty: { alignItems: 'center', justifyContent: 'center' } });
