import { createHash } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const APK_NAME = 'bih-radar.apk';

const HEADERS = `/${APK_NAME}
  Content-Type: application/vnd.android.package-archive
  Content-Disposition: attachment; filename="${APK_NAME}"
  Cache-Control: no-cache
`;

type Options = { apkPath: string; outDir: string; version: string };

export const buildSite = async ({ apkPath, outDir, version }: Options): Promise<void> => {
  const apk = await readFile(apkPath);
  if (apk.subarray(0, 4).toString('latin1') !== 'PK\u0003\u0004') throw new Error(`${apkPath} is not an APK`);
  // The certificate subject is stored unencrypted in the APK signing block.
  if (apk.includes('Android Debug')) {
    throw new Error('APK is signed with the debug key, which is public. Build it with your own key (EAS).');
  }

  const template = await readFile(new URL('index.html', import.meta.url), 'utf8');
  const values: Record<string, string> = {
    version,
    size: `${(apk.length / 1_048_576).toFixed(0)} MB`,
    sha256: createHash('sha256').update(apk).digest('hex'),
  };
  const html = template.replace(/\{\{(\w+)\}\}/g, (match, key: string) => values[key] ?? match);

  await rm(outDir, { recursive: true, force: true });
  await mkdir(outDir, { recursive: true });
  await Promise.all([
    writeFile(join(outDir, APK_NAME), apk),
    writeFile(join(outDir, 'index.html'), html),
    writeFile(join(outDir, '_headers'), HEADERS),
  ]);
};

if (import.meta.url === pathToFileURL(resolve(process.argv[1] ?? '')).href) {
  const apkPath = process.argv[2];
  try {
    if (!apkPath) throw new Error('Usage: npm run site -- <path-to.apk>');
    const app = JSON.parse(await readFile(new URL('../mobile/app.json', import.meta.url), 'utf8')) as {
      expo: { version: string };
    };
    await buildSite({
      apkPath: resolve(process.env.INIT_CWD ?? '.', apkPath),
      outDir: resolve(import.meta.dirname, 'dist'),
      version: app.expo.version,
    });
    console.log('Done: web/dist');
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
