const { readFileSync } = require("node:fs");
const { gzipSync } = require("node:zlib");

const bundlePath = "dist/bundles/advantage-core.umd.js";
const bundle = readFileSync(bundlePath);
const source = bundle.toString("utf8");
const gzipBytes = gzipSync(bundle, { level: 9 }).byteLength;

// Raised by 2.0 KB minified / 1.0 KB gzip (from 42_500 / 13_700) for the
// Midscroll options (height, behavior, scroll progress and publisher limits
// on creative requests). Turning Double Midscroll Single Creative into a
// Midscroll preset should win part of this back.
// Gzip raised again to 14_900 for the shared height resolver and the
// publisher-only option filter, leaving some headroom for the next change.
// Raised by 2.0 KB minified / 0.6 KB gzip for sticky pinning (pinning option).
// Making it the only method would win back most of this.
const limits = {
    minifiedBytes: 46_500,
    gzipBytes: 15_500
};
const forbiddenCompatibilityMarkers = [
    "highImpactJs",
    "[GAM Plugin]",
    "[Xandr Plugin]",
    "defineSlot",
    "slotRenderEnded"
];

const failures = [];
if (bundle.byteLength > limits.minifiedBytes) {
    failures.push(
        `minified size ${bundle.byteLength} exceeds ${limits.minifiedBytes} bytes`
    );
}
if (gzipBytes > limits.gzipBytes) {
    failures.push(`gzip size ${gzipBytes} exceeds ${limits.gzipBytes} bytes`);
}

for (const marker of forbiddenCompatibilityMarkers) {
    if (source.includes(marker)) {
        failures.push(`compatibility marker ${JSON.stringify(marker)} found`);
    }
}

if (failures.length > 0) {
    console.error(`Core bundle verification failed:\n- ${failures.join("\n- ")}`);
    process.exitCode = 1;
} else {
    console.log(
        `Core bundle verified: ${bundle.byteLength} bytes minified, ${gzipBytes} bytes gzip`
    );
}
