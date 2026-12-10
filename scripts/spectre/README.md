Optional independent reference check (no network access during normal builds or tests).
After building the core package, download the authors' BSD 3-Clause reference archive:

```sh
curl -fsSL 'https://cs.uwaterloo.ca/~csk/spectre/spectreviz.tar.gz' -o /tmp/spectreviz.tar.gz
tar -xzOf /tmp/spectreviz.tar.gz spectreviz/spectre.js > /tmp/spectreviz.js
node scripts/spectre/compare-reference.mjs /tmp/spectreviz.js
```

The comparator checks the pinned JS SHA-256 before executing the original viewer's
geometry-only functions. It compares every vertex and leaf label for all nine roots at
depths 0–3, in hierarchy order. The library uses exact integer addresses and endpoint
arithmetic; the independent reference uses floating point. The original terms
are reproduced in packages/core/SPECTRE-LICENSE.txt.
