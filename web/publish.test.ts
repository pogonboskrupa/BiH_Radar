import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { buildSite } from './publish.ts';

let dir: string;
before(async () => {
  dir = await mkdtemp(join(tmpdir(), 'radar-web-'));
});
after(() => rm(dir, { recursive: true, force: true }));

const apk = async (name: string, content: string): Promise<string> => {
  const path = join(dir, name);
  await writeFile(path, `PK\u0003\u0004${content}`);
  return path;
};

test('builds a page, the APK and download headers', async () => {
  const out = join(dir, 'ok');
  await buildSite({ apkPath: await apk('a.apk', 'release'), outDir: out, version: '1.2.3' });

  assert.deepEqual((await readdir(out)).sort(), ['_headers', 'bih-radar.apk', 'index.html']);
  const html = await readFile(join(out, 'index.html'), 'utf8');
  assert.match(html, /href="\/bih-radar\.apk"/);
  assert.match(html, /1\.2\.3/);
  assert.doesNotMatch(html, /\{\{/);
  assert.match(await readFile(join(out, '_headers'), 'utf8'), /application\/vnd\.android\.package-archive/);
});

test('refuses an APK signed with the public Android debug key', async () => {
  await assert.rejects(
    buildSite({ apkPath: await apk('d.apk', 'CN=Android Debug'), outDir: join(dir, 'debug'), version: '1' }),
    /debug/,
  );
});

test('refuses a file that is not an APK', async () => {
  const path = join(dir, 'page.html');
  await writeFile(path, '<html>');
  await assert.rejects(buildSite({ apkPath: path, outDir: join(dir, 'bad'), version: '1' }), /not an APK/);
});
