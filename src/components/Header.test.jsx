import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import Header from './Header';

describe('Header', () => {
  it('renders floating mockpoet title without section nav clutter', () => {
    render(
      <BrowserRouter>
        <Header onThemeToggle={() => {}} />
      </BrowserRouter>
    );
    expect(screen.getByText('mockpoet')).toBeInTheDocument();
    expect(screen.queryByText('Novels')).not.toBeInTheDocument();
  });

  it('keeps floating mockpoet title visible at full opacity on scroll', () => {
    render(
      <BrowserRouter>
        <Header onThemeToggle={() => {}} />
      </BrowserRouter>
    );
    const leftZone = screen.getByText('mockpoet').closest('.floating-header-left');
    expect(leftZone).toBeInTheDocument();
    expect(leftZone.style.opacity).not.toBe('0');

    Object.defineProperty(window, 'scrollY', { value: 160, writable: true });
    fireEvent.scroll(window);
    expect(leftZone.style.opacity).not.toBe('0');

    Object.defineProperty(window, 'scrollY', { value: 0, writable: true });
    fireEvent.scroll(window);
  });

  it('calls onThemeToggle when theme button is clicked', () => {
    const mockToggle = vi.fn();
    render(
      <BrowserRouter>
        <Header onThemeToggle={mockToggle} />
      </BrowserRouter>
    );

    const themeButton = screen.getByLabelText('Toggle theme');
    fireEvent.click(themeButton);
    expect(mockToggle).toHaveBeenCalledTimes(1);
  });

  it('shows back button when showBack is true', () => {
    render(
      <BrowserRouter>
        <Header onThemeToggle={() => {}} showBack={true} />
      </BrowserRouter>
    );
    expect(screen.getByLabelText('Back to Home')).toBeInTheDocument();
  });

  it('shows menu button when showMenu is true', () => {
    render(
      <BrowserRouter>
        <Header onThemeToggle={() => {}} showMenu={true} />
      </BrowserRouter>
    );
    expect(screen.getByLabelText('Toggle chapter list')).toBeInTheDocument();
  });

  it('shows Tumblr icon on home page and omits Twitter', () => {
    render(
      <BrowserRouter>
        <Header onThemeToggle={() => {}} showBack={false} />
      </BrowserRouter>
    );
    expect(screen.getByLabelText('Follow us on Tumblr')).toBeInTheDocument();
    expect(screen.queryByLabelText('Follow us on Twitter')).not.toBeInTheDocument();
  });

  it('hides Tumblr icon and Hourly Ink trigger on reader or hourly page (showBack is true)', () => {
    render(
      <BrowserRouter>
        <Header onThemeToggle={() => {}} showBack={true} />
      </BrowserRouter>
    );
    expect(screen.queryByLabelText('Follow us on Tumblr')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Hourly Ink wire')).not.toBeInTheDocument();
  });

  it('shows Hourly Ink wire trigger on home page', () => {
    render(
      <BrowserRouter>
        <Header onThemeToggle={() => {}} showBack={false} isHourlyPage={false} />
      </BrowserRouter>
    );
    expect(screen.getByLabelText('Hourly Ink wire')).toHaveAttribute('href', '/hourly');
  });
});
