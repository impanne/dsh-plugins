// Usage: node scripts/assert-release.mjs [<tag>]
// Exits 1 when the release tag does not match the version of the package that
// would be published, so the publish workflow never ships the wrong build.
// An empty tag (manual workflow run) skips the check and publishes the package version as-is.
import { readFileSync } from 'node:fs';

const PACKAGE = 'plugins/dsh-pure-quota-dock/package.json';
const tag = (process.argv[2] || '').trim();
const { version } = JSON.parse(readFileSync(new URL(`../${PACKAGE}`, import.meta.url), 'utf8'));
const expected = `v${version}`;

if (!tag) {
  console.log(`No tag supplied (manual run): publishing ${PACKAGE} at version ${version}.`);
} else if (tag !== expected) {
  console.error(
    `Release tag "${tag}" does not match ${PACKAGE} version "${version}" (expected "${expected}"). Nothing published.`,
  );
  process.exit(1);
} else {
  console.log(`Release tag "${tag}" matches ${PACKAGE} version "${version}".`);
}
