<?php
// Tes API lewat HTTP. Jalankan via tests/run.sh (server di 8099 dan 8098).
const BASE = 'http://127.0.0.1:8099';
const BASE_BAD = 'http://127.0.0.1:8098';

$pdo = new PDO('mysql:host=127.0.0.1;dbname=katagonia_test;charset=utf8mb4', 'root', '', [
    PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
]);

class Client
{
    public string $jar;
    public function __construct()
    {
        $this->jar = tempnam(sys_get_temp_dir(), 'kjar');
    }
    public function __destruct()
    {
        @unlink($this->jar);
    }
    /** @return array{status:int,body:string,json:mixed,headers:array} */
    public function req(string $method, string $path, $body = null, array $headers = ['Content-Type: application/json'], string $base = BASE, bool $asIs = false): array
    {
        $ch = curl_init($base . $path);
        $hdrs = [];
        curl_setopt_array($ch, [
            CURLOPT_CUSTOMREQUEST => $method,
            CURLOPT_TIMEOUT => 10,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_COOKIEJAR => $this->jar,
            CURLOPT_COOKIEFILE => $this->jar,
            CURLOPT_HTTPHEADER => $headers,
            CURLOPT_PATH_AS_IS => $asIs,
            CURLOPT_HEADERFUNCTION => function ($c, $line) use (&$hdrs) {
                if (strpos($line, ':') !== false) {
                    [$k, $v] = explode(':', $line, 2);
                    $hdrs[strtolower(trim($k))] = trim($v);
                }
                return strlen($line);
            },
        ]);
        if ($body !== null) {
            curl_setopt($ch, CURLOPT_POSTFIELDS, is_array($body) ? json_encode($body) : $body);
        }
        $raw = curl_exec($ch);
        $status = curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
        curl_close($ch);
        return ['status' => $status, 'body' => (string) $raw, 'json' => json_decode((string) $raw, true), 'headers' => $hdrs];
    }
    public function post(string $path, array $body, array $extra = []): array
    {
        return $this->req('POST', $path, $body, array_merge(['Content-Type: application/json'], $extra));
    }
}

$failures = 0;
$passes = 0;
function check(string $name, bool $cond, string $detail = ''): void
{
    global $failures, $passes;
    if ($cond) {
        $passes++;
        echo "PASS  $name\n";
    } else {
        $failures++;
        echo "FAIL  $name  $detail\n";
    }
}
function reset_db(): void
{
    global $pdo;
    $pdo->exec('TRUNCATE TABLE users');
    $pdo->exec('TRUNCATE TABLE rate_limits');
}
function reg(Client $c, array $over = []): array
{
    return $c->post('/api/register.php', $over + ['name' => 'Budi', 'email' => 'budi@example.com', 'password' => 'abcd1234']);
}
function dbg(array $r): string
{
    return $r['status'] . ' ' . $r['body'];
}

// 1
reset_db();
$c = new Client();
$r = reg($c);
check('register 201 returns user', $r['status'] === 201 && $r['json']['user'] === ['name' => 'Budi', 'email' => 'budi@example.com', 'plan' => 'starter'], dbg($r));
$r = $c->req('GET', '/api/me.php', null, []);
check('register does not log in', $r['status'] === 200 && $r['json'] === ['user' => null], dbg($r));
$r = (new Client())->req('GET', '/api/me.php', null, []);
check('me without session is null', $r['status'] === 200 && $r['json'] === ['user' => null], dbg($r));

// plan: klien tidak boleh menentukan paket
reset_db();
$r = reg(new Client(), ['plan' => 'enterprise']);
check('client plan ignored (response starter)', $r['status'] === 201 && $r['json']['user']['plan'] === 'starter', dbg($r));
check('client plan ignored (db starter)', $pdo->query("SELECT plan FROM users WHERE email='budi@example.com'")->fetchColumn() === 'starter');

