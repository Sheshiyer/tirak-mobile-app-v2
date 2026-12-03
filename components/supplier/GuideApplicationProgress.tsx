import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { designTokens } from '@/constants/design-tokens';

const guideApplicationSteps = [
  'basic-info',
  'verification',
  'photos',
  'categories',
  'services',
  'regions',
  'availability',
  'payment',
] as const;

interface GuideApplicationProgressProps {
  step?: (typeof guideApplicationSteps)[number];
}

export function GuideApplicationProgress({ step }: GuideApplicationProgressProps) {
  const totalSteps = guideApplicationSteps.length;

  if (!step) {
    return <Text style={styles.count}>{totalSteps} application steps</Text>;
  }

  const currentStep = guideApplicationSteps.indexOf(step) + 1;
  const count = `Step ${currentStep} of ${totalSteps}`;

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel="Guide application progress"
      aria-valuemin={0}
      aria-valuemax={totalSteps}
      aria-valuenow={currentStep}
      aria-valuetext={count}
      style={styles.container}
    >
      <View aria-hidden style={styles.container}>
        <Text style={styles.count}>{count}</Text>
        <View style={styles.track}>
          <View style={[styles.fill, { width: `${currentStep / totalSteps * 100}%` }]} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignSelf: 'stretch',
    gap: designTokens.spacing.scale.xs,
  },
  count: {
    fontSize: designTokens.typography.sizes.caption,
    fontWeight: designTokens.typography.weights.bold,
    color: designTokens.colors.semantic.text,
    textAlign: 'center',
  },
  track: {
    height: 5,
    borderRadius: 3,
    overflow: 'hidden',
    backgroundColor: designTokens.colors.semantic.border,
  },
  fill: {
    height: '100%',
    borderRadius: 3,
    backgroundColor: designTokens.colors.semantic.primary,
  },
});
