<?php
declare(strict_types=1);

require __DIR__ . '/vendor/autoload.php';

// In a handler use php://input and the original X-Network-Signature header.
$secret = 'local-example-only';
$body = '{"id":"event-1","type":"match.created","created_at":"2026-01-01T00:00:00Z","data":{}}';
$signature = 'sha256=' . hash_hmac('sha256', $body, $secret);
$hooks = new Pereval\Webhooks($secret);
$inbox = [];
for ($i = 0; $i < 2; ++$i) {
    $event = $hooks->parse($body, $signature);
    $inbox[$event['id']] = $inbox[$event['id']] ?? $event;
}
if (count($inbox) !== 1 || $hooks->verify($body . ' ', $signature)) {
    throw new RuntimeException('Unexpected webhook result');
}
echo 'Stored events: ', count($inbox), PHP_EOL;
