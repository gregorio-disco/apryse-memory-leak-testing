# Apryse (PDFTron) Memory Leak Testing

A repository documenting memory leak investigation and testing for Apryse WebViewer (formerly PDFTron). This includes the discovery of a critical memory leak in Core.Gb and the fix using `refreshTextData()`.

## The Problem

When rapidly navigating through PDF documents with text highlighting/search enabled in Apryse WebViewer 11.11.0, the internal `Core.Gb` Map accumulates cached text data and never releases it, causing significant memory leaks.

**Observed leak rates:**
- **Without fix**: ~465-555KB per document (46-55MB for 100 docs)
- **With fix**: ~36-100KB per document (4-10MB for 100 docs)
- **Improvement**: 89-93% reduction in memory leaks

## The Fix

The issue was that `closeDocument()` and `unloadResources()` do not clear the internal `Core.Gb` text cache. The solution is to call `refreshTextData()` before cleanup:

```typescript
// In your document cleanup/unmount logic:
return () => {
  if (docViewer.getDocument()) {
    // CRITICAL: This clears the Core.Gb text cache
    docViewer.getDocument().refreshTextData();
    docViewer.getDocument().unloadResources();
  }

  // Properly await closeDocument before disposing
  docViewer.closeDocument().then(() => {
    docViewer.dispose();
  });
};
```

### Why This Works

According to Apryse documentation, `refreshTextData()` is designed to:
> "Refresh the text data stored by the viewer. Useful if the text content of the document has changed, e.g. after a redaction."

When called before `unloadResources()`, it forces Apryse to clear its internal text cache (stored in `Core.Gb` Map), preventing memory accumulation across document navigations.

## Memory Leak Testing with Memlab

This repository includes tools to test for memory leaks in Apryse-based applications using [Memlab](https://facebook.github.io/memlab/).

### Prerequisites

- Node.js 18+
- Yarn
- An Apryse-based application to test

### Installation

```bash
git clone https://github.com/YOUR_USERNAME/apryse-memory-leak-testing.git
cd apryse-memory-leak-testing
yarn install
```

### Running Tests

The main test navigates through multiple PDF documents and measures memory leaks:

```bash
# Test with 20 documents (quick test)
yarn test:memory --spec=./scenarios/pdf-hit-jumper-viewer.ts --doc-limit=20 --headed

# Test with 110 documents (thorough test)
yarn test:memory --spec=./scenarios/pdf-hit-jumper-viewer.ts --doc-limit=110 --headed

# Run without browser UI (faster)
yarn test:memory --spec=./scenarios/pdf-hit-jumper-viewer.ts --doc-limit=20
```

### Test Configuration

Edit `tools/testMemoryLeaks/scenarios/pdf-hit-jumper-viewer.ts` to configure:
- Target URL
- Authentication credentials
- Document selectors
- Network idle timeouts

### Understanding Results

Memlab will output leak traces showing:
- Number of leaks found
- Retained object sizes
- Memory retention paths

**Key metric**: Look for `Core.Gb (variable)` in the leak traces. If present, text cache is not being cleared properly.

## Test Results

### Before Fix (Baseline)

**20 documents:**
- Core.Gb leak: 7-9MB
- Total leaks: 9-11MB
- Per document: 465-555KB/doc

**Projected 110 documents:**
- Expected: ~51-61MB

### After Fix (with refreshTextData)

**20 documents:**
- Core.Gb leak: 0MB ✅
- Total leaks: 2.0MB
- Per document: 100KB/doc

**110 documents:**
- Core.Gb leak: 0MB ✅
- Total leaks: 4.0MB
- Per document: 36KB/doc

**Improvement: 89-93% reduction in memory leaks**

## Investigation Methodology

Our investigation followed systematic debugging:

1. **Reproduced consistently** - Used Memlab to capture heap snapshots during document navigation
2. **Identified Core.Gb** - Traced leak to internal Apryse `Core.Gb` Map growing unbounded
3. **Tested hypotheses** - Tried various cleanup approaches:
   - ❌ `clearSearchResults()` - No effect
   - ❌ `closeDocument().then(dispose)` - No effect
   - ❌ Removing `loadPageText()` - Made it worse
   - ✅ `refreshTextData()` - Eliminated Core.Gb leak
4. **Verified at scale** - Tested with 20, 50, 110 documents to confirm fix scales

## Common Pitfalls

### 1. Not Awaiting closeDocument()

**Wrong:**
```typescript
docViewer.closeDocument();
docViewer.dispose(); // Called immediately!
```

**Correct:**
```typescript
docViewer.closeDocument().then(() => {
  docViewer.dispose(); // Wait for cleanup
});
```

### 2. Missing refreshTextData()

Without `refreshTextData()`, the Core.Gb cache persists across document loads:

```typescript
// Before (leaks memory):
docViewer.getDocument().unloadResources();
docViewer.closeDocument();

// After (prevents leaks):
docViewer.getDocument().refreshTextData(); // Clears Core.Gb!
docViewer.getDocument().unloadResources();
docViewer.closeDocument();
```

## Affected Versions

- **Confirmed**: Apryse WebViewer 11.11.0
- **Likely affected**: Other 11.x versions
- **To be tested**: Earlier versions (10.x, etc.)

## Related Issues

This fix addresses memory accumulation when:
- Loading multiple documents sequentially
- Using text search/highlighting features
- Calling `loadPageText()` for text extraction
- Navigating through search results with hit highlighting

## Contributing

If you discover additional memory leak patterns or improvements to the testing methodology, please open an issue or PR!

## License

MIT

## Acknowledgments

This investigation and fix were developed using systematic debugging methodology and Memlab heap snapshot analysis.
