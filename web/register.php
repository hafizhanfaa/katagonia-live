<?php
require __DIR__ . '/../server/lib.php';

$isPost = ($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'POST';
$status = 200;
$errors = [];          // field => kunci pesan
$alert = null;         // kunci pesan umum
$retryAfter = null;
$name = '';
$email = '';
$terms = false;
$redirect = '';

// Batas per IP untuk semua request (GET dan POST), sebelum hal lain.
page_guard('register');
allow_methods(['GET', 'HEAD', 'POST']);
// Pengguna yang sudah login tidak perlu mendaftar lagi.
if (current_user() !== null) {
    redirect_to('index.php');
}

if ($isPost) {
    $name = trim(post_str('name'));
    $email = trim(post_str('email'));
    $terms = post_str('terms') === '1';
    $redirect = post_str('redirect');

    $problem = post_check('register', 5, 3600);   // Origin -> CSRF -> rate limit IP
    if ($problem !== null) {
        $status = $problem['status'];
        $alert = $problem['key'];
        $retryAfter = $problem['retry'] ?? null;
    } else {
        $password = post_str('password');
        $confirm = post_str('confirm');

        // Semua kolom diperiksa sekaligus agar semua error tampil bersamaan.
        if ($name === '') {
            $errors['name'] = 'required';
        } elseif (valid_name($name) === null) {
            $errors['name'] = 'name';
        }
        $emailOk = valid_email($email);
        if ($emailOk === null) {
            $errors['email'] = $email === '' ? 'required' : 'email';
        }
        $pwKey = password_rule_key($password);
        if ($pwKey !== null) {
            $errors['password'] = $pwKey;
        }
        if ($confirm !== $password) {
            $errors['confirm'] = $confirm === '' ? 'required' : 'confirm';
        }
        if (!$terms) {
            $errors['terms'] = 'terms';
        }

        if ($errors) {
            $status = 422;
        } else {
            $plan = 'starter';   // paket tidak pernah diambil dari klien
            try {
                $st = db()->prepare('INSERT INTO users (name, email, password_hash, plan) VALUES (?, ?, ?, ?)');
                $st->execute([$name, $emailOk, password_hash($password, PASSWORD_DEFAULT), $plan]);
            } catch (PDOException $ex) {
                if ($ex->getCode() !== '23000') {
                    throw $ex;
                }
                $errors['email'] = 'exists';
                $status = 409;
            }
            if (!$errors) {
                // Pendaftaran tidak membuat login: kirim ke halaman login dengan email terisi.
                flash_set('email', $emailOk);
                flash_set('notice', 'pleaseLogin');
                $target = safe_redirect($redirect);
                redirect_to('login.php' . ($target !== 'index.php' ? '?redirect=' . rawurlencode($target) : ''));
            }
        }
    }
} else {
    $redirect = is_string($_GET['redirect'] ?? null) ? $_GET['redirect'] : '';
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
  <title>Create account — Katagonia Live</title>
  <link rel="icon" type="image/png" href="assets/images/logo.png">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Geist:wght@800;900&family=Plus+Jakarta+Sans:wght@400;600;700;800&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="<?= asset('style.css') ?>">
  <link rel="stylesheet" href="<?= asset('auth.css') ?>">
</head>
<body class="auth-body grid-surface">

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
        <h1 class="auth-title" data-i18n="reg.title">Create your account</h1>
        <p class="auth-sub" data-i18n="reg.sub">Start adding live captions to your events.</p>

        <form class="auth-form" id="registerForm" method="post" action="register.php" novalidate>
          <input type="hidden" name="csrf" value="<?= e($csrf) ?>">
          <input type="hidden" name="redirect" value="<?= e($redirect) ?>">

          <div class="<?= field_class($errors, 'name') ?>">
            <label for="name" data-i18n="f.name">Full name</label>
            <input id="name" name="name" type="text" autocomplete="name" required maxlength="60" value="<?= e($name) ?>"<?= field_aria($errors, 'name') ?>>
            <?= field_error_html($errors, 'name') ?>
          </div>

          <div class="<?= field_class($errors, 'email') ?>">
            <label for="email" data-i18n="f.email">Email</label>
            <input id="email" name="email" type="email" autocomplete="email" required maxlength="190" placeholder="you@example.com" value="<?= e($email) ?>"<?= field_aria($errors, 'email') ?>>
            <?= field_error_html($errors, 'email') ?>
          </div>

          <div class="field-grid">
            <div class="<?= field_class($errors, 'password') ?>">
              <label for="password" data-i18n="f.password">Password</label>
              <div class="pw-wrap">
                <input id="password" name="password" type="password" autocomplete="new-password" required minlength="8"<?= field_aria($errors, 'password') ?>>
                <button class="pw-toggle" type="button" data-target="password" data-i18n="f.show">Show</button>
              </div>
              <div class="pw-meter" aria-hidden="true"><i id="pwBar"></i></div>
              <p class="pw-hint" id="pwHint" data-i18n="f.pwHint">At least 8 characters, with letters and numbers.</p>
              <?= field_error_html($errors, 'password') ?>
            </div>

            <div class="<?= field_class($errors, 'confirm') ?>">
              <label for="confirm" data-i18n="f.confirm">Confirm password</label>
              <div class="pw-wrap">
                <input id="confirm" name="confirm" type="password" autocomplete="new-password" required<?= field_aria($errors, 'confirm') ?>>
                <button class="pw-toggle" type="button" data-target="confirm" data-i18n="f.show">Show</button>
              </div>
              <?= field_error_html($errors, 'confirm') ?>
            </div>
          </div>

          <div class="<?= field_class($errors, 'terms') ?>">
            <label class="check check--top"><input type="checkbox" id="terms" name="terms" value="1"<?= $terms ? ' checked' : '' ?><?= field_aria($errors, 'terms') ?>> <span data-i18n="reg.terms">I agree to the Terms of Service and Privacy Policy.</span></label>
            <?= field_error_html($errors, 'terms') ?>
          </div>

          <?= alert_html($alert) ?>
          <button class="auth-submit" type="submit" data-i18n="reg.submit">Create account</button>
        </form>

        <p class="auth-switch"><span data-i18n="reg.haveAccount">Already have an account?</span> <a href="login.php" data-i18n="reg.toLogin">Log in</a></p>
      </section>
    </div>
  </main>

  <div class="toast" id="toast" role="status" aria-live="polite"></div>
  <script src="<?= asset('auth.js') ?>"></script>
</body>
</html>
