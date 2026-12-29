<?php
// Copy to config.php and fill in. Never put config.php in Git: it holds your secret and database password.
return [
    'secret' => 'the same text as BLOG_SITE_SECRET in Ai-CEO',
    'article_url' => 'https://example.com/ai-ceo/blog.php?slug=',
    'database' => new PDO('mysql:host=localhost;dbname=YOUR_DATABASE;charset=utf8mb4', 'YOUR_USER', 'YOUR_PASSWORD'),
];
