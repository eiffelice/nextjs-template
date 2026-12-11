'use client';

import { MapPin } from 'lucide-react';
import { useState } from 'react';

/** Loads the Google Maps iframe only after the visitor asks for it. */
export function MapPanel({ src, title }: { src: string; title: string }) {
  const [open, setOpen] = useState(false);
  if (open) return <iframe className="map" src={src} title={title} loading="lazy" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen ref={(map) => map?.focus()} />;
  return <div className="map-panel">
    <button className="button outline" type="button" onClick={() => setOpen(true)}><MapPin size={17} aria-hidden="true" /> แสดงแผนที่ในหน้านี้</button>
  </div>;
}
