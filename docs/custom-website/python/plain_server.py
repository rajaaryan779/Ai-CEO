"""A tiny website without a framework, for trying the receiver out. Use a real web server for a real site."""
import os
from html import escape
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import unquote

from ai_ceo import MAX_BYTES, Receiver, SqliteStore

store = SqliteStore(os.environ.get("AI_CEO_DATABASE", "articles.db"), os.environ["SITE_URL"].rstrip("/") + "/blog/")
receiver = Receiver(os.environ["AI_CEO_SECRET"], store)


class Site(BaseHTTPRequestHandler):
    def do_POST(self):
        if self.path != "/api/ai-ceo":
            return self.answer(404, "Not found", "text/plain")
        length = self.headers.get("Content-Length", "")
        body = self.rfile.read(min(int(length), MAX_BYTES + 1)) if length.isdigit() else b""
        status, text = receiver.receive(body, self.headers.get("X-AiCEO-Timestamp"), self.headers.get("X-AiCEO-Signature"))
        self.answer(status, text, "application/json")

    def do_GET(self):
        post = store.published(unquote(self.path[len("/blog/") :])) if self.path.startswith("/blog/") else None
        if post is None:
            return self.answer(404, "Not found", "text/plain")
        page = (
            f'<!doctype html><html lang="en"><head><meta charset="utf-8"><title>{escape(post["seo_title"])}</title>'
            f'<meta name="description" content="{escape(post["meta_description"])}"><link rel="canonical" href="{escape(store.url(post))}"></head>'
            f'<body><article><h1>{escape(post["title"])}</h1>\n{post["html"]}</article></body></html>'
        )
        self.answer(200, page, "text/html; charset=utf-8")

    def answer(self, status, text, kind):
        data = text.encode()
        self.send_response(status)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)


ThreadingHTTPServer(("127.0.0.1", int(os.environ.get("PORT", "8000"))), Site).serve_forever()
