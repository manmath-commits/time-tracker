// Runs after electron-builder has assembled the app, before the installer is made.
const path = require('path');
const { execFileSync } = require('child_process');

exports.default = async function afterPack(context) {
  // Turn off Electron features that would let another program run its own code inside this app.
  // Done here, not with the `electronFuses` setting, because that runs after the Mac signing below.
  const { packager } = context;
  await packager.addElectronFuses(context, await packager.generateFuseConfig({
    runAsNode: false,
    enableNodeOptionsEnvironmentVariable: false,
    enableNodeCliInspectArguments: false,
    onlyLoadAppFromAsar: true,
  }));

  // electron-builder skips Mac signing when there is no certificate, which leaves the
  // app with a broken signature and macOS reports it as damaged. Sign it ad-hoc instead.
  if (context.electronPlatformName !== 'darwin') return;
  const app = path.join(context.appOutDir, `${packager.appInfo.productFilename}.app`);
  execFileSync('codesign', ['--force', '--deep', '--sign', '-', app], { stdio: 'inherit' });
};
