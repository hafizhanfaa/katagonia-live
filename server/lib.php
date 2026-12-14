<?php
declare(strict_types=1);

ini_set('display_errors', '0');
ini_set('log_errors', '1');
error_reporting(E_ALL);

const JSON_FLAGS = JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_UNESCAPED_UNICODE;
const SESSION_NAME = 'KATAGONIA_SID';
const REMEMBER_SECONDS = 2592000;

set_exception_handler(function (Throwable $e): void {
    error_log('katagonia: ' . get_class($e) . ': ' . $e->getMessage());
    json_out(500, ['error' => 'server']);
});
register_shutdown_function(function (): void {
    $e = error_get_last();
    if ($e && in_array($e['type'], [E_ERROR, E_PARSE, E_CORE_ERROR, E_COMPILE_ERROR], true) && !headers_sent()) {
        error_log('katagonia fatal: ' . $e['message']);
        http_response_code(500);
        header('Content-Type: application/json; charset=utf-8');
        header('X-Content-Type-Options: nosniff');
        header('Cache-Control: no-store');
        echo '{"error":"server"}';
    }
});
set_error_handler(function (int $no, string $str, string $file, int $line): bool {
    throw new ErrorException($str, 0, $no, $file, $line);
});

function json_out(int $status, array $data, array $headers = []): never
{
    if (!headers_sent()) {
        http_response_code($status);
        header('Content-Type: application/json; charset=utf-8');
        header('X-Content-Type-Options: nosniff');
        header('Cache-Control: no-store');
        foreach ($headers as $name => $value) {
            header($name . ': ' . $value);
        }
    }
    echo json_encode($data, JSON_FLAGS) ?: '{"error":"server"}';
    exit;
}

function db(): PDO
{
    static $pdo = null;
    if ($pdo) {
        return $pdo;
    }
    $cfg = [];
    $file = __DIR__ . '/config.php';
    if (is_file($file)) {
        $cfg = require $file;
    }
    $host = getenv('KATAGONIA_DB_HOST') ?: ($cfg['db_host'] ?? '127.0.0.1');
    $user = getenv('KATAGONIA_DB_USER') ?: ($cfg['db_user'] ?? 'root');
    $pass = getenv('KATAGONIA_DB_PASS');
    $pass = $pass !== false ? $pass : ($cfg['db_pass'] ?? '');
    $name = getenv('KATAGONIA_DB_NAME') ?: ($cfg['db_name'] ?? 'katagonia');
    $pdo = new PDO("mysql:host=$host;dbname=$name;charset=utf8mb4", $user, $pass, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_EMULATE_PREPARES => false,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    ]);
    return $pdo;
}

function rate_limit(string $bucket, int $max, int $windowSec): void
{
    $now = time();
    $pdo = db();
    $pdo->prepare(
        'INSERT INTO rate_limits (bucket, hits, window_start) VALUES (?, 1, ?)
         ON DUPLICATE KEY UPDATE
           hits = IF(window_start <= ?, 1, hits + 1),
           window_start = IF(window_start <= ?, ?, window_start)'
    )->execute([$bucket, $now, $now - $windowSec, $now - $windowSec, $now]);
    $st = $pdo->prepare('SELECT hits, window_start FROM rate_limits WHERE bucket = ?');
    $st->execute([$bucket]);
    $row = $st->fetch();
    if ($row && (int) $row['hits'] > $max) {
        $retry = max(1, (int) $row['window_start'] + $windowSec - $now);
        json_out(429, ['error' => 'rate_limited'], ['Retry-After' => (string) $retry]);
    }
}

