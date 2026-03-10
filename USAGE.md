# Usage Guide

## Quick Start

1. **Clone and install:**
   ```bash
   git clone https://github.com/YOUR_USERNAME/apryse-memory-leak-testing.git
   cd apryse-memory-leak-testing
   yarn install
   ```

2. **Configure test:**
   - Copy `.env.example` to `.env`
   - Edit `tools/testMemoryLeaks/scenarios/pdf-hit-jumper-viewer.ts`
   - Update the `SEARCH_URL` to point to your Apryse app
   - Adjust selectors if needed

3. **Run test:**
   ```bash
   yarn test:memory --spec=./scenarios/pdf-hit-jumper-viewer.ts --doc-limit=20 --headed
   ```

## Creating Your Own Test Scenario

Create a new file in `tools/testMemoryLeaks/scenarios/`:

```typescript
import { LeakScenario } from '../types';
import { leakFilter } from '../utils/leakFilter';

export const scenario: LeakScenario = {
  name: () => 'My Test Scenario',
  url: () => 'https://your-app.com',
  maxLeakCount: 10,

  setup: async (page) => {
    // Navigate and authenticate
    await page.goto('https://your-app.com');
    // ... setup code
  },

  action: async (page) => {
    // Perform actions that might leak memory
    for (let i = 0; i < 20; i++) {
      // Navigate through documents, etc.
    }
  },

  back: async (page) => {
    // Return to initial state
    await page.click('[data-qa="close"]');
  },

  leakFilter: leakFilter,
};
```

## Interpreting Results

### Good Results (No Core.Gb Leak)

```
10 leak(s) found, below threshold of 10
--Retained size of leaked objects: 923.1KB--
--Retained size of leaked objects: 458.7KB--
... (no Core.Gb in traces)
```

### Bad Results (Core.Gb Leak Present)

```
14 leak(s) found @ test (50 docs)
--Retained size of leaked objects: 25.1MB--  ← Large leak
...
  --Core (property)--->  [<closure>] (closure)
  --Gb (variable)--->  [Map] (object) [25MB]  ← Core.Gb leak!
```

## Troubleshooting

### Test Times Out

Increase timeout in scenario:
```typescript
const networkIdleOptions = {
  timeout: 120000, // Increase this
  idleTime: 1000,
  concurrency: 2,
};
```

### Selector Not Found

Update selectors in your scenario to match your app:
```typescript
await page.waitForSelector('[data-testid="your-selector"]', {
  timeout: 60000,
});
```

### Authentication Fails

Ensure credentials are set in `.env`:
```bash
VIEWER_SMOKE_MATTER_USERNAME=your-username
VIEWER_SMOKE_MATTER_PASSWORD=your-password
```

## Advanced Usage

### Running Without Browser UI

Remove `--headed` flag for faster tests:
```bash
yarn test:memory --spec=./scenarios/pdf-hit-jumper-viewer.ts --doc-limit=20
```

### Testing Different Document Counts

```bash
# Quick test
yarn test:memory --doc-limit=20 --headed

# Thorough test
yarn test:memory --doc-limit=100 --headed

# Stress test
yarn test:memory --doc-limit=200 --headed
```

### Analyzing Heap Snapshots

Heap snapshots are saved to `tools/testMemoryLeaks/results/data/`:
- `s1.heapsnapshot` - Baseline
- `s2.heapsnapshot` - After actions
- `s3.heapsnapshot` - After cleanup

You can load these in Chrome DevTools:
1. Open Chrome DevTools
2. Go to Memory tab
3. Click "Load" and select a `.heapsnapshot` file
4. Analyze the heap

## Best Practices

1. **Start small** - Test with 10-20 documents first
2. **Use --headed mode** - Watch the test run to debug issues
3. **Check selectors** - Ensure your app's selectors match the test
4. **Verify fix** - Run before and after implementing the fix to confirm improvement
5. **Document results** - Save memlab output to track improvements over time

## Example Workflow

```bash
# 1. Baseline test (before fix)
yarn test:memory --doc-limit=20 --headed > baseline-results.txt

# 2. Implement fix in your app
# (Add refreshTextData() to cleanup)

# 3. Test with fix
yarn test:memory --doc-limit=20 --headed > fixed-results.txt

# 4. Compare results
grep "Retained size" baseline-results.txt
grep "Retained size" fixed-results.txt

# 5. Test at scale
yarn test:memory --doc-limit=100 --headed > scale-test.txt
```
