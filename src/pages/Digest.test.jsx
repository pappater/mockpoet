import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import Digest from './Digest';
import * as digestService from '../services/digestService';
import * as firestoreService from '../services/firestoreService';

vi.mock('../services/digestService', async () => {
  const actual = await vi.importActual('../services/digestService');
  return {
    ...actual,
    fetchDigestArchive: vi.fn(),
  };
});

vi.mock('../services/firestoreService', async () => {
  const actual = await vi.importActual('../services/firestoreService');
  return {
    ...actual,
    isDigestAdminUser: vi.fn(() => false),
    loadDigestSubscriberCount: vi.fn().mockResolvedValue(12),
    reconcileDigestSubscriberCountFromFirestore: vi.fn().mockResolvedValue(null),
    saveUserSettingsToFirestore: vi.fn().mockResolvedValue(true),
    subscribeGuestEmailToFirestore: vi.fn().mockResolvedValue('reader@mockpoet.com'),
    loadAllWordSearchProgressFromFirestore: vi.fn().mockResolvedValue({
      '2026-12-06': {
        puzzleDate: '2026-12-06',
        foundWords: ['AFICIONADO', 'KURAL'],
        totalWords: 8,
        completed: false,
        elapsedSeconds: 42,
      },
    }),
    saveWordSearchProgressToFirestore: vi.fn().mockResolvedValue(true),
  };
});

