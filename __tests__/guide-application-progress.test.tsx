import React from 'react';
import { render, screen } from '@testing-library/react-native';

import { GuideApplicationProgress } from '@/components/supplier/GuideApplicationProgress';

it('shows the total before the guide starts the application', () => {
  render(<GuideApplicationProgress />);

  expect(screen.getByText('8 application steps')).toBeTruthy();
  expect(screen.queryByRole('progressbar')).toBeNull();
});

it.each([
  ['basic-info', 1],
  ['verification', 2],
  ['photos', 3],
  ['categories', 4],
  ['services', 5],
  ['regions', 6],
  ['availability', 7],
  ['payment', 8],
] as const)('shows the correct guide application count on %s', (step, number) => {
  render(<GuideApplicationProgress step={step} />);

  const count = `Step ${number} of 8`;
  expect(screen.getByText(count, { includeHiddenElements: true })).toBeTruthy();
  expect(screen.getByRole('progressbar', { name: 'Guide application progress' }))
    .toHaveAccessibilityValue({ min: 0, max: 8, now: number, text: count });
});
