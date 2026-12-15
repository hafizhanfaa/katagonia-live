<?php
require __DIR__ . '/../server/lib.php';

// Batas per IP untuk semua request, sebelum hal lain.
page_guard('logout');

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'POST') {
    render_message_page(405, 'Method not allowed.', ['Allow' => 'POST']);
}

$problem = post_check('logout', 30, 60);   // Origin -> CSRF -> rate limit IP
if ($problem !== null) {
    $headers = isset($problem['retry']) ? ['Retry-After' => (string) $problem['retry']] : [];
    render_message_page($problem['status'], msg($problem['key']), $headers);
}

destroy_session();
redirect_to('index.php?bye=1');
