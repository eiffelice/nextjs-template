INSERT INTO roles (name) VALUES ('SUPER_ADMIN'), ('ADMIN'), ('EDITOR');
--> statement-breakpoint
CREATE TRIGGER media_while_linked BEFORE UPDATE OF deletedAt ON media
  WHEN NEW.deletedAt IS NOT NULL AND (
    EXISTS (SELECT 1 FROM product_images i JOIN products p ON p.id = i.productId WHERE i.mediaId = OLD.id AND p.deletedAt IS NULL)
    OR EXISTS (SELECT 1 FROM settings WHERE key = 'logoMediaId' AND json_extract(value, '$') = OLD.id)
    OR EXISTS (SELECT 1 FROM categories WHERE mediaId = OLD.id AND deletedAt IS NULL)
    OR EXISTS (SELECT 1 FROM brands WHERE mediaId = OLD.id AND deletedAt IS NULL)
    OR EXISTS (SELECT 1 FROM article_categories WHERE mediaId = OLD.id AND deletedAt IS NULL)
    OR EXISTS (SELECT 1 FROM articles WHERE mediaId = OLD.id AND deletedAt IS NULL)
    OR EXISTS (SELECT 1 FROM promotions WHERE mediaId = OLD.id AND deletedAt IS NULL)
    OR EXISTS (SELECT 1 FROM banners WHERE mediaId = OLD.id AND deletedAt IS NULL)
    OR EXISTS (SELECT 1 FROM services WHERE mediaId = OLD.id AND deletedAt IS NULL)
    OR EXISTS (SELECT 1 FROM reviews WHERE mediaId = OLD.id AND deletedAt IS NULL)
    OR EXISTS (SELECT 1 FROM pages WHERE mediaId = OLD.id AND deletedAt IS NULL)
  ) BEGIN SELECT RAISE(ABORT, 'media_reference'); END;
--> statement-breakpoint
CREATE TRIGGER categories_media_insert BEFORE INSERT ON categories
  WHEN EXISTS (SELECT 1 FROM media WHERE id = NEW.mediaId AND deletedAt IS NOT NULL)
  BEGIN SELECT RAISE(ABORT, 'media_reference'); END;
--> statement-breakpoint
CREATE TRIGGER categories_media_update BEFORE UPDATE OF mediaId ON categories
  WHEN EXISTS (SELECT 1 FROM media WHERE id = NEW.mediaId AND deletedAt IS NOT NULL)
  BEGIN SELECT RAISE(ABORT, 'media_reference'); END;
--> statement-breakpoint
CREATE TRIGGER brands_media_insert BEFORE INSERT ON brands
  WHEN EXISTS (SELECT 1 FROM media WHERE id = NEW.mediaId AND deletedAt IS NOT NULL)
  BEGIN SELECT RAISE(ABORT, 'media_reference'); END;
--> statement-breakpoint
CREATE TRIGGER brands_media_update BEFORE UPDATE OF mediaId ON brands
  WHEN EXISTS (SELECT 1 FROM media WHERE id = NEW.mediaId AND deletedAt IS NOT NULL)
  BEGIN SELECT RAISE(ABORT, 'media_reference'); END;
--> statement-breakpoint
CREATE TRIGGER article_categories_media_insert BEFORE INSERT ON article_categories
  WHEN EXISTS (SELECT 1 FROM media WHERE id = NEW.mediaId AND deletedAt IS NOT NULL)
  BEGIN SELECT RAISE(ABORT, 'media_reference'); END;
--> statement-breakpoint
CREATE TRIGGER article_categories_media_update BEFORE UPDATE OF mediaId ON article_categories
  WHEN EXISTS (SELECT 1 FROM media WHERE id = NEW.mediaId AND deletedAt IS NOT NULL)
  BEGIN SELECT RAISE(ABORT, 'media_reference'); END;
--> statement-breakpoint
CREATE TRIGGER articles_media_insert BEFORE INSERT ON articles
  WHEN EXISTS (SELECT 1 FROM media WHERE id = NEW.mediaId AND deletedAt IS NOT NULL)
  BEGIN SELECT RAISE(ABORT, 'media_reference'); END;
--> statement-breakpoint
CREATE TRIGGER articles_media_update BEFORE UPDATE OF mediaId ON articles
  WHEN EXISTS (SELECT 1 FROM media WHERE id = NEW.mediaId AND deletedAt IS NOT NULL)
  BEGIN SELECT RAISE(ABORT, 'media_reference'); END;
--> statement-breakpoint
CREATE TRIGGER promotions_media_insert BEFORE INSERT ON promotions
  WHEN EXISTS (SELECT 1 FROM media WHERE id = NEW.mediaId AND deletedAt IS NOT NULL)
  BEGIN SELECT RAISE(ABORT, 'media_reference'); END;
--> statement-breakpoint
CREATE TRIGGER promotions_media_update BEFORE UPDATE OF mediaId ON promotions
  WHEN EXISTS (SELECT 1 FROM media WHERE id = NEW.mediaId AND deletedAt IS NOT NULL)
  BEGIN SELECT RAISE(ABORT, 'media_reference'); END;
