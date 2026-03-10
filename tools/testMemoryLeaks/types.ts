import type { IScenario } from '@memlab/core';

export type LeakScenario = IScenario & {
  name: () => string;
  /**
   * Maximum amount of leaks allowed for the test scenario to past.
   * Leaks exceeding this number will fail the test. Usually defined
   * as current known leaks plus 1-2 to account for deviating runs.
   **/
  maxLeakCount: number;
};
