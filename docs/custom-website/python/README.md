# Python

Needs Python 3.9 or newer. [`ai_ceo.py`](ai_ceo.py) does the work and needs no packages. In Ai-CEO, set `BLOG_SITE_URL` to `https://example.com/api/ai-ceo` and `BLOG_SITE_SECRET` to the secret used below.

## Django

Uses your site's own database. In your app's folder:

1. Copy `ai_ceo.py` and [`django/ai_ceo_views.py`](django/ai_ceo_views.py) into it, and [`django/ai_ceo_article.html`](django/ai_ceo_article.html) into its `templates` folder.
2. Add the class from [`django/models.py`](django/models.py) to its `models.py`, then run `python manage.py makemigrations` and `python manage.py migrate`.
3. In `settings.py`:

```python
AI_CEO_SECRET = os.environ["AI_CEO_SECRET"]
SITE_URL = "https://example.com"
```

4. In the project's `urls.py`, with `your_app` replaced by the app's name:

```python
from your_app import ai_ceo_views

urlpatterns += [
    path("api/ai-ceo", ai_ceo_views.receive),
    path("blog/<str:slug>", ai_ceo_views.article),
]
```

## Flask

Copy `ai_ceo.py` next to your app and add the two routes from [`flask_app.py`](flask_app.py). Set `AI_CEO_SECRET` and `SITE_URL` on the server.

Articles are kept in one SQLite file (`AI_CEO_DATABASE`, normally `articles.db`). Hosts without a permanent disk lose that file. There, write a class with the same methods as `SqliteStore` for your own database; the Django version shows how short it is.

## Another framework

Pass the raw body and the two headers to `Receiver.receive`, and answer with the status and text it returns. [`plain_server.py`](plain_server.py) is a complete small example for trying it out.

## Drafts

Drafts wait in the `ai_ceo_articles` table. To put one live, set its `status` to `published`. To remove an article, set `status` to `deleted` instead of deleting the row.

Then follow [Check that it works](../README.md#check-that-it-works).
