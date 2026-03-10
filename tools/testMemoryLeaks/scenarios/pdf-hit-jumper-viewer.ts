import '../../../injectDotenv.js';
import { config } from 'dotenv';
import { LeakScenario } from '../types';
import { leakFilter } from '../utils/leakFilter';
import yargs from 'yargs/yargs';
import { hideBin } from 'yargs/helpers';

// Also load from .env explicitly to ensure smoke test credentials are available
config({ path: '.env' });

// Parse command-line arguments
const argv = yargs(hideBin(process.argv)).parse();
const docLimit = typeof argv.docLimit === 'number' ? argv.docLimit : 100;

// Hardcoded search URL with hit highlighting from smoke test
const SEARCH_URL =
  'https://app.dev.csdisco.com/review/9c745f5be16b458295c57eac6201eb51/?s=contract%20/10%20payment%20monday%20richard%20Ev!%20!day!&folderId=1&includeSubfolders=false&ediscovery-viewer-ui:port=9008';

// Network idle options for pages with background activity
const networkIdleOptions = {
  timeout: 60000, // 60 second timeout
  idleTime: 1000, // Consider idle after 1 second of low activity
  concurrency: 2, // Allow up to 2 concurrent connections
};

/**
 * Wait for the pdfHitJumperReady analytics event
 * This ensures the hit jumper has fully initialized before proceeding
 */
async function waitForPdfHitJumperReady(page: any): Promise<void> {
  await page.waitForRequest(
    request => {
      if (!request.url().includes('/log')) {
        return false;
      }
      const postData = request.postData();
      if (!postData) {
        return false;
      }
      try {
        const data = JSON.parse(postData);
        return data.actionName === 'pdfHitJumperReady';
      } catch {
        return false;
      }
    },
    { timeout: 60000 }
  );
}

export const scenario: LeakScenario = {
  name: () => `pdf hit jumper viewer (${docLimit} docs)`,
  url: () => SEARCH_URL,
  maxLeakCount: 10, // Conservative threshold, adjust based on actual results

  setup: async page => {
    console.log(
      `Setting up PDF hit jumper test with ${docLimit} document limit`
    );

    // Navigate to search URL
    await page.goto(SEARCH_URL);

    // Handle authentication
    console.log('Waiting for login form...');
    await page.waitForSelector('[id="username"]', { timeout: 60000 });

    console.log('Entering username...');
    await page.type(
      '[id="username"]',
      process.env.VIEWER_SMOKE_MATTER_USERNAME || '',
      { delay: 100 }
    );
    await page.click('[type="submit"]');

    console.log('Entering password...');
    await page.waitForSelector('[id="password"]', { timeout: 60000 });
    await page.type(
      '[id="password"]',
      process.env.VIEWER_SMOKE_MATTER_PASSWORD || '',
      { delay: 100 }
    );
    await page.click('[type="submit"]');

    // Wait for redirect to search results
    console.log('Waiting for search results...');
    await page.waitForSelector('[data-testid="search-result-item"]', {
      timeout: 60000,
    });

    // Navigate to URL again (login doesn't preserve redirect)
    await page.goto(SEARCH_URL);

    // Wait for search results to be ready
    await page.waitForSelector('[data-testid="search-result-item"]', {
      timeout: 60000,
    });
    await page.waitForNetworkIdle(networkIdleOptions);

    console.log('Setup complete - initial snapshot will be taken');
  },

  action: async page => {
    console.log('Starting document iteration...');

    // Click first document to open viewer
    console.log('Opening first document...');
    await page.click('[data-testid="search-result-item"]');
    await waitForPdfHitJumperReady(page);
    await page.waitForNetworkIdle(networkIdleOptions);
    await new Promise(r => setTimeout(r, 500));

    // Iterate through remaining documents
    for (let i = 1; i < docLimit; i++) {
      // Check if we've reached the end of results
      const nextButtonDisabled = await page.$(
        '[data-qa="viewer-nav__next"][disabled]'
      );
      if (nextButtonDisabled !== null) {
        console.log(`Reached end of results at document ${i}`);
        break;
      }

      console.log(`Navigating to document ${i + 1} of ${docLimit}...`);
      await page.click('[data-qa="viewer-nav__next"]');
      await waitForPdfHitJumperReady(page);
      await page.waitForNetworkIdle(networkIdleOptions);
      await new Promise(r => setTimeout(r, 500));
    }

    console.log('Document iteration complete');
  },

  back: async page => {
    console.log('Closing viewer...');
    await page.click('[data-qa="close"]');
    await page.waitForSelector('[data-qa="close"]', {
      hidden: true,
      timeout: 60000,
    });
    console.log('Viewer closed - final snapshot will be taken');
  },

  leakFilter: leakFilter,
};
