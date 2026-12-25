// Usage: node scripts/resolve-release.mjs [<tag>]
//
// Resolves a GitHub Release tag to the ONE plugin it publishes and verifies the
// package version, so the publish workflow can never ship the wrong build.
//
//   <plugin>@v<version>   publishes plugins/<plugin>; works with any number of plugins
//   v<version>            accepted only while the repository has exactly one plugin
//   (no tag)              manual run; also only with exactly one plugin
//
// On success the workspace path (plugins/<plugin>) is the only stdout line;
// explanations go to stderr. Any other outcome exits 1 without printing a path.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const pluginsDir = fileURLToPath(new URL('../plugins/', import.meta.url));
const plugins = readdirSync(pluginsDir, { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && existsSync(join(pluginsDir, entry.name, 'package.json')))
  .map((entry) => entry.name)
  .sort();

const fail = (reason) => {
  console.error(`${reason} Nothing published.`);
  process.exit(1);
};

if (plugins.length === 0) fail('No plugin found under plugins/ (a plugin is a directory with its own package.json).');

const list = `(${plugins.join(', ')})`;
const tag = (process.argv[2] || '').trim();
const versionOf = (name) => JSON.parse(readFileSync(join(pluginsDir, name, 'package.json'), 'utf8')).version;
const hint = `use "<plugin>@v<version>", e.g. "${plugins[0]}@v${versionOf(plugins[0])}"`;

let name;
if (!tag) {
  if (plugins.length !== 1) fail(`No tag supplied, but the repository has ${plugins.length} plugins ${list}; ${hint}.`);
  name = plugins[0];
  console.error(`No tag supplied (manual run): publishing ${name} at its current version ${versionOf(name)}.`);
} else {
  const match = /^(?:([a-z0-9._-]+)@)?(v\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)$/.exec(tag);
  if (!match) fail(`Release tag "${tag}" is not a version tag; ${hint}.`);
  const [, tagged, version] = match;
  if (!tagged && plugins.length !== 1) {
    fail(`Release tag "${tag}" names no plugin, but the repository has ${plugins.length} plugins ${list}; ${hint}.`);
  }
  name = tagged || plugins[0];
  if (!plugins.includes(name)) fail(`Release tag "${tag}" names unknown plugin "${name}"; known plugins ${list}.`);
  const expected = `v${versionOf(name)}`;
  if (version !== expected) {
    fail(`Release tag "${tag}" does not match ${name} version "${expected}"; expected "${name}@${expected}".`);
  }
  console.error(`Release tag "${tag}" matches ${name} version ${expected}.`);
}

process.stdout.write(`plugins/${name}\n`);
