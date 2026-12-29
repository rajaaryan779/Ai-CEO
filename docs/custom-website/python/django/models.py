"""Django: goes in your app's models.py. Then run makemigrations and migrate."""
from django.db import models


class AiCeoArticle(models.Model):
    id = models.CharField(max_length=64, primary_key=True)
    slug = models.CharField(max_length=200, unique=True)
    status = models.CharField(max_length=20)
    title = models.TextField()
    html = models.TextField()
    seo_title = models.TextField(blank=True)
    meta_description = models.TextField(blank=True)
    focus_keyword = models.TextField(blank=True)
    published_at = models.CharField(max_length=40, null=True, blank=True)

    class Meta:
        db_table = "ai_ceo_articles"

    def __str__(self):
        return self.title
