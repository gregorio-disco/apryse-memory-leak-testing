import '../../injectDotenv';
import { findLeaks } from '@memlab/api';
import { MemLabConfig, fileManager } from '@memlab/core';
import { BrowserInteractionResultReader, testInBrowser } from 'memlab';
import type { RunOptions } from 'memlab';
import { TestPlanner } from '@memlab/e2e';
import { scenario as defaultScenario } from './scenarios/default-viewer';
import { scenario as workflowScenario } from './scenarios/workflow-viewer';
import { scenario as sampleScenario } from './scenarios/sample-viewer';
import { scenario as pdfHitJumperScenario } from './scenarios/pdf-hit-jumper-viewer';
import yargs from 'yargs/yargs';
import { hideBin } from 'yargs/helpers';
import os from 'os';
import v8 from 'v8';
import { LeakScenario } from './types';

console.log(process.memoryUsage());
const heapStats = v8.getHeapStatistics();
const heapStatsMB = heapStats;
for (const key in heapStatsMB) {
  heapStatsMB[key] = `${(
    ((heapStatsMB[key] / 1024 / 1024) * 100) /
    100
  ).toFixed(2)} MB`;
}
console.table(heapStatsMB);
console.log(os.arch());

const argv = yargs(hideBin(process.argv)).parse();

const allScenarios: LeakScenario[] = [
  defaultScenario,
  workflowScenario,
  sampleScenario,
  pdfHitJumperScenario,
];

const MAX_RETRIES = 2;

function getConfigFromRunOptions(options: RunOptions): MemLabConfig {
  let config = MemLabConfig.getInstance();
  if (options.workDir) {
    fileManager.initDirs(config, { workDir: options.workDir });
  } else {
    config = MemLabConfig.resetConfigWithTransientDir();
  }
  // Allow --headed flag to run browser in visible mode for debugging
  config.puppeteerConfig.headless = !argv.headed;
  // Always use incognito mode to prevent session persistence between runs
  config.puppeteerConfig.args = config.puppeteerConfig.args || [];
  config.puppeteerConfig.args.push('--incognito');
  config.disableWebSecurity = true;
  config.isFullRun = !!options.snapshotForEachStep;
  config.oversizeObjectAsLeak = true;
  config.oversizeThreshold = 50000;
  config.skipWarmup = true;
  config.skipScreenshot = true;
  return config;
}
/**
 * Take snapshots of the scenarios
 * @param options the options to use
 * @returns the result reader
 */
export async function takeSnapshotsLocal(options: RunOptions = {}) {
  const config = getConfigFromRunOptions(options);
  config.externalCookiesFile = options.cookiesFile;
  config.scenario = options.scenario;
  const testPlanner = new TestPlanner();
  const { evalInBrowserAfterInitLoad } = options;
  await testInBrowser({
    testPlanner,
    config,
    evalInBrowserAfterInitLoad,
  });
  return BrowserInteractionResultReader.from(config.workDir);
}

// Gathers the scenarios to runs
async function getScenarios() {
  // if --spec="path/to/scenario.ts" is passed, run that one scenario
  if (typeof argv.spec === 'string') {
    console.log('Loading spec', argv.spec);

    const { scenario } = require(argv.spec);
    return [scenario];
  }

  return allScenarios;
}

(async function () {
  const testScenarios = await getScenarios();

  const scenarios = testScenarios.map(scenario => {
    return async () => {
      let retries = 0;
      let message = '';
      while (retries < MAX_RETRIES) {
        try {
          console.log('Running scenario', scenario.name(), scenario.url());
          const leaks = await findLeaks(
            await takeSnapshotsLocal({
              scenario,
              workDir: './tools/testMemoryLeaks/results',
            })
          );
          if (leaks.length > scenario.maxLeakCount) {
            throw new Error(
              `${leaks.length} leak(s) found @ ${scenario.name()}`
            );
          } else {
            message = `${leaks.length} leak(s) found, below threshold of ${
              scenario.maxLeakCount
            } @ ${scenario.name()}`;
            break;
          }
        } catch (error: any) {
          console.error(error.message);
          retries++;
        }
      }

      if (retries === MAX_RETRIES) {
        throw new Error(
          `Failed to run scenario ${scenario.name()} after ${MAX_RETRIES} retries`
        );
      }

      return message;
    };
  });

  const promiseExecution = async () => {
    for (const promise of scenarios) {
      try {
        const message = await promise();
        console.log(message);
      } catch (error: any) {
        console.error(error.message);
        throw error;
      }
    }
  };
  await promiseExecution();
  process.exit(0);
})();
