<?php
declare(strict_types=1);

ini_set('display_errors', '0');
ini_set('log_errors', '1');
error_reporting(E_ALL);

const SESSION_NAME = 'KATAGONIA_SID';
const REMEMBER_SECONDS = 2592000;

// Error tak terduga: tampilkan halaman 500 generik, detail hanya masuk log.
set_exception_handler(function (Throwable $e): void {
    error_log('katagonia: ' . get_class($e) . ': ' . $e->getMessage());
    render_error_page(500);
});
register_shutdown_function(function (): void {
    $e = error_get_last();
    if ($e && in_array($e['type'], [E_ERROR, E_PARSE, E_CORE_ERROR, E_COMPILE_ERROR], true) && !headers_sent()) {
        error_log('katagonia fatal: ' . $e['message']);
        render_error_page(500);
    }
});
set_error_handler(function (int $no, string $str, string $file, int $line): bool {
    // Error yang ditekan dengan @ (error_reporting tidak memuatnya): biarkan PHP yang urus.
    if (!(error_reporting() & $no)) {
        return false;
    }
    throw new ErrorException($str, 0, $no, $file, $line);
});

/* ---------- Tampilan dasar ---------- */

/** Escape data untuk HTML. Wajib dipakai untuk semua data yang dicetak. */
function e(?string $s): string
{
    return htmlspecialchars($s ?? '', ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

/** Alamat CSS/JS + waktu ubah file, supaya browser tidak memakai cache lama. */
function asset(string $file): string
{
    return e($file . '?v=' . filemtime(__DIR__ . '/../web/' . $file));
}

/** Teks pesan bahasa Inggris dari server/messages.php. Kunci tak dikenal -> 'server'. */
function msg(string $key): string
{
    static $all = null;
    $all ??= require __DIR__ . '/messages.php';
    return $all[$key] ?? $all['server'];
}

/** Header standar halaman HTML. */
function page_headers(int $status, array $extra = []): void
{
    http_response_code($status);
    header('Content-Type: text/html; charset=utf-8');
    header('X-Content-Type-Options: nosniff');
    header('X-Frame-Options: DENY');
    header('Cache-Control: no-store');
    foreach ($extra as $name => $value) {
        header($name . ': ' . $value);
    }
}

/** Halaman sederhana berisi satu pesan (dipakai untuk 403, 405, 429 dan 500). */
function render_message_page(int $status, string $message, array $headers = []): never
{
    if (!headers_sent()) {
        page_headers($status, $headers);
    }
    echo '<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8">'
        . '<meta name="viewport" content="width=device-width, initial-scale=1.0">'
        . '<title>Katagonia Live</title></head><body><p>' . e($message) . '</p>'
        . '<p><a href="index.php">Back to home</a></p></body></html>';
    exit;
}

function render_error_page(int $status): never
{
    render_message_page($status, msg('server'));
}

/** Tolak (405) bila metode request tidak ada di daftar. Panggil tepat setelah page_guard(). */
function allow_methods(array $methods): void
{
    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
    if (!in_array($method, $methods, true)) {
        render_message_page(405, 'Method not allowed.', ['Allow' => implode(', ', $methods)]);
    }
}

/** Pengalihan 303 (Post/Redirect/GET). */
function redirect_to(string $path, array $headers = []): never
{
    if (!headers_sent()) {
        http_response_code(303);
        header('Location: ' . $path);
        header('Cache-Control: no-store');
        foreach ($headers as $name => $value) {
            header($name . ': ' . $value);
        }
    }
    exit;
}

/** Tujuan setelah login: hanya halaman .php relatif di situs ini, selain itu index.php. */
function safe_redirect(?string $target): string
{
    $re = '/\A(?!.*\.\.)[A-Za-z0-9_\-\/]*[A-Za-z0-9_\-]\.php(\?[A-Za-z0-9_\-=&%]*)?(#[A-Za-z0-9_\-]*)?\z/';
    if ($target === null || $target === '' || $target[0] === '/' || strlen($target) > 200
        || !preg_match($re, $target)) {
        return 'index.php';
    }
    return $target;
}

/** Nilai string dari $_POST (selain string, mis. array, dianggap kosong). */
function post_str(string $key): string
{
    $v = $_POST[$key] ?? '';
    return is_string($v) ? $v : '';
}

/* ---------- Potongan HTML form ---------- */

/** Atribut class untuk .field; menandai error bila ada. */
function field_class(array $errors, string $field): string
{
    return isset($errors[$field]) ? 'field has-error' : 'field';
}

/** Atribut aria untuk input yang errornya dirender server (kosong bila tak ada error). */
function field_aria(array $errors, string $field): string
{
    return isset($errors[$field]) ? ' aria-invalid="true" aria-describedby="' . e($field) . '-error"' : '';
}

/** <p> pesan error untuk satu field (kosong bila tak ada error). */
function field_error_html(array $errors, string $field): string
{
    $key = $errors[$field] ?? null;
    if ($key === null) {
        return '<p class="field-error" id="' . e($field) . '-error" aria-live="polite"></p>';
    }
    return '<p class="field-error" id="' . e($field) . '-error" aria-live="polite" data-key="' . e($key) . '">' . e(msg($key)) . '</p>';
}

/** <p> pesan umum di atas tombol submit (tersembunyi bila kosong). */
function alert_html(?string $key): string
{
    if ($key === null) {
        return '<p class="form-alert" id="formAlert" role="alert" hidden></p>';
    }
    return '<p class="form-alert" id="formAlert" role="alert" data-key="' . e($key) . '">' . e(msg($key)) . '</p>';
}

/* ---------- Database ---------- */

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

/* ---------- Rate limit ---------- */

/**
 * Catat satu percobaan pada "bucket". Mengembalikan detik Retry-After bila
 * batas terlewati, selain itu null. Atomik lewat INSERT ... ON DUPLICATE KEY.
 */
function rate_hit(string $bucket, int $max, int $windowSec): ?int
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
        return max(1, (int) $row['window_start'] + $windowSec - $now);
    }
    return null;
}

