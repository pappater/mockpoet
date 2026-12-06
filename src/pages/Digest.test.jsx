import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import Digest from './Digest';
import * as digestService from '../services/digestService';
import * as firestoreService from '../services/firestoreService';

vi.mock('../services/digestService', () => ({
  fetchDigestArchive: vi.fn(),
}));

vi.mock('../services/firestoreService', () => ({
  saveUserSettingsToFirestore: vi.fn().mockResolvedValue(true),
  subscribeGuestEmailToFirestore: vi.fn().mockResolvedValue('reader@pappater.com'),
}));

const SAMPLE_ARCHIVE = {
  title: 'Pappater Daily Digest Archive',
  masthead: 'PAPPATER',
  totalIssues: 2,
  issues: [
    {
      issueNumber: 30,
      date: '2026-12-06',
      dateLabel: '6TH DEC 2026',
      masthead: 'PAPPATER',
      heroImages: [
        {
          title: 'Sunlit Street',
          creator: 'Artist One',
          sourceLabel: 'The Met',
          imageUrl: 'https://example.com/hero1.jpg',
        },
        {
          title: 'Evening Stillness',
          creator: 'Artist Two',
          sourceLabel: 'V&A Museum',
          imageUrl: 'https://example.com/hero2.jpg',
        },
      ],
      words: {
        english: {
          word: 'AFICIONADO',
          ipa: '/əˌfɪsjəˈnɑːdəʊ/',
          definition: 'A person who is very knowledgeable and enthusiastic about an activity.',
          example: 'An aficionado of quiet morning print.',
        },
        tamil: {
          word: 'அந்தி',
          transliteration: 'Andhi',
          meaning: 'Twilight; the threshold between day and dusk.',
          tamilMeaning: 'மாலைப் பொழுது',
        },
      },
      dispatches: [
        {
          number: 1,
          collection: 'The Paper Lantern',
          title: 'Lantern on the Pier',
          summary: 'A quiet short story set beside winter rain.',
          path: '/reader/paper_lantern/lantern_on_the_pier',
        },
        {
          number: 2,
          collection: 'The Curious Ledger',
          title: 'Notes on Attention',
          summary: 'An essay on unhurried observation.',
          path: '/reader/curious_ledger/notes_on_attention',
        },
      ],
      triptychImages: [
        { title: 'Plate A', imageUrl: 'https://example.com/t1.jpg' },
        { title: 'Plate B', imageUrl: 'https://example.com/t2.jpg' },
        { title: 'Plate C', imageUrl: 'https://example.com/t3.jpg' },
      ],
      kural: {
        number: 133,
        line1: 'அகழ்வாரைத் தாங்கும் நிலம்போலத் தம்மை',
        line2: 'இகழ்வார்ப் பொறுத்தல் தலை',
        meaning: 'As the earth endures those who dig it, bearing with those who scorn you is supreme.',
        adikaram: 'பொறையுடைமை',
      },
      websiteOfTheDay: {
        title: 'D-Vision Creative',
        url: 'https://www.awwwards.com/websites/',
        displayUrl: 'awwwards.com',
        note: 'There is peace in the look and feel of a calm webpage.',
        moreUrl: 'https://www.awwwards.com/',
      },
      movieScript: {
        line: "You never know what you're gonna get.",
        source: 'Forrest Gump',
      },
      bookLines: {
        line: 'You know, they spring from the growing artistic instincts of the young.',
        source: 'The Brothers Karamazov',
      },
      quote: {
        text: 'What we do not hurry past becomes a landmark.',
        author: 'mockpoet',
      },
      latlong: {
        place: 'Provincetown, Massachusetts',
        latlong: '42.0584° N, 70.1786° W',
      },
      posterShowcase: {
        moviePoster: { title: 'Cinema Still', imageUrl: 'https://example.com/poster.jpg' },
        albumCover: { title: 'Night Print', imageUrl: 'https://example.com/album.jpg' },
      },
    },
    {
      issueNumber: 29,
      date: '2026-12-05',
      dateLabel: '5TH DEC 2026',
      masthead: 'PAPPATER',
      heroImages: [],
      words: {
        english: { word: 'APRICITY', ipa: '/əˈprɪs.ɪ.ti/', definition: 'Warmth of winter sun.' },
        tamil: { word: 'மௌனம்', transliteration: 'Mounam', meaning: 'Deliberate silence.' },
      },
      dispatches: [],
      triptychImages: [],
      kural: {
        number: 1,
        line1: 'அகர முதல எழுத்தெல்லாம் ஆதி',
        line2: 'பகவன் முதற்றே உலகு.',
        meaning: 'As the letter A leads all letters, the primal Lord leads the world.',
      },
      websiteOfTheDay: { title: 'Site Two', url: 'https://example.com' },
      movieScript: { line: 'Tomorrow is another day.', source: 'Gone with the Wind' },
      bookLines: { line: 'An invincible summer.', source: 'Camus' },
      quote: { text: 'Pay attention.', author: 'Mary Oliver' },
      latlong: { place: 'Mylapore, Chennai', latlong: '13.0368° N, 80.2676° E' },
      posterShowcase: {},
    },
  ],
};

describe('Digest page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.scrollTo = vi.fn();
    digestService.fetchDigestArchive.mockResolvedValue(SAMPLE_ARCHIVE);
  });

  it('renders the latest Pappater issue sections and 30-day archive index', async () => {
    render(
      <MemoryRouter initialEntries={['/digest']}>
        <Routes>
          <Route path="/digest" element={<Digest />} />
          <Route path="/digest/:issueDate" element={<Digest />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('PAPPATER')).toBeInTheDocument();
    });

    expect(screen.getByText('6TH DEC 2026, ISSUE 30')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'AFICIONADO' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'அந்தி' })).toBeInTheDocument();
    expect(screen.getByText(/அகழ்வாரைத் தாங்கும் நிலம்போலத் தம்மை/)).toBeInTheDocument();
    expect(screen.getByText(/Forrest Gump/)).toBeInTheDocument();
    expect(screen.getByText('Movie Poster')).toBeInTheDocument();
    expect(screen.getByText('Album Cover')).toBeInTheDocument();

    // Archive switching to previous day
    const olderBtn = screen.getByRole('button', { name: /APRICITY/i });
    fireEvent.click(olderBtn);

    await waitFor(() => {
      expect(screen.getByText('5TH DEC 2026, ISSUE 29')).toBeInTheDocument();
    });
    expect(screen.getByRole('heading', { name: 'APRICITY' })).toBeInTheDocument();
  });

  it('lets a guest enter an email to subscribe directly on the Digest page', async () => {
    render(
      <MemoryRouter initialEntries={['/digest']}>
        <Routes>
          <Route path="/digest" element={<Digest />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('PAPPATER')).toBeInTheDocument();
    });

    const emailInput = screen.getByLabelText('Email address for daily digest');
    fireEvent.change(emailInput, { target: { value: 'reader@pappater.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Subscribe' }));

    await waitFor(() => {
      expect(firestoreService.subscribeGuestEmailToFirestore).toHaveBeenCalledWith(
        'reader@pappater.com'
      );
    });
    expect(screen.getByText(/Subscribed · reader@pappater\.com/i)).toBeInTheDocument();
  });
});
