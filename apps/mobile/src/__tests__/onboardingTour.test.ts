import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import Module from 'node:module';

// Stub de AsyncStorage en entorno Node test
const originalLoad = (Module as unknown as {
  _load: (request: string, parent: NodeModule | null, isMain: boolean) => unknown;
})._load;

const storageBacking = new Map<string, string>();
const mockAsyncStorage = {
  async getItem(key: string): Promise<string | null> {
    return storageBacking.get(key) ?? null;
  },
  async setItem(key: string, value: string): Promise<void> {
    storageBacking.set(key, value);
  },
  async removeItem(key: string): Promise<void> {
    storageBacking.delete(key);
  },
};

(Module as unknown as {
  _load: (request: string, parent: NodeModule | null, isMain: boolean) => unknown;
})._load = function patchedLoad(request: string, parent: NodeModule | null, isMain: boolean) {
  if (request === '@react-native-async-storage/async-storage') {
    return { default: mockAsyncStorage, ...mockAsyncStorage };
  }
  return originalLoad.call(this, request, parent, isMain);
};

// eslint-disable-next-line @typescript-eslint/no-require-imports
const onboardingTourService = require('../services/onboardingTourService') as typeof import('../services/onboardingTourService');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const tourSteps = require('../components/onboarding/tourSteps') as typeof import('../components/onboarding/tourSteps');

describe('onboardingTourService', () => {
  beforeEach(() => {
    storageBacking.clear();
    onboardingTourService.__resetOnboardingTourTestDeps();
    onboardingTourService.__setOnboardingTourTestDeps({ storage: mockAsyncStorage });
  });

  it('tracks completion per userId independently and survives reset', async () => {
    assert.equal(await onboardingTourService.hasCompletedOnboardingTour('user-a'), false);
    assert.equal(await onboardingTourService.hasCompletedOnboardingTour('user-b'), false);

    await onboardingTourService.markOnboardingTourCompleted('user-a');
    assert.equal(await onboardingTourService.hasCompletedOnboardingTour('user-a'), true);
    assert.equal(await onboardingTourService.hasCompletedOnboardingTour('user-b'), false);

    await onboardingTourService.resetOnboardingTour('user-a');
    assert.equal(await onboardingTourService.hasCompletedOnboardingTour('user-a'), false);
  });

  it('consumes replay requests exactly once', () => {
    assert.equal(onboardingTourService.consumeOnboardingTourReplay(), false);
    onboardingTourService.requestOnboardingTourReplay();
    assert.equal(onboardingTourService.consumeOnboardingTourReplay(), true);
    assert.equal(onboardingTourService.consumeOnboardingTourReplay(), false);
  });

  it('degrades gracefully to completed when storage throws', async () => {
    onboardingTourService.__setOnboardingTourTestDeps({
      storage: {
        async getItem() {
          throw new Error('storage failure');
        },
        async setItem() {
          throw new Error('storage failure');
        },
        async removeItem() {
          throw new Error('storage failure');
        },
      },
    });
    assert.equal(await onboardingTourService.hasCompletedOnboardingTour('user-x'), true);
    await onboardingTourService.markOnboardingTourCompleted('user-x');
  });
});

describe('tourSteps geometry & definitions', () => {
  it('defines 8 unique steps covering Fósi, the 6 hub sections, and Profile', () => {
    assert.equal(tourSteps.HOME_TOUR_STEPS.length, 8);
    const keys = tourSteps.HOME_TOUR_STEPS.map((s) => s.targetKey);
    assert.deepEqual(keys, [
      'fosi',
      'today',
      'calendar',
      'plans',
      'bible',
      'prayers',
      'community',
      'profile',
    ]);
    for (const step of tourSteps.HOME_TOUR_STEPS) {
      assert.ok(step.title.trim().length > 0);
      assert.ok(step.description.trim().length > 10);
    }
  });

  it('builds even-odd SVG path with inner rounded cutout and handles null hole', () => {
    const emptyHole = tourSteps.buildSpotlightCutoutPath(390, 844, null, 20);
    assert.equal(emptyHole, 'M0 0 H390 V844 H0 Z');

    const withHole = tourSteps.buildSpotlightCutoutPath(
      390,
      844,
      { x: 20, y: 120, width: 160, height: 170 },
      24
    );
    assert.ok(withHole.startsWith('M0 0 H390 V844 H0 Z M'));
    assert.ok(withHole.includes('A24 24 0 0 1'));
  });

  it('places tooltip below top targets and above bottom targets within safe bounds', () => {
    const below = tourSteps.computeTooltipPlacement({
      viewportHeight: 844,
      hole: { x: 16, y: 50, width: 52, height: 52 },
      estimatedCardHeight: 230,
      topInset: 44,
      bottomInset: 24,
    });
    assert.equal(below.placement, 'below');
    assert.ok(below.top >= 102);

    const above = tourSteps.computeTooltipPlacement({
      viewportHeight: 844,
      hole: { x: 16, y: 600, width: 170, height: 170 },
      estimatedCardHeight: 230,
      topInset: 44,
      bottomInset: 24,
    });
    assert.equal(above.placement, 'above');
    assert.ok(above.top + 230 <= 600);
  });
});
