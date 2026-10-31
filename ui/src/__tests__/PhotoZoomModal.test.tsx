import { describe, it, expect } from 'bun:test';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { PhotoZoomModal } from '../components/PhotoZoomModal';

describe('PhotoZoomModal', () => {
  it('renders null when isOpen is false', () => {
    const html = renderToString(
      <PhotoZoomModal
        isOpen={false}
        onClose={() => {}}
        imageUrl="assets/exhibits/exhibit_7746_edison_internal.png"
        altText="Edison device internal hardware"
      />
    );
    expect(html).toBe('');
  });

  it('renders centered zoomed image, dark backdrop, and metadata when isOpen is true', () => {
    const html = renderToString(
      <PhotoZoomModal
        isOpen={true}
        onClose={() => {}}
        imageUrl="assets/exhibits/exhibit_7746_edison_internal.png"
        altText="Edison device internal hardware"
        title="Edison device internal hardware"
        caption="Internal view of the Theranos Edison blood testing device hardware."
        exhibit="Trial Exh. 7746"
        page={1}
      />
    );

    expect(html).toContain('bg-black/80');
    expect(html).toContain('backdrop-blur-sm');
    expect(html).toContain('assets/exhibits/exhibit_7746_edison_internal.png');
    expect(html).toContain('Edison device internal hardware');
    expect(html).toContain('Internal view of the Theranos Edison blood testing device hardware.');
    expect(html).toContain('Trial Exh. 7746');
    expect(html).toContain('Page 1');
    expect(html).toContain('aria-label="Close"');
  });
});
