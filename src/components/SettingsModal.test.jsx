import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import SettingsModal from './SettingsModal';
import * as firestoreService from '../services/firestoreService';
import * as notificationService from '../services/notificationService';

vi.mock('../services/firestoreService', () => ({
  loadUserSettingsFromFirestore: vi.fn(),
  saveUserSettingsToFirestore: vi.fn(),
  subscribeGuestEmailToFirestore: vi.fn(),
}));

vi.mock('../services/notificationService', () => ({
  supportsNotifications: vi.fn(() => true),
  requestNotificationPermission: vi.fn().mockResolvedValue(true),
  triggerQuoteNotification: vi.fn().mockResolvedValue({ sent: true }),
  initializeNotificationPolling: vi.fn(),
}));

describe('SettingsModal', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    notificationService.supportsNotifications.mockReturnValue(true);
    notificationService.requestNotificationPermission.mockResolvedValue(true);
    notificationService.triggerQuoteNotification.mockResolvedValue({ sent: true });
    Object.defineProperty(window, 'Notification', {
      configurable: true,
      writable: true,
      value: { permission: 'default' },
    });
  });

  it('shows app quote notifications alongside a clean email digest opt-in checkbox when signed in', async () => {
    const user = {
      uid: 'user123',
      email: 'reader@example.com',
      displayName: 'Reader',
      emailVerified: true,
    };
    firestoreService.loadUserSettingsFromFirestore.mockResolvedValue(null);
    firestoreService.saveUserSettingsToFirestore.mockResolvedValue(true);

    render(<SettingsModal isOpen={true} onClose={vi.fn()} user={user} />);

    await waitFor(() => {
      expect(screen.getByText('Reader Preferences')).toBeInTheDocument();
    });

    const emailCheckbox = screen.getByRole('checkbox', {
      name: /Opt in to daily short story/i,
    });
    const notifCheckbox = screen.getByRole('checkbox', {
      name: /Enable subtle quote notifications/i,
    });
    expect(emailCheckbox).toBeInTheDocument();
    expect(notifCheckbox).toBeInTheDocument();
    expect(screen.queryByText(/Preview & Send Digest via Gmail/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Subscribe$/i })).not.toBeInTheDocument();

    fireEvent.click(notifCheckbox);
    await waitFor(() => {
      expect(notificationService.requestNotificationPermission).toHaveBeenCalled();
      expect(screen.getByRole('button', { name: /Send test quote/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Send test quote/i }));
    await waitFor(() => {
      expect(notificationService.triggerQuoteNotification).toHaveBeenCalled();
    });

    fireEvent.click(emailCheckbox);
    expect(firestoreService.saveUserSettingsToFirestore).toHaveBeenCalled();
  });

  it('shows app quote notifications and simple email subscribe form for non-signed-in guests', async () => {
    firestoreService.subscribeGuestEmailToFirestore.mockResolvedValue('guest@example.com');

    render(<SettingsModal isOpen={true} onClose={vi.fn()} user={null} />);

    const input = screen.getByLabelText('Email address');
    const button = screen.getByRole('button', { name: 'Subscribe' });
    expect(input).toBeInTheDocument();
    expect(button).toBeInTheDocument();
    expect(
      screen.getByRole('checkbox', { name: /Enable subtle quote notifications/i })
    ).toBeInTheDocument();
    expect(screen.queryByText(/Preview & Send Digest via Gmail/i)).not.toBeInTheDocument();

    fireEvent.change(input, { target: { value: 'guest@example.com' } });
    fireEvent.click(button);

    await waitFor(() => {
      expect(firestoreService.subscribeGuestEmailToFirestore).toHaveBeenCalledWith('guest@example.com');
      expect(screen.getByText('Subscribed')).toBeInTheDocument();
    });
  });
});
