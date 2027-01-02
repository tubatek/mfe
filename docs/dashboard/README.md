# TubaTek MFE quality dashboard

Latest snapshot **v1.2.1** · [CI runs](https://github.com/tubatek/mfe/actions/workflows/pull-request-ci.yml) · [Measurements](history.json) · [Testing guide](../quality.md)

## Performance

![Cold and warm activation by version](performance.svg)

## Bundle size

![Minified root module sizes by version](bundle.svg)

Each column starts at zero and uses its own scale. Lower values are better. The table gives exact values.

Version | Host | Cold ms | Warm ms | Raw B | gzip B | Brotli B | Heap B
---|---|---:|---:|---:|---:|---:|---:
1.0.0 | win32-x64 | 56.5 | 0.7 | 26603 | 10000 | 9018 | 2841884
1.1.0 | win32-x64 | 54.4 | 0.7 | 27728 | 10407 | 9425 | 2847468
1.1.1 | win32-x64 | 50.8 | 0.8 | 27728 | 10407 | 9425 | 2847464
1.1.2 | win32-x64 | 63.5 | 1.7 | 27728 | 10407 | 9425 | 2847464
1.1.3 | win32-x64 | 66.8 | 0.9 | 27728 | 10407 | 9425 | 2847468
1.1.4 | win32-x64 | 53.3 | 1.2 | 27928 | 10460 | 9442 | 2853080
1.1.5 | win32-x64 | 71.2 | 5.1 | 28850 | 10907 | 9851 | 2855528
1.2.0 | linux-x64 | 52.4 | 2.1 | 31564 | 11863 | 10704 | 2864392
1.2.1 | linux-x64 | 82 | 2.8 | 31755 | 11915 | 10764 | 2861352

## Release limits

Cold p95 ≤ 150 ms · Warm p95 ≤ 15 ms · Heap ≤ 8000000 B

Raw ≤ 32000 B · gzip ≤ 12000 B · Brotli ≤ 11000 B

## Reading the data

Versions 1.0.0 through 1.1.5 were remeasured from tagged CDN modules on one Windows host using the same Lab. Later snapshots come from release preparation. A snapshot is a candidate measurement. Confirm publication on the [releases page](https://github.com/tubatek/mfe/releases).

Compare timings within one environment. Cold measures navigation to active with caching disabled. Warm measures in-page switches. Both use the median of five p95 values. Heap is median post-GC usage. This measures activation, not paint. Bundle sizes exclude optional entry points and npm metadata.

See [methodology and reproduction](../quality.md#release-dashboard) for the exact toolchain, thresholds and limitations.
