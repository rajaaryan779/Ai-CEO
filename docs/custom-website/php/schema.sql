-- Run once, for example in phpMyAdmin. For MySQL and MariaDB.
-- On PostgreSQL use TEXT instead of LONGTEXT and leave out the CHARACTER SET part.
CREATE TABLE ai_ceo_articles (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  slug VARCHAR(200) NOT NULL UNIQUE,
  status VARCHAR(20) NOT NULL,
  title TEXT NOT NULL,
  html LONGTEXT NOT NULL,
  seo_title TEXT NOT NULL,
  meta_description TEXT NOT NULL,
  focus_keyword TEXT NOT NULL,
  published_at VARCHAR(40) NULL
) CHARACTER SET utf8mb4;
