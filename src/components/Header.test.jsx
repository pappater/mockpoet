import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import Header from './Header';

describe('Header', () => {
  it('renders floating mockpoet title without section nav clutter', () => {
    render(
      <BrowserRouter>
        <Header />
      </BrowserRouter>
    );
    expect(screen.getByText('mockpoet')).toBeInTheDocument();
    expect(screen.queryByText('Novels')).not.toBeInTheDocument();
  });

  it('keeps floating mockpoet title visible at full opacity on scroll', () => {
    render(
      <BrowserRouter>
        <Header />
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

  it('keeps only Stray Ink on the top right on home page without Tumblr, Settings, or Theme clutter', () => {
    render(
      <BrowserRouter>
        <Header showBack={false} isStrayInkPage={false} />
      </BrowserRouter>
    );

    const digestLink = screen.getByLabelText('Email Digest');
    expect(digestLink).toBeInTheDocument();
    expect(digestLink).toHaveAttribute('href', '/digest');

    const strayLink = screen.getByLabelText('Stray Ink');
    expect(strayLink).toBeInTheDocument();
    expect(strayLink).toHaveAttribute('href', '/stray-ink');

    expect(screen.queryByLabelText('Follow us on Tumblr')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Open settings')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Toggle theme')).not.toBeInTheDocument();
  });

  it('shows back button and hides Stray Ink when showBack is true', () => {
    render(
      <BrowserRouter>
        <Header showBack={true} />
      </BrowserRouter>
    );
    expect(screen.getByLabelText('Back to Home')).toBeInTheDocument();
    expect(screen.queryByLabelText('Stray Ink')).not.toBeInTheDocument();
  });

  it('shows menu button when showMenu is true', () => {
    render(
      <BrowserRouter>
        <Header showBack={true} showMenu={true} />
      </BrowserRouter>
    );
    expect(screen.getByLabelText('Toggle chapter list')).toBeInTheDocument();
  });
});
