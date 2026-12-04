<?php
declare(strict_types=1);

require __DIR__ . '/vendor/autoload.php';

use Pereval\Client;

function profile(string $name, string $gender): array
{
    return [
        'display_name' => $name, 'gender' => $gender, 'birth_year' => (int) gmdate('Y') - 31,
        'age_min' => 25, 'age_max' => 40, 'languages' => ['en'],
        'city' => ['name' => 'Moscow', 'country' => 'RU', 'lat' => 55.7558, 'lon' => 37.6173],
        'consent' => ['network' => true, 'cross_language' => false,
            'given_at' => gmdate('c'), 'text_version' => '2026-10-24'],
        'photos' => ["https://example.com/$name.jpg"],
    ];
}

$origin = getenv('PEREVAL_ORIGIN') ?: 'https://api.pereval.dating';
if (!getenv('PARTNER_A') || !getenv('PARTNER_B') || getenv('PARTNER_A') === getenv('PARTNER_B')) {
    throw new RuntimeException('Set two different sandbox keys');
}
$a = new Client(getenv('PARTNER_A'), $origin);
$b = new Client(getenv('PARTNER_B'), $origin);
foreach ([$a, $b] as $client) {
    if ($client->capabilities->get()['mode'] !== 'sandbox') {
        throw new RuntimeException('Expected sandbox mode');
    }
}
$alice = bin2hex(random_bytes(16));
$bob = bin2hex(random_bytes(16));
try {
    $x = $a->members->upsert($alice, profile('Alice', 'female'));
    $y = $b->members->upsert($bob, profile('Bob', 'male'));
    $page = $a->feed->list($alice);
    if (!in_array($y['network_id'], array_column($page['items'], 'network_id'), true)) {
        throw new RuntimeException("Bob was not on the first page of Alice's feed");
    }
    $a->likes->create(['from' => $alice, 'to' => $y['network_id']], $alice);
    $like = $b->likes->create(['from' => $bob, 'to' => $x['network_id']], $bob);
    if (!$like['matched']) {
        throw new RuntimeException('No mutual match');
    }
    $match = $like['match_id'];
    $message = $b->messages->send($match, [
        'from' => $bob, 'text' => 'Hello!', 'client_message_id' => bin2hex(random_bytes(16)),
    ]);
    $inbox = $a->messages->list($match, $alice)['items'];
    if (($inbox[0]['id'] ?? null) !== $message['id'] || $inbox[0]['text'] !== 'Hello!') {
        throw new RuntimeException('Message not found');
    }
    echo "Alice found Bob. Both liked each other. Alice received: ", $inbox[0]['text'], PHP_EOL;
} finally {
    try {
        if (isset($x)) $a->members->remove($alice, 'account_deleted');
    } finally {
        if (isset($y)) $b->members->remove($bob, 'account_deleted');
    }
}
