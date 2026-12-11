'use client';

import { Copy, Share2 } from 'lucide-react';
import { useState } from 'react';

export function ShareButtons({ details, url }: { details: string; url: string }) {
  const [status, setStatus] = useState('');
  async function run(share: boolean) {
    try {
      const native = share && typeof navigator.share === 'function';
      if (native) await navigator.share({ url });
      else await navigator.clipboard.writeText(share ? url : details);
      setStatus(native ? 'แชร์แล้ว' : 'คัดลอกแล้ว');
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) setStatus('คัดลอกไม่ได้ กรุณาใช้ URL จากแถบที่อยู่');
    }
  }
  return <div className="actions">
    <button type="button" className="button outline" onClick={() => void run(false)}><Copy size={17} aria-hidden="true" /> คัดลอกข้อมูล</button>
    <button type="button" className="button outline" onClick={() => void run(true)}><Share2 size={17} aria-hidden="true" /> แชร์</button>
    <span role="status">{status}</span>
  </div>;
}
