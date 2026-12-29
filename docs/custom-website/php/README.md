# PHP

For a PHP site without a framework. For Laravel, see [`../laravel`](../laravel/README.md). Needs PHP 8.1 or newer, HTTPS, and a MySQL or MariaDB database (PostgreSQL and SQLite work too).

1. Run [`schema.sql`](schema.sql) once in your database, for example in phpMyAdmin.
2. Copy `AiCeo.php`, `receive.php`, `blog.php` and `config.example.php` into a folder on the site, such as `ai-ceo`.
3. Rename `config.example.php` to `config.php` and fill in the secret, the article address and the database login. Keep `config.php` out of Git.
4. In Ai-CEO, set `BLOG_SITE_URL` to `https://example.com/ai-ceo/receive.php` and `BLOG_SITE_SECRET` to the same secret.
5. Put your own page design into `blog.php`. For a list of articles, read `ai_ceo_articles` where `status = 'published'`.

Drafts wait in the `ai_ceo_articles` table. To put one live, set its `status` to `published`. To remove an article, set `status` to `deleted` instead of deleting the row.

Then follow [Check that it works](../README.md#check-that-it-works). If the receiver answers with error 500, the reason is in the site's PHP error log.
