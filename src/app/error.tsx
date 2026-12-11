'use client';

export default function ErrorPage({ reset }: { reset: () => void }) {
  return <main className="container section">
    <h1>เปิดหน้าไม่ได้ชั่วคราว</h1>
    <p className="intro">ลองใหม่อีกครั้ง หรือกลับไปที่หน้าหลัก</p>
    <div className="actions"><button className="button" type="button" onClick={reset}>ลองใหม่</button><a className="button outline" href="/">กลับหน้าหลัก</a></div>
  </main>;
}
