<?php
// Shows one live article: blog.php?slug=its-name. Put your own page design around it.
declare(strict_types=1);
require __DIR__ . '/AiCeo.php';

$config = require __DIR__ . '/config.php';
$store = new AiCeoStore($config['database'], $config['article_url']);
$slug = $_GET['slug'] ?? '';
$post = is_string($slug) ? $store->published($slug) : null;
if ($post === null) {
    http_response_code(404);
    exit('Article not found');
}
$text = fn (string $s) => htmlspecialchars($s, ENT_QUOTES, 'UTF-8');
?>
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title><?= $text($post['seo_title']) ?></title>
<meta name="description" content="<?= $text($post['meta_description']) ?>">
<link rel="canonical" href="<?= $text($store->url($post)) ?>">
</head>
<body>
<article>
<h1><?= $text($post['title']) ?></h1>
<?= $post['html'] ?>
</article>
</body>
</html>
