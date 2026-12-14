<?php
require __DIR__ . '/../../server/lib.php';

guard('POST', 'register', 5, 3600);
$in = read_json();

$name = is_string($in['name'] ?? null) ? trim($in['name']) : '';
$nameLen = preg_match('//u', $name) ? mb_strlen($name, 'UTF-8') : 0;
if ($nameLen < 2 || $nameLen > 60 || preg_match('/\p{Cc}/u', $name)) {
    json_out(422, ['error' => 'validation', 'field' => 'name']);
}
$email = valid_email($in['email'] ?? null);
if ($email === null) {
    json_out(422, ['error' => 'validation', 'field' => 'email']);
}
$password = $in['password'] ?? null;
if (!is_string($password) || strlen($password) < 8 || strlen($password) > 72
    || !preg_match('/[A-Za-z]/', $password) || !preg_match('/[0-9]/', $password)) {
    json_out(422, ['error' => 'validation', 'field' => 'password']);
}
$plan = $in['plan'] ?? 'starter';
if (!is_string($plan) || !in_array($plan, ['starter', 'pro', 'enterprise'], true)) {
    json_out(422, ['error' => 'validation', 'field' => 'plan']);
}
$remember = ($in['remember'] ?? false) === true;

try {
    $st = db()->prepare('INSERT INTO users (name, email, password_hash, plan) VALUES (?, ?, ?, ?)');
    $st->execute([$name, $email, password_hash($password, PASSWORD_DEFAULT), $plan]);
} catch (PDOException $e) {
    if ($e->getCode() === '23000') {
        json_out(409, ['error' => 'exists']);
    }
    throw $e;
}
$id = (int) db()->lastInsertId();

start_session($remember);
session_regenerate_id(true);
$_SESSION['uid'] = $id;

json_out(201, ['user' => public_user(['name' => $name, 'email' => $email, 'plan' => $plan])]);
