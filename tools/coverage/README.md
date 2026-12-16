# Authored Burrow Brigade coverage

With Node 24:

```sh
npm ci --prefix tools/coverage --ignore-scripts --no-audit --no-fund
npm run coverage
```

The report instruments all three authored game modules before TypeScript
emission. It runs the four original suites plus an app entry test exercising
real firing, persistence and rendering paths with DOM, Canvas and storage
doubles. It does not verify browser rendering. The report has no percentage
gate. Production code, root dependency lock and existing workflows are unchanged.

Set `BURROW_BRIGADE_COVERAGE_JSON` to a file path to inspect the raw per-location coverage counters.
