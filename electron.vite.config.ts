import federation from '@originjs/vite-plugin-federation';
import {sentryVitePlugin} from '@sentry/vite-plugin';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import {defineConfig} from 'electron-vite';
import {existsSync} from 'fs';
import {resolve} from 'path';

function optionalDevPlugins(hasDevModule: boolean, hasDevExtension: boolean) {
  return {
    name: 'optional-dev-plugins',
    enforce: 'pre' as const,
    resolveId(id: string) {
      if (!hasDevModule && id.startsWith('@lynx_module/')) {
        return '\0virtual:missing-lynx-module';
      }
      if (!hasDevExtension && id.startsWith('@lynx_extension/')) {
        return '\0virtual:missing-lynx-extension';
      }
      return null;
    },
    load(id: string) {
      if (id === '\0virtual:missing-lynx-module') {
        return "throw new Error('No dev module found');";
      }
      if (id === '\0virtual:missing-lynx-extension') {
        return "throw new Error('No dev extension found');";
      }
      return null;
    },
  };
}

export default defineConfig(({mode}) => {
  const isDev = mode === 'development';
  const hasDevModule = existsSync(resolve(__dirname, 'module/src'));
  const hasDevExtension = existsSync(resolve(__dirname, 'extension/src'));

  const disableSentrySourceUpload: boolean = false;

  return {
    main: {
      plugins: [
        optionalDevPlugins(isDev && hasDevModule, isDev && hasDevExtension),
        sentryVitePlugin({
          authToken: process.env.SENTRY_AUTH_TOKEN,
          org: 'lynxhub',
          project: 'lynxhub',
          disable: isDev,
          injectModuleVersions: false,
          sourcemaps: {
            disable: disableSentrySourceUpload,
            filesToDeleteAfterUpload: '**/*.map',
          },
        }),
      ],
      build: {
        sourcemap: true,
        rollupOptions: {
          external: isDev ? undefined : ['../../../../extension/src/main/lynxExtension', '../../../../module/src/main'],
          output: {
            format: 'cjs',
          },
        },
      },
      resolve: {
        alias: {
          ...(isDev && hasDevModule ? {'@lynx_module': resolve(__dirname, 'module/src')} : {}),
          ...(isDev && hasDevExtension ? {'@lynx_extension': resolve(__dirname, 'extension/src')} : {}),
          '@lynx_common': resolve(__dirname, 'src/common'),
          '@lynx_main': resolve(__dirname, 'src/main'),
        },
      },
    },

    preload: {
      build: {
        rollupOptions: {
          output: {
            format: 'cjs',
          },
          input: {
            index: resolve(__dirname, 'src/preload/index.js'),
            webview: resolve(__dirname, 'src/preload/webview.js'),
            chromeExtension: resolve(__dirname, 'src/preload/chromeExtension.ts'),
          },
        },
      },
    },

    renderer: {
      plugins: [
        optionalDevPlugins(hasDevModule, hasDevExtension),
        sentryVitePlugin({
          authToken: process.env.SENTRY_AUTH_TOKEN,
          org: 'lynxhub',
          project: 'lynxhub',
          disable: isDev,
          injectModuleVersions: false,
          sourcemaps: {
            disable: disableSentrySourceUpload,
            filesToDeleteAfterUpload: '**/*.map',
          },
        }),
        tailwindcss(),
        react(),
        federation({
          name: 'host-app',
          remotes: {nothing: 'nothing.js'},
          shared: ['react', 'react-dom', 'react-redux', '@heroui/react', '@heroui/styles', 'react-aria'],
        }),
      ],
      resolve: {
        alias: {
          ...(hasDevModule ? {'@lynx_module': resolve(__dirname, 'module/src')} : {}),
          ...(hasDevExtension ? {'@lynx_extension': resolve(__dirname, 'extension/src')} : {}),
          '@lynx_common': resolve(__dirname, 'src/common'),
          '@lynx': resolve(__dirname, 'src/renderer/mainWindow'),
          '@lynx_shared': resolve(__dirname, 'src/renderer/shared'),
          '@lynx_assets': resolve(__dirname, 'src/renderer/shared/assets'),
        },
      },
      base: '',
      define: {
        'process.env': {},
      },
      build: {
        sourcemap: true,
        rollupOptions: {
          external: isDev
            ? undefined
            : ['../../../../../module/src/renderer', '../../../../../extension/src/renderer/Extension'],
          input: {
            index: resolve(__dirname, 'src/renderer/index.html'),
            loading: resolve(__dirname, 'src/renderer/loading.html'),
            contextMenu: resolve(__dirname, 'src/renderer/contextMenu.html'),
            toast: resolve(__dirname, 'src/renderer/toast.html'),
            quickWeb: resolve(__dirname, 'src/renderer/quickWeb.html'),
          },
        },
        target: 'esnext',
        minify: false,
        cssCodeSplit: false,
        modulePreload: false,
      },
      publicDir: resolve(__dirname, 'src/renderer/shared/public'),
    },
  };
});
