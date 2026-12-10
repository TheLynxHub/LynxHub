/** @type {import('electron-builder').Configuration} */
const baseConfig = {
  appId: 'ai.kindabrazy.lynxhub',
  electronLanguages: 'en-US',
  compression: 'maximum',
  directories: {
    buildResources: 'build',
  },
  files: [
    '!**/.vscode/*',
    '!**/.windsurf/*',
    '!src/*',
    '!dist/*',
    '!extension/*',
    '!module/*',
    '!readme/*',
    '!.agents/*',
    '!.codegraph/*',
    '!devFiles/*',
    '!electron.vite.config.{js,ts,mjs,cjs}',
    '!electron-builder*.config.{js,ts,mjs,cjs}',
    '!{.eslintcache,.eslintignore,.eslintrc.cjs,eslint.config.js,.prettierignore,.prettierrc.yaml}',
    '!{.env,.env.*,.npmrc,pnpm-lock.yaml,.prettierrc.json,.ncurc.json,postcss.config.cjs,tailwind.config.js}',
    '!{tsconfig.json,tsconfig.node.json,tsconfig.web.json,dev-app-update.yml,CHANGELOG.md,README.md}',
    '!{notifications.json,notifications.schema.json,releases_log.json,releases_log_v2.json,MoveChanges.ts}',
    '!{releases_log_v2.schema.json,.sentryclirc,MoveModule_Compiled.js,removeDotExtensions.js}',
    '!{fixExtension.js,zipScripts.js,prettier.config.ts}',
    '!**/*.map',
    '!**/node_modules/*/{CHANGELOG.md,README.md,README,test,tests,example,examples}',
    '!**/node_modules/better-sqlite3/deps/**',
    '!**/node_modules/node-pty/build/Release/*.{iobj,ipdb}',
    '!**/node_modules/node-pty/build/Release/obj/**',
    '!**/node_modules/webgpu/**',
    '!**/node_modules/@webgpu/**',
    '!**/node_modules/@vgpu/**',
  ],
  asarUnpack: ['resources/**'],
  npmRebuild: false,
  artifactName: '${productName}-V${version}-${os}_${arch}.${ext}',
  nsis: {
    artifactName: '${productName}-V${version}-${os}_${arch}-Setup.${ext}',
    shortcutName: '${productName}',
    uninstallDisplayName: '${productName}',
    oneClick: false,
    perMachine: true,
    allowToChangeInstallationDirectory: true,
    buildUniversalInstaller: false,
    createDesktopShortcut: 'always',
  },
  linux: {
    synopsis: 'Cross-platform, extensible terminal/browser for AI management.',
    description:
      'Open-source, cross-platform terminal and browser, designed for managing AI. Highly modular and extensible,' +
      " it's the all-in-one environment for AI power users.",
    category: 'ArtificialIntelligence',
    executableArgs: ['--no-sandbox'],
    syncDesktopName: true,
  },
  mac: {
    artifactName: '${productName}-V${version}-${os}_${arch}.${ext}',
    icon: 'build/icon-darwin.png',
    entitlementsInherit: 'build/entitlements.mac.plist',
    extendInfo: {
      NSDocumentsFolderUsageDescription: 'LynxHub uses the Documents folder to store application data.',
    },
    notarize: false,
  },
  publish: {
    provider: 'github',
    owner: 'TheLynxHub',
    repo: 'LynxHub',
  },
};

function getArchFiles(arch) {
  const isWin =
    process.argv.includes('--win') || (!process.argv.includes('--linux') && !process.argv.includes('--mac'));
  const isLinux = process.argv.includes('--linux');
  const isMac = process.argv.includes('--mac');

  if (arch === 'x64') {
    return [
      ...baseConfig.files,
      '!**/node_modules/better-sqlite3/prebuilds/*arm*/**',
      '!**/node_modules/node-pty/prebuilds/*arm*/**',
      ...(isWin
        ? [
            '!**/node_modules/better-sqlite3/prebuilds/!(win32-x64)/**',
            '!**/node_modules/node-pty/prebuilds/!(win32-x64)/**',
          ]
        : []),
      ...(isLinux ? ['!**/node_modules/better-sqlite3/prebuilds/!(linux-x64)/**'] : []),
      ...(isMac ? ['!**/node_modules/better-sqlite3/prebuilds/!(darwin-x64)/**'] : []),
    ];
  }

  if (arch === 'arm64') {
    return [
      ...baseConfig.files,
      '!**/node_modules/better-sqlite3/prebuilds/*x64*/**',
      '!**/node_modules/node-pty/prebuilds/*x64*/**',
      ...(isWin
        ? [
            '!**/node_modules/better-sqlite3/prebuilds/!(win32-arm64)/**',
            '!**/node_modules/node-pty/prebuilds/!(win32-arm64)/**',
          ]
        : []),
      ...(isLinux ? ['!**/node_modules/better-sqlite3/prebuilds/!(linux-arm64)/**'] : []),
      ...(isMac ? ['!**/node_modules/better-sqlite3/prebuilds/!(darwin-arm64)/**'] : []),
    ];
  }

  return baseConfig.files;
}

module.exports = {
  baseConfig,
  getArchFiles,
};
