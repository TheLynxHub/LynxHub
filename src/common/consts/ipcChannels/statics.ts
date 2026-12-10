/**
 * IPC channels for static data retrieval.
 * Handles fetching releases, notifications, modules, and extensions lists.
 */
export const staticsChannels = {
  pull: 'statics:pull',
  getReleases: 'statics:getReleases',
  getNotification: 'statics:getNotification',
  getPatrons: 'statics:getPatrons',
} as const;
