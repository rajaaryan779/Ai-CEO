# Laravel

Tested on Laravel 13. Uses your site's own database. No packages needed.

1. Copy the files:

| File | Goes to |
|---|---|
| [`../php/AiCeo.php`](../php/AiCeo.php) | `app/Services/AiCeo.php` |
| [`AiCeoController.php`](AiCeoController.php) | `app/Http/Controllers/` |
| [`2026_01_01_000000_create_ai_ceo_articles.php`](2026_01_01_000000_create_ai_ceo_articles.php) | `database/migrations/` |
| [`ai-ceo-article.blade.php`](ai-ceo-article.blade.php) | `resources/views/` |

2. Add to `routes/web.php`:

```php
use App\Http\Controllers\AiCeoController;

// Without the "web" group: it expects a form token, and here the signature proves who sent it.
Route::post('/api/ai-ceo', [AiCeoController::class, 'receive'])->withoutMiddleware('web');
Route::get('/blog/{slug}', [AiCeoController::class, 'show']);
```

3. Add to the list in `config/services.php`:

```php
'ai_ceo' => ['secret' => env('AI_CEO_SECRET')],
```

4. In the site's `.env`, set `AI_CEO_SECRET`, and check that `APP_URL` is the site's real address.
5. Run `php artisan migrate`, and `php artisan config:cache` if the site uses cached settings.
6. In Ai-CEO, set `BLOG_SITE_URL` to `https://example.com/api/ai-ceo` and `BLOG_SITE_SECRET` to the same secret.

Drafts wait in the `ai_ceo_articles` table. To put one live, set its `status` to `published`. To remove an article, set `status` to `deleted` instead of deleting the row.

Then follow [Check that it works](../README.md#check-that-it-works). If the receiver answers with error 500, the reason is in `storage/logs`.
