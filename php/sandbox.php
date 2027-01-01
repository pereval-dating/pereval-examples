<?php
declare(strict_types=1);

require __DIR__ . '/vendor/autoload.php';

use Pereval\ApiException;
use Pereval\Client;

function profile(string $name, string $gender): array
{
    return [
        'display_name' => $name, 'gender' => $gender, 'birth_date' => '1994-09-17',
        'age_min' => 25, 'age_max' => 40, 'languages' => ['en'],
        'city' => ['name' => 'Moscow', 'country' => 'RU', 'lat' => 55.75, 'lon' => 37.62],
        'consent' => ['network' => true, 'cross_language' => false,
            'given_at' => gmdate('c'), 'text_version' => '2026-10-24'],
        'photos' => [getenv('PEREVAL_SANDBOX_PHOTO') ?: 'https://pereval.dating/sandbox/6.png'],
    ];
}

function waitVisible(Client $client, string $localId): void
{
    for ($i = 0; $i < 20; ++$i) {
        $status = $client->members->status($localId);
        if ($status['moderation'] === 'rejected') throw new RuntimeException('Test profile rejected');
        if ($status['visible'] === true) return;
        sleep(3);
    }
    throw new RuntimeException('Test profile is still not visible');
}

function cleanup(Client $client, string $localId): void
{
    try {
        $client->members->remove($localId, 'account_deleted');
    } catch (ApiException $error) {
        if ($error->getCode() !== 404) throw $error;
    }
}

$origin = getenv('PEREVAL_ORIGIN') ?: 'https://api.pereval.dating';
if (!getenv('PARTNER_A') || !getenv('PARTNER_B') || getenv('PARTNER_A') === getenv('PARTNER_B')) {
    throw new RuntimeException('Set two different sandbox keys');
}
$a = new Client(getenv('PARTNER_A'), $origin);
$b = new Client(getenv('PARTNER_B'), $origin);
foreach ([$a, $b] as $client) {
    $caps = $client->capabilities->get();
    if ($caps['mode'] !== 'sandbox' || $caps['protocol_version'] !== '2.0.0') {
        throw new RuntimeException('Expected sandbox mode and protocol 2.0.0');
    }
}
$alice = bin2hex(random_bytes(16));
$bob = bin2hex(random_bytes(16));
$startedBob = false;
try {
    $x = $a->members->upsert($alice, profile('Alice', 'female'));
    $startedBob = true;
    $y = $b->members->upsert($bob, profile('Bob', 'male'));
    waitVisible($a, $alice);
    waitVisible($b, $bob);
    $page = $a->feed->list($alice, ['limit' => 50]);
    $cards = array_column($page['items'], null, 'network_id');
    if (($cards[$y['network_id']]['actions']['like']['enabled'] ?? false) !== true) {
        throw new RuntimeException("Bob is missing or likes are unavailable");
    }
    $a->likes->create(['local_id' => $alice, 'network_id' => $y['network_id']], $alice);
    $inbox = $b->likes->list($bob, 50);
    $senders = array_column(array_column($inbox['items'], 'from'), null, 'network_id');
    if (($senders[$x['network_id']]['actions']['like']['enabled'] ?? false) !== true) {
        throw new RuntimeException("Alice's like is missing or a reply is unavailable");
    }
    $like = $b->likes->create(['local_id' => $bob, 'network_id' => $x['network_id']], $bob);
    if (!$like['matched'] || empty($like['match_id'])) {
        throw new RuntimeException('No mutual match');
    }
    $match = $like['match_id'];
    $message = $b->messages->send($match, [
        'local_id' => $bob, 'text' => 'Hello!', 'client_message_id' => bin2hex(random_bytes(16)),
    ]);
    $inbox = $a->messages->list($match, $alice)['items'];
    if (empty($message['message_id']) || ($inbox[0]['message_id'] ?? null) !== $message['message_id'] || $inbox[0]['text'] !== 'Hello!') {
        throw new RuntimeException('Message not found');
    }
    echo "Alice found Bob. Both liked each other. Alice received: ", $inbox[0]['text'], PHP_EOL;
} finally {
    try {
        cleanup($a, $alice);
    } finally {
        if ($startedBob) cleanup($b, $bob);
    }
}
