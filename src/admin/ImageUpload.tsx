import { useEffect, useState, type SubmitEvent } from 'react';
import { UploadCloud } from 'lucide-react';
import { mediaWidths } from '../lib/image';
import { field, message, useLoad } from './client';
import { Status, Submit } from './common';

type Upload = { id: string; url: string; duplicate: boolean };
type Job = { key: string; file: File; alt: string; caption: string; degrees: number; inset: number };

async function decode(file: File) {
  if (typeof createImageBitmap === 'function') {
    try {
      const image = await createImageBitmap(file);
      return { image, release: () => image.close() };
    } catch {
      // Try the browser's image element decoder for formats unsupported by createImageBitmap.
    }
  }
  const url = URL.createObjectURL(file);
  const image = new Image();
  image.src = url;
  try {
    await image.decode();
    return { image, release: () => URL.revokeObjectURL(url) };
  } catch {
    URL.revokeObjectURL(url);
    throw new Error('เบราว์เซอร์ไม่รองรับรูปแบบภาพนี้');
  }
}

async function optimize(job: Job) {
  const { image: original, release } = await decode(job.file);
  try {
    const sourceWidth = original instanceof HTMLImageElement ? original.naturalWidth : original.width;
    const sourceHeight = original instanceof HTMLImageElement ? original.naturalHeight : original.height;
    if (sourceWidth * sourceHeight > 48000000 || Math.max(sourceWidth, sourceHeight) > 12000) throw new Error('ความละเอียดภาพเกินกำหนด');
    const quarterTurn = job.degrees % 180 !== 0;
    const ratio = 1 - 2 * job.inset / 100;
    const croppedWidth = Math.max(1, Math.floor(sourceWidth * ratio));
    const croppedHeight = Math.max(1, Math.floor(sourceHeight * ratio));
    const width = quarterTurn ? croppedHeight : croppedWidth;
    const height = quarterTurn ? croppedWidth : croppedHeight;
    const sizes = [...new Set(mediaWidths.map((size) => Math.min(size, width)))];
    const variants: Blob[] = [];
    const canvas = document.createElement('canvas');
    for (const size of sizes) {
      canvas.width = size;
      canvas.height = Math.max(1, Math.floor(height * size / width));
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('เบราว์เซอร์ไม่รองรับการปรับขนาดภาพ');
      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.rotate(job.degrees * Math.PI / 180);
      const drawnWidth = quarterTurn ? canvas.height : canvas.width;
      const drawnHeight = quarterTurn ? canvas.width : canvas.height;
      ctx.drawImage(original, Math.floor((sourceWidth - croppedWidth) / 2), Math.floor((sourceHeight - croppedHeight) / 2),
        croppedWidth, croppedHeight, -drawnWidth / 2, -drawnHeight / 2, drawnWidth, drawnHeight);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', 0.81));
      if (!blob) throw new Error('บีบอัดภาพไม่ได้');
      variants.push(blob);
    }
    return variants;
  } finally { release(); }
}

function transmit(body: FormData, onProgress: (percent: number) => void) {
  return new Promise<Upload>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/v1/admin/media');
    xhr.responseType = 'json';
    xhr.timeout = 120000;
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.round(event.loaded * 100 / event.total));
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300 && xhr.response?.data) resolve(xhr.response.data);
      else reject(new Error(xhr.response?.error?.message ?? 'อัปโหลดรูปไม่สำเร็จ'));
    };
    xhr.onerror = xhr.ontimeout = () => reject(new Error('การเชื่อมต่อขัดข้อง ลองอัปโหลดอีกครั้ง'));
    xhr.send(body);
  });
}

function Thumbnail({ job }: { job: Job }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    const preview = URL.createObjectURL(job.file);
    setUrl(preview);
    return () => URL.revokeObjectURL(preview);
  }, [job.file]);
  return <div className="upload-preview">{url && <img src={url} alt="" style={{ transform: 'rotate(' + job.degrees + 'deg)', clipPath: 'inset(' + job.inset + '%)' }} />}</div>;
}

