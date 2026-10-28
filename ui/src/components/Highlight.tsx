import React, { useMemo } from 'react';
import { buildHighlightPattern } from '../utils/search';

interface HighlightProps {
  text: string | null | undefined;
  query?: string;
}

/** Renders `text`, wrapping every occurrence of a search token in a <mark>. */
export const Highlight: React.FC<HighlightProps> = ({ text, query = '' }) => {
  const pattern = useMemo(() => buildHighlightPattern(query), [query]);
  if (!text) return null;
  if (!pattern) return <>{text}</>;

  // split() with a capture group puts every match at an odd index
  const parts = text.split(pattern);
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <mark key={i} className="search-hit">
            {part}
          </mark>
        ) : (
          part
        )
      )}
    </>
  );
};
