import { packager } from '@electron/packager';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const platform = process.argv[2] ?? process.platform;
const arch = process.argv[3] ?? process.arch;
if (!['darwin', 'win32', 'linux'].includes(platform) || !['x64', 'arm64'].includes(arch)) {
  throw new Error('Usage: npm run desktop:package -- darwin|win32|linux x64|arm64');
}
const dir = fileURLToPath(new URL('../', import.meta.url));
const out = process.env.LEAGUE_DESKTOP_OUT ? resolve(process.env.LEAGUE_DESKTOP_OUT) : join(dir, 'dist');
const bundle = new Set(['/package.json', '/collector.mjs', '/public', '/public/providers.mjs', '/desktop',
  '/desktop/main.mjs', '/desktop/preload.cjs', '/desktop/panel.html', '/desktop/panel.js', '/desktop/panel.css']);
const output = await packager({
  dir, out, platform, arch, name: 'League of AI', executableName: platform === 'linux' ? 'league-of-ai' : 'League of AI',
  appBundleId: 'app.tokenfuel.league.desktop', asar: true,
  ignore: (filename) => !!filename && !bundle.has(filename.replaceAll('\\', '/')),
  extendInfo: { LSUIElement: true },
  osxSign: platform === 'darwin' && process.platform === 'darwin' ? {
    identity: '-', identityValidation: false, preAutoEntitlements: false, preEmbedProvisioningProfile: false,
    continueOnError: false,
    // Local previews have no Developer ID Team ID for hardened library validation.
    // Use a real signing identity and hardened runtime for public distribution.
    optionsForFile: () => ({ hardenedRuntime: false, entitlements: [] }),
  } : undefined,
});
for (const path of output) console.log(path);
