import { describe, it, expect } from 'bun:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Highlight } from '../components/Highlight';
import { buildHighlightPattern, toSearchTokens } from '../utils/search';

describe('search highlighting', () => {
  it('tokenizes like the server does', () => {
    expect(toSearchTokens('Foo-Bar baz')).toEqual(['foo', 'bar', 'baz']);
  });

  it('returns no pattern for empty or symbol-only queries', () => {
    expect(buildHighlightPattern('')).toBeNull();
    expect(buildHighlightPattern('!!!')).toBeNull();
  });

  it('wraps every case-insensitive token match in a mark', () => {
    const html = renderToStaticMarkup(<Highlight text="Siemens ADVIA and siemens again" query="siemens advia" />);
    expect(html).toBe(
      '<mark class="search-hit">Siemens</mark> <mark class="search-hit">ADVIA</mark> and <mark class="search-hit">siemens</mark> again'
    );
  });

  it('renders plain text when there is no query and escapes regex characters', () => {
    expect(renderToStaticMarkup(<Highlight text="plain text" query="" />)).toBe('plain text');
    expect(renderToStaticMarkup(<Highlight text="a.b (c)" query="(c)" />)).toContain('<mark class="search-hit">c</mark>');
  });
});