// password dengan karakter kontrol (NUL terpotong bcrypt)
reset_db();
$r = reg(new Client(), ['password' => "abcd1234\0zzz"]);
check('register password with NUL 422', $r['status'] === 422 && $r['json']['field'] === 'password', dbg($r));
$r = reg(new Client(), ['password' => "abcd\x071234"]);
check('register password with control char 422', $r['status'] === 422 && $r['json']['field'] === 'password', dbg($r));
$r = reg(new Client(), ['password' => "abcd1234é€"]);
check('register password with non-ASCII ok', $r['status'] === 201, dbg($r));
$r = (new Client())->post('/api/login.php', ['email' => 'budi@example.com', 'password' => "abcd1234\0zzz"]);
check('login password with NUL 422', $r['status'] === 422 && $r['json']['field'] === 'password', dbg($r));

// sesi asing: cookie palsu tidak meninggalkan berkas
$sessFiles = fn() => array_map('basename', glob(__DIR__ . '/../server/sessions/sess_*') ?: []);
$beforeFiles = $sessFiles();
$fake = 'abcdefghij0123456789klmnop';
$r = (new Client())->req('GET', '/api/me.php', null, ['Cookie: KATAGONIA_SID=' . $fake]);
check('forged session cookie -> user null', $r['status'] === 200 && $r['json'] === ['user' => null], dbg($r));
check('forged session leaves no file', !file_exists(__DIR__ . '/../server/sessions/sess_' . $fake) && array_values(array_diff($sessFiles(), $beforeFiles)) === [], json_encode(array_diff($sessFiles(), $beforeFiles)));

// 2
reset_db();
reg(new Client());
$r = reg(new Client(), ['email' => 'BUDI@Example.COM']);
check('duplicate email case-insensitive', $r['status'] === 409 && $r['json']['error'] === 'exists', dbg($r));

// 3
reset_db();
foreach (['abcdefgh', '12345678', 'ab1', str_repeat('a1', 37)] as $pw) {
    $r = reg(new Client(), ['password' => $pw]);
    check('weak password 422: ' . strlen($pw) . ' bytes', $r['status'] === 422 && $r['json']['field'] === 'password', dbg($r));
}
$r = reg(new Client(), ['email' => 'not-an-email']);
check('invalid email 422', $r['status'] === 422 && $r['json']['field'] === 'email', dbg($r));

// 4
reset_db();
$r = reg(new Client(), ['name' => '   ']);
check('empty name 422', $r['status'] === 422 && $r['json']['field'] === 'name', dbg($r));
$r = reg(new Client(), ['name' => "Bu\x01di"]);
check('control char name 422', $r['status'] === 422 && $r['json']['field'] === 'name', dbg($r));

// login
reset_db();
reg(new Client());
$c = new Client();
$r = $c->post('/api/login.php', ['email' => 'budi@example.com', 'password' => 'salah1234']);
check('login wrong password 401', $r['status'] === 401 && $r['json'] === ['error' => 'wrong'], dbg($r));
$r = $c->post('/api/login.php', ['email' => 'nobody@example.com', 'password' => 'abcd1234']);
check('login unknown email 401', $r['status'] === 401 && $r['json'] === ['error' => 'wrong'], dbg($r));
$r = $c->post('/api/login.php', ['email' => ' Budi@Example.com ', 'password' => 'abcd1234', 'remember' => true]);
check('login correct 200', $r['status'] === 200 && $r['json']['user']['name'] === 'Budi', dbg($r));
$r = $c->req('GET', '/api/me.php', null, []);
check('me after login', ($r['json']['user']['email'] ?? '') === 'budi@example.com', dbg($r));
$r = $c->post('/api/logout.php', []);
check('logout ok', $r['status'] === 200 && $r['json'] === ['ok' => true], dbg($r));
$r = $c->req('GET', '/api/me.php', null, []);
check('logout clears session', $r['json'] === ['user' => null], dbg($r));

// session cookie flags
reset_db();
reg(new Client());
$ch = curl_init(BASE . '/api/login.php');
curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER => true, CURLOPT_HEADER => true, CURLOPT_POST => true,
    CURLOPT_HTTPHEADER => ['Content-Type: application/json'],
    CURLOPT_POSTFIELDS => json_encode(['email' => 'budi@example.com', 'password' => 'abcd1234', 'remember' => true])]);
