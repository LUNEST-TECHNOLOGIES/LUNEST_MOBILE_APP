/**
 * FloatingBottomNav UI tests
 * Tests accessibility, tab switching, and unread badge rendering
 */
import React from 'react';
import { render, fireEvent } from '@testing-library/react-native';

jest.mock('expo-blur', () => ({ BlurView: 'BlurView' }));
jest.mock('expo-haptics', () => ({ selectionAsync: jest.fn().mockResolvedValue(undefined) }));
jest.mock('expo-image', () => ({ Image: 'Image' }));

const mockReplace = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: mockReplace }),
  usePathname: () => '/',
}));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

jest.mock('../src/context/ProductTourContext', () => ({
  useProductTour: () => ({ tourState: 'completed' }),
}));

jest.mock('../src/hooks/useUnreadMessageCount', () => ({
  __esModule: true,
  default: () => 0,
}));
jest.mock('../src/hooks/useActiveBookingCount', () => ({
  __esModule: true,
  default: () => 0,
}));

jest.mock('../src/services/profileService', () => ({
  __esModule: true,
  default: {
    getAvatarUri: jest.fn().mockResolvedValue(null),
    addListener: jest.fn().mockReturnValue(() => {}),
  },
}));

jest.mock('../src/services/configService', () => ({
  configService: { getBaseURL: jest.fn().mockResolvedValue('https://api.lunest.app') },
}));

jest.mock('../src/utils/imageUtils', () => ({
  resolveImageUrlSync: jest.fn((uri) => uri),
}));

jest.mock('../src/components/tour', () => ({
  TourAnchor: ({ children }) => children,
}));

// Mock SVG icons
const MockIcon = () => null;

import FloatingBottomNav from '../src/components/shared/FloatingBottomNav';

const GUEST_TABS = [
  { key: 'home', label: 'Home', Icon: MockIcon, route: '/(tabs)' },
  { key: 'bookings', label: 'Bookings', Icon: MockIcon, route: '/(tabs)/bookings' },
  { key: 'saved', label: 'Saved', Icon: MockIcon, route: '/(tabs)/saved' },
  { key: 'messages', label: 'Messages', Icon: MockIcon, route: '/(tabs)/messages' },
  { key: 'profile', label: 'Profile', Icon: MockIcon, route: '/(tabs)/profile' },
];

describe('FloatingBottomNav - Accessibility', () => {
  it('renders all 5 tabs', async () => {
    const { getAllByRole } = await render(
      <FloatingBottomNav
        tabs={GUEST_TABS}
        role="guest"
        activeTab="home"
        onTabPress={jest.fn()}
        resolveActiveTab={() => 'home'}
      />
    );
    const tabs = getAllByRole('tab');
    expect(tabs.length).toBe(GUEST_TABS.length);
  });

  it('marks the active tab as selected', async () => {
    const { getAllByRole } = await render(
      <FloatingBottomNav
        tabs={GUEST_TABS}
        role="guest"
        activeTab="bookings"
        onTabPress={jest.fn()}
        resolveActiveTab={() => 'bookings'}
      />
    );
    const tabs = getAllByRole('tab');
    const bookingsTab = tabs.find(t => t.props.accessibilityLabel === 'Bookings');
    expect(bookingsTab.props.accessibilityState?.selected).toBe(true);
  });

  it('marks non-active tabs as not selected', async () => {
    const { getAllByRole } = await render(
      <FloatingBottomNav
        tabs={GUEST_TABS}
        role="guest"
        activeTab="home"
        onTabPress={jest.fn()}
        resolveActiveTab={() => 'home'}
      />
    );
    const tabs = getAllByRole('tab');
    const bookingsTab = tabs.find(t => t.props.accessibilityLabel === 'Bookings');
    expect(bookingsTab.props.accessibilityState?.selected).toBe(false);
  });
});

describe('FloatingBottomNav - Tab Press', () => {
  it('calls onTabPress with correct key', async () => {
    const onTabPress = jest.fn();
    const { getByLabelText } = await render(
      <FloatingBottomNav
        tabs={GUEST_TABS}
        role="guest"
        activeTab="home"
        onTabPress={onTabPress}
        resolveActiveTab={() => 'home'}
      />
    );

    await fireEvent.press(getByLabelText('Bookings'));
    expect(onTabPress).toHaveBeenCalledWith('bookings');
  });

  it('does not call onTabPress for the already-active tab', async () => {
    // When no onTabPress is provided and tab is already active, router.replace should not be called
    mockReplace.mockClear();
    const { getAllByRole } = await render(
      <FloatingBottomNav
        tabs={GUEST_TABS}
        role="guest"
        activeTab="home"
        resolveActiveTab={() => 'home'}
      />
    );

    const tabs = getAllByRole('tab');
    const homeTab = tabs.find(t => t.props.accessibilityLabel === 'Home');
    await fireEvent.press(homeTab);
    expect(mockReplace).not.toHaveBeenCalled();
  });
});

describe('FloatingBottomNav - Tab labels', () => {
  it('renders all tab labels', async () => {
    const { getByText } = await render(
      <FloatingBottomNav
        tabs={GUEST_TABS}
        role="guest"
        activeTab="home"
        onTabPress={jest.fn()}
        resolveActiveTab={() => 'home'}
      />
    );

    expect(getByText('Home')).toBeTruthy();
    expect(getByText('Bookings')).toBeTruthy();
    expect(getByText('Saved')).toBeTruthy();
    expect(getByText('Messages')).toBeTruthy();
    expect(getByText('Profile')).toBeTruthy();
  });
});
