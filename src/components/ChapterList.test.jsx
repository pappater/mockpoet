import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import ChapterList from './ChapterList';

describe('ChapterList', () => {
  const mockChapters = [
    { chapter: 1, chapter_name: 'The Beginning', url: 'url1', filename: 'file1.md' },
    { chapter: 2, chapter_name: 'The Journey', url: 'url2', filename: 'file2.md' },
    { chapter: 3, chapter_name: 'The End', url: 'url3', filename: 'file3.md' }
  ];

  it('renders chapter list title', () => {
    render(
      <ChapterList 
        chapters={mockChapters}
        currentChapter={1}
        onChapterSelect={() => {}}
        isOpen={false}
        onClose={() => {}}
      />
    );
    expect(screen.getByText('Chapters')).toBeInTheDocument();
  });

  it('renders all chapters', () => {
    render(
      <ChapterList 
        chapters={mockChapters}
        currentChapter={1}
        onChapterSelect={() => {}}
        isOpen={false}
        onClose={() => {}}
      />
    );
    expect(screen.getByText('Ch. 1')).toBeInTheDocument();
    expect(screen.getByText('Ch. 2')).toBeInTheDocument();
    expect(screen.getByText('Ch. 3')).toBeInTheDocument();
  });

  it('highlights current chapter', () => {
    render(
      <ChapterList 
        chapters={mockChapters}
        currentChapter={2}
        onChapterSelect={() => {}}
        isOpen={false}
        onClose={() => {}}
      />
    );
    const activeChapter = screen.getByText('Ch. 2').closest('.chapter-item');
    expect(activeChapter).toHaveClass('active');
  });

  it('calls onChapterSelect when chapter is clicked', () => {
    const mockSelect = vi.fn();
    render(
      <ChapterList 
        chapters={mockChapters}
        currentChapter={1}
        onChapterSelect={mockSelect}
        isOpen={false}
        onClose={() => {}}
      />
    );
    
    const chapter2 = screen.getByText('Ch. 2').closest('.chapter-item');
    fireEvent.click(chapter2);
    expect(mockSelect).toHaveBeenCalledWith(2);
  });

  it('filters chapters by cached or fetched body content and shows matching snippet', async () => {
    const api = await import('../services/api');
    const searchService = await import('../services/searchService');
    searchService.clearSearchTextCache();

    const ch1 = mockChapters[0];
    const ch2 = mockChapters[1];
    searchService.primeEntryTextCache('test_book', ch1, '# The Beginning\n\nQuiet lantern by the harbor gate.');
    searchService.primeEntryTextCache('test_book', ch2, '# The Journey\n\nMonsoon clouds gathered over Kaveri.');

    expect(api.fetchChapterContent).toBeDefined();

    render(
      <ChapterList
        novelKey="test_book"
        chapters={mockChapters}
        currentChapter={1}
        onChapterSelect={() => {}}
        isOpen={true}
        onClose={() => {}}
      />
    );

    const input = screen.getByLabelText('Filter chapters');
    fireEvent.change(input, { target: { value: 'Kaveri' } });

    expect(screen.queryByText('The Beginning')).not.toBeInTheDocument();
    expect(screen.getByText('The Journey')).toBeInTheDocument();
    expect(screen.getByText(/Monsoon clouds gathered over Kaveri/i)).toBeInTheDocument();
  });
});
