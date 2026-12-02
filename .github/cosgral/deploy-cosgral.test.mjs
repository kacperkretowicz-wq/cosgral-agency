import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadRelease, publishRelease } from './deploy-cosgral.mjs';

const hash = value => createHash('sha256').update(value).digest('hex');
const oldScript = Buffer.from('old script');
const newScript = Buffer.from('new script');
const oldPage = Buffer.from('<p>Latest live content</p>\r\n<script defer src="../home-nav-menu.js?v=old"></script>\r\n');
const scriptEntry = { path: 'home-nav-menu.js', before: hash(oldScript), after: hash(newScript) };
const htmlEntry = { path: 'uslugi/test.html', refresh: { to: 'new', scripts: { 'home-nav-menu.js': ['old'] } } };
const files = loadRelease([htmlEntry, scriptEntry], () => newScript);
const noLog = () => {};

function fixture() {
  const contents = new Map([[scriptEntry.path, oldScript], [htmlEntry.path, oldPage]]);
  const writes = [];
  return {
    contents,
    writes,
    read: path => contents.get(path) ?? null,
    readPublic: async path => contents.get(path),
    put(path, bytes) { contents.set(path, bytes); writes.push(path); },
    remove(path) { contents.delete(path); },
  };
}

test('preflight leaves the website intact', async () => {
  const transport = fixture();
  await publishRelease(files, transport, false, noLog);
  assert.deepEqual(transport.writes, []);
});

test('publication uploads scripts first and changes only the script version in live HTML', async () => {
  const transport = fixture();
  await publishRelease(files, transport, true, noLog);
  assert.deepEqual(transport.writes, [scriptEntry.path, htmlEntry.path]);
  assert.deepEqual(transport.read(htmlEntry.path), Buffer.from(oldPage.toString().replace('?v=old', '?v=new')));
  transport.writes.length = 0;
  await publishRelease(files, transport, true, noLog);
  assert.deepEqual(transport.writes, []);
});

test('production drift stops the release before the first write', async () => {
  const transport = fixture();
  transport.contents.set(scriptEntry.path, Buffer.from('unreviewed edit'));
  await assert.rejects(publishRelease(files, transport, true, noLog), /Live version changed/);
  assert.deepEqual(transport.writes, []);
});

test('a different script version in live HTML stops all writes', async () => {
  const transport = fixture();
  transport.contents.set(htmlEntry.path, Buffer.from(oldPage.toString().replace('?v=old', '?v=other')));
  await assert.rejects(publishRelease(files, transport, true, noLog), /Unexpected home-nav-menu.js version/);
  assert.deepEqual(transport.writes, []);
});

test('failed public verification restores overwritten files and removes only new files from this release', async () => {
  const transport = fixture();
  const added = { path: 'new.js', before: null, after: hash(newScript) };
  transport.readPublic = async () => Buffer.from('outdated public bytes');
  await assert.rejects(publishRelease(loadRelease([scriptEntry, added, htmlEntry], () => newScript), transport, true, noLog),
    /Changes from this run were rolled back/);
  assert.equal(transport.read(added.path), null);
  assert.deepEqual(transport.read(scriptEntry.path), oldScript);
  assert.deepEqual(transport.read(htmlEntry.path), oldPage);
});
