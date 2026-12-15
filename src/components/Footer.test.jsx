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

    // Full-width bottom Courtyard Pond is collapsed until deep scroll to bottom
    const pondSection = screen.getByRole('region', { name: 'Courtyard pond illustration' });
    expect(pondSection).toBeInTheDocument();
    expect(pondSection).toHaveClass('is-collapsed');
    expect(pondSection.querySelector('canvas')).toBeTruthy();

    // Simulate deep bottom scroll
    Object.defineProperty(document.documentElement, 'scrollHeight', { value: 2600, configurable: true });
    Object.defineProperty(window, 'innerHeight', { value: 900, configurable: true });
    Object.defineProperty(window, 'scrollY', { value: 1680, configurable: true });
    fireEvent.scroll(window);
    expect(pondSection).toHaveClass('is-revealed');

    const zoomIn = screen.getByRole('button', { name: 'Zoom in pond' });
    const zoomOut = screen.getByRole('button', { name: 'Zoom out pond' });
    const resetZoom = screen.getByRole('button', { name: 'Reset pond zoom' });
    expect(resetZoom).toHaveTextContent('1.0×');
    fireEvent.click(zoomIn);
    expect(resetZoom).toHaveTextContent('1.5×');
    fireEvent.click(zoomOut);
    expect(resetZoom).toHaveTextContent('1.0×');
  });

  it('hides footer in reader or hourly mode', () => {
    const { container } = render(<Footer isReaderPage={true} />);
    expect(container.firstChild).toBeNull();
  });
});