const SAMPLE_ARCHIVE = {
  title: 'mockpoet Daily Digest Archive',
  masthead: 'MOCKPOET',
  totalIssues: 2,
  issues: [
    {
      issueNumber: 30,
      date: '2026-12-06',
      dateLabel: '6TH DEC 2026',
      masthead: 'MOCKPOET',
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
          category: 'Essay',
          collection: 'The Curious Ledger',
          title: 'Lantern on the Pier',
          summary: 'A quiet essay set beside winter rain.',
          path: '/reader/curious_ledger/lantern_on_the_pier',
        },
        {
          number: 2,
          category: 'How-To Guide',
          collection: 'The Everyday Manual',
          title: 'How to Fix a Dripping Tap',
          summary: 'Calm household washer replacement steps.',
          path: '/reader/everyday_manual/how_to_fix_a_dripping_tap',
        },
        {
          number: 3,
          category: 'Stream of Consciousness',
          collection: 'The Unedited Hour',
          title: 'Platform 4 Before the 6:15 Local',
          summary: 'Raw first-person morning train monologue.',
          path: '/reader/unedited_hour/platform_4_before_the_6_15_local',
        },
        {
          number: 4,
          category: 'Field Note',
          collection: 'Selected Note',
          title: 'Panruti',
          summary: 'Early morning waiting at a provincial bus stand.',
          url: 'https://pappater.github.io/notes/3mk8',
        },
        {
          number: 5,
          category: 'Non-Fiction · Chapter 1 of 3',
          collection: 'The Quiet Engines',
          title: 'The Meridian & the Milestone',
          summary: 'Sequential chapter on how distance was measured.',
          path: '/reader/quiet_engines/the_meridian_the_milestone',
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
      },
      trendingWeb: [
        {
          title: 'How Honeybees Use Geometry to Pack Cells With Minimum Wax',
          url: 'https://www.quantamagazine.org/honeybee-geometry/',
          domain: 'quantamagazine.org',
          category: 'Mathematics',
          summary: 'Geometric packing efficiency in natural hexagonal comb structures.',
        },
        {
          title: 'The First Map of Every Ocean Trench Measured From Orbit',
          url: 'https://www.nature.com/articles/ocean-map',
          domain: 'nature.com',
          category: 'Earth Science',
          summary: 'Radar altimetry reveals deep seabed fractures.',
        },
      ],
      movieScript: {
        line: "You never know what you're gonna get.",
        source: 'Forrest Gump',
      },
      bookLines: {
        line: 'You know, they spring from the growing artistic instincts of the young.',
        source: 'The Brothers Karamazov',
      },
      quote: {
        text: 'A human being is part of the whole called by us universe.',
        author: 'Albert Einstein',
      },
      latlong: {
        place: 'Provincetown, Massachusetts',
        latlong: '42.0584° N, 70.1786° W',
      },
      newsBriefs: {
        tamilNadu: [
          {
            headline: 'Chennai & Delta Manuscript Libraries Expand Open Tamil Digitisation',
            detail: 'Public libraries across Chennai and Thanjavur are converting twentieth-century Tamil periodicals into searchable Unicode archives.',
            sourceName: 'The Hindu',
            sourceUrl: 'https://www.thehindu.com/news/cities/chennai/',
          },
          {
            headline: 'Northeast Monsoon Bird Surveys Track Recovery at Pulicat',
            detail: 'Wetland monitors recorded rising painted stork and flamingo arrivals along coastal lagoons.',
            sourceName: 'The Hindu Tamil Nadu',
            sourceUrl: 'https://www.thehindu.com/news/national/tamil-nadu/',
          },
          {
            headline: 'Kanchipuram Natural-Dye Silk Clusters',
            detail: 'Weaving collectives expand indigo and madder dye runs with apprentice stipends.',
          },
        ],
        india: [
          {
            headline: 'ISRO Advances Reusable Stage Recovery',
            detail: 'Engineers qualify winged landing guidance and modular SSLV hardware.',
            sourceName: 'ISRO Updates',
            sourceUrl: 'https://www.isro.gov.in/',
          },
          {
            headline: 'Voice Navigation Across Regional Portals',
            detail: 'Public digital infrastructure adds speech search across twenty-two Indian languages.',
          },
        ],
        international: [
          {
            headline: 'Cross-Border Rail Passes Trialled',
            detail: 'Regional operators unify contactless clearing across national borders.',
            sourceName: 'BBC World',
            sourceUrl: 'https://www.bbc.com/news/world',
          },
        ],
        tech: [
          {
            headline: 'Local-First SQLite Architectures Gain Adoption',
            detail: 'Offline-first sync gives desktop and mobile web users fast local ownership.',
            sourceName: 'Hacker News',
            sourceUrl: 'https://news.ycombinator.com/',
          },
        ],
        ai: [
          {
            headline: 'Indic & Tamil Tokenizer Benchmarks Cut Cost',
            detail: 'New multilingual vocabularies halve latency for agglutinative Tamil text.',
            sourceName: 'AI4Bharat',
            sourceUrl: 'https://ai4bharat.iitm.ac.in/',
          },
        ],
        onThisDay: [
          { year: '1972', detail: 'Apollo 17 launched and captured the iconic Blue Marble photograph of Earth.' },
          { year: '1995', detail: 'Galileo spacecraft entered Jupiter orbit after a six-year deep-space voyage.' },
        ],
        articleOfTheDay: {
          title: 'Listening to Rain in Classical Tamil Akam & Puram Poetics',
          subtitle: 'Deep Read · Sangam Ecology & Literature',
          paragraphs: [
            'Classical Tamil poets organized emotional vocabulary around five ecological zones known as the Ainthinai.',
            'Because every flower, bird, and time of day carried shared symbolic weight, a four-line poem conveyed deep human feeling cleanly.',
          ],
          keyTakeaway: 'Mapping human feeling onto five landscapes lets Sangam verse achieve deep resonance with remarkable economy.',
        },
        funFacts: [
          { topic: 'Earthenware Honey', detail: 'Sealed dry jars of honey stay unspoiled across centuries due to acidity and low moisture.' },
          { topic: 'Voyager 1 Budget', detail: 'Signals cross twenty-four billion kilometers arriving with tiny fractions of a watt.' },
        ],
      },
      wordSearch: {
        date: '2026-12-06',
        theme: 'AFICIONADO & Literary Dispatch',
        words: ['KURAL', 'MONSOON', 'LANTERN', 'CHENNAI'],
      },
      posterShowcase: {
        moviePoster: { title: 'The animation that shows a harbor dusk train https://t.co/abc #art', imageUrl: 'https://example.com/poster.jpg' },
        albumCover: { title: 'Night Print Geometry', imageUrl: 'https://example.com/album.jpg' },
      },
    },
    {
      issueNumber: 29,
      date: '2026-12-05',
      dateLabel: '5TH DEC 2026',
      masthead: 'MOCKPOET',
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
      newsBriefs: {
        tamilNadu: 'District weavers expand natural-dye silk runs.',
      },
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

  it('renders MOCKPOET masthead, source-linked daily briefing, Word Search puzzle, and 30-day archive', async () => {
    render(
      <MemoryRouter initialEntries={['/digest']}>
        <Routes>
          <Route path="/digest" element={<Digest />} />
          <Route path="/digest/:issueDate" element={<Digest />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('MOCKPOET')).toBeInTheDocument();
    });

    expect(screen.getByText('6TH DEC 2026, ISSUE 30')).toBeInTheDocument();
    expect(screen.getByText('12 subscribers')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'AFICIONADO' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'அந்தி' })).toBeInTheDocument();
    expect(screen.getByText(/அகழ்வாரைத் தாங்கும் நிலம்போலத் தம்மை/)).toBeInTheDocument();
    expect(screen.getByText(/Albert Einstein/)).toBeInTheDocument();
    expect(screen.queryByText(/for more/i)).not.toBeInTheDocument();

    // Structured dispatch categories & footer plate rules (no Movie Poster / Album Cover headings, cleaned apt titles)
    expect(screen.getByText('Essay')).toBeInTheDocument();
    expect(screen.getByText('How-To Guide')).toBeInTheDocument();
    expect(screen.getByText('Stream of Consciousness')).toBeInTheDocument();
    expect(screen.getByText('Field Note')).toBeInTheDocument();
    expect(screen.getByText(/Selected Note/)).toBeInTheDocument();
    expect(screen.getByText('Non-Fiction · Chapter 1 of 3')).toBeInTheDocument();
    expect(screen.queryByText(/pappater/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Movie Poster' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Album Cover' })).not.toBeInTheDocument();
    expect(screen.getByText('Harbor dusk train')).toBeInTheDocument();
    expect(screen.getByText('Night Print Geometry')).toBeInTheDocument();

    // The World Frontpage worldwide trending links section
    const frontpageRegion = screen.getByRole('region', {
      name: /The World Frontpage trending articles across the web/i,
    });
    expect(frontpageRegion).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /How Honeybees Use Geometry/i })
    ).toHaveAttribute('href', 'https://www.quantamagazine.org/honeybee-geometry/');
    expect(screen.getByRole('link', { name: /Open full edition/i })).toHaveAttribute(
      'href',
      '/reader/world_frontpage'
    );

    // Daily Briefing & Almanac section with verified Current Affairs source links
    const newsDesk = screen.getByRole('region', { name: /Daily Briefing and Almanac/i });
    expect(newsDesk).toBeInTheDocument();
    const sourceLinks = newsDesk.querySelectorAll('a');
    expect(sourceLinks.length).toBeGreaterThanOrEqual(4);
    expect(screen.getByRole('link', { name: /The Hindu ↗/i })).toHaveAttribute(
      'href',
      'https://www.thehindu.com/news/cities/chennai/'
    );
    expect(screen.getByText('Tamil Nadu')).toBeInTheDocument();
    expect(screen.getByText('Chennai & Delta Manuscript Libraries Expand Open Tamil Digitisation')).toBeInTheDocument();
    expect(screen.getByText('1972')).toBeInTheDocument();
    expect(screen.getByText('Listening to Rain in Classical Tamil Akam & Puram Poetics')).toBeInTheDocument();
    expect(screen.getByText(/five ecological zones known as the Ainthinai/)).toBeInTheDocument();
    expect(screen.getByText('Key Takeaway')).toBeInTheDocument();
    expect(screen.getByText('Fun Facts')).toBeInTheDocument();
    expect(screen.getByText('Earthenware Honey')).toBeInTheDocument();

    // Daily Animated Illustration showcase & link
    const bitmapBand = screen.getByRole('region', { name: /Daily animated illustration/i });
    expect(bitmapBand).toBeInTheDocument();
    expect(screen.queryByText(/Bayer 4×4|Bayer-dithered|1-bit/i)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Explore 30\+ daily illustrations/i })).toHaveAttribute(
      'href',
      '/bitmaps/2026-12-06'
    );

    // Interactive Word Search section
    expect(screen.getByRole('grid', { name: 'Word search letter grid' })).toBeInTheDocument();

    // Archive lists all previous issues without "Last N Days" framing
    expect(screen.getByRole('heading', { name: 'Previous Issues (2)' })).toBeInTheDocument();
    expect(screen.queryByText(/Last \d+ Days/i)).not.toBeInTheDocument();

    // Archive switching to previous day (verifies legacy plain-string fallback too)
    const olderBtn = screen.getByRole('button', { name: /APRICITY/i });
    fireEvent.click(olderBtn);

    await waitFor(() => {
      expect(screen.getByText('5TH DEC 2026, ISSUE 29')).toBeInTheDocument();
    });
    expect(screen.getByRole('heading', { name: 'APRICITY' })).toBeInTheDocument();
    expect(screen.getByText('District weavers expand natural-dye silk runs.')).toBeInTheDocument();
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
      expect(screen.getByText('MOCKPOET')).toBeInTheDocument();
    });

    const emailInput = screen.getByLabelText('Email address for daily digest');
    fireEvent.change(emailInput, { target: { value: 'reader@mockpoet.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Subscribe' }));

    await waitFor(() => {
      expect(firestoreService.subscribeGuestEmailToFirestore).toHaveBeenCalledWith(
        'reader@mockpoet.com'
      );
    });
    expect(screen.getByText(/Subscribed · reader@mockpoet\.com/i)).toBeInTheDocument();
  });

  it('loads Word Search progress from Firestore when user is logged in', async () => {
    const loggedUser = { uid: 'reader_uid_1', emailVerified: true, email: 'reader@mockpoet.com' };

    render(
      <MemoryRouter initialEntries={['/digest']}>
        <Routes>
          <Route path="/digest" element={<Digest user={loggedUser} />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(firestoreService.loadAllWordSearchProgressFromFirestore).toHaveBeenCalledWith(loggedUser);
    });
    expect(screen.getByText(/Puzzle 2\/8/)).toBeInTheDocument();
  });
});
