// Signs the built app with the Mac's own Apple Development identity (Dani, 2026-11-28). macOS keeps
// folder access and the "VISION Safe Storage" keychain answer per signature: with the throwaway
// ad-hoc signature every build looked like a new app and asked again. The identity is looked up on
// this Mac (or VISION_SIGN_IDENTITY), so no name or email is kept in the repo.
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';

const app = process.argv[2] ?? 'dist/mac-arm64/VISION.app';
if (!existsSync(app)) {
  console.error(`No app at ${app}`);
  process.exit(1);
}

function findIdentity() {
  if (process.env.VISION_SIGN_IDENTITY) return process.env.VISION_SIGN_IDENTITY;
  const list = execFileSync('security', ['find-identity', '-v', '-p', 'codesigning'], { encoding: 'utf8' });
  const line = list.split('\n').find((row) => /"(Apple Development|Developer ID Application|Mac Developer)/.test(row));
  return line?.trim().split(/\s+/)[1] ?? null;
}

const identity = findIdentity();
if (!identity) console.warn('No signing identity found: signing ad hoc, so macOS will ask for access again after this update.');
execFileSync('codesign', ['--force', '--deep', '--timestamp=none', '--sign', identity ?? '-', app], { stdio: 'inherit' });
execFileSync('codesign', ['--verify', '--deep', '--strict', app], { stdio: 'inherit' });
console.warn(`Signed ${app} ${identity ? 'with the Apple Development identity' : 'ad hoc'}.`);
