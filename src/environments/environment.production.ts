export const environment = {
  production: true,
  apiUrl: 'https://api.iconic.neurocodejo.com/api',
  nSwagUrl: 'https://api.iconic.neurocodejo.com',
  appName: 'Construction',
  version: '1.0.0',
  enableLogging: false,
  debugMode: false,
  auth: {
    tokenStorageKey: 'auth_token',
    refreshTokenStorageKey: 'refresh_token',
    userStorageKey: 'current_user',
    tokenExpirationWarningMinutes: 5
  },
  api: {
    timeout: 30000,
    retryAttempts: 3,
    retryDelay: 1000
  },
  cache: {
    defaultTtl: 300000,
    maxSize: 100
  },
  features: {
    enablePush: true,
    enableAnalytics: true,
    enableBeta: false,
    // Keep off until POST /api/Template can update a template: today it fails with 500 and deletes the first step.
    templateUpdate: false
  }
};
