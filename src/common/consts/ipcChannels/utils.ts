/**
 * IPC channels for utility operations.
 * Handles extensions management, file downloads, decompression, and image cache.
 */
export const utilsChannels = {
  cancelExtensionsData: 'utils:cancel-extensions-data',

  updateAllExtensions: 'utils:update-all-extensions',
  disableExtension: 'utils:disable-extension',
  onUpdateAllExtensions: 'utils:on-update-all-extensions',

  extensionsDetails: 'utils:extensions-details',
  updateStatus: 'utils:extensions-update-status',

  downloadFile: 'utils:download-file',
  cancelDownload: 'utils:cancel-download',
  onDownloadFile: 'utils:on-download-file',

  decompressFile: 'utils:decompress-file',

  isResponseValid: 'utils:is-response-valid',
  getImageAsDataURL: 'utils:get-image-as-data-url',

  getImageCacheStats: 'utils:getImageCacheStats',
  clearImageCache: 'utils:clearImageCache',
  triggerImageCacheCleanup: 'utils:triggerImageCacheCleanup',

  getClipboardFilePaths: 'utils:get-clipboard-file-paths',
} as const;
