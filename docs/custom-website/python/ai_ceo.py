"""Receives articles from Ai-CEO on your own website. Needs Python 3.9+ and no packages.

Copy this file into your site. See README.md for Flask and Django.
"""
import hashlib
import hmac
import json
import re
import sqlite3
import time
from contextlib import closing
from datetime import datetime, timezone
from urllib.parse import quote

MAX_BYTES = 2_000_000
MAX_AGE_SECONDS = 300
FIELDS = ("title", "html", "slug", "seo_title", "meta_description", "focus_keyword")
COLUMNS = ("id", "status", "published_at", *FIELDS)


def version_of(post):
    """Changes whenever anything about the saved article changes. None: there is no article."""
    return None if post is None else hashlib.sha256(json.dumps(post, sort_keys=True).encode()).hexdigest()


def article_url(prefix, post):
    if not re.match(r"https?://[^/\s]+/", prefix):
        raise ValueError("Set the article address to a full address, such as https://example.com/blog/")
    return prefix + quote(post["slug"], safe="")


class Receiver:
    """store: SqliteStore below, or your own class with the same methods."""

    def __init__(self, secret, store):
        if len(secret or "") < 32:
            raise ValueError("The Ai-CEO secret must be at least 32 characters.")
        self.secret = secret.encode()
        self.store = store

    def receive(self, body, timestamp, signature):
        """body: the exact bytes that were sent, not parsed. Returns the status code and the JSON text to answer."""
        status, answer = self._receive(body, timestamp or "", signature or "")
        return status, json.dumps(answer)

    def _receive(self, body, timestamp, signature):
        if len(body) > MAX_BYTES:
            return 413, {"error": "too large"}
        if not self._signed_by_ai_ceo(body, timestamp, signature):
            return 401, {"error": "bad signature"}
        try:
            message = json.loads(body)
        except ValueError:
            return 400, {"error": "not JSON"}
        if not isinstance(message, dict):
            return 400, {"error": "not JSON"}
        post_id = message.get("id")
        if not isinstance(post_id, str) or not re.fullmatch(r"[A-Za-z0-9_-]{1,64}", post_id):
            return 400, {"error": "bad id"}

        old = self.store.get(post_id)
        if message.get("action") == "get":
            return 200, {"post": self._view(old)}
        if message.get("action") != "save":
            return 400, {"error": "unknown action"}

        article, status = message.get("article"), message.get("status")
        if not isinstance(article, dict) or not all(isinstance(article.get(f), str) for f in FIELDS):
            return 400, {"error": "bad article"}
        if status not in (None, "draft", "published"):
            return 400, {"error": "bad status"}
        # Someone changed the article after Ai-CEO last read it: keep their version.
        version = version_of(old)
        if message.get("expects") != version:
            return 412, {"error": "changed"}

        new = {"published_at": None, **(old or {}), **{f: article[f] for f in FIELDS}, "id": post_id}
        new["status"] = status or (old["status"] if old else "draft")
        if old:
            new["slug"] = old["slug"]  # links to the article keep working
        if not re.fullmatch(r"[\w-]{1,200}", new["slug"]):
            return 400, {"error": "bad slug"}
        if self.store.slug_taken(new["slug"], post_id):
            return 409, {"error": "slug taken"}
        if new["status"] == "published" and not new["published_at"]:
            new["published_at"] = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        self.store.url(new)  # a wrong address is noticed before anything is saved
        if not self.store.save(new, version):
            return 412, {"error": "changed"}
        return 200, {"post": self._view(self.store.get(post_id))}

    def _signed_by_ai_ceo(self, body, timestamp, signature):
        if not re.fullmatch(r"[0-9]{1,12}", timestamp) or abs(time.time() - int(timestamp)) > MAX_AGE_SECONDS:
            return False
        expected = "sha256=" + hmac.new(self.secret, timestamp.encode() + b"." + body, hashlib.sha256).hexdigest()
        return hmac.compare_digest(expected.encode(), signature.encode())

    def _view(self, post):
        return None if post is None else {**post, "url": self.store.url(post), "version": version_of(post)}


class SqliteStore:
    """Keeps articles in one SQLite file. Fine for a server with a normal disk."""

    def __init__(self, file, articles_at):
        self.file = file
        self.articles_at = articles_at  # the address of an article, without its name at the end
        with closing(self._open()) as db:
            db.execute(
                "CREATE TABLE IF NOT EXISTS ai_ceo_articles (id TEXT PRIMARY KEY, slug TEXT NOT NULL UNIQUE, "
                "status TEXT NOT NULL, title TEXT NOT NULL, html TEXT NOT NULL, seo_title TEXT NOT NULL, "
                "meta_description TEXT NOT NULL, focus_keyword TEXT NOT NULL, published_at TEXT)"
            )

    def _open(self):
        db = sqlite3.connect(self.file, timeout=10, isolation_level=None)
        db.row_factory = sqlite3.Row
        return db

    def _one(self, db, where, value):
        row = db.execute(f"SELECT {', '.join(COLUMNS)} FROM ai_ceo_articles WHERE {where}", (value,)).fetchone()
        return dict(row) if row else None

    def get(self, post_id):
        with closing(self._open()) as db:
            return self._one(db, "id = ?", post_id)

    def published(self, slug):
        """For your blog page: only an article that is live."""
        with closing(self._open()) as db:
            return self._one(db, "slug = ? AND status = 'published'", slug)

    def slug_taken(self, slug, post_id):
        with closing(self._open()) as db:
            post = self._one(db, "slug = ?", slug)
        return post is not None and post["id"] != post_id

    def save(self, post, version):
        """Saves only if the article is still the version given. Returns False, saving nothing, if it is not."""
        with closing(self._open()) as db:  # closing without COMMIT undoes everything
            db.execute("BEGIN IMMEDIATE")  # keeps other writers out until the end
            if version_of(self._one(db, "id = ?", post["id"])) != version:
                return False
            values = [post[c] for c in COLUMNS]
            if version is None:
                db.execute(f"INSERT INTO ai_ceo_articles ({', '.join(COLUMNS)}) VALUES ({', '.join('?' * len(COLUMNS))})", values)
            else:
                db.execute(f"UPDATE ai_ceo_articles SET {' = ?, '.join(COLUMNS)} = ? WHERE id = ?", [*values, post["id"]])
            db.execute("COMMIT")
        return True

    def url(self, post):
        return article_url(self.articles_at, post)
