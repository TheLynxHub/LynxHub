const {baseConfig, getArchFiles} = require('./electron-builder.base.config.cjs');

/** @type {import('electron-builder').Configuration} */
module.exports = {
  ...baseConfig,
  files: getArchFiles('x64'),
  win: {
    target: [{target: 'portable', arch: 'x64'}],
  },
  portable: {artifactName: '${productName}-V${version}-${os}-Portable_${arch}.${ext}'},
  appImage: {artifactName: '${productName}-V${version}-${os}-Portable_${arch}.${ext}'},
  linux: {
    ...baseConfig.linux,
    target: [{target: 'AppImage', arch: 'x64'}],
  },
};