$raw = curl_exec($ch);
preg_match('/^Set-Cookie: (KATAGONIA_SID=[^\r\n]+)/mi', $raw, $m);
$cookie = $m[1] ?? '';
check('session cookie HttpOnly SameSite=Lax + 30 days', stripos($cookie, 'HttpOnly') !== false && stripos($cookie, 'SameSite=Lax') !== false && strpos($cookie, 'Max-Age=2592000') !== false, $cookie);

$ch = curl_init(BASE . '/api/login.php');
curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER => true, CURLOPT_HEADER => true, CURLOPT_POST => true,
    CURLOPT_HTTPHEADER => ['Content-Type: application/json'],
    CURLOPT_POSTFIELDS => json_encode(['email' => 'budi@example.com', 'password' => 'abcd1234', 'remember' => false])]);
$raw = curl_exec($ch);
preg_match('/^Set-Cookie: (KATAGONIA_SID=[^\r\n]+)/mi', $raw, $m);
$cookie = $m[1] ?? '';
check('remember=false cookie is session-only', $cookie !== '' && stripos($cookie, 'Max-Age') === false && stripos($cookie, 'Expires') === false, $cookie);

// 405 / 400 / 415 / 403
reset_db();
$r = (new Client())->req('GET', '/api/login.php', null, []);
check('GET login 405 + Allow', $r['status'] === 405 && ($r['headers']['allow'] ?? '') === 'POST' && $r['json']['error'] === 'method', dbg($r));
$r = (new Client())->req('POST', '/api/me.php', '{}', ['Content-Type: application/json']);
check('POST me 405 + Allow GET', $r['status'] === 405 && ($r['headers']['allow'] ?? '') === 'GET', dbg($r));
$r = (new Client())->req('POST', '/api/login.php', 'bukan json', ['Content-Type: application/json']);
check('non-JSON body 400', $r['status'] === 400 && $r['json']['error'] === 'bad_request', dbg($r));
$r = (new Client())->req('POST', '/api/login.php', 'email=a&password=b', ['Content-Type: application/x-www-form-urlencoded']);
check('form content-type 415', $r['status'] === 415 && $r['json']['error'] === 'unsupported_media', dbg($r));
$r = (new Client())->post('/api/login.php', ['email' => 'a@b.co', 'password' => 'x'], ['Origin: http://evil.test']);
check('evil Origin 403', $r['status'] === 403 && $r['json']['error'] === 'forbidden', dbg($r));
$r = (new Client())->post('/api/login.php', ['email' => 'a@b.co', 'password' => 'x'], ['Origin: http://127.0.0.1:8099']);
check('same Origin allowed', $r['status'] === 401, dbg($r));
check('security headers', ($r['headers']['x-content-type-options'] ?? '') === 'nosniff' && ($r['headers']['cache-control'] ?? '') === 'no-store' && stripos($r['headers']['content-type'] ?? '', 'application/json') === 0, json_encode($r['headers']));

// rate limits
function statuses(int $n, callable $f): array
{
    $out = [];
    for ($i = 1; $i <= $n; $i++) {
        $out[] = $f($i);
    }
    return $out;
}
function retry_ok(array $r): bool
{
    return $r['status'] === 429 && ($r['json']['error'] ?? '') === 'rate_limited' && ctype_digit($r['headers']['retry-after'] ?? '') && (int) $r['headers']['retry-after'] > 0;
}
reset_db();
$c = new Client();
$rs = statuses(6, fn($i) => $c->post('/api/login.php', ['email' => 'budi@example.com', 'password' => 'salah1234']));
check('login rate limit per email', array_column($rs, 'status') === [401, 401, 401, 401, 401, 429] && retry_ok($rs[5]), json_encode(array_column($rs, 'status')));

reset_db();
$rs = statuses(6, fn($i) => (new Client())->post('/api/register.php', ['name' => 'Budi', 'email' => "u$i@example.com", 'password' => 'abcd1234']));
check('register rate limit', array_column($rs, 'status') === [201, 201, 201, 201, 201, 429] && retry_ok($rs[5]), json_encode(array_column($rs, 'status')));

