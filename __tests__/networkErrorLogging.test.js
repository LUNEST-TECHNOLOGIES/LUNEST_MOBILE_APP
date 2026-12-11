import { installNetworkErrorLogging, isNetworkFailure } from '../src/utils/networkErrorLogging';

describe('isNetworkFailure', () => {
  it('recognises offline and unreachable-server errors', () => {
    expect(isNetworkFailure('❌ [BookingService] Error fetching host bookings:', new Error('Network Unavailable (Offline)'))).toBe(true);
    expect(isNetworkFailure(new TypeError('Network request failed'))).toBe(true);
    expect(isNetworkFailure({ message: 'Request timed out' })).toBe(true);
  });

  it('ignores ordinary errors', () => {
    expect(isNetworkFailure(new Error('Cannot read properties of undefined'))).toBe(false);
    expect(isNetworkFailure('Validation Error: price is required')).toBe(false);
  });
});

describe('installNetworkErrorLogging', () => {
  it('downgrades only network failures', () => {
    const original = console.error;
    const errorSpy = jest.fn();
    const logSpy = jest.spyOn(console, 'log').mockImplementation(() => {});
    console.error = errorSpy;
    installNetworkErrorLogging();

    console.error('fetch failed:', new Error('Network Unavailable (Offline)'));
    console.error('real bug', new Error('boom'));

    expect(errorSpy).toHaveBeenCalledTimes(1);
    expect(errorSpy).toHaveBeenCalledWith('real bug', expect.any(Error));
    expect(logSpy).toHaveBeenCalledWith('[network]', 'fetch failed:', 'Error Network Unavailable (Offline)');

    logSpy.mockRestore();
    console.error = original;
  });
});
