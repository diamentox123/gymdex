/**
 * Wrappery na react-native-gifted-charts spięte z motywem. Izolują ekrany
 * od szczegółów API biblioteki i zapewniają spójny wygląd.
 */
import React, { useState } from 'react';
import { View, useWindowDimensions, type LayoutChangeEvent } from 'react-native';
import { LineChart, BarChart } from 'react-native-gifted-charts';
import { Text } from '@/components/ui';
import { useTheme, Spacing } from '@/theme';
import {
  Y_AXIS_WIDTH,
  X_LABEL_WIDTH,
  barLayout,
  labelStep,
  lineSpacing,
  shortAxisNumber,
  showLabelAt,
} from '@/lib/chart-layout';

/** Szerokość kontenera wykresu: mierzona (onLayout), do pierwszego pomiaru — szacunek z okna. */
function useChartWidth() {
  const { width } = useWindowDimensions();
  const [measured, setMeasured] = useState<number | null>(null);
  const onLayout = (e: LayoutChangeEvent) => setMeasured(Math.floor(e.nativeEvent.layout.width));
  return { width: measured ?? width - Spacing.lg * 4, onLayout };
}

const formatYLabel = (label: string) => shortAxisNumber(Number(label));

export interface ChartPoint {
  value: number;
  label?: string;
}

/** Wykres liniowy postępu (np. est-1RM w czasie). */
export function LineProgressChart({
  data,
  suffix = '',
}: {
  data: ChartPoint[];
  suffix?: string;
}) {
  const { c } = useTheme();
  const { width, onLayout } = useChartWidth();

  if (data.length < 2) {
    return (
      <Text variant="caption" color={c.textMuted} center style={{ paddingVertical: Spacing.xl }}>
        Za mało danych na wykres — wykonaj ćwiczenie w kilku treningach.
      </Text>
    );
  }

  // gifted-charts: całkowita szerokość = yAxisLabelWidth + width — dlatego odejmujemy oś.
  const edge = Spacing.sm;
  const plotWidth = width - Y_AXIS_WIDTH - 2;
  const spacing = lineSpacing(plotWidth, data.length, edge);
  const step = labelStep(spacing);
  const labelStyle = { color: c.textMuted, fontSize: 10 };

  return (
    <View style={{ paddingVertical: Spacing.md }} onLayout={onLayout}>
      {suffix.trim() ? (
        <Text variant="caption" color={c.textMuted} style={{ fontSize: 10, marginBottom: Spacing.xs }}>
          {suffix.trim()}
        </Text>
      ) : null}
      <LineChart
        data={data.map((d, i) => ({
          value: d.value,
          // Etykiety przerzedzone, szersze niż rozstaw punktów i wyśrodkowane — bez „...”.
          labelComponent: showLabelAt(i, data.length, step)
            ? () => (
                <View style={{ width: X_LABEL_WIDTH, minWidth: X_LABEL_WIDTH, marginLeft: (spacing - X_LABEL_WIDTH) / 2 }}>
                  <Text style={[labelStyle, { textAlign: 'center' }]}>{d.label}</Text>
                </View>
              )
            : undefined,
        }))}
        color={c.primary}
        thickness={3}
        startFillColor={c.primary}
        endFillColor={c.bg}
        areaChart
        startOpacity={0.25}
        endOpacity={0.02}
        dataPointsColor={c.primary}
        dataPointsRadius={data.length > 30 ? 2 : 4}
        hideRules
        yAxisColor="transparent"
        xAxisColor={c.border}
        yAxisTextStyle={labelStyle}
        yAxisLabelWidth={Y_AXIS_WIDTH}
        formatYLabel={formatYLabel}
        spacing={spacing}
        initialSpacing={edge}
        endSpacing={edge}
        width={plotWidth}
        disableScroll
        noOfSections={4}
        height={160}
        curved
      />
    </View>
  );
}

/** Wykres słupkowy (np. wolumen wg partii). */
export function SimpleBarChart({
  data,
  color,
}: {
  data: ChartPoint[];
  color?: string;
}) {
  const { c } = useTheme();
  const { width, onLayout } = useChartWidth();

  if (data.length === 0) {
    return (
      <Text variant="caption" color={c.textMuted} center style={{ paddingVertical: Spacing.xl }}>
        Brak danych.
      </Text>
    );
  }

  const gap = 10;
  const plotWidth = width - Y_AXIS_WIDTH - 2;
  // Mieści się w karcie; przy wielu partiach słupki mają min. szerokość i wykres przewija się poziomo.
  const { barWidth } = barLayout(plotWidth, data.length, gap);

  return (
    <View style={{ paddingVertical: Spacing.md }} onLayout={onLayout}>
      <BarChart
        data={data.map((d) => ({ value: d.value, label: d.label, frontColor: color ?? c.primary }))}
        barWidth={barWidth}
        spacing={gap}
        initialSpacing={gap}
        endSpacing={0}
        roundedTop
        hideRules
        yAxisColor="transparent"
        xAxisColor={c.border}
        yAxisTextStyle={{ color: c.textMuted, fontSize: 10 }}
        yAxisLabelWidth={Y_AXIS_WIDTH}
        formatYLabel={formatYLabel}
        xAxisLabelTextStyle={{ color: c.textMuted, fontSize: 9 }}
        xAxisTextNumberOfLines={1}
        noOfSections={4}
        height={160}
        width={plotWidth}
      />
    </View>
  );
}
