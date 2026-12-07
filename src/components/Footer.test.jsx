import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import Footer from './Footer';

describe('Footer', () => {
  it('renders Tumblr, Settings, and Theme toggle clubbed together on home page', () => {
    const mockToggle = vi.fn();
    const mockSettings = vi.fn();

    render(
      <Footer
        isReaderPage={false}
        theme="light"
        onThemeToggle={mockToggle}
        onOpenSettings={mockSettings}
      />
    );

    expect(screen.getByLabelText('Email Digest')).toHaveAttribute('href', '/digest');
    expect(screen.getByLabelText('Word Search')).toHaveAttribute('href', '/word-search');
    expect(screen.getByLabelText('Follow us on Tumblr')).toHaveAttribute(
      'href',
      'https://mockpoet.tumblr.com/'
    );

    fireEvent.click(screen.getByLabelText('Toggle theme'));
    expect(mockToggle).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByLabelText('Open settings'));
    expect(mockSettings).toHaveBeenCalledTimes(1);
  });

  it('hides footer in reader or hourly mode', () => {
    const { container } = render(<Footer isReaderPage={true} />);
    expect(container.firstChild).toBeNull();
  });
});