function guard(string $method, string $endpoint, int $max, int $windowSec): void
{
    if (($_SERVER['REQUEST_METHOD'] ?? '') !== $method) {
        json_out(405, ['error' => 'method'], ['Allow' => $method]);
    }
    if ($method === 'POST') {
        $origin = $_SERVER['HTTP_ORIGIN'] ?? null;
        if ($origin !== null) {
            $host = parse_url($origin, PHP_URL_HOST);
            $port = parse_url($origin, PHP_URL_PORT);
            $originHost = $host === null || $host === false ? '' : strtolower($host . ($port ? ':' . $port : ''));
            if ($originHost === '' || $originHost !== strtolower($_SERVER['HTTP_HOST'] ?? '')) {
                json_out(403, ['error' => 'forbidden']);
            }
        }
        $type = strtolower(trim(explode(';', $_SERVER['CONTENT_TYPE'] ?? '')[0]));
        if ($type !== 'application/json') {
            json_out(415, ['error' => 'unsupported_media']);
        }
    }
    rate_limit($endpoint . ':' . ($_SERVER['REMOTE_ADDR'] ?? 'unknown'), $max, $windowSec);
}

function read_json(): array
{
    $raw = file_get_contents('php://input', false, null, 0, 65537);
    if ($raw === false || $raw === '' || strlen($raw) > 65536) {
        json_out(400, ['error' => 'bad_request']);
    }
    $data = json_decode($raw, true);
    if (!is_array($data) || ltrim($raw)[0] !== '{') {
        json_out(400, ['error' => 'bad_request']);
    }
    return $data;
}

function valid_email(mixed $v): ?string
{
    if (!is_string($v)) {
        return null;
    }
    $e = strtolower(trim($v));
    if ($e === '' || strlen($e) > 190 || !filter_var($e, FILTER_VALIDATE_EMAIL)) {
        return null;
    }
    return $e;
}

function is_https(): bool
{
    return !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off';
}

function start_session(?bool $remember = null): void
{
    if (session_status() === PHP_SESSION_ACTIVE) {
        return;
    }
    $dir = __DIR__ . '/sessions';
    if (!is_dir($dir) && !@mkdir($dir, 0700, true) && !is_dir($dir)) {
        throw new RuntimeException('cannot create session dir');
    }
    session_save_path($dir);
    session_name(SESSION_NAME);
    ini_set('session.gc_maxlifetime', (string) REMEMBER_SECONDS);
    ini_set('session.use_strict_mode', '1');
    session_set_cookie_params([
        'lifetime' => $remember ? REMEMBER_SECONDS : 0,
        'path' => '/',
        'secure' => is_https(),
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
    session_start();
}

function destroy_session(): void
{
    if (!isset($_COOKIE[SESSION_NAME])) {
        return;
    }
    start_session();
    $_SESSION = [];
    session_destroy();
    setcookie(SESSION_NAME, '', [
        'expires' => 1, 'path' => '/', 'secure' => is_https(),
        'httponly' => true, 'samesite' => 'Lax',
    ]);
}

function begin_session(int $uid, bool $remember): void
{
    start_session($remember);
    session_regenerate_id(true);
    $_SESSION['uid'] = $uid;
    $_SESSION['remember'] = $remember;
    $_SESSION['login_at'] = time();
}

function session_max_age(bool $remember): int
{
    $short = getenv('KATAGONIA_SESSION_MAX_SHORT');   // hanya untuk tes
    if (!$remember && $short !== false && ctype_digit($short)) {
        return (int) $short;
    }
    return $remember ? REMEMBER_SECONDS : 86400;
}

function current_user(): ?array
{
    if (!isset($_COOKIE[SESSION_NAME])) {
        return null;
    }
    start_session();
    $uid = $_SESSION['uid'] ?? null;
    if (!is_int($uid)) {
        destroy_session();   // sesi asing/kosong: hapus berkas & cookie
        return null;
    }
    if (time() - (int) ($_SESSION['login_at'] ?? 0) > session_max_age((bool) ($_SESSION['remember'] ?? false))) {
        destroy_session();
        return null;
    }
    $st = db()->prepare('SELECT id, name, email, plan FROM users WHERE id = ?');
    $st->execute([$uid]);
    return $st->fetch() ?: null;
}

function require_auth(): array
{
    $user = current_user();
    if ($user === null) {
        json_out(401, ['error' => 'auth']);
    }
    return $user;
}

function public_user(array $row): array
{
    return ['name' => $row['name'], 'email' => $row['email'], 'plan' => $row['plan']];
}