function client_ip(): string
{
    return $_SERVER['REMOTE_ADDR'] ?? 'unknown';
}

/** Rate limit 120/60s per IP per halaman. Dipanggil PERTAMA pada setiap request (GET dan POST) ke tiap halaman. */
function page_guard(string $page): void
{
    $retry = rate_hit('page:' . $page . ':' . client_ip(), 120, 60);
    if ($retry !== null) {
        render_message_page(429, msg('rateLimited'), ['Retry-After' => (string) $retry]);
    }
}

/**
 * Pemeriksaan setiap POST, berurutan: Origin -> CSRF -> rate limit per IP.
 * Mengembalikan null bila lolos; jika tidak, array status/key (dan retry)
 * yang dipakai pemanggil untuk merender ulang form.
 */
function post_check(string $endpoint, int $max, int $windowSec): ?array
{
    $origin = $_SERVER['HTTP_ORIGIN'] ?? null;
    if ($origin !== null) {
        $host = parse_url($origin, PHP_URL_HOST);
        $port = parse_url($origin, PHP_URL_PORT);
        $originHost = $host === null || $host === false ? '' : strtolower($host . ($port ? ':' . $port : ''));
        if ($originHost === '' || $originHost !== strtolower($_SERVER['HTTP_HOST'] ?? '')) {
            return ['status' => 403, 'key' => 'csrf'];
        }
    }
    if (!csrf_ok($_POST['csrf'] ?? null)) {
        return ['status' => 403, 'key' => 'csrf'];
    }
    $retry = rate_hit($endpoint . ':' . client_ip(), $max, $windowSec);
    if ($retry !== null) {
        return ['status' => 429, 'key' => 'rateLimited', 'retry' => $retry];
    }
    return null;
}

/* ---------- CSRF & flash ---------- */

/** Token CSRF untuk form (memulai session anonim bila perlu). */
function csrf_token(): string
{
    start_session();
    if (!isset($_SESSION['csrf']) || !is_string($_SESSION['csrf'])) {
        $_SESSION['csrf'] = bin2hex(random_bytes(32));
    }
    return $_SESSION['csrf'];
}

function csrf_ok(mixed $token): bool
{
    if (!is_string($token) || !preg_match('/\A[a-f0-9]{64}\z/', $token) || !isset($_COOKIE[SESSION_NAME])) {
        return false;
    }
    start_session();
    $expected = $_SESSION['csrf'] ?? null;
    return is_string($expected) && hash_equals($expected, $token);
}

/** Simpan pesan sekali-baca untuk request berikutnya. */
function flash_set(string $key, string $value): void
{
    start_session();
    $_SESSION['flash'][$key] = $value;
}

function flash_take(string $key): ?string
{
    if (!isset($_COOKIE[SESSION_NAME])) {
        return null;
    }
    start_session();
    $v = $_SESSION['flash'][$key] ?? null;
    unset($_SESSION['flash'][$key]);
    return is_string($v) ? $v : null;
}

/* ---------- Validasi ---------- */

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

