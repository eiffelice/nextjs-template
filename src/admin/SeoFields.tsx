import { useState } from 'react';

type Props = { title?: string; description?: string; fallbackTitle: string; fallbackDescription: string; path: string;
  canonicalUrl?: string; noindex?: boolean; titleLabel?: string; descriptionLabel?: string };

export function SeoFields({ title, description, fallbackTitle, fallbackDescription, path, canonicalUrl, noindex,
  titleLabel = 'ชื่อหน้า SEO', descriptionLabel = 'คำอธิบาย SEO' }: Props) {
  const [currentTitle, setTitle] = useState(title ?? '');
  const [currentDescription, setDescription] = useState(description ?? '');
  const [canonical, setCanonical] = useState(canonicalUrl ?? '');
  const [excluded, setExcluded] = useState(noindex ?? false);
  const previewTitle = currentTitle || fallbackTitle;
  const previewDescription = currentDescription || fallbackDescription.slice(0, 160);
  return <fieldset className="stack"><legend>ข้อมูลการค้นหาและการแชร์</legend>
    <div className="form-grid">
      <label className="form-label">{titleLabel}<input name="seoTitle" maxLength={200} value={currentTitle} onChange={(event) => setTitle(event.target.value)} /></label>
      <label className="form-label">Canonical URL<input name="canonicalUrl" maxLength={750} type="url" value={canonical} onChange={(event) => setCanonical(event.target.value)} /></label>
    </div>
    <label className="form-label">{descriptionLabel}<textarea rows={2} name="seoDescription" maxLength={320} value={currentDescription} onChange={(event) => setDescription(event.target.value)} /></label>
    <label><input type="checkbox" name="noindex" checked={excluded} onChange={(event) => setExcluded(event.target.checked)} /> ขอไม่ให้เครื่องมือค้นหาจัดทำดัชนีหน้านี้</label>
    <details className="panel"><summary>ตัวอย่างผลการค้นหา Google</summary>
      <p>{canonical || path}</p><strong>{previewTitle || 'ชื่อหน้า'}</strong><p>{previewDescription}</p>
      <ul><li>{previewTitle.length} ตัวอักษรในชื่อหน้า · แนวทางประมาณ 60</li>
        <li>{previewDescription.length} ตัวอักษรในคำอธิบาย · แนวทางประมาณ 160</li>
        <li>{excluded ? 'ตั้งค่า noindex' : 'อนุญาตการจัดทำดัชนีเมื่อเผยแพร่'}</li></ul>
    </details>
  </fieldset>;
}