--> statement-breakpoint
CREATE TRIGGER banners_media_insert BEFORE INSERT ON banners
  WHEN EXISTS (SELECT 1 FROM media WHERE id = NEW.mediaId AND deletedAt IS NOT NULL)
  BEGIN SELECT RAISE(ABORT, 'media_reference'); END;
--> statement-breakpoint
CREATE TRIGGER banners_media_update BEFORE UPDATE OF mediaId ON banners
  WHEN EXISTS (SELECT 1 FROM media WHERE id = NEW.mediaId AND deletedAt IS NOT NULL)
  BEGIN SELECT RAISE(ABORT, 'media_reference'); END;
--> statement-breakpoint
CREATE TRIGGER services_media_insert BEFORE INSERT ON services
  WHEN EXISTS (SELECT 1 FROM media WHERE id = NEW.mediaId AND deletedAt IS NOT NULL)
  BEGIN SELECT RAISE(ABORT, 'media_reference'); END;
--> statement-breakpoint
CREATE TRIGGER services_media_update BEFORE UPDATE OF mediaId ON services
  WHEN EXISTS (SELECT 1 FROM media WHERE id = NEW.mediaId AND deletedAt IS NOT NULL)
  BEGIN SELECT RAISE(ABORT, 'media_reference'); END;
--> statement-breakpoint
CREATE TRIGGER reviews_media_insert BEFORE INSERT ON reviews
  WHEN EXISTS (SELECT 1 FROM media WHERE id = NEW.mediaId AND deletedAt IS NOT NULL)
  BEGIN SELECT RAISE(ABORT, 'media_reference'); END;
--> statement-breakpoint
CREATE TRIGGER reviews_media_update BEFORE UPDATE OF mediaId ON reviews
  WHEN EXISTS (SELECT 1 FROM media WHERE id = NEW.mediaId AND deletedAt IS NOT NULL)
  BEGIN SELECT RAISE(ABORT, 'media_reference'); END;
--> statement-breakpoint
CREATE TRIGGER pages_media_insert BEFORE INSERT ON pages
  WHEN EXISTS (SELECT 1 FROM media WHERE id = NEW.mediaId AND deletedAt IS NOT NULL)
  BEGIN SELECT RAISE(ABORT, 'media_reference'); END;
--> statement-breakpoint
CREATE TRIGGER pages_media_update BEFORE UPDATE OF mediaId ON pages
  WHEN EXISTS (SELECT 1 FROM media WHERE id = NEW.mediaId AND deletedAt IS NOT NULL)
  BEGIN SELECT RAISE(ABORT, 'media_reference'); END;
--> statement-breakpoint
CREATE TRIGGER product_images_media_insert BEFORE INSERT ON product_images
  WHEN EXISTS (SELECT 1 FROM media WHERE id = NEW.mediaId AND deletedAt IS NOT NULL)
  BEGIN SELECT RAISE(ABORT, 'media_reference'); END;
--> statement-breakpoint
CREATE TRIGGER product_images_media_update BEFORE UPDATE OF mediaId ON product_images
  WHEN EXISTS (SELECT 1 FROM media WHERE id = NEW.mediaId AND deletedAt IS NOT NULL)
  BEGIN SELECT RAISE(ABORT, 'media_reference'); END;
--> statement-breakpoint
CREATE TRIGGER logo_media_insert BEFORE INSERT ON settings
  WHEN NEW.key = 'logoMediaId' AND EXISTS (SELECT 1 FROM media WHERE id = json_extract(NEW.value, '$') AND deletedAt IS NOT NULL)
  BEGIN SELECT RAISE(ABORT, 'media_reference'); END;
--> statement-breakpoint
CREATE TRIGGER logo_media_update BEFORE UPDATE OF value ON settings
  WHEN NEW.key = 'logoMediaId' AND EXISTS (SELECT 1 FROM media WHERE id = json_extract(NEW.value, '$') AND deletedAt IS NOT NULL)
  BEGIN SELECT RAISE(ABORT, 'media_reference'); END;
--> statement-breakpoint
CREATE TRIGGER keep_active_super_admin BEFORE UPDATE OF active ON users
  WHEN OLD.active = 1 AND NEW.active = 0
    AND EXISTS (SELECT 1 FROM user_roles WHERE userId = OLD.id AND role = 'SUPER_ADMIN')
    AND NOT EXISTS (SELECT 1 FROM user_roles r JOIN users u ON u.id = r.userId WHERE r.role = 'SUPER_ADMIN' AND u.active = 1 AND u.id <> OLD.id)
  BEGIN SELECT RAISE(ABORT, 'last_super_admin'); END;
