# Next.js CMS Template

เว็บไซต์พร้อมระบบหลังบ้าน ใช้เป็นจุดเริ่มต้นของเว็บใหม่ได้ ใช้ Next.js (App Router) บน Cloudflare Workers, ฐานข้อมูล D1, เก็บรูปใน R2

## สิ่งที่มีให้

- หน้าเว็บ: หน้าแรก, แคตตาล็อกพร้อมค้นหาและตัวกรอง, หน้ารายละเอียด, บทความ, บริการ, โปรโมชั่น, แบรนด์, หน้าเนื้อหาอิสระ, ติดต่อ
- หลังบ้าน `/admin`: สินค้า (คุณสมบัติและตัวเลือกกำหนดเอง, นำเข้า/ส่งออก CSV), เนื้อหา, คลังรูป, เมนู, ท้ายเว็บ, หน้าแรก, SEO, เปลี่ยนเส้นทาง, ผู้ใช้ 3 ระดับสิทธิ์, ประวัติการทำรายการ, สำรองการตั้งค่า
- SEO: metadata, JSON-LD, sitemap, image sitemap, robots.txt
- ความปลอดภัย: session cookie, ตรวจ Origin, จำกัดความถี่การเข้าสู่ระบบ, security headers, โหมดปิดปรับปรุง

## เริ่มเว็บใหม่

ต้องมี Node.js 22 ขึ้นไป คัดลอกโฟลเดอร์นี้ไปที่ใหม่ก่อน แล้วรันในโฟลเดอร์ใหม่ทีละคำสั่ง

บน macOS อย่าวางโปรเจกต์ไว้ใน Desktop หรือ Documents ที่ซิงก์กับ iCloud เพราะ iCloud อาจย้ายไฟล์ใน `node_modules` ออกจากเครื่อง ทำให้คำสั่งค้าง ใช้โฟลเดอร์เช่น `~/Projects` แทน

```bash
npm ci
```

ตั้งชื่อโปรเจกต์ (เปลี่ยน `my-website` เป็นชื่อของคุณ) และสร้างค่าลับในไฟล์ `.dev.vars`

```bash
npm run setup -- my-website
```

```bash
npm run db:migrate
```

ใส่ข้อมูลตัวอย่าง (ไม่บังคับ)

```bash
npm run db:seed
```

```bash
npm run dev
```

เปิด http://127.0.0.1:3000 แล้วไปที่ http://127.0.0.1:3000/admin/setup สร้างบัญชีผู้ดูแลคนแรก โดยใช้ `BOOTSTRAP_TOKEN` จากไฟล์ `.dev.vars` รหัสผ่านอย่างน้อย 15 ตัว หลังสร้างแล้วลบ `BOOTSTRAP_TOKEN` ได้ ส่วน `AUTH_PEPPER` ต้องเก็บไว้ ถ้าหายรหัสผ่านเดิมจะใช้ไม่ได้

## ปรับแต่ง

| ต้องการ | แก้ที่ |
|---|---|
| สกุลเงิน ภาษา เขตเวลา ชื่อเมนู เปิด/ปิดโมดูล จุดเด่นหน้าแรก | `src/config/site.ts` |
| สีและฟอนต์ | `src/styles/theme.css` |
| โลโก้ ไอคอน รูปหน้าแรกเริ่มต้น | `public/logo.svg`, `public/icon.svg`, `public/hero.svg` |
| ชื่อ ที่อยู่ เบอร์โทร เมนู ข้อความหน้าแรก | หลังบ้าน (เก็บในฐานข้อมูล) |

รายละเอียดอยู่ใน [คู่มือ template](docs/TEMPLATE_GUIDE_TH.md)

## คำสั่ง

| คำสั่ง | ใช้ทำอะไร |
|---|---|
| `npm run dev` | พัฒนาในเครื่อง |
| `npm run preview` | build และรันแบบเดียวกับ production (มีโหมดปิดปรับปรุงและ security headers) |
| `npm run check` / `npm run lint` | ตรวจชนิดข้อมูลและรูปแบบโค้ด |
| `npm test` | unit และ integration test กับ D1/R2 ในเครื่อง |
| `npm run test:e2e` | ทดสอบผ่านเบราว์เซอร์ (ครั้งแรกรัน `npx playwright install chromium` หรือตั้ง `E2E_BROWSER_CHANNEL=chrome`) |
| `npm run db:generate` | สร้าง migration หลังแก้ `database/schema.ts` |

## Deploy ขึ้น Cloudflare

แทน `my-website` ด้วยชื่อที่ตั้งไว้ตอน setup

```bash
npx wrangler login
```

```bash
npx wrangler d1 create my-website-production
```

นำ `database_id` ที่ได้ไปใส่ใน `wrangler.jsonc` ที่ส่วน `env.production` แทนค่าเลขศูนย์

```bash
npx wrangler r2 bucket create my-website-production
```

ใส่ค่าลับชุดใหม่สำหรับ production (อย่าใช้ค่าเดียวกับในเครื่อง) สร้างค่าสุ่มได้ด้วย `openssl rand -hex 32`

```bash
npx wrangler secret put AUTH_PEPPER --env production
```

```bash
npx wrangler secret put BOOTSTRAP_TOKEN --env production
```

```bash
npx wrangler d1 migrations apply DB --remote --env production
```

```bash
npm run deploy -- --env production
```

จากนั้นเปิด `/admin/setup` สร้างผู้ดูแล ลบ secret `BOOTSTRAP_TOKEN` และใส่โดเมนจริงที่เมนู SEO ในหลังบ้าน (ถ้ายังไม่ใส่ เว็บจะขอไม่ให้เครื่องมือค้นหาจัดทำดัชนี)

สำรองฐานข้อมูลด้วย `npx wrangler d1 export DB --remote --env production --output backup.sql` และสำรองไฟล์ใน R2 แยกต่างหาก
