"""Flask: add these two routes to your app. ai_ceo.py goes next to this file."""
import os

from flask import Flask, Response, abort, render_template_string, request

from ai_ceo import MAX_BYTES, Receiver, SqliteStore

app = Flask(__name__)
store = SqliteStore(os.environ.get("AI_CEO_DATABASE", "articles.db"), os.environ["SITE_URL"].rstrip("/") + "/blog/")
receiver = Receiver(os.environ["AI_CEO_SECRET"], store)

PAGE = """<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{{ post.seo_title }}</title>
<meta name="description" content="{{ post.meta_description }}">
<link rel="canonical" href="{{ url }}">
</head>
<body>
<article>
<h1>{{ post.title }}</h1>
{{ post.html | safe }}
</article>
</body>
</html>"""


@app.post("/api/ai-ceo")
def receive():
    status, text = receiver.receive(
        request.stream.read(MAX_BYTES + 1), request.headers.get("X-AiCEO-Timestamp"), request.headers.get("X-AiCEO-Signature")
    )
    return Response(text, status, mimetype="application/json", headers={"Cache-Control": "no-store"})


@app.get("/blog/<slug>")
def article(slug):
    post = store.published(slug) or abort(404)
    return render_template_string(PAGE, post=post, url=store.url(post))
