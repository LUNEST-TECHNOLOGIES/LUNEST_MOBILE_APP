import React from 'react';
import { render, fireEvent, waitFor, screen } from '@testing-library/react-native';

const mockReplace = jest.fn();
const mockPush = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({
    replace: mockReplace,
    push: mockPush,
    back: jest.fn(),
    canGoBack: () => false,
  }),
}));

jest.mock('../src/context', () => ({
  useUserMode: () => ({ refreshHostStatus: jest.fn() }),
}));

const mockLogin = jest.fn();
const mockSendOtp = jest.fn().mockResolvedValue({ success: true });
jest.mock('../src/services/authService', () => ({
  __esModule: true,
  default: {
    login: (...args) => mockLogin(...args),
    sendVerificationOtp: (...args) => mockSendOtp(...args),
  },
}));

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }) => children,
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

jest.mock('../src/components/auth', () => ({
  BackArrowIcon: () => null,
  CheckIcon: () => null,
  GoogleIcon: () => null,
  AppleIcon: () => null,
}));

import LoginScreen from '../src/screens/auth/LoginScreen';

const renderLogin = (props = {}) =>
  render(
    <LoginScreen
      onBack={jest.fn()}
      onSignup={jest.fn()}
      onForgotPassword={jest.fn()}
      onLoginSuccess={jest.fn()}
      {...props}
    />
  );

// "Login" is both the screen title and the submit button label; the button is last.
const pressLogin = () => fireEvent.press(screen.getAllByText('Login').at(-1));

const fillForm = async (email, password) => {
  await fireEvent.changeText(screen.getByPlaceholderText('Email address'), email);
  if (password !== undefined) {
    await fireEvent.changeText(screen.getByPlaceholderText('Password'), password);
  }
};

beforeEach(() => {
  jest.clearAllMocks();
});

describe('LoginScreen - form validation', () => {
  it('renders email and password inputs', async () => {
    await renderLogin();
    expect(screen.getByPlaceholderText('Email address')).toBeTruthy();
    expect(screen.getByPlaceholderText('Password')).toBeTruthy();
  });

  it('requires an email', async () => {
    await renderLogin();
    await pressLogin();
    expect(screen.getByText('Email is required')).toBeTruthy();
    expect(mockLogin).not.toHaveBeenCalled();
  });

  it('rejects a malformed email', async () => {
    await renderLogin();
    await fillForm('notanemail');
    await pressLogin();
    expect(screen.getByText('Please enter a valid email address')).toBeTruthy();
  });

  it('requires a password', async () => {
    await renderLogin();
    await fillForm('user@test.com');
    await pressLogin();
    expect(screen.getByText('Password is required')).toBeTruthy();
    expect(mockLogin).not.toHaveBeenCalled();
  });

  it('submits the entered credentials', async () => {
    mockLogin.mockResolvedValue({ success: true });
    await renderLogin();
    await fillForm('user@test.com', 'ValidPass1!');
    await pressLogin();
    expect(mockLogin).toHaveBeenCalledWith(
      expect.objectContaining({ email: 'user@test.com', password: 'ValidPass1!' })
    );
  });

  it('opens forgot password', async () => {
    const onForgotPassword = jest.fn();
    await renderLogin({ onForgotPassword });
    await fireEvent.press(screen.getByText('Forgot password?'));
    expect(onForgotPassword).toHaveBeenCalled();
  });

  it('opens signup', async () => {
    const onSignup = jest.fn();
    await renderLogin({ onSignup });
    await fireEvent.press(screen.getByText(/Signup\./));
    expect(onSignup).toHaveBeenCalled();
  });
});

describe('LoginScreen - secure input attributes', () => {
  it('hides the password by default and disables autocorrect', async () => {
    await renderLogin();
    const password = screen.getByPlaceholderText('Password');
    expect(password.props.secureTextEntry).toBe(true);
    expect(password.props.autoCorrect).toBe(false);
    expect(password.props.textContentType).toBe('password');
  });

  it('configures the email field for autofill', async () => {
    await renderLogin();
    const email = screen.getByPlaceholderText('Email address');
    expect(email.props.keyboardType).toBe('email-address');
    expect(email.props.autoCapitalize).toBe('none');
    expect(email.props.autoCorrect).toBe(false);
    expect(email.props.textContentType).toBe('emailAddress');
  });
});

describe('LoginScreen - error handling', () => {
  it('shows the server error message', async () => {
    mockLogin.mockResolvedValue({ success: false, message: 'Invalid credentials' });
    await renderLogin();
    await fillForm('user@test.com', 'WrongPass1!');
    await pressLogin();
    expect(await screen.findByText('Invalid credentials')).toBeTruthy();
  });

  it('sends unverified users to the verification screen', async () => {
    mockLogin.mockResolvedValue({
      success: false,
      status: 403,
      message: 'Please verify your email',
      data: { actionRequired: 'VERIFY_OTP', email: 'user@test.com' },
    });
    await renderLogin();
    await fillForm('user@test.com', 'ValidPass1!');
    await pressLogin();
    expect(mockSendOtp).toHaveBeenCalledWith('user@test.com');
    await waitFor(
      () => expect(mockPush).toHaveBeenCalledWith(expect.objectContaining({ pathname: '/verify-code' })),
      { timeout: 3000 }
    );
  });
});
