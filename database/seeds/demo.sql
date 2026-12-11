-- Local development only: `npm run db:seed` adds a few clearly marked sample records.
INSERT OR IGNORE INTO categories (id, slug, name, status, sortOrder, publishedAt)
VALUES ('dev-category','demo-category','หมวดหมู่ตัวอย่าง','published',1,strftime('%Y-%m-%dT%H:%M:%fZ','now'));
INSERT OR IGNORE INTO products (id, sku, slug, name, categoryId, shortDescription, regularPrice, attributes, availability, status, featured, publishedAt)
VALUES ('dev-item','DEMO-01','demo-item','สินค้าตัวอย่าง (ข้อมูลทดสอบ)','dev-category','ข้อความตัวอย่างสำหรับลองหน้าตาเว็บไซต์',129900,'[{"label":"วัสดุ","value":"ตัวอย่าง"}]','available','published',1,strftime('%Y-%m-%dT%H:%M:%fZ','now'));
INSERT OR IGNORE INTO services (id, slug, name, description, status, publishedAt)
VALUES ('dev-service','demo-service','บริการตัวอย่าง','อธิบายบริการของคุณ แก้ไขหรือลบได้จากหลังบ้าน','published',strftime('%Y-%m-%dT%H:%M:%fZ','now'));
INSERT OR IGNORE INTO articles (id, slug, name, description, status, publishedAt)
VALUES ('dev-article','demo-article','บทความตัวอย่าง','เนื้อหาบทความตัวอย่าง แก้ไขหรือลบได้จากหลังบ้าน','published',strftime('%Y-%m-%dT%H:%M:%fZ','now'));
