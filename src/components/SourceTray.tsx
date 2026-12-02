import type { WebSource } from '../live/sources';

interface SourceTrayProps {
  readonly sources: readonly WebSource[];
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

export function SourceTray({ sources }: SourceTrayProps) {
  if (sources.length === 0) return null;

  return (
    <aside className="sources" aria-label="Sources" data-testid="sources">
      <span className="sources__label">
        <svg viewBox="0 0 16 16" width="11" height="11" aria-hidden="true">
          <circle
            cx="8"
            cy="8"
            r="6"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.2"
          />
          <path
            d="M2.4 8h11.2M8 2c2 1.8 3 3.8 3 6s-1 4.2-3 6c-2-1.8-3-3.8-3-6s1-4.2 3-6Z"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.2"
          />
        </svg>
        Sources
      </span>

      <ul className="sources__list">
        {sources.map((source) => (
          <li key={source.url}>
            <a
              href={source.url}
              target="_blank"
              rel="noreferrer"
              title={`${source.title} — ${hostOf(source.url)}`}
              data-testid="source-link"
            >
              <span className="sources__title">{source.title}</span>
              <span className="sources__host">{hostOf(source.url)}</span>
            </a>
          </li>
        ))}
      </ul>
    </aside>
  );
}
