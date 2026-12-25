<?php
// The address Ai-CEO sends articles to: put it in BLOG_SITE_URL.
declare(strict_types=1);
ini_set('display_errors', '0'); // a warning must not end up inside the answer
require __DIR__ . '/AiCeo.php';

try {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        [$status, $answer] = [405, ['error' => 'use POST']];
    } else {
        $config = require __DIR__ . '/config.php';
        $receiver = new AiCeoReceiver($config['secret'], new AiCeoStore($config['database'], $config['article_url']));
        [$status, $answer] = $receiver->receive(
            (string) stream_get_contents(fopen('php://input', 'rb'), AiCeoReceiver::MAX_BYTES + 1),
            $_SERVER['HTTP_X_AICEO_TIMESTAMP'] ?? '',
            $_SERVER['HTTP_X_AICEO_SIGNATURE'] ?? '',
        );
    }
    $json = json_encode($answer, JSON_THROW_ON_ERROR);
} catch (Throwable $e) {
    error_log('Ai-CEO receiver: ' . $e->getMessage());
    [$status, $json] = [500, '{"error":"server problem"}'];
}
http_response_code($status);
header('Content-Type: application/json');
header('Cache-Control: no-store');
echo $json;
