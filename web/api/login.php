<?php
require __DIR__ . '/../../server/lib.php';

guard('POST', 'login', 10, 900);
$in = read_json();

$email = valid_email($in['email'] ?? null);
if ($email === null) {
    json_out(422, ['error' => 'validation', 'field' => 'email']);
}
$password = $in['password'] ?? null;
if (!is_string($password) || $password === '' || strlen($password) > 72
    || preg_match('/\p{Cc}/u', $password) !== 0) {
    json_out(422, ['error' => 'validation', 'field' => 'password']);
}
$remember = ($in['remember'] ?? false) === true;

rate_limit('login_email:' . hash('sha256', $email), 5, 900);

$st = db()->prepare('SELECT id, name, email, plan, password_hash FROM users WHERE email = ?');
$st->execute([$email]);
$row = $st->fetch();

// Email tak dikenal: tetap hitung hash agar waktu respons mirip password salah.
if ($row) {
    $ok = password_verify($password, $row['password_hash']);
} else {
    password_hash($password, PASSWORD_DEFAULT);
    $ok = false;
}
if (!$ok) {
    json_out(401, ['error' => 'wrong']);
}

begin_session((int) $row['id'], $remember);

json_out(200, ['user' => public_user($row)]);