reset_db();
$rs = statuses(11, fn($i) => (new Client())->post('/api/login.php', ['email' => "p$i@example.com", 'password' => 'salah1234']));
check('login rate limit per IP', array_column($rs, 'status') === array_merge(array_fill(0, 10, 401), [429]) && retry_ok($rs[10]), json_encode(array_column($rs, 'status')));

reset_db();
$rs = statuses(31, fn($i) => (new Client())->post('/api/logout.php', []));
check('logout rate limit', $rs[29]['status'] === 200 && retry_ok($rs[30]), $rs[29]['status'] . '/' . $rs[30]['status']);

reset_db();
$rs = statuses(121, fn($i) => (new Client())->req('GET', '/api/me.php', null, []));
check('me rate limit', $rs[119]['status'] === 200 && retry_ok($rs[120]), $rs[119]['status'] . '/' . $rs[120]['status']);

// window expiry resets
reset_db();
for ($i = 0; $i < 5; $i++) {
    reg(new Client(), ['email' => "w$i@example.com"]);
}
$pdo->exec('UPDATE rate_limits SET window_start = window_start - 4000');
$r = reg(new Client(), ['email' => 'w9@example.com']);
check('rate limit resets after window', $r['status'] === 201, dbg($r));

// empty object reaches validation
reset_db();
$r = (new Client())->req('POST', '/api/register.php', '{}');
check('empty object body 422', $r['status'] === 422 && $r['json']['field'] === 'name', dbg($r));

// session expiry (server 8099 runs with KATAGONIA_SESSION_MAX_SHORT=3)
reset_db();
reg(new Client());
$c = new Client();
$c->post('/api/login.php', ['email' => 'budi@example.com', 'password' => 'abcd1234']);
$r = $c->req('GET', '/api/me.php', null, []);
check('session valid before expiry', ($r['json']['user']['email'] ?? '') === 'budi@example.com', dbg($r));
sleep(4);
$r = $c->req('GET', '/api/me.php', null, []);
check('session expires after max age', $r['json'] === ['user' => null], dbg($r));

// xss
reset_db();
$r = reg(new Client(), ['name' => '<script>alert(1)</script>']);
check('xss name escaped', $r['status'] === 201 && strpos($r['body'], '\u003Cscript') !== false && strpos($r['body'], '<script') === false, dbg($r));
$stored = $pdo->query('SELECT name FROM users')->fetchColumn();
check('xss name stored as-is', $stored === '<script>alert(1)</script>', (string) $stored);

// sql injection
reset_db();
reg(new Client());
$before = (int) $pdo->query('SELECT COUNT(*) FROM users')->fetchColumn();
$r = (new Client())->post('/api/login.php', ['email' => "x' OR '1'='1", 'password' => 'abcd1234']);
check('sql injection email 422', $r['status'] === 422, dbg($r));
$r = (new Client())->post('/api/login.php', ['email' => 'budi@example.com', 'password' => "' OR 1=1 --"]);
check('sql injection password 401', $r['status'] === 401, dbg($r));
$r = (new Client())->post('/api/register.php', ['name' => "x'); DROP TABLE users;--", 'email' => 'q@example.com', 'password' => 'abcd1234']);
$after = (int) $pdo->query('SELECT COUNT(*) FROM users')->fetchColumn();
check('sql injection users table intact', $after === $before + 1, "before=$before after=$after");

// hash
$hash = $pdo->query("SELECT password_hash FROM users WHERE email='budi@example.com'")->fetchColumn();
check('password hash is bcrypt', is_string($hash) && strpos($hash, '$2y$') === 0, (string) $hash);

// server error hides details
$r = (new Client())->req('GET', '/api/me.php', null, [], BASE_BAD);
check('server error hides details', $r['status'] === 500 && $r['body'] === '{"error":"server"}', dbg($r));

// secret not served
foreach (['/../server/config.php', '/api/../../server/config.php', '/server/config.php'] as $p) {
    $r = (new Client())->req('GET', $p, null, [], BASE, true);
    check("secret not served: $p", strpos($r['body'], 'KATAGONIA_DB') === false && strpos($r['body'], 'db_pass') === false && strpos($r['body'], '<?php') === false, dbg($r));
}

reset_db();
echo "\n$passes passed, $failures failed\n";
exit($failures ? 1 : 0);
