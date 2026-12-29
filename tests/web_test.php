<?php
// Tes halaman form (login.php, register.php) lewat HTTP.
// Jalankan via tests/run.sh (server di 8099 dan 8098).
const BASE = 'http://127.0.0.1:8099';
const BASE_BAD = 'http://127.0.0.1:8098';

$pdo = new PDO('mysql:host=127.0.0.1;dbname=katagonia_test;charset=utf8mb4', 'root', '', [
    PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
]);

/** Klien HTTP dengan cookie jar sendiri; redirect tidak diikuti. */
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
    /** @return array{status:int,body:string,headers:array,cookies:array} */
    public function req(string $method, string $path, ?array $form = null, array $headers = [], string $base = BASE, bool $asIs = false): array
    {
        $ch = curl_init($base . $path);
        $hdrs = [];
        $cookies = [];
        curl_setopt_array($ch, [
            CURLOPT_CUSTOMREQUEST => $method,
            CURLOPT_TIMEOUT => 10,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_FOLLOWLOCATION => false,
            CURLOPT_COOKIEJAR => $this->jar,
            CURLOPT_COOKIEFILE => $this->jar,
            CURLOPT_HTTPHEADER => $headers,
            CURLOPT_PATH_AS_IS => $asIs,
            CURLOPT_HEADERFUNCTION => function ($c, $line) use (&$hdrs, &$cookies) {
                if (strpos($line, ':') !== false) {
                    [$k, $v] = explode(':', $line, 2);
                    $k = strtolower(trim($k));
                    $hdrs[$k] = trim($v);
                    if ($k === 'set-cookie') {
                        $cookies[] = trim($v);
                    }
                }
                return strlen($line);
            },
        ]);
        if ($form !== null) {
            curl_setopt($ch, CURLOPT_POSTFIELDS, http_build_query($form));
        }
        $raw = curl_exec($ch);
        $status = curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
        curl_close($ch);
        return ['status' => $status, 'body' => (string) $raw, 'headers' => $hdrs, 'cookies' => $cookies];
    }
    public function get(string $path, array $headers = []): array
    {
        return $this->req('GET', $path, null, $headers);
    }
    /** Ambil token CSRF dari form di halaman $page. */
    public function token(string $page = '/login.php'): string
    {
        $r = $this->get($page);
        return preg_match('/name="csrf" value="([a-f0-9]{64})"/', $r['body'], $m) ? $m[1] : '';
    }
    /** Kirim form. $token: null = ambil dulu dari halaman, false = tanpa field csrf, string = pakai itu. */
    public function submit(string $page, array $fields, array $headers = [], $token = null): array
    {
        if ($token === null) {
            $token = $this->token($page);
        }
        if ($token !== false) {
            $fields = ['csrf' => $token] + $fields;
        }
        return $this->req('POST', $page, $fields, $headers);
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
function dbg(array $r): string
{
    return 'status=' . $r['status'] . ' location=' . ($r['headers']['location'] ?? '-');
}
function has(array $r, string $needle): bool
{
    return str_contains($r['body'], $needle);
}
function reg(Client $c, array $over = [], array $hdr = [], $token = null): array
{
    $f = $over + ['name' => 'Budi', 'email' => 'budi@example.com', 'password' => 'abcd1234', 'confirm' => 'abcd1234', 'terms' => '1'];
    return $c->submit('/register.php', array_filter($f, fn($v) => $v !== null), $hdr, $token);
}
function login(Client $c, array $over = [], array $hdr = [], $token = null): array
{
    $f = $over + ['email' => 'budi@example.com', 'password' => 'abcd1234'];
    return $c->submit('/login.php', array_filter($f, fn($v) => $v !== null), $hdr, $token);
}
function reset_rate(): void
{
    global $pdo;
    $pdo->exec('TRUNCATE TABLE rate_limits');
}
function make_user(): void
{
    reg(new Client());
}
function user_count(): int
{
    global $pdo;
    return (int) $pdo->query('SELECT COUNT(*) FROM users')->fetchColumn();
}
function sid(array $cookies): ?string
{
    $last = null;
    foreach ($cookies as $c) {
        if (preg_match('/^KATAGONIA_SID=([^;]*)/', $c, $m)) {
            $last = $m[1];
        }
    }
    return $last;
}
function sid_cookie(array $cookies): string
{
    $last = '';
    foreach ($cookies as $c) {
        if (str_starts_with($c, 'KATAGONIA_SID=')) {
            $last = $c;
        }
    }
    return $last;
}

/* ---------- Register ---------- */

reset_db();
$c = new Client();
$r = reg($c);
check('register success redirect', $r['status'] === 303 && ($r['headers']['location'] ?? '') === 'login.php', dbg($r));
$row = $pdo->query('SELECT * FROM users')->fetch();
check('register success db row', user_count() === 1 && $row['plan'] === 'starter' && str_starts_with($row['password_hash'], '$2y$'));
$r = $c->get('/login.php');
check('register prefill and flash', $r['status'] === 200 && has($r, 'value="budi@example.com"') && has($r, 'data-flash="pleaseLogin"'), dbg($r));
$r = $c->get('/login.php');
check('flash is shown once', $r['status'] === 200 && !has($r, 'data-flash'), dbg($r));

reset_db();
$c = new Client();
reg($c);
$r = $c->get('/login.php');
check('register does not log in', $r['status'] === 200, dbg($r));

reset_db();
reg(new Client(), ['plan' => 'enterprise']);
check('register ignores plan', $pdo->query('SELECT plan FROM users')->fetchColumn() === 'starter');

reset_db();
reg(new Client());
$r = reg(new Client(), ['email' => 'BUDI@Example.com']);
check('duplicate email case-insensitive', $r['status'] === 409 && has($r, 'data-key="exists"') && user_count() === 1, dbg($r));

$cases = [
    'name empty' => [['name' => ''], 'required'],
    'name one letter' => [['name' => 'B'], 'name'],
    'email invalid' => [['email' => 'bukan-email'], 'email'],
    'password no digit' => [['password' => 'abcdefgh', 'confirm' => 'abcdefgh'], 'password'],
    'password too long' => [['password' => str_repeat('a1', 36) . 'x', 'confirm' => str_repeat('a1', 36) . 'x'], 'passwordLong'],
    'password with NUL' => [['password' => "abcd\x001234", 'confirm' => "abcd\x001234"], 'password'],
    'password with BEL' => [['password' => "abcd\x071234", 'confirm' => "abcd\x071234"], 'password'],
    'confirm differs' => [['confirm' => 'abcd12345'], 'confirm'],
    'terms missing' => [['terms' => null], 'terms'],
];
foreach ($cases as $label => [$over, $key]) {
    reset_db();
    $r = reg(new Client(), $over);
    check("validation: $label", $r['status'] === 422 && has($r, "data-key=\"$key\"") && user_count() === 0, dbg($r) . " key=$key");
}
reset_db();
$r = reg(new Client(), ['name' => '', 'email' => 'x', 'password' => 'abc', 'confirm' => 'zzz', 'terms' => null]);
check('validation: several errors together', $r['status'] === 422 && has($r, 'data-key="required"') && has($r, 'data-key="email"')
    && has($r, 'data-key="password"') && has($r, 'data-key="confirm"') && has($r, 'data-key="terms"'), dbg($r));
check('validation keeps name but not password', has($r, 'id="registerForm"') && !has($r, 'value="abc"') && !has($r, 'zzz'));

/* ---------- CSRF & Origin ---------- */

reset_db();
$r = reg(new Client(), [], [], false);
check('csrf missing', $r['status'] === 403 && has($r, 'data-key="csrf"') && user_count() === 0, dbg($r));
$c = new Client();
$c->token('/register.php');
$r = reg($c, [], [], str_repeat('a', 64));
check('csrf wrong', $r['status'] === 403 && has($r, 'data-key="csrf"') && user_count() === 0, dbg($r));
check('stale csrf re-renders form', has($r, 'id="registerForm"') && has($r, 'name="csrf"'));
$a = new Client();
$tokA = $a->token('/register.php');
$b = new Client();
$b->token('/register.php');
$r = reg($b, [], [], $tokA);
check('csrf from other session', $r['status'] === 403 && has($r, 'data-key="csrf"') && user_count() === 0, dbg($r));
$r = reg(new Client(), [], [], 'tanpa-sesi');
check('csrf without any session', $r['status'] === 403 && user_count() === 0, dbg($r));

reset_db();
$r = reg(new Client(), [], ['Origin: http://evil.com']);
check('evil Origin', $r['status'] === 403 && user_count() === 0, dbg($r));
$r = reg(new Client(), [], ['Origin: http://127.0.0.1:8099']);
check('same Origin accepted', $r['status'] === 303 && user_count() === 1, dbg($r));

/* ---------- Login ---------- */

reset_db();
make_user();
$r = login(new Client(), ['password' => 'salah1234']);
check('login wrong password', $r['status'] === 401 && has($r, 'data-key="wrong"') && has($r, 'value="budi@example.com"') && !has($r, 'salah1234'), dbg($r));
$r = login(new Client(), ['email' => 'nobody@example.com']);
check('login unknown email', $r['status'] === 401 && has($r, 'data-key="wrong"') && has($r, 'value="nobody@example.com"') && !has($r, 'abcd1234'), dbg($r));

reset_db();
make_user();
$c = new Client();
$before = sid($c->get('/login.php')['cookies']);
$r = login($c, [], [], null);
$after = sid($r['cookies']);
check('login success redirect', $r['status'] === 303 && ($r['headers']['location'] ?? '') === 'index.php', dbg($r));
check('login regenerates session id', $before !== null && $after !== null && $before !== $after);
$r = $c->get('/login.php');
check('logged-in login.php redirects', $r['status'] === 303 && ($r['headers']['location'] ?? '') === 'index.php', dbg($r));
$r = $c->get('/register.php');
check('logged-in register.php redirects', $r['status'] === 303 && ($r['headers']['location'] ?? '') === 'index.php', dbg($r));

reset_db();
make_user();
$c = new Client();
$c->get('/login.php');   // sesi anonim sudah aktif
$r = login($c, ['remember' => '1']);
$ck = sid_cookie($r['cookies']);
check('remember cookie after anonymous session', str_contains($ck, 'Max-Age=2592000') && stripos($ck, 'HttpOnly') !== false && str_contains($ck, 'SameSite=Lax') && count($r['cookies']) === 1, $ck);
$c = new Client();
$r = login($c);
$ck = sid_cookie($r['cookies']);
check('no remember: session cookie', $ck !== '' && stripos($ck, 'Max-Age') === false && stripos($ck, 'Expires') === false && stripos($ck, 'HttpOnly') !== false, $ck);

reset_db();
make_user();
$c = new Client();
login($c);
sleep(4);
$r = $c->get('/login.php');
check('session expires server-side', $r['status'] === 200, dbg($r));

reset_db();
make_user();
$targets = [
    'index.php#pricing' => 'index.php#pricing',
    '//evil.com' => 'index.php',
    'https://evil.com' => 'index.php',
    '/\\evil.com' => 'index.php',
    'javascript:alert(1)' => 'index.php',
    '../server/config.php' => 'index.php',
    "index.php\r\nSet-Cookie: x=1" => 'index.php',
];
$ok = true;
$detail = '';
foreach ($targets as $in => $want) {
    reset_rate();
    $r = login(new Client(), ['redirect' => $in]);
    if (($r['headers']['location'] ?? '') !== $want || $r['status'] !== 303) {
        $ok = false;
        $detail .= " [$in => " . dbg($r) . ']';
    }
}
check('open redirect blocked', $ok, $detail);

reset_db();
make_user();
$r = login(new Client(), ['password' => "abcd\x001234"]);
check('login password with NUL is 422', $r['status'] === 422 && has($r, 'data-key="password"'), dbg($r));
$r = login(new Client(), ['password' => str_repeat('a', 73)]);
check('login password 73 bytes is 422', $r['status'] === 422 && has($r, 'data-key="passwordLong"'), dbg($r));

/* ---------- XSS / SQL injection ---------- */

reset_db();
$r = reg(new Client(), ['email' => '"><script>x</script>@a.co']);
check('xss in re-rendered value', $r['status'] === 422 && has($r, '&quot;&gt;&lt;script&gt;') && !has($r, '"><script>x'), dbg($r));
$r = login(new Client(), ['redirect' => '"><script>alert(1)</script>', 'email' => 'bad']);
check('xss in hidden redirect', !has($r, '"><script>alert') && has($r, '&quot;&gt;&lt;script&gt;alert'), dbg($r));
$r = reg(new Client(), ['name' => '<b onmouseover=x>', 'email' => 'bad']);
check('xss in name value', !has($r, '<b onmouseover') && has($r, '&lt;b onmouseover'), dbg($r));

reset_db();
make_user();
$r = login(new Client(), ['email' => "x' OR '1'='1"]);
check('sql injection: email', $r['status'] === 422 && has($r, 'data-key="email"'), dbg($r));
$r = login(new Client(), ['password' => "' OR 1=1 --"]);
check('sql injection: password', $r['status'] === 401, dbg($r));
$r = reg(new Client(), ['name' => "x'); DROP TABLE users;--", 'email' => 'inj@example.com']);
check('sql injection: name', $r['status'] === 303 && user_count() === 2, dbg($r));

/* ---------- Rate limit ---------- */

$retryOk = fn(array $r) => ctype_digit($r['headers']['retry-after'] ?? '') && (int) $r['headers']['retry-after'] > 0;

reset_db();
make_user();
$c = new Client();
$tok = $c->token('/login.php');
$codes = [];
for ($i = 0; $i < 6; $i++) {
    $r = login($c, ['password' => 'salah1234'], [], $tok);
    $codes[] = $r['status'];
}
check('rate limit login per email', $codes === [401, 401, 401, 401, 401, 429] && $retryOk($r) && has($r, 'data-key="rateLimited"'), json_encode($codes));

reset_db();
$c = new Client();
$tok = $c->token('/login.php');
$codes = [];
for ($i = 0; $i < 11; $i++) {
    $r = login($c, ['email' => "u$i@example.com", 'password' => 'salah1234'], [], $tok);
    $codes[] = $r['status'];
}
check('rate limit login per IP', $codes === array_merge(array_fill(0, 10, 401), [429]) && $retryOk($r), json_encode($codes));

reset_db();
$c = new Client();
$tok = $c->token('/register.php');
$codes = [];
for ($i = 0; $i < 6; $i++) {
    $r = reg($c, ['email' => "r$i@example.com"], [], $tok);
    $codes[] = $r['status'];
}
check('rate limit register', $codes === [303, 303, 303, 303, 303, 429] && $retryOk($r), json_encode($codes));

reset_db();
$c = new Client();
$codes = [];
for ($i = 0; $i < 121; $i++) {
    $r = $c->get('/login.php');
    $codes[] = $r['status'];
}
check('rate limit GET login.php', count(array_unique(array_slice($codes, 0, 120))) === 1 && $codes[0] === 200 && $codes[120] === 429 && $retryOk($r), $codes[0] . '..' . $codes[120]);

reset_db();
$codes = [];
for ($i = 0; $i < 121; $i++) {
    $r = (new Client())->req('POST', '/login.php', ['email' => 'a@b.co', 'password' => 'x']);
    $codes[] = $r['status'];
}
check('rate limit POST without cookie/csrf', count(array_unique(array_slice($codes, 0, 120))) === 1 && $codes[0] === 403 && $codes[120] === 429 && $retryOk($r), $codes[0] . '..' . $codes[120]);

/* ---------- Session, errors, misc ---------- */

reset_db();
$c = new Client();
$fake = 'fakefakefakefakefakefakefake';
$r = $c->get('/login.php', ["Cookie: KATAGONIA_SID=$fake"]);
$new = sid($r['cookies']);
check('forged session id replaced', $r['status'] === 200 && $new !== null && $new !== $fake, dbg($r));

$r = (new Client())->req('GET', '/login.php', null, [], BASE_BAD);
check('server error hides details', $r['status'] === 500 && str_contains($r['headers']['content-type'] ?? '', 'text/html')
    && !has($r, 'PDO') && !has($r, 'SQLSTATE') && !has($r, 'tidak_ada') && !has($r, 'C:'), dbg($r));

foreach (['/../server/config.php', '/api/../../server/config.php'] as $p) {
    $r = (new Client())->req('GET', $p, null, [], BASE, true);
    check("secret not served: $p", !has($r, 'db_pass') && !has($r, '<?php'), dbg($r));
}
$r = (new Client())->get('/api/me.php');
check('old api removed', $r['status'] === 404, dbg($r));

/* ---------- Beranda & logout ---------- */

reset_db();
make_user();
$c = new Client();
login($c);
$r = $c->get('/index.php');
check('index shows user', $r['status'] === 200 && has($r, 'id="userMenu"') && has($r, 'Budi') && has($r, 'budi@example.com')
    && has($r, 'action="logout.php"') && preg_match('/name="csrf" value="[a-f0-9]{64}"/', $r['body']) === 1
    && substr_count($r['body'], 'data-flash="welcome"') === 1 && !has($r, 'id="loginBtn"'), dbg($r));
$r = $c->get('/index.php');
check('welcome flash only once', $r['status'] === 200 && !has($r, 'data-flash'), dbg($r));

$r = (new Client())->get('/index.php');
check('index anonymous', $r['status'] === 200 && has($r, 'id="loginBtn"') && !has($r, 'id="userMenu"') && !has($r, 'logout.php')
    && $r['cookies'] === [], dbg($r) . ' cookies=' . json_encode($r['cookies']));

reset_db();
$c = new Client();
reg($c, ['name' => '<script>alert(1)</script>']);
login($c);
$r = $c->get('/index.php');
check('xss name on index', has($r, '&lt;script&gt;alert(1)&lt;/script&gt;') && !has($r, '<script>alert(1)'), dbg($r));

reset_db();
make_user();
$c = new Client();
login($c);
$r = (new Client())->submit('/login.php', ['email' => '', 'password' => '']);
check('field errors have aria attributes', $r['status'] === 422 && has($r, 'aria-invalid="true" aria-describedby="email-error"') && has($r, 'id="email-error"'), dbg($r));
$r = $c->req('PUT', '/login.php', []);
check('PUT login.php is 405', $r['status'] === 405 && str_contains($r['headers']['allow'] ?? '', 'POST') && $r['cookies'] === [], dbg($r));
$r = (new Client())->req('PUT', '/register.php', []);
check('PUT register.php is 405', $r['status'] === 405 && $r['cookies'] === [], dbg($r));
$r = (new Client())->req('DELETE', '/index.php');
check('DELETE index.php is 405', $r['status'] === 405 && ($r['headers']['allow'] ?? '') === 'GET, HEAD', dbg($r));
$r = $c->get('/logout.php');
check('logout GET is 405', $r['status'] === 405 && ($r['headers']['allow'] ?? '') === 'POST', dbg($r));
$r = (new Client())->req('POST', '/logout.php', []);
check('logout without any cookie redirects home', $r['status'] === 303 && ($r['headers']['location'] ?? '') === 'index.php?bye=1', dbg($r));
$r = $c->req('POST', '/logout.php', []);
check('logout without csrf', $r['status'] === 403, dbg($r));
$r = $c->req('POST', '/logout.php', ['csrf' => str_repeat('a', 64)]);
check('logout wrong csrf', $r['status'] === 403, dbg($r));
$r = $c->get('/index.php');
check('still logged in after failed logout', has($r, 'id="userMenu"'), dbg($r));
$tok = $c->token('/index.php');
$r = $c->req('POST', '/logout.php', ['csrf' => $tok]);
check('logout success', $r['status'] === 303 && ($r['headers']['location'] ?? '') === 'index.php?bye=1', dbg($r));
$r = $c->get('/index.php?bye=1');
check('after logout anonymous with toast', has($r, 'id="loginBtn"') && !has($r, 'id="userMenu"') && has($r, 'data-flash="loggedOut"'), dbg($r));
$r = $c->get('/index.php');
check('bye flag only with query', !has($r, 'data-flash'), dbg($r));

reset_db();
$codes = [];
for ($i = 0; $i < 31; $i++) {
    $c = new Client();
    $tok = $c->token('/login.php');
    $r = $c->req('POST', '/logout.php', ['csrf' => $tok]);
    $codes[] = $r['status'];
}
check('logout rate limit', $codes === array_merge(array_fill(0, 30, 303), [429]) && $retryOk($r), json_encode($codes));

reset_db();
$c = new Client();
$codes = [];
for ($i = 0; $i < 121; $i++) {
    $r = $c->get('/index.php');
    $codes[] = $r['status'];
}
check('index rate limit', count(array_unique(array_slice($codes, 0, 120))) === 1 && $codes[0] === 200 && $codes[120] === 429 && $retryOk($r), $codes[0] . '..' . $codes[120]);

reset_db();
make_user();
$c = new Client();
login($c);
sleep(4);
$r = $c->get('/index.php');
check('session expiry on index', $r['status'] === 200 && has($r, 'id="loginBtn"') && !has($r, 'id="userMenu"'), dbg($r));

reset_db();
$ok = true;
$detail = '';
foreach (['/index.php', '/login.php', '/register.php'] as $p) {
    $b = (new Client())->get($p)['body'];
    if (preg_match('/(?:href|src|action)="(?!https?:)[^"]*\.html(?:[?#"])/', $b) || str_contains($b, 'api/')) {
        $ok = false;
        $detail .= " $p";
    }
}
check('links updated', $ok, $detail);
$r = (new Client())->get('/index.php');
check('pricing links to plain register.php', has($r, 'href="register.php"') && !has($r, '?plan='), '');

// berkas CSS/JS diberi versi agar browser tidak memakai cache lama
foreach (['/login.php' => ['style.css', 'auth.css', 'auth.js'], '/register.php' => ['style.css', 'auth.css', 'auth.js'], '/index.php' => ['style.css', 'captions.js', 'script.js']] as $p => $files) {
    $b = (new Client())->get($p)['body'];
    foreach ($files as $f) {
        check("versioned asset $f on $p", (bool) preg_match('/(?:href|src)="' . preg_quote($f, '/') . '\?v=\d+"/', $b), '');
    }
}

reset_db();
echo "\n$passes passed, $failures failed\n";
exit($failures > 0 ? 1 : 0);
