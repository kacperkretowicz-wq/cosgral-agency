import { spawnSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { lstatSync, readFileSync, realpathSync } from 'node:fs';
import { isAbsolute, relative } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const root = new URL('./release/', import.meta.url);
const expectedHost = 'h109.seohost.pl';
const publicOrigin = 'https://cosgral.pl/';
const hash = value => createHash('sha256').update(value).digest('hex');
const sha256 = /^[a-f0-9]{64}$/;
const pathPattern = /^(?:[a-zA-Z0-9_-][a-zA-Z0-9_.-]*\/)*[a-zA-Z0-9_-][a-zA-Z0-9_.-]*\.(?:html|css|js|mjs|json|webmanifest|xml|txt|svg|jpe?g|png|avif|webp|gif|ico|mp4|webm|woff2?|glb|gltf)$/;
const scriptName = /^(?:cosgral-menu-cube|home-nav-menu|portfolio-cube|subpage-cube)\.js$/;

function refreshScriptTags(contents, path, { to, scripts }) {
  const found = new Set();
  const html = contents.toString('utf8');
  if (!Buffer.from(html).equals(contents)) throw new Error(`Invalid UTF-8 on live: ${path}`);
  const result = html.replace(/(<script\b[^>]*?\bsrc=["'](?:\.\.\/)?)([a-z-]+\.js)\?v=([a-zA-Z0-9-]+)(?=["'])/g,
    (tag, start, name, version) => {
      if (!Object.hasOwn(scripts, name)) return tag;
      if (found.has(name)) throw new Error(`Duplicate script ${name} in ${path}`);
      found.add(name);
      if (version === to) return tag;
      if (!scripts[name].includes(version)) throw new Error(`Unexpected ${name} version in ${path}`);
      return `${start}${name}?v=${to}`;
    });
  if (found.size !== Object.keys(scripts).length) throw new Error(`Expected script tags missing in ${path}`);
  return Buffer.from(result);
}

export function loadRelease(entries, readSource) {
  if (!Array.isArray(entries) || !entries.length) throw new Error('Empty release manifest');
  const seen = new Set();
  const files = entries.map(({ path, before, after, refresh }) => {
    if (typeof path !== 'string' || !pathPattern.test(path) || seen.has(path.toLowerCase())) {
      throw new Error('Invalid or duplicate release entry');
    }
    seen.add(path.toLowerCase());
    if (refresh) {
      const { to, scripts } = refresh;
      const versions = /^[a-zA-Z0-9-]+$/;
      if (!path.endsWith('.html') || typeof to !== 'string' || !versions.test(to) ||
          !scripts || !Object.keys(scripts).length ||
          !Object.entries(scripts).every(([name, old]) => scriptName.test(name) &&
            Array.isArray(old) && old.length && old.every(value => typeof value === 'string' && versions.test(value)))) {
        throw new Error(`Invalid script update in manifest: ${path}`);
      }
      return { path, refresh };
    }
    if (!(before === null || (typeof before === 'string' && sha256.test(before))) ||
        typeof after !== 'string' || !sha256.test(after)) {
      throw new Error(`Invalid file checksum in manifest: ${path}`);
    }
    const source = readSource(path);
    if (hash(source) !== after) throw new Error(`Release checksum mismatch: ${path}`);
    return { path, before, after, source };
  });
  return files.sort((a, b) => Number(a.path.endsWith('.html')) - Number(b.path.endsWith('.html')));
}

export async function publishRelease(files, transport, publish, report = console.log) {
  const pending = [];
  const verified = [];
  for (const file of files) {
    const original = transport.read(file.path);
    const current = original === null ? null : hash(original);
    if (file.refresh && original === null) throw new Error(`Live page missing: ${file.path}`);
    const source = file.refresh ? refreshScriptTags(original, file.path, file.refresh) : file.source;
    const after = file.refresh ? hash(source) : file.after;
    verified.push({ path: file.path, after });
    if (current === after) continue;
    if (!file.refresh && current !== file.before) throw new Error(`Live version changed before deployment: ${file.path}`);
    pending.push({ path: file.path, before: current, after, source, original });
  }
  report(`Preflight passed: ${pending.length} update(s), ${files.length - pending.length} already current`);
  if (!publish) return;

  const updated = [];
  try {
    for (const file of pending) {
      const current = transport.read(file.path);
      if ((current === null ? null : hash(current)) !== file.before) {
        throw new Error(`Live version changed while preparing to publish: ${file.path}`);
      }
      updated.push(file);
      transport.put(file.path, file.source);
      report(`Published ${file.path}`);
    }
    for (const file of verified) {
      if (hash(await transport.readPublic(file.path)) !== file.after) {
        throw new Error(`Public verification failed: ${file.path}`);
      }
    }
  } catch (error) {
    const restoreErrors = [];
    for (const file of updated.reverse()) {
      try {
        const current = transport.read(file.path);
        const digest = current === null ? null : hash(current);
        if (digest === file.before) continue;
        if (digest !== file.after) throw new Error('another writer changed this file');
        if (file.original === null) transport.remove(file.path);
        else transport.put(file.path, file.original);
      } catch {
        restoreErrors.push(file.path);
      }
    }
    if (restoreErrors.length) {
      throw new Error(`${error.message}. Check rollback manually: ${restoreErrors.join(', ')}`);
    }
    throw new Error(`${error.message}. Changes from this run were rolled back.`);
  }
  report(`Public SHA-256 verified for ${files.length} file(s)`);
}

function createTransport(username, password, port) {
  const base = `ftp://${expectedHost}:${port}/`;
  const nextVersion = randomUUID();
  const common = ['--disable', '--silent', '--show-error', '--ssl-reqd', '--proto', '=ftp',
    '--connect-timeout', '15', '--max-time', '90', '--user', `${username}:${password}`];
  const invoke = (args, { input, missing = false } = {}) => {
    const result = spawnSync('curl', [...common, ...args], { input, maxBuffer: 128 * 1024 * 1024 });
    if (missing && result.status === 78) return null;
    if (result.status !== 0) throw new Error(`FTPS request failed (curl exit ${result.status ?? 'unavailable'})`);
    return result.stdout;
  };
  const read = path => invoke([base + path], { missing: true });
  const remove = path => invoke(['--quote', `DELE /${path}`, '--list-only', base]);
  return {
    read,
    remove,
    put(path, bytes) {
      const tempPath = `${path}.deploy-${nextVersion}.tmp`;
      try {
        // Upload alongside the destination, then replace it with a single rename.
        invoke(['--ftp-create-dirs', '--upload-file', '-', base + tempPath], { input: bytes });
        const uploaded = read(tempPath);
        if (!uploaded || !uploaded.equals(bytes)) throw new Error('Staged file verification failed');
        invoke(['--quote', `RNFR /${tempPath}`, '--quote', `RNTO /${path}`, '--list-only', base]);
      } catch (error) {
        try { remove(tempPath); } catch { /* The stage may never have been created. */ }
        throw new Error(`Could not replace ${path}: ${error.message}`);
      }
    },
    async readPublic(path) {
      const url = new URL(path, publicOrigin);
      url.searchParams.set('deploy', nextVersion);
      await sleep(650);
      for (let attempt = 0; attempt < 4; attempt++) {
        const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(20000) });
        if (response.ok) return Buffer.from(await response.arrayBuffer());
        await response.body?.cancel();
        if (response.status !== 429 || attempt === 3) {
          throw new Error(`Public file returned HTTP ${response.status}: ${path}`);
        }
        const delay = Number(response.headers.get('retry-after')) || 5 * (attempt + 1);
        await sleep(Math.min(60, delay) * 1000);
      }
    },
  };
}

function readSource(path) {
  const source = new URL(path, root);
  const resolved = relative(realpathSync(root), realpathSync(source));
  if (!lstatSync(source).isFile() || resolved.startsWith('..') || isAbsolute(resolved)) {
    throw new Error(`Release source is outside the release folder or is not a regular file: ${path}`);
  }
  return readFileSync(source);
}

async function main() {
  const entries = JSON.parse(readFileSync(new URL('./cosgral-release.json', import.meta.url), 'utf8'));
  const release = loadRelease(entries, readSource);
  if (process.argv.includes('--check-manifest')) {
    console.log(`Validated ${release.length} release file(s)`);
    return;
  }
  const { COSGRAL_FTPS_USER: username, COSGRAL_FTPS_PASSWORD: password,
    COSGRAL_FTPS_PORT: configuredPort, COSGRAL_PUBLISH } = process.env;
  const port = configuredPort || '21';
  if (!username || !password || !/^\d{1,5}$/.test(port) || Number(port) < 1 || Number(port) > 65535) {
    throw new Error('Configure COSGRAL_FTPS_USER and COSGRAL_FTPS_PASSWORD in GitHub Actions');
  }
  await publishRelease(release, createTransport(username, password, port), COSGRAL_PUBLISH === 'true');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
