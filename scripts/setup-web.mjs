import { execFileSync, execSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const revision = '93b9570cc4a20e273b98c77d72ea26cdc6f30a48';
const web = fileURLToPath(new URL('../../canvas-web', import.meta.url));
const mode = process.argv[2];
const setup = 'Run "node scripts/setup-web.mjs" from canvas-desktop.';

function checkout() {
    // A failed fetch must leave the sibling path available for a retry.
    const temp = mkdtempSync(web + '-checkout-');
    const git = (...args) => execFileSync('git', args, { cwd: temp, stdio: 'inherit' });
    try {
        git('init', '--quiet');
        git('remote', 'add', 'origin', 'https://github.com/canvas-ui/canvas-web.git');
        git('fetch', '--depth=1', 'origin', revision);
        git('checkout', '--quiet', '--detach', revision);
        renameSync(temp, web);
    } catch (error) {
        rmSync(temp, { recursive: true, force: true });
        throw error;
    }
}

try {
    if (mode && !['--checkout-only', '--check'].includes(mode)) throw new Error('Usage: node scripts/setup-web.mjs [--checkout-only | --check]');
    if (!existsSync(web)) {
        if (mode === '--check') throw new Error(`Canvas Desktop needs the shared web UI at ${web}. ${setup}`);
        console.log(`Checking out canvas-web at ${revision} in ${web}`);
        checkout();
    }
    const manifest = join(web, 'package.json');
    if (!existsSync(manifest) || JSON.parse(readFileSync(manifest, 'utf8')).name !== '@augmentd-labs/canvas-web' || !existsSync(join(web, 'src'))) {
        throw new Error(`Expected a canvas-web checkout at ${web}. Check the existing directory before retrying. No files were replaced.`);
    }
    if (!mode) execSync('pnpm install --frozen-lockfile', { cwd: web, stdio: 'inherit' });
    if (mode !== '--checkout-only' && !existsSync(join(web, 'node_modules/@excalidraw/excalidraw/dist/prod/fonts'))) {
        throw new Error(`Shared web dependencies are missing. ${setup}`);
    }
} catch (error) {
    console.error(error.message);
    process.exitCode = 1;
}
