<?php
require __DIR__ . '/../server/lib.php';

$isPost = ($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'POST';
$status = 200;
$errors = [];          // field => kunci pesan
$alert = null;         // kunci pesan umum
$retryAfter = null;
$email = '';
$remember = true;      // "Ingat saya" tercentang secara bawaan
$flash = null;

// Batas per IP untuk semua request (GET dan POST), sebelum hal lain.
page_guard('login');
allow_methods(['GET', 'HEAD', 'POST']);
// Pengguna yang sudah login tidak perlu melihat form login.
if (current_user() !== null) {
    redirect_to('index.php');
}

if ($isPost) {
    $email = trim(post_str('email'));
    $remember = post_str('remember') === '1';
    $redirect = post_str('redirect');

    $problem = post_check('login', 10, 900);   // Origin -> CSRF -> rate limit IP
    if ($problem !== null) {
        $status = $problem['status'];
        $alert = $problem['key'];
        $retryAfter = $problem['retry'] ?? null;
    } else {
        $emailOk = valid_email($email);
        $password = post_str('password');
        if ($emailOk === null) {
            $errors['email'] = $email === '' ? 'required' : 'email';
        }
        if ($password === '') {
            $errors['password'] = 'required';
        } elseif (strlen($password) > 72) {
            $errors['password'] = 'passwordLong';
        } elseif (preg_match('/\p{Cc}/u', $password) !== 0) {
            $errors['password'] = 'password';   // karakter kontrol / UTF-8 rusak
        }

        if ($errors) {
            $status = 422;
        } elseif (($retry = rate_hit('login_email:' . hash('sha256', $emailOk), 5, 900)) !== null) {
            $status = 429;
            $alert = 'rateLimited';
            $retryAfter = $retry;
        } else {
            $st = db()->prepare('SELECT id, password_hash FROM users WHERE email = ?');
            $st->execute([$emailOk]);
            $row = $st->fetch();

            // Email tak dikenal: tetap hitung hash agar waktu respons mirip password salah.
            if ($row) {
                $ok = password_verify($password, $row['password_hash']);
            } else {
                password_hash($password, PASSWORD_DEFAULT);
                $ok = false;
            }
            if ($ok) {
                begin_session((int) $row['id'], $remember);
                flash_set('notice', 'welcome');
                redirect_to(safe_redirect($redirect));
            }
            $status = 401;
            $alert = 'wrong';
        }
    }
} else {
    $redirect = is_string($_GET['redirect'] ?? null) ? $_GET['redirect'] : '';
    $email = flash_take('email') ?? '';     // diisi setelah daftar
    $flash = flash_take('notice');          // mis. pleaseLogin -> toast
}

$csrf = csrf_token();
$extra = $retryAfter !== null ? ['Retry-After' => (string) $retryAfter] : [];
page_headers($status, $extra);
?>
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Log in — Katagonia Live</title>
  <link rel="icon" type="image/png" href="assets/images/logo.png">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Geist:wght@800;900&family=Plus+Jakarta+Sans:wght@400;600;700;800&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="<?= asset('style.css') ?>">
  <link rel="stylesheet" href="<?= asset('auth.css') ?>">
</head>
<body class="auth-body grid-surface"<?= $flash !== null ? " data-flash=\"" . e($flash) . "\"" : "" ?>>

  <header class="auth-top">
    <a class="auth-logo" href="index.php" aria-label="Katagonia Live — home">
      <img src="assets/images/logo.png" alt="Katagonia" width="196" height="110">
    </a>
    <div class="auth-top-actions">
      <a class="auth-back" href="index.php"><span aria-hidden="true">←</span> <span data-i18n="auth.back">Back to home</span></a>
      <button class="auth-lang" id="langToggle" type="button" aria-label="Ganti ke Bahasa Indonesia">
        <img class="flag flag-en" src="assets/icons/flag-uk.svg" alt="" width="52" height="52">
        <span class="flag flag-id" aria-hidden="true"></span>
        <span id="langCode">EN</span>
      </button>
    </div>
  </header>

  <main class="auth-main">
    <div class="auth-card">
      <aside class="auth-aside">
        <p class="auth-kicker">KATAGONIA LIVE</p>
        <h2 class="auth-aside-title">
          <span data-i18n="auth.a1">Understand.</span>
          <span data-i18n="auth.a2">Communicate.</span>
          <span class="auth-better" data-i18n="auth.a3">Better.</span>
        </h2>
        <ul class="auth-points">
          <li data-i18n="auth.p1">Live captions on every screen</li>
          <li data-i18n="auth.p2">Real-time translation for your audience</li>
          <li data-i18n="auth.p3">Transcripts you can download</li>
        </ul>
      </aside>

      <section class="auth-form-wrap">
        <h1 class="auth-title" data-i18n="login.title">Welcome back</h1>
        <p class="auth-sub" data-i18n="login.sub">Log in to manage your live events.</p>

        <form class="auth-form" id="loginForm" method="post" action="login.php" novalidate>
          <input type="hidden" name="csrf" value="<?= e($csrf) ?>">
          <input type="hidden" name="redirect" value="<?= e($redirect) ?>">

          <div class="<?= field_class($errors, 'email') ?>">
            <label for="email" data-i18n="f.email">Email</label>
            <input id="email" name="email" type="email" autocomplete="email" required maxlength="190" placeholder="you@example.com" value="<?= e($email) ?>"<?= field_aria($errors, 'email') ?>>
            <?= field_error_html($errors, 'email') ?>
          </div>

          <div class="<?= field_class($errors, 'password') ?>">
            <label for="password" data-i18n="f.password">Password</label>
            <div class="pw-wrap">
              <input id="password" name="password" type="password" autocomplete="current-password" required<?= field_aria($errors, 'password') ?>>
              <button class="pw-toggle" type="button" data-target="password" data-i18n="f.show">Show</button>
            </div>
            <?= field_error_html($errors, 'password') ?>
          </div>

          <div class="auth-row">
            <label class="check"><input type="checkbox" id="remember" name="remember" value="1"<?= $remember ? ' checked' : '' ?>> <span data-i18n="login.remember">Remember me</span></label>
          </div>

          <?= alert_html($alert) ?>
          <button class="auth-submit" type="submit" data-i18n="login.submit">Log in</button>
        </form>

        <p class="auth-switch"><span data-i18n="login.noAccount">Don't have an account?</span> <a href="register.php" data-i18n="login.toRegister">Create one</a></p>
      </section>
    </div>
  </main>

  <div class="toast" id="toast" role="status" aria-live="polite"></div>
  <script src="<?= asset('auth.js') ?>"></script>
</body>
</html>
