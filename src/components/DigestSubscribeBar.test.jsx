import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import DigestSubscribeBar from './DigestSubscribeBar';
import * as firestoreService from '../services/firestoreService';
import { saveUserSettings } from '../services/gistSettingsService';

vi.mock('../services/firestoreService', () => ({
  saveUserSettingsToFirestore: vi.fn().mockResolvedValue(true),
  subscribeGuestEmailToFirestore: vi.fn(),
}));

describe('DigestSubscribeBar', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('subscribes a guest email and shows subscribed confirmation', async () => {
    firestoreService.subscribeGuestEmailToFirestore.mockResolvedValue('reader@example.com');

    render(<DigestSubscribeBar user={null} />);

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
});
