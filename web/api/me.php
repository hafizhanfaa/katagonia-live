<?php
require __DIR__ . '/../../server/lib.php';

guard('GET', 'me', 120, 60);
$user = current_user();
json_out(200, ['user' => $user ? public_user($user) : null]);
