-- SEO articles (Marketing): the search-facing parts of a draft, kept apart from the body
-- so the publish step can send them to WordPress as title, slug and meta description.
-- {"seo_title", "meta_description", "slug", "focus_keyword"}
alter table content_items add column if not exists seo jsonb;
