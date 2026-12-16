import { describe, it, expect, vi } from 'vitest';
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

  it('keeps clean primary nav links including Illustrations on home page without Tumblr, Settings, or Theme clutter', () => {
    render(
      <BrowserRouter>
        <Header showBack={false} isStrayInkPage={false} isWordSearchPage={false} isBitmapsPage={false} />
      </BrowserRouter>
    );

    const newsLink = screen.getByLabelText('News Wire');
    expect(newsLink).toBeInTheDocument();
    expect(newsLink).toHaveAttribute('href', '/wire');

    const digestLink = screen.getByLabelText('Email Digest');
    expect(digestLink).toBeInTheDocument();
    expect(digestLink).toHaveAttribute('href', '/digest');

    const wordSearchLink = screen.getByLabelText('Word Search');
    expect(wordSearchLink).toBeInTheDocument();
    expect(wordSearchLink).toHaveAttribute('href', '/word-search');

    const bitmapsLink = screen.getByLabelText('Daily Illustrations');
    expect(bitmapsLink).toBeInTheDocument();
    expect(bitmapsLink).toHaveAttribute('href', '/bitmaps');

    const strayLink = screen.getByLabelText('Stray Ink');
    expect(strayLink).toBeInTheDocument();
    expect(strayLink).toHaveAttribute('href', '/stray-ink');

    expect(screen.queryByLabelText('Follow us on Tumblr')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Open settings')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Toggle theme')).not.toBeInTheDocument();
  });

  it('relies on mockpoet brand link to return home instead of rendering a redundant Library link', () => {
    render(
      <BrowserRouter>
        <Header showBack={true} isDigestPage={true} />
      </BrowserRouter>
    );
    expect(screen.getByRole('link', { name: 'mockpoet' })).toHaveAttribute('href', '/');
    expect(screen.queryByLabelText('Back to Home')).not.toBeInTheDocument();
    expect(screen.queryByText(/← Library/i)).not.toBeInTheDocument();
    expect(screen.getByLabelText('Word Search')).toBeInTheDocument();
    expect(screen.getByLabelText('Daily Illustrations')).toBeInTheDocument();
    expect(screen.getByLabelText('Stray Ink')).toBeInTheDocument();
    expect(screen.getByLabelText('Email Digest')).toHaveAttribute('aria-current', 'page');
  });

  it('marks Word Search as current page while keeping other section links reachable', () => {
    render(
      <BrowserRouter>
        <Header showBack={true} isWordSearchPage={true} />
      </BrowserRouter>
    );
    expect(screen.getByLabelText('Word Search')).toHaveAttribute('aria-current', 'page');
    expect(screen.getByLabelText('Email Digest')).toBeInTheDocument();
    expect(screen.getByLabelText('Daily Illustrations')).toBeInTheDocument();
  });

  it('shows menu button when showMenu is true', () => {
    render(
      <BrowserRouter>
        <Header showBack={true} showMenu={true} />
      </BrowserRouter>
    );
    expect(screen.getByLabelText('Toggle chapter list')).toBeInTheDocument();
  });

  it('keeps Random read CTA accessible and syncs sticky header height variable', () => {
    const onRandomRead = vi.fn();
    render(
      <BrowserRouter>
        <Header showBack={true} onRandomRead={onRandomRead} />
      </BrowserRouter>
    );
    const cta = screen.getByRole('button', { name: /Random read/i });
    expect(cta).toBeInTheDocument();
    fireEvent.click(cta);
    expect(onRandomRead).toHaveBeenCalledTimes(1);
    expect(document.documentElement.style.getPropertyValue('--header-height')).toMatch(/px$/);
  });

  it('toggles collapsible mobile menu drawer via Menu button without losing nav links', () => {
    const { container } = render(
      <BrowserRouter>
        <Header showBack={true} onRandomRead={() => {}} />
      </BrowserRouter>
    );
    const headerEl = container.querySelector('.floating-header');
    const menuBtn = screen.getByRole('button', { name: 'Open navigation menu' });
    expect(headerEl).not.toHaveClass('mobile-open');

    fireEvent.click(menuBtn);
    expect(headerEl).toHaveClass('mobile-open');
    expect(screen.getByRole('button', { name: 'Close navigation menu' })).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByLabelText('Email Digest')).toBeInTheDocument();
    expect(screen.getByLabelText('Word Search')).toBeInTheDocument();
    expect(screen.getByLabelText('Daily Illustrations')).toBeInTheDocument();
    expect(screen.getByLabelText('Stray Ink')).toBeInTheDocument();
  });

  it('opens top-right Account and preferences menu for Settings, Theme toggle, and Pocket Notes', () => {
    const onOpenSettings = vi.fn();
    const onThemeToggle = vi.fn();
    const onEasterEggTrigger = vi.fn();

    render(
      <BrowserRouter>
        <Header
          theme="light"
          onOpenSettings={onOpenSettings}
          onThemeToggle={onThemeToggle}
          onEasterEggTrigger={onEasterEggTrigger}
        />
      </BrowserRouter>
    );

    const accountBtn = screen.getByRole('button', { name: 'Account and preferences' });
    expect(accountBtn).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByLabelText('Open settings')).not.toBeInTheDocument();

    fireEvent.click(accountBtn);
    expect(accountBtn).toHaveAttribute('aria-expanded', 'true');

    fireEvent.click(screen.getByRole('menuitem', { name: 'Open settings' }));
    expect(onOpenSettings).toHaveBeenCalledTimes(1);

    fireEvent.click(accountBtn);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Toggle theme' }));
    expect(onThemeToggle).toHaveBeenCalledTimes(1);

    fireEvent.click(accountBtn);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Open Pocket Notes' }));
    expect(onEasterEggTrigger).toHaveBeenCalledTimes(1);
  });
});
