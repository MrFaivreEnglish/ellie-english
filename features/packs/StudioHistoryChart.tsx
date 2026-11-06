import { useState } from 'react';
import { View } from 'react-native';
import Svg, { Circle, G, Line, Polyline, Text as SvgText } from 'react-native-svg';
import { useTheme } from './studioTokens';
import { niceMax } from './historySeries';
import type { DailyOpens } from './teacherPackApi';

const HEIGHT = 190;
const PAD = { left: 34, right: 10, top: 12, bottom: 24 };

// Openings over time as lines: without an account (grey) and with an account (accent), or one line
// for the total when the account split is not available. `series` is continuous, oldest first.
export default function StudioHistoryChart({ series, accent }: { series: DailyOpens[]; accent: string }) {
  const { colors } = useTheme();
  const [width, setWidth] = useState(0);
  const splitByAccount = series.some((day) => day.accounts !== undefined);

  const withAccount = (day: DailyOpens) => Math.min(day.accounts ?? 0, day.opens);
  const lines = splitByAccount
    ? [
        { key: 'without', color: colors.secondaryText, value: (day: DailyOpens) => day.opens - withAccount(day) },
        { key: 'with', color: accent, value: withAccount },
      ]
    : [{ key: 'total', color: accent, value: (day: DailyOpens) => day.opens }];

  const top = niceMax(Math.max(1, ...series.map((day) => Math.max(...lines.map((line) => line.value(day))))));
  const plotWidth = Math.max(1, width - PAD.left - PAD.right);
  const plotHeight = HEIGHT - PAD.top - PAD.bottom;
  const x = (index: number) => PAD.left + (series.length > 1 ? (index / (series.length - 1)) * plotWidth : plotWidth / 2);
  const y = (value: number) => PAD.top + plotHeight * (1 - value / top);
  const dateLabel = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
  const ticks = [0, top / 2, top];
  const labelIndexes = series.length > 2 ? [0, Math.floor((series.length - 1) / 2), series.length - 1] : series.map((_, index) => index);

  return (
    <View onLayout={(event) => setWidth(event.nativeEvent.layout.width)} style={{ height: HEIGHT }}>
      {width > 0 && (
        <Svg width={width} height={HEIGHT} accessibilityLabel="Openings over time">
          {ticks.map((tick) => (
            <G key={tick}>
              <Line x1={PAD.left} x2={width - PAD.right} y1={y(tick)} y2={y(tick)} stroke={colors.border} strokeWidth={1} />
              <SvgText x={PAD.left - 6} y={y(tick) + 4} fontSize={11} fill={colors.secondaryText} textAnchor="end">
                {Number.isInteger(tick) ? String(tick) : tick.toFixed(1)}
              </SvgText>
            </G>
          ))}
          {labelIndexes.map((index, position) => (
            <SvgText
              key={series[index].day}
              x={x(index)}
              y={HEIGHT - 6}
              fontSize={11}
              fill={colors.secondaryText}
              textAnchor={position === 0 ? 'start' : position === labelIndexes.length - 1 ? 'end' : 'middle'}
            >
              {dateLabel(series[index].day)}
            </SvgText>
          ))}
          {lines.map((line) => (
            <G key={line.key}>
              <Polyline
                points={series.map((day, index) => `${x(index)},${y(line.value(day))}`).join(' ')}
                fill="none"
                stroke={line.color}
                strokeWidth={2.5}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
              <Circle cx={x(series.length - 1)} cy={y(line.value(series[series.length - 1]))} r={3.5} fill={line.color} />
            </G>
          ))}
        </Svg>
      )}
    </View>
  );
}
