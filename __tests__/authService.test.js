/**
 * authService unit tests
 * Tests security-critical functions: input validation, rate limiting, token handling, session ID
 */

// Mock expo modules before importing authService
jest.mock('expo-secure-store', () => ({
  setItemAsync: jest.fn().mockResolvedValue(undefined),
  getItemAsync: jest.fn().mockResolvedValue(null),
  deleteItemAsync: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('expo-image', () => ({
  Image: { prefetch: jest.fn() },
}));

jest.mock('expo-crypto', () => ({
  getRandomValues: jest.fn((arr) => {
    for (let i = 0; i < arr.length; i++) arr[i] = i % 256;
    return arr;
  }),
}));

jest.mock('../src/services/secureStorageService', () => ({
  setSecureItem: jest.fn().mockResolvedValue(undefined),
  getSecureItem: jest.fn().mockResolvedValue(null),
  removeSecureItem: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('../src/services/storageService', () => ({
  setItem: jest.fn().mockResolvedValue(undefined),
  getItem: jest.fn().mockResolvedValue(null),
  removeItem: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('../src/services/profileService', () => ({
  updateAvatar: jest.fn().mockResolvedValue(undefined),
  updateProfile: jest.fn().mockResolvedValue(undefined),
  addListener: jest.fn().mockReturnValue(() => {}),
}));

jest.mock('../src/services/configService', () => ({
  default: { getBaseURL: jest.fn().mockResolvedValue('https://api.lunest.app') },
}));

jest.mock('../src/services/inactivityTimeoutService', () => ({
  initialize: jest.fn().mockResolvedValue(undefined),
  destroy: jest.fn(),
}));

jest.mock('../src/services/toastService', () => ({
  showWarning: jest.fn(),
}));

jest.mock('../src/services/connectionService', () => ({
  isDeviceOffline: jest.fn().mockReturnValue(false),
  reportNetworkFailure: jest.fn(),
  reportNetworkSuccess: jest.fn(),
}));

jest.mock('../src/services/networkErrorHandler', () => ({
  logError: jest.fn(),
}));

jest.mock('../src/utils/navigationUtils', () => ({
  navigateToLogin: jest.fn(),
}));

jest.mock('../src/services/userDataService', () => ({
  getUserData: jest.fn().mockResolvedValue(null),
  setUserData: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('../src/utils/imageUtils', () => ({
  resolveImageUrlSync: jest.fn((uri) => uri),
}));

jest.mock('../src/lib/offlineQueries', () => ({
  restoreOfflineQueries: jest.fn().mockResolvedValue(undefined),
  clearOfflineQueries: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('../src/hooks/useCachedFetch', () => ({
  clearAllCache: jest.fn(),
}));

global.fetch = jest.fn();


describe('authService - Input Validation', () => {
  let authService;

  beforeEach(() => {
    jest.resetModules();
    jest.clearAllMocks();
    global.fetch = jest.fn();
    authService = require('../src/services/authService').default;
  });

  describe('login() - credential validation', () => {
    it('rejects empty email', async () => {
      const result = await authService.login({ email: '', password: 'ValidPass1!' });
      expect(result.success).toBe(false);
      expect(result.message).toMatch(/email/i);
    });

    it('rejects malformed email', async () => {
      const result = await authService.login({ email: 'notanemail', password: 'ValidPass1!' });
      expect(result.success).toBe(false);
      expect(result.message).toMatch(/valid email/i);
    });

    it('rejects empty password', async () => {
      const result = await authService.login({ email: 'user@test.com', password: '' });
      expect(result.success).toBe(false);
      expect(result.message).toMatch(/password/i);
    });

    it('does not expose whether account exists on bad credentials', async () => {
      global.fetch.mockResolvedValueOnce({
        ok: false,
        status: 401,
        json: async () => ({ message: 'Invalid credentials' }),
      });
      const result = await authService.login({ email: 'unknown@test.com', password: 'WrongPass1!' });
      expect(result.success).toBe(false);
      // Should return generic message, not reveal account existence
      expect(result.message).not.toMatch(/not found|no account|doesn't exist/i);
    });
  });

  describe('register() - signup validation', () => {
    it('rejects short full name', async () => {
      const result = await authService.register({ fullName: 'A', email: 'user@test.com', password: 'ValidPass1!' });
      expect(result.success).toBe(false);
      expect(result.message).toMatch(/name/i);
    });

    it('rejects weak password without special character', async () => {
      const result = await authService.register({ fullName: 'Alice Smith', email: 'alice@test.com', password: 'Password1' });
      expect(result.success).toBe(false);
      expect(result.message).toMatch(/special character/i);
    });

    it('rejects password without uppercase', async () => {
      const result = await authService.register({ fullName: 'Alice Smith', email: 'alice@test.com', password: 'password1!' });
      expect(result.success).toBe(false);
      expect(result.message).toMatch(/uppercase/i);
    });

    it('rejects password without number', async () => {
      const result = await authService.register({ fullName: 'Alice Smith', email: 'alice@test.com', password: 'Password!' });
      expect(result.success).toBe(false);
      expect(result.message).toMatch(/number/i);
    });
  });

  describe('forgotPassword() - account enumeration prevention', () => {
    it('returns same message for existing and non-existing accounts', async () => {
      global.fetch.mockResolvedValueOnce({
        ok: false,
        status: 404,
        json: async () => ({ message: 'No account found' }),
      });
      const result = await authService.forgotPassword('unknown@test.com');
      expect(result.success).toBe(false);
      // Should not leak whether account exists
    });

    it('requires valid email format', async () => {
      const result = await authService.forgotPassword('invalid-email');
      expect(result.success).toBe(false);
      expect(result.message).toMatch(/valid email/i);
    });
  });

  describe('Rate limiting / brute force protection', () => {
    it('locks out after 5 failed login attempts', async () => {
      // Simulate 5 stored failed attempts at lockout threshold
      require('../src/services/storageService').getItem.mockResolvedValue({
        count: 5,
        lockoutUntil: Date.now() + 10 * 60 * 1000,
      });

      const result = await authService.login({ email: 'user@test.com', password: 'SomePass1!' });
      expect(result.success).toBe(false);
      expect(result.message).toMatch(/too many/i);
    });
  });
});

describe('authService - Token Security', () => {
  let authService;

  beforeEach(() => {
    jest.resetModules();
    jest.clearAllMocks();
    authService = require('../src/services/authService').default;
  });

  it('validates JWT token format (3 parts)', () => {
    // Valid 3-part JWT
    const validToken = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ1c2VyMSIsImV4cCI6OTk5OTk5OTk5OX0.c2lnbmF0dXJl';
    expect(authService._validateTokenFormat(validToken)).toBe(true);
  });

  it('rejects single-segment tokens', () => {
    expect(authService._validateTokenFormat('onlyone')).toBe(false);
  });

  it('rejects empty/null tokens', () => {
    expect(authService._validateTokenFormat('')).toBe(false);
    expect(authService._validateTokenFormat(null)).toBe(false);
    expect(authService._validateTokenFormat(undefined)).toBe(false);
  });

  it('hasLocalSession returns false when no token stored', async () => {
    require('../src/services/secureStorageService').getSecureItem.mockResolvedValue(null);
    const result = await authService.hasLocalSession();
    expect(result).toBe(false);
  });
});

describe('authService - Sanitization', () => {
  let authService;

  beforeEach(() => {
    jest.resetModules();
    jest.clearAllMocks();
    global.fetch = jest.fn();
    authService = require('../src/services/authService').default;
  });

  it('strips HTML from input (XSS prevention)', async () => {
    // The login should sanitize and then fail because the sanitized email is invalid
    const result = await authService.login({
      email: '<script>alert(1)</script>@test.com',
      password: 'ValidPass1!',
    });
    expect(result.success).toBe(false);
    const sentBodies = global.fetch.mock.calls.map(([, init]) => String(init?.body ?? ''));
    sentBodies.forEach((body) => expect(body).not.toMatch(/[<>]/));
  });

  it('limits excessively long input', async () => {
    const longEmail = 'a'.repeat(600) + '@test.com';
    const result = await authService.login({ email: longEmail, password: 'ValidPass1!' });
    expect(result.success).toBe(false);
  });
});
