"""Django: goes in your app, next to ai_ceo.py and models.py. Uses your site's own database."""
from django.conf import settings
from django.db import transaction
from django.http import Http404, HttpResponse
from django.shortcuts import render
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_GET, require_POST

from .ai_ceo import COLUMNS, MAX_BYTES, Receiver, article_url, version_of
from .models import AiCeoArticle


class DjangoStore:
    def get(self, post_id):
        return AiCeoArticle.objects.filter(id=post_id).values(*COLUMNS).first()

    def slug_taken(self, slug, post_id):
        return AiCeoArticle.objects.filter(slug=slug).exclude(id=post_id).exists()

    def save(self, post, version):
        with transaction.atomic():
            saved = AiCeoArticle.objects.select_for_update().filter(id=post["id"]).values(*COLUMNS).first()
            if version_of(saved) != version:
                return False
            AiCeoArticle(**post).save(force_insert=saved is None, force_update=saved is not None)
        return True

    def url(self, post):
        return article_url(settings.SITE_URL.rstrip("/") + "/blog/", post)


@csrf_exempt  # the signature proves who sent it
@require_POST
def receive(request):
    status, text = Receiver(settings.AI_CEO_SECRET, DjangoStore()).receive(
        request.read(MAX_BYTES + 1), request.headers.get("X-AiCEO-Timestamp"), request.headers.get("X-AiCEO-Signature")
    )
    return HttpResponse(text, status=status, content_type="application/json", headers={"Cache-Control": "no-store"})


@require_GET
def article(request, slug):
    post = AiCeoArticle.objects.filter(slug=slug, status="published").values(*COLUMNS).first()
    if post is None:
        raise Http404
    return render(request, "ai_ceo_article.html", {"post": post, "url": DjangoStore().url(post)})
