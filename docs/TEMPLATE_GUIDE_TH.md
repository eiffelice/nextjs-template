# คู่มือ template

## โครงสร้าง

```
src/config/        ค่าที่เปลี่ยนต่อเว็บ (site.ts) และกติกาเปิด/ปิดโมดูล
src/styles/        theme.css (สี), site.css, admin.css
src/app/           หน้าเว็บ, หลังบ้าน, API และ route ของ Next.js
src/components/    ส่วนประกอบหน้าเว็บ
src/admin/         หน้าจอหลังบ้าน (React)
src/server/        ธุรกิจหลัก: auth, สินค้า, เนื้อหา, รูป, SEO (API ใช้ Hono)
src/schemas/       ตรวจข้อมูลด้วย Zod
database/          Drizzle schema, migrations, ข้อมูลตัวอย่าง
worker.ts          โหมดปิดปรับปรุงและ security headers ครอบ Next.js
```

## เปิด/ปิดโมดูล

ใน `src/config/site.ts` ตั้ง `modules.<ชื่อ>` เป็น `false` เมนู หน้าเว็บ หน้าหลังบ้าน sitemap และ API สาธารณะของโมดูลนั้นจะหายไป (ตอบ 404) ตารางในฐานข้อมูลยังอยู่ เปิดกลับได้โดยข้อมูลไม่หาย การปิด `products` จะปิดแบรนด์และหมวดหมู่สินค้าด้วย

API หลังบ้าน (`/api/v1/admin/*`) ยังทำงานสำหรับผู้ที่เข้าสู่ระบบแล้ว

## เปลี่ยนชื่อโมดูล

แก้ `labels` เช่น `products: 'ผลงาน'` ชื่อในเมนูและหัวข้อจะเปลี่ยนตาม URL ยังเป็น `/products`, `/blog` เหมือนเดิม และข้อความบางจุด (เช่น ข้อความ error จาก API) ยังใช้คำว่า "สินค้า"

## คุณสมบัติของสินค้า

ข้อมูลเฉพาะทาง (ขนาด วัสดุ ระยะเวลาเรียน ฯลฯ) ใส่ในช่อง "คุณสมบัติ" ในหลังบ้านได้เลยโดยไม่ต้องแก้โค้ด ใน CSV เขียนเป็น `ขนาด:L|วัสดุ:ไม้`

ถ้าต้องการช่องที่ค้นหาหรือกรองได้ ให้ทำตามลำดับนี้

1. เพิ่มคอลัมน์ใน `database/schema.ts` แล้วรัน `npm run db:generate` และ `npm run db:migrate`
2. เพิ่มกฎใน `src/schemas/catalog.ts` (`productInput` และ `catalogQuery` ถ้าต้องกรอง)
3. เพิ่มใน `publicFields` และตัวกรองใน `src/server/catalog.ts`
4. เพิ่มช่องกรอกใน `src/admin/Products.tsx`
5. แสดงผลใน `src/components/site/ProductDetail.tsx` หรือ `Catalog.tsx`
6. เพิ่มใน `fields` ของ `src/server/csv.ts` ถ้าต้องการนำเข้า/ส่งออก

## เพิ่มประเภทเนื้อหาใหม่

1. ประกาศตารางด้วย `contentFields()` ใน `database/schema.ts` และสร้าง migration
2. เพิ่ม custom migration (`npx drizzle-kit generate --custom`) สำหรับ trigger ของตารางใหม่: ห้ามผูกรูปที่ถูกลบ, ห้ามแก้รายการที่เก็บถาวรแล้ว และปรับ trigger `media_while_linked` ให้รู้จักตารางใหม่ ดูตัวอย่างใน `0001_integrity_rules.sql`
3. ลงทะเบียนใน `contentTables` ของ `src/server/content.ts` และ `src/server/media.ts`
4. เพิ่มชื่อใน `src/admin/Content.tsx`, เมนูใน `src/admin/menu.ts` และเจ้าของโมดูลใน `src/config/modules.ts`
5. เพิ่มหน้าแสดงผลใน `src/server/public-route.ts` และ `reservedSlugs` ใน `src/server/redirects.ts`

## API

ฐาน URL คือ `/api/v1` คำขอที่เปลี่ยนข้อมูลต้องส่ง `Origin` ตรงกับเว็บไซต์ เส้นทางทั้งหมดอยู่ใน `src/server/api.ts`

- สาธารณะ: `health`, `products`, `products/:slug`, `search`, `categories`, `brands`, `articles`, `promotions`, `services`, `settings/public`
- เข้าสู่ระบบ: `auth/bootstrap`, `auth/login`, `auth/session`, `auth/logout`, `auth/password`
- หลังบ้าน: `admin/*`

## ข้อควรรู้

- `npm run dev` ไม่รัน `worker.ts` โหมดปิดปรับปรุงและ security headers จะทำงานใน `npm run preview` และหลัง deploy
- เปลี่ยนเส้นทางถาวรตอบสถานะ 308
- ข้อความหน้าจอเป็นภาษาไทยในโค้ด ยังไม่มีระบบหลายภาษา การเปลี่ยน `lang` ไม่แปลข้อความ
- สกุลเงินเก็บเป็นจำนวนเต็มหน่วย 1/100 ถ้าเปลี่ยน `currency` หลังมีข้อมูลแล้ว ตัวเลขราคาเดิมไม่ถูกแปลง
- หน้านโยบายความเป็นส่วนตัวและข้อกำหนดเป็นข้อความแทนที่ ต้องเขียนจริงก่อนเปิดเว็บ
