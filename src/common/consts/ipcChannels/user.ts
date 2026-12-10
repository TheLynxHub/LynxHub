/**
 * IPC channels for user-related operations.
 * Handles user authentication and Patreon integration.
 */
export const userChannels = {
  account: {
    getInfo: 'account:getInfo',
    login: 'account:login',
    logout: 'account:logout',
    checkGitHubStar: 'account:checkGitHubStar',
    starGitHubRepo: 'account:starGitHubRepo',
    submitFeedback: 'account:submitFeedback',

    onUserDataChange: 'account:onUserDataChange',
  },
} as const;