export function ImageUpload({ onUploaded }: { onUploaded: (item: Upload) => void }) {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [progress, setProgress] = useState(0);
  const limits = useLoad<{ bytes: number }>('/admin/media/limits');
  const limit = limits.data?.bytes ?? 10 * 1024 * 1024;
  const accept = 'image/jpeg,image/png,image/webp,image/avif';
  function add(files: FileList | null) {
    if (busy || !files?.length) return;
    const additions = Array.from(files, (file) => ({
      key: crypto.randomUUID(), file, alt: '', caption: '', degrees: 0, inset: 0,
    }));
    setError(''); setNotice('');
    setJobs((previous) => [...previous, ...additions].slice(0, 15));
  }
  const update = (key: string, changes: Partial<Job>) => setJobs((items) => items.map((job) => job.key === key ? { ...job, ...changes } : job));
  async function onSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const input = new FormData(event.currentTarget);
    const queue = jobs.map((job, i) => ({ ...job, alt: field(input, 'alt-' + i), caption: field(input, 'caption-' + i) }));
    setBusy(true); setError(''); setNotice('');
    const failed: Job[] = [];
    const errors: string[] = [];
    let uploaded = 0;
    let duplicates = 0;
    for (const job of queue) {
      try {
        setProgress(0);
        if (job.file.size > limit) throw new Error('ไฟล์เกิน ' + limit / (1024 * 1024) + ' MB');
        const body = new FormData();
        body.set('image', job.file);
        body.set('alt', job.alt);
        body.set('caption', job.caption);
        for (const blob of await optimize(job)) body.append('variant', blob, 'optimized.' + blob.type.split('/')[1]);
        const result = await transmit(body, setProgress);
        if (result.duplicate) duplicates++;
        else uploaded++;
        onUploaded(result);
      } catch (failure) { failed.push(job); errors.push(job.file.name + ' — ' + message(failure)); }
    }
    setJobs(failed);
    setError(errors.join(' · '));
    if (uploaded || duplicates) setNotice('อัปโหลดแล้ว ' + uploaded + ' รูป' + (duplicates ? ' · ใช้รูปเดิม ' + duplicates + ' รูป' : ''));
    setBusy(false);
  }
  return <form className="panel stack" onSubmit={onSubmit} aria-label="อัปโหลดรูปภาพ">
    <h2>อัปโหลดรูปภาพ</h2>
    <label className="drop-zone" onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); add(event.dataTransfer.files); }}>
      <UploadCloud size={22} aria-hidden="true" /><span>เลือกรูปหรือลากมาวาง</span><small>JPEG, PNG, WebP หรือ AVIF · สูงสุด {limit / (1024 * 1024)} MB ต่อรูป</small>
      <input aria-label="รูปภาพ" type="file" accept={accept} multiple disabled={busy} onChange={(event) => { add(event.target.files); event.target.value = ''; }} />
    </label>
    <label className="form-label">ถ่ายรูปจากกล้อง<input type="file" accept="image/*" capture="environment" disabled={busy} onChange={(event) => { add(event.target.files); event.target.value = ''; }} /></label>
    {jobs.map((job, i) => <fieldset className="stack panel" key={job.key} disabled={busy}>
      <legend>{job.file.name}</legend><Thumbnail job={job} />
      <div className="admin-tools">
        <button type="button" className="button outline" onClick={() => update(job.key, { degrees: (job.degrees + 90) % 360 })}>หมุน 90°</button>
        <label className="form-label">ครอปจากขอบ (%)<input type="range" min="0" max="35" value={job.inset} onChange={(event) => update(job.key, { inset: Number(event.target.value) })} /></label>
        <button type="button" className="button outline" onClick={() => setJobs(jobs.filter(({ key }) => key !== job.key))}>นำออก</button>
      </div>
      <label className="form-label">คำอธิบายรูป {job.file.name}<input required maxLength={240} name={'alt-' + i} value={job.alt} onChange={(event) => update(job.key, { alt: event.target.value })} /></label>
      <label className="form-label">คำบรรยายภาพ<input maxLength={400} name={'caption-' + i} value={job.caption} onChange={(event) => update(job.key, { caption: event.target.value })} /></label>
    </fieldset>)}
    {busy && <label className="form-label">กำลังเตรียมหรืออัปโหลดภาพ <progress max={100} value={progress} /></label>}
    {jobs.length > 0 && <Submit busy={busy}>{error ? 'ลองอัปโหลดอีกครั้ง' : 'อัปโหลด ' + jobs.length + ' รูป'}</Submit>}
    <Status error={error} success={notice} />
  </form>;
}
