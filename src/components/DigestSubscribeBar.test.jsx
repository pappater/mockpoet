import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import DigestSubscribeBar from './DigestSubscribeBar';
import * as firestoreService from '../services/firestoreService';
import { saveUserSettings } from '../services/gistSettingsService';

vi.mock('../services/firestoreService', () => ({
  SUBSCRIBER_COUNT_EVENT: 'mockpoetSubscriberCountChanged',
  isDigestAdminUser: vi.fn(() => false),
  loadDigestSubscriberCount: vi.fn().mockResolvedValue(5),
  reconcileDigestSubscriberCountFromFirestore: vi.fn().mockResolvedValue(null),
  saveUserSettingsToFirestore: vi.fn().mockResolvedValue(true),
  subscribeGuestEmailToFirestore: vi.fn(),
}));

describe('DigestSubscribeBar', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    firestoreService.isDigestAdminUser.mockReturnValue(false);
    firestoreService.loadDigestSubscriberCount.mockResolvedValue(5);
    firestoreService.reconcileDigestSubscriberCountFromFirestore.mockResolvedValue(null);
  });

  it('subscribes a guest email and shows subscriber count and confirmation', async () => {
    firestoreService.subscribeGuestEmailToFirestore.mockResolvedValue('reader@example.com');

    render(<DigestSubscribeBar user={null} />);

    await waitFor(() => {
      expect(screen.getByText('5 subscribers')).toBeInTheDocument();
    });

    const input = screen.getByLabelText('Email address for daily digest');
    fireEvent.change(input, { target: { value: 'reader@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Subscribe' }));

    await waitFor(() => {
      expect(firestoreService.subscribeGuestEmailToFirestore).toHaveBeenCalledWith(
        'reader@example.com'
      );
    });

    expect(screen.getByText(/Subscribed · reader@example\.com/i)).toBeInTheDocument();
  });

  it('updates displayed subscriber count live when subscriber count event fires', async () => {
    firestoreService.loadDigestSubscriberCount.mockResolvedValue(1);

    render(<DigestSubscribeBar user={null} />);

    await waitFor(() => {
      expect(screen.getByText('1 subscriber')).toBeInTheDocument();
    });

    act(() => {
      window.dispatchEvent(
        new CustomEvent(firestoreService.SUBSCRIBER_COUNT_EVENT, { detail: { count: 2 } })
      );
    });

    await waitFor(() => {
      expect(screen.getByText('2 subscribers')).toBeInTheDocument();
    });
  });

  it('opts in a signed-in user in one click', async () => {
    const user = { uid: 'uid_1', email: 'member@example.com', emailVerified: true };

    render(<DigestSubscribeBar user={user} />);

    fireEvent.click(screen.getByRole('button', { name: 'Subscribe' }));

    await waitFor(() => {
      expect(firestoreService.saveUserSettingsToFirestore).toHaveBeenCalledWith(
        expect.objectContaining({
          emailDigest: expect.objectContaining({
            optedIn: true,
            email: 'member@example.com',
          }),
        }),
        user
      );
    });

    expect(screen.getByText(/Subscribed · member@example\.com/i)).toBeInTheDocument();
  });

  it('syncs when subscription state changes elsewhere', async () => {
    render(<DigestSubscribeBar user={null} />);

    expect(screen.getByLabelText('Email address for daily digest')).toBeInTheDocument();

    act(() => {
      saveUserSettings(
        {
          emailDigest: {
            optedIn: true,
            email: 'synced@example.com',
          },
        },
        null
      );
    });

    await waitFor(() => {
      expect(screen.getByText(/Subscribed · synced@example\.com/i)).toBeInTheDocument();
    });
  });

  it('reconciles subscriber count from Firestore when admin is signed in', async () => {
    const adminUser = {
      uid: 'admin_1',
      email: 'pratheesheswaran@gmail.com',
      emailVerified: true,
    };
    firestoreService.isDigestAdminUser.mockReturnValue(true);
    firestoreService.loadDigestSubscriberCount.mockResolvedValue(null);
    firestoreService.reconcileDigestSubscriberCountFromFirestore.mockResolvedValue(3);

    render(<DigestSubscribeBar user={adminUser} />);

    await waitFor(() => {
      expect(firestoreService.reconcileDigestSubscriberCountFromFirestore).toHaveBeenCalledWith(
        adminUser
      );
      expect(screen.getByText('3 subscribers')).toBeInTheDocument();
    });
  });
});