/** Nama: trim, 2-60 karakter, tanpa karakter kontrol. */
function valid_name(mixed $v): ?string
{
    if (!is_string($v)) {
        return null;
    }
    $name = trim($v);
    $len = preg_match('//u', $name) ? mb_strlen($name, 'UTF-8') : 0;
    if ($len < 2 || $len > 60 || preg_match('/\p{Cc}/u', $name)) {
        return null;
    }
    return $name;
}

/** Aturan password pendaftaran. null = valid, selain itu kunci pesan error. */
function password_rule_key(mixed $pw): ?string
{
    if (!is_string($pw) || $pw === '') {
        return 'required';
    }
    if (strlen($pw) > 72) {
        return 'passwordLong';
    }
    if (strlen($pw) < 8 || preg_match('/\p{Cc}/u', $pw) !== 0
        || !preg_match('/[A-Za-z]/', $pw) || !preg_match('/[0-9]/', $pw)) {
        return 'password';
    }
    return null;
}

/* ---------- Session ---------- */

function is_https(): bool
{
    return !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off';
}

/** Mulai session. Umur cookie diatur belakangan oleh resend_session_cookie(). */
function start_session(): void
{
    if (session_status() === PHP_SESSION_ACTIVE) {
        return;
    }
    // KATAGONIA_SESSION_DIR hanya dipakai oleh tes.
    $custom = getenv('KATAGONIA_SESSION_DIR');
    $dir = $custom !== false && $custom !== '' ? $custom : __DIR__ . '/sessions';
    if (!is_dir($dir) && !@mkdir($dir, 0700, true) && !is_dir($dir)) {
        throw new RuntimeException('cannot create session dir');
    }
    session_save_path($dir);
    session_name(SESSION_NAME);
    ini_set('session.gc_maxlifetime', (string) REMEMBER_SECONDS);
    ini_set('session.use_strict_mode', '1');
    session_set_cookie_params([
        'lifetime' => 0,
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

/**
 * Kirim ulang cookie sesi dengan umur yang benar. Diperlukan karena sesi anonim
 * (untuk token CSRF) sudah dimulai sebelum login, jadi parameter cookie awal
 * tidak tahu pilihan "ingat saya". Max-Age hanya dikirim bila remember.
 */
function resend_session_cookie(bool $remember): void
{
    // Buang Set-Cookie sesi sebelumnya (dari session_regenerate_id) agar hanya ada satu.
    $others = [];
    foreach (headers_list() as $h) {
        if (stripos($h, 'Set-Cookie: ' . SESSION_NAME . '=') !== 0) {
            $others[] = $h;
        }
    }
    header_remove('Set-Cookie');
    foreach ($others as $h) {
        header($h, false);
    }
    $cookie = SESSION_NAME . '=' . session_id() . '; path=/; HttpOnly; SameSite=Lax';
    if ($remember) {
        $cookie .= '; Max-Age=' . REMEMBER_SECONDS
            . '; Expires=' . gmdate('D, d M Y H:i:s', time() + REMEMBER_SECONDS) . ' GMT';
    }
    if (is_https()) {
        $cookie .= '; Secure';
    }
    header('Set-Cookie: ' . $cookie, false);
}

function begin_session(int $uid, bool $remember): void
{
    start_session();
    session_regenerate_id(true);
    $_SESSION['csrf'] = bin2hex(random_bytes(32));   // token baru setelah login
    $_SESSION['uid'] = $uid;
    $_SESSION['remember'] = $remember;
    $_SESSION['login_at'] = time();
    resend_session_cookie($remember);
}

function session_max_age(bool $remember): int
{
    $short = getenv('KATAGONIA_SESSION_MAX_SHORT');   // hanya untuk tes
    if (!$remember && $short !== false && ctype_digit($short)) {
        return (int) $short;
    }
    return $remember ? REMEMBER_SECONDS : 86400;
}

/** Pengguna yang sedang login (dibaca dari DB), atau null. */
function current_user(): ?array
{
    if (!isset($_COOKIE[SESSION_NAME])) {
        return null;
    }
    start_session();
    $uid = $_SESSION['uid'] ?? null;
    if (!is_int($uid)) {
        return null;   // sesi anonim (hanya token CSRF): biarkan
    }
    if (time() - (int) ($_SESSION['login_at'] ?? 0) > session_max_age((bool) ($_SESSION['remember'] ?? false))) {
        destroy_session();
        return null;
    }
    $st = db()->prepare('SELECT id, name, email, plan FROM users WHERE id = ?');
    $st->execute([$uid]);
    return $st->fetch() ?: null;
}