--> statement-breakpoint
CREATE TRIGGER keep_super_admin_role BEFORE DELETE ON user_roles
  WHEN OLD.role = 'SUPER_ADMIN'
    AND EXISTS (SELECT 1 FROM users WHERE id = OLD.userId AND active = 1)
    AND NOT EXISTS (SELECT 1 FROM user_roles r JOIN users u ON u.id = r.userId WHERE r.role = 'SUPER_ADMIN' AND u.active = 1 AND u.id <> OLD.userId)
  BEGIN SELECT RAISE(ABORT, 'last_super_admin'); END;
--> statement-breakpoint
CREATE TRIGGER products_archived_record BEFORE UPDATE ON products
  WHEN OLD.deletedAt IS NOT NULL BEGIN SELECT RAISE(ABORT, 'archived_record'); END;
--> statement-breakpoint
CREATE TRIGGER categories_archived_record BEFORE UPDATE ON categories
  WHEN OLD.deletedAt IS NOT NULL BEGIN SELECT RAISE(ABORT, 'archived_record'); END;
--> statement-breakpoint
CREATE TRIGGER brands_archived_record BEFORE UPDATE ON brands
  WHEN OLD.deletedAt IS NOT NULL BEGIN SELECT RAISE(ABORT, 'archived_record'); END;
--> statement-breakpoint
CREATE TRIGGER article_categories_archived_record BEFORE UPDATE ON article_categories
  WHEN OLD.deletedAt IS NOT NULL BEGIN SELECT RAISE(ABORT, 'archived_record'); END;
--> statement-breakpoint
CREATE TRIGGER articles_archived_record BEFORE UPDATE ON articles
  WHEN OLD.deletedAt IS NOT NULL BEGIN SELECT RAISE(ABORT, 'archived_record'); END;
--> statement-breakpoint
CREATE TRIGGER promotions_archived_record BEFORE UPDATE ON promotions
  WHEN OLD.deletedAt IS NOT NULL BEGIN SELECT RAISE(ABORT, 'archived_record'); END;
--> statement-breakpoint
CREATE TRIGGER banners_archived_record BEFORE UPDATE ON banners
  WHEN OLD.deletedAt IS NOT NULL BEGIN SELECT RAISE(ABORT, 'archived_record'); END;
--> statement-breakpoint
CREATE TRIGGER services_archived_record BEFORE UPDATE ON services
  WHEN OLD.deletedAt IS NOT NULL BEGIN SELECT RAISE(ABORT, 'archived_record'); END;
--> statement-breakpoint
CREATE TRIGGER reviews_archived_record BEFORE UPDATE ON reviews
  WHEN OLD.deletedAt IS NOT NULL BEGIN SELECT RAISE(ABORT, 'archived_record'); END;
--> statement-breakpoint
CREATE TRIGGER pages_archived_record BEFORE UPDATE ON pages
  WHEN OLD.deletedAt IS NOT NULL BEGIN SELECT RAISE(ABORT, 'archived_record'); END;
--> statement-breakpoint
CREATE TRIGGER redirects_no_cycle_insert BEFORE INSERT ON redirects
BEGIN
  SELECT RAISE(ABORT, 'redirect_cycle') WHERE EXISTS (
    WITH RECURSIVE chain(path) AS (
      SELECT NEW.target
      UNION
      SELECT redirects.target FROM redirects INNER JOIN chain ON redirects.source = chain.path
    )
    SELECT 1 FROM chain WHERE path = NEW.source
  );
END;
--> statement-breakpoint
CREATE TRIGGER redirects_no_cycle_update BEFORE UPDATE ON redirects
BEGIN
  SELECT RAISE(ABORT, 'redirect_cycle') WHERE EXISTS (
    WITH RECURSIVE chain(path) AS (
      SELECT NEW.target
      UNION
      SELECT redirects.target FROM redirects INNER JOIN chain ON redirects.source = chain.path
    )
    SELECT 1 FROM chain WHERE path = NEW.source
  );
END;
--> statement-breakpoint
CREATE TRIGGER media_while_linked_to_social BEFORE UPDATE OF deletedAt ON media
  WHEN NEW.deletedAt IS NOT NULL AND EXISTS (SELECT 1 FROM settings WHERE key = 'socialMediaId' AND json_extract(value, '$') = OLD.id)
  BEGIN SELECT RAISE(ABORT, 'media_reference'); END;
--> statement-breakpoint
CREATE TRIGGER settings_social_media_insert BEFORE INSERT ON settings
  WHEN NEW.key = 'socialMediaId' AND EXISTS (SELECT 1 FROM media WHERE id = json_extract(NEW.value, '$') AND deletedAt IS NOT NULL)
  BEGIN SELECT RAISE(ABORT, 'media_reference'); END;
--> statement-breakpoint
CREATE TRIGGER settings_social_media_update BEFORE UPDATE OF value ON settings
  WHEN NEW.key = 'socialMediaId' AND EXISTS (SELECT 1 FROM media WHERE id = json_extract(NEW.value, '$') AND deletedAt IS NOT NULL)
  BEGIN SELECT RAISE(ABORT, 'media_reference'); END;
