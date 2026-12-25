<?php
// Receives articles from Ai-CEO and keeps them in your database. Needs PHP 8.1+ with PDO, and no packages.
// Used by receive.php and blog.php here, and by the Laravel example. See README.md.
declare(strict_types=1);

final class AiCeoStore
{
    private const COLUMNS = ['id', 'slug', 'status', 'title', 'html', 'seo_title', 'meta_description', 'focus_keyword', 'published_at'];

    /** @param string $articleUrl The address of an article, without its name at the end */
    public function __construct(private PDO $db, private string $articleUrl)
    {
        $db->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    }

    public function get(string $id, bool $lock = false): ?array
    {
        // SQLite has no row locks; its transaction in save() already keeps other writers out.
        $end = $lock && !$this->isSqlite() ? ' FOR UPDATE' : '';
        return $this->one("id = ?$end", $id);
    }

    /** For your blog page: only an article that is live. */
    public function published(string $slug): ?array
    {
        return $this->one("slug = ? AND status = 'published'", $slug);
    }

    public function slugTaken(string $slug, string $id): bool
    {
        $post = $this->one('slug = ?', $slug);
        return $post !== null && $post['id'] !== $id;
    }

    /** Saves only if the article is still the version given. Returns false, saving nothing, if it is not. */
    public function save(array $post, ?string $version): bool
    {
        $values = array_map(fn ($c) => $post[$c] ?? null, self::COLUMNS);
        $this->db->exec($this->isSqlite() ? 'BEGIN IMMEDIATE' : 'BEGIN');
        try {
            $old = $this->get($post['id'], true);
            if (self::versionOf($old) !== $version) {
                $this->db->exec('ROLLBACK');
                return false;
            }
            if ($old === null) {
                $sql = 'INSERT INTO ai_ceo_articles (' . implode(', ', self::COLUMNS) . ') VALUES (' . implode(', ', array_fill(0, count($values), '?')) . ')';
            } else {
                $sql = 'UPDATE ai_ceo_articles SET ' . implode(' = ?, ', self::COLUMNS) . ' = ? WHERE id = ?';
                $values[] = $post['id'];
            }
            $this->db->prepare($sql)->execute($values);
            $this->db->exec('COMMIT');
            return true;
        } catch (Throwable $e) {
            try {
                $this->db->exec('ROLLBACK');
            } catch (Throwable) {
                // the database had already ended it
            }
            throw $e;
        }
    }

    public function url(array $post): string
    {
        if (!preg_match('#^https?://[^/\s]+/#', $this->articleUrl)) {
            throw new RuntimeException('Set the article address to a full address, such as https://example.com/blog/');
        }
        return $this->articleUrl . rawurlencode($post['slug']);
    }

    /** Changes whenever anything about the saved article changes. null: there is no article. */
    public static function versionOf(?array $post): ?string
    {
        return $post === null ? null : hash('sha256', json_encode($post, JSON_THROW_ON_ERROR));
    }

    private function one(string $where, string $value): ?array
    {
        $query = $this->db->prepare('SELECT ' . implode(', ', self::COLUMNS) . " FROM ai_ceo_articles WHERE $where");
        $query->execute([$value]);
        $row = $query->fetch(PDO::FETCH_ASSOC);
        return $row === false ? null : $row;
    }

    private function isSqlite(): bool
    {
        return $this->db->getAttribute(PDO::ATTR_DRIVER_NAME) === 'sqlite';
    }
}

final class AiCeoReceiver
{
    public const MAX_BYTES = 2_000_000;
    private const MAX_AGE_SECONDS = 300;
    private const FIELDS = ['title', 'html', 'slug', 'seo_title', 'meta_description', 'focus_keyword'];

    public function __construct(private string $secret, private AiCeoStore $store)
    {
        if (strlen($secret) < 32) {
            throw new RuntimeException('The Ai-CEO secret must be at least 32 characters.');
        }
    }

    /**
     * $body must be the exact text that was sent, not parsed.
     * @return array{int, array} the status code, and what to answer as JSON
     */
    public function receive(string $body, string $timestamp, string $signature): array
    {
        if (strlen($body) > self::MAX_BYTES) return [413, ['error' => 'too large']];
        if (!$this->signedByAiCeo($body, $timestamp, $signature)) return [401, ['error' => 'bad signature']];

        $message = json_decode($body, true);
        if (!is_array($message)) return [400, ['error' => 'not JSON']];
        $id = $message['id'] ?? null;
        if (!is_string($id) || !preg_match('/^[\w-]{1,64}$/D', $id)) return [400, ['error' => 'bad id']];

        $old = $this->store->get($id);
        $action = $message['action'] ?? null;
        if ($action === 'get') return [200, ['post' => $this->view($old)]];
        if ($action !== 'save') return [400, ['error' => 'unknown action']];

        $status = $message['status'] ?? null;
        if (!in_array($status, [null, 'draft', 'published'], true)) return [400, ['error' => 'bad status']];
        $next = $old ?? [];
        foreach (self::FIELDS as $field) {
            $text = $message['article'][$field] ?? null;
            if (!is_string($text)) return [400, ['error' => 'bad article']];
            $next[$field] = $text;
        }
        // Someone changed the article after Ai-CEO last read it: keep their version.
        $version = AiCeoStore::versionOf($old);
        if (($message['expects'] ?? null) !== $version) return [412, ['error' => 'changed']];

        $next['id'] = $id;
        $next['status'] = $status ?? $old['status'] ?? 'draft';
        if ($old !== null) $next['slug'] = $old['slug']; // links to the article keep working
        if (!preg_match('/^[\p{L}\p{N}_-]{1,200}$/Du', $next['slug'])) return [400, ['error' => 'bad slug']];
        if ($this->store->slugTaken($next['slug'], $id)) return [409, ['error' => 'slug taken']];
        if ($next['status'] === 'published') $next['published_at'] ??= gmdate('Y-m-d\TH:i:s\Z');
        $this->store->url($next); // a wrong address is noticed before anything is saved
        if (!$this->store->save($next, $version)) return [412, ['error' => 'changed']];
        return [200, ['post' => $this->view($this->store->get($id))]];
    }

    private function signedByAiCeo(string $body, string $timestamp, string $signature): bool
    {
        if (!preg_match('/^\d{1,12}$/D', $timestamp) || abs(time() - (int) $timestamp) > self::MAX_AGE_SECONDS) return false;
        return hash_equals('sha256=' . hash_hmac('sha256', "$timestamp.$body", $this->secret), $signature);
    }

    private function view(?array $post): ?array
    {
        return $post === null ? null : $post + ['url' => $this->store->url($post), 'version' => AiCeoStore::versionOf($post)];
    }
}
