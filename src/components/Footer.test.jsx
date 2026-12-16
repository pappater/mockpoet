import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import Footer from './Footer';

describe('Footer', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('keeps footer minimal without duplicated header menus and requires multiple deep pulls or toggle to reveal pond', () => {
    vi.useFakeTimers();
    const onEasterEgg = vi.fn();

    render(<Footer isReaderPage={false} onEasterEggTrigger={onEasterEgg} />);

    expect(screen.getByLabelText('Follow us on Tumblr')).toHaveAttribute(
      'href',
      'https://mockpoet.tumblr.com/'
    );
    expect(screen.queryByLabelText('Email Digest')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Word Search')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Toggle theme')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Open settings')).not.toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('Open Pocket Notes'));
    expect(onEasterEgg).toHaveBeenCalledTimes(1);

    const pondSection = screen.getByRole('region', { name: 'Courtyard pond illustration' });
    expect(pondSection).toBeInTheDocument();
    expect(pondSection).toHaveClass('is-collapsed');
    expect(pondSection.querySelector('canvas')).toBeTruthy();

    // Arriving at bottom via scroll alone must NOT auto-open the pond
    Object.defineProperty(document.documentElement, 'scrollHeight', { value: 2600, configurable: true });
    Object.defineProperty(window, 'innerHeight', { value: 900, configurable: true });
    Object.defineProperty(window, 'scrollY', { value: 1680, configurable: true });
    fireEvent.scroll(window);
    expect(pondSection).toHaveClass('is-collapsed');

    // Three deliberate downward pulls at bottom reveal the pond
    fireEvent.wheel(window, { deltaY: 120 });
    expect(pondSection).toHaveClass('is-collapsed');

    vi.advanceTimersByTime(220);
    fireEvent.wheel(window, { deltaY: 120 });
    expect(pondSection).toHaveClass('is-collapsed');

    vi.advanceTimersByTime(220);
    fireEvent.wheel(window, { deltaY: 120 });
    expect(pondSection).toHaveClass('is-revealed');

    const zoomIn = screen.getByRole('button', { name: 'Zoom in pond' });
    const zoomOut = screen.getByRole('button', { name: 'Zoom out pond' });
    const resetZoom = screen.getByRole('button', { name: 'Reset pond zoom' });
    expect(resetZoom).toHaveTextContent('1.0×');
    fireEvent.click(zoomIn);
    expect(resetZoom).toHaveTextContent('1.5×');
    fireEvent.click(zoomOut);
    expect(resetZoom).toHaveTextContent('1.0×');

    // Explicit Hide pond button collapses it again
    fireEvent.click(screen.getByRole('button', { name: 'Hide courtyard pond' }));
    expect(pondSection).toHaveClass('is-collapsed');
  });

  it('hides footer in reader or hourly mode', () => {
    const { container } = render(<Footer isReaderPage={true} />);
    expect(container.firstChild).toBeNull();
  });
});
