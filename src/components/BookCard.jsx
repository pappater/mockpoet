import { useNavigate } from 'react-router-dom';
import './BookCard.css';

export default function BookCard({
  novelKey,
  title,
  description = '',
  chapters = 0,
  plannedChapters = null,
  lastUpdated,
  isNonFiction = false,
  isShortStories = false,
  isPoems = false,
  isEssays = false,
  isTechEssays = false,
  isEditorial = false,
  isDrama = false,
  isQuotes = false,
  subgenre = '',
  language = 'English',
  completed = false,
  progressCount = 0,
}) {
  const navigate = useNavigate();

  const handleClick = () => {
    sessionStorage.setItem('selectedNovel', novelKey);
    navigate(`/reader/${novelKey}`);
  };

  let contentLabel;
  let genreLabel = 'Novel';
  if (isPoems) {
    contentLabel = `${chapters} Poem${chapters !== 1 ? 's' : ''} Available`;
    genreLabel = 'Poetry';
  } else if (isNonFiction) {
    contentLabel = `${chapters} Chapter${chapters !== 1 ? 's' : ''} Available`;
    genreLabel = 'Non-Fiction';
  } else if (isShortStories) {
    if (subgenre === 'Stream of Consciousness') {
      contentLabel = `${chapters} Entr${chapters !== 1 ? 'ies' : 'y'} Available`;
      genreLabel = 'Stream of Consciousness';
    } else {
      contentLabel = `${chapters} Short Stor${chapters !== 1 ? 'ies' : 'y'} Available`;
      genreLabel = subgenre || 'Short Stories';
    }
  } else if (isTechEssays || subgenre === 'Tech Essays') {
    contentLabel = `${chapters} Tech Essay${chapters !== 1 ? 's' : ''} Available`;
    genreLabel = 'Tech Essays';
  } else if (isEditorial || subgenre === 'Editorial') {
    contentLabel = `${chapters} Editorial${chapters !== 1 ? 's' : ''} Available`;
    genreLabel = 'Editorial';
  } else if (subgenre === 'How-To Guide') {
    contentLabel = `${chapters} Guide${chapters !== 1 ? 's' : ''} Available`;
    genreLabel = 'How-To Guide';
  } else if (subgenre === 'Trending Web') {
    contentLabel = `${chapters} Edition${chapters !== 1 ? 's' : ''} Available`;
    genreLabel = 'Trending Web';
  } else if (isEssays) {
    contentLabel = `${chapters} Essay${chapters !== 1 ? 's' : ''} Available`;
    genreLabel = 'Essays';
  } else if (isQuotes) {
    contentLabel = `${chapters} Reflection${chapters !== 1 ? 's' : ''} Available`;
    genreLabel = 'Quotes';
  } else if (isDrama) {
    contentLabel = `${chapters} Scene${chapters !== 1 ? 's' : ''} Available`;
    genreLabel = 'Drama';
  } else {
    contentLabel = `${chapters} Chapter${chapters !== 1 ? 's' : ''} Available`;
  }

  const formattedDate = lastUpdated
    ? new Date(lastUpdated.replace(' UTC', 'Z').replace(' ', 'T')).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
    : 'Recent';

  const progressPct =
    chapters > 0 && progressCount > 0 ? Math.min(100, Math.round((progressCount / chapters) * 100)) : 0;

  return (
    <article
      className="book-card"
      onClick={handleClick}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleClick();
        }
      }}
      tabIndex={0}
      role="button"
      aria-label={`Open ${title}`}
    >
      <div className="book-card-header-row">
        <div className="book-card-kicker">
          <span>{genreLabel}</span>
          {language && language !== 'English' && (
            <>
              <span className="kicker-dot" aria-hidden="true">·</span>
              <span className="book-kicker-lang">{language}</span>
            </>
          )}
        </div>
        <div className="book-card-status-wrap">
          <span className={`book-status-label ${completed ? 'status-complete' : 'status-ongoing'}`}>
            {completed ? 'Completed' : 'Ongoing'}
          </span>
          <span className="book-card-arrow" aria-hidden="true">↗</span>
        </div>
      </div>

      <h3 className="book-card-title">{title}</h3>

      {description && <p className="book-card-description">{description}</p>}

      <div className="book-card-footer">
        <div className="book-card-meta-row">
          <span>{contentLabel}</span>
          {plannedChapters && !completed && (
            <>
              <span className="kicker-dot" aria-hidden="true">·</span>
              <span>
                {chapters} / {plannedChapters} planned
              </span>
            </>
          )}
          <span className="kicker-dot" aria-hidden="true">·</span>
          <span>Last updated: {formattedDate}</span>
        </div>

        {progressCount > 0 && (
          <div className="book-card-progress" aria-label={`Read ${progressCount} of ${chapters}`}>
            <div className="book-progress-track">
              <div className="book-progress-fill" style={{ width: `${progressPct}%` }} />
            </div>
            <span className="book-progress-label">
              {progressCount} of {chapters} read
            </span>
          </div>
        )}
      </div>
    </article>
  );
}
