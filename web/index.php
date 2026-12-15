<?php
require __DIR__ . '/../server/lib.php';

// Batas per IP untuk semua request, sebelum hal lain.
page_guard('index');
allow_methods(['GET', 'HEAD']);

$user = current_user();   // tidak memulai session bila tak ada cookie
$csrf = $user !== null ? csrf_token() : '';   // token form logout
$flash = null;
if ($user !== null && flash_take('notice') === 'welcome') {
    $flash = 'welcome';
} elseif (($_GET['bye'] ?? null) === '1' && $user === null) {
    $flash = 'loggedOut';
}

$first = '';
$initial = '';
if ($user !== null) {
    $parts = preg_split('/\s+/u', trim((string) $user['name']), -1, PREG_SPLIT_NO_EMPTY);
    $first = $parts[0] ?? (string) $user['email'];
    $initial = mb_strtoupper(mb_substr($first, 0, 1, 'UTF-8'), 'UTF-8');
}

page_headers(200);
?>
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Katagonia Live</title>
  <meta name="description" content="Katagonia Live — live captions, real-time translation and transcripts for your event.">
  <link rel="icon" type="image/png" href="assets/images/logo.png">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=42dot+Sans:wght@500&family=EB+Garamond:wght@500&family=Geist:wght@800;900&family=Plus+Jakarta+Sans:wght@400;600;700;800&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/lenis@1.3.30/dist/lenis.css">
  <link rel="stylesheet" href="<?= asset('style.css') ?>">
</head>
<body<?= $flash !== null ? ' data-flash="' . e($flash) . '"' : '' ?>>

  <!-- ============ NAVBAR ============ -->
  <header class="navbar" id="navbar">
    <a class="nav-logo" href="#home" aria-label="Katagonia Live">
      <img src="assets/images/logo.png" alt="Katagonia" width="196" height="110">
    </a>
    <div class="nav-panel">
      <a class="nav-home" href="#home" aria-label="Home">
        <img src="assets/icons/home.svg" alt="" width="40" height="40">
      </a>
      <div class="nav-menu" id="navMenu">
        <nav class="nav-links" aria-label="Main">
          <a href="#features" class="nl-service" data-i18n="nav.service">Service</a>
          <a href="#use-cases" class="nl-solutions" data-i18n="nav.solutions">Solutions</a>
          <a href="#pricing" class="nl-pricing" data-i18n="nav.pricing">Pricing</a>
          <a href="#contact" class="nl-contact" data-i18n="nav.contact">Contact Us</a>
        </nav>
        <div class="nav-actions">
          <button class="lang-toggle" id="langToggle" type="button" aria-label="Ganti ke Bahasa Indonesia">
            <img class="flag flag-en" src="assets/icons/flag-uk.svg" alt="" width="52" height="52">
            <span class="flag flag-id" aria-hidden="true"></span>
            <span class="lang-code" id="langCode">EN</span>
          </button>
<?php if ($user === null): ?>
          <a class="btn-login" href="login.php" id="loginBtn" data-i18n="nav.login">Login</a>
<?php else: ?>
          <div class="user-menu" id="userMenu">
            <button class="btn-login user-btn" id="userBtn" type="button" aria-expanded="false" aria-controls="userDrop">
              <span class="user-avatar" id="userAvatar" aria-hidden="true"><?= e($initial) ?></span>
              <span class="user-name" id="userName"><?= e($first) ?></span>
            </button>
            <div class="user-drop" id="userDrop" hidden>
              <p class="user-email" id="userEmail"><?= e((string) $user['email']) ?></p>
              <form method="post" action="logout.php">
                <input type="hidden" name="csrf" value="<?= e($csrf) ?>">
                <button type="submit" id="logoutBtn" data-i18n="nav.logout">Log out</button>
              </form>
            </div>
          </div>
<?php endif; ?>
        </div>
      </div>
      <button class="nav-burger" id="navBurger" type="button" aria-expanded="false" aria-controls="navMenu" aria-label="Menu">
        <span></span><span></span><span></span>
      </button>
    </div>
  </header>

  <main>
    <!-- ============ 1. HERO ============ -->
    <section class="hero grid-surface" id="home">
      <div class="wrap">

        <div class="hero-copy">
          <h1 class="hero-title">
            <span class="ht-line ht-1" data-i18n="hero.l1">Understand.</span>
            <span class="ht-line ht-2" data-i18n="hero.l2">Communicate.</span>
            <span class="hero-better"><span class="hero-better-text" data-i18n="hero.better">Better.</span></span>
          </h1>
          <p class="hero-sub" data-i18n="hero.sub">Record, translates your voice in real time,<br>and bring caption for <span class="c-red">your</span> <span class="c-p3">event.</span></p>
          <a class="btn-go" href="#features">
            <span class="go-lets">LET ’S</span>
            <img class="go-img" src="assets/images/go.png" alt="go" width="67" height="47">
            <img class="go-arrow" src="assets/icons/arrow-right.svg" alt="" width="40" height="40">
          </a>
        </div>

        <div class="hero-visual" aria-hidden="true">
          <div class="hero-tilt">
            <picture>
              <source srcset="assets/images/hero-mockup.webp" type="image/webp">
              <img class="hero-mockup" src="assets/images/hero-mockup.png" alt="" width="941" height="705" fetchpriority="high" decoding="async">
            </picture>
          </div>
        </div>
      </div>
    </section>

    <!-- ============ 2. FEATURES ============ -->
    <section class="features" id="features">
      <div class="wrap features-wrap">
        <div class="features-intro">
          <h2 class="features-title">
            <span data-i18n="feat.t1">BUILT</span>
            <span data-i18n="feat.t2">FOR BETTER</span>
            <span class="grad-red-orange" data-i18n="feat.t3">Conversations.</span>
          </h2>
          <p class="features-sub" data-i18n="feat.sub">Make information<br>easier to understand<span class="c-p2">!</span></p>
        </div>

        <div class="feature-cards">
          <a class="fcard fcard--light" href="#live-captions">
            <img class="fcard-icon fcard-icon--lg" src="assets/icons/letter-case.svg" alt="" width="50" height="50">
            <span class="fcard-title" data-i18n="feat.c1.title">LIVE<br>CAPTIONS.</span>
            <span class="fcard-tag" data-i18n="feat.c1.tag"><span class="c-gray">Never miss</span><br><span class="c-p1">a word again!</span></span>
          </a>
          <a class="fcard fcard--red" href="#translate">
            <img class="fcard-icon" src="assets/icons/globe.svg" alt="" width="40" height="40">
            <span class="fcard-title" data-i18n="feat.c2.title">TRANSLATE<br>IN REAL TIME.</span>
            <span class="fcard-tag" data-i18n="feat.c2.tag"><span class="c-redd">Removing</span><br><span class="c-white">language barrier</span></span>
          </a>
          <a class="fcard fcard--orange" href="#keep-detail">
            <img class="fcard-icon" src="assets/icons/memo-circle-check.svg" alt="" width="40" height="40">
            <span class="fcard-title" data-i18n="feat.c3.title">KEEP EVERY<br>DETAIL.</span>
            <span class="fcard-tag" data-i18n="feat.c3.tag"><span class="c-orange-l">Documented</span><br><span class="c-white">your voice</span></span>
          </a>
        </div>
      </div>
    </section>

    <!-- ============ 3. LIVE CAPTIONS ============ -->
    <section class="live" id="live-captions">
      <div class="wrap split">
        <div class="split-copy">
          <h2 class="display c-p1" data-i18n="live.title">LIVE<br>CAPTIONS.</h2>
          <p class="accent-64 grad-orange" data-i18n="live.accent">On Your Screen!</p>
          <p class="lead c-black" data-i18n="live.lead">Follow every conversation with real-time captions</p>
        </div>

        <div class="stage-col">
          <div class="caption-stage" id="captionStage">
            <!-- YouTube player (with its own controls) is created here only after Play is clicked -->
            <div class="stage-video" id="stageVideo">
              <img class="stage-logo" src="assets/images/logo.png" alt="Katagonia Live" width="600" height="335" loading="lazy" decoding="async">
            </div>
            <button class="stage-play" id="stagePlay" type="button" aria-label="Play video">
              <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true"><path fill="currentColor" d="M8 5.14v13.72a1 1 0 0 0 1.52.85l10.6-6.86a1 1 0 0 0 0-1.7L9.52 4.29A1 1 0 0 0 8 5.14Z"/></svg>
            </button>
            <div class="caption-bar" aria-live="polite">
              <span class="caption-src" id="captionSrc">Hello, this is Katagonia.Live</span>
              <span class="caption-text" id="captionText">Halo, ini Katagonia.Live</span>
            </div>
          </div>
          <div class="stage-langbar">
            <label for="capLang" data-i18n="live.capLang">Translation language</label>
            <select class="stage-lang" id="capLang"></select>
          </div>
        </div>
      </div>
    </section>

    <!-- ============ 4. TRANSLATE ============ -->
    <section class="translate" id="translate">
      <div class="wrap translate-wrap">
        <!-- Live translator: type or speak, get a translation (styled like the Figma illustration) -->
        <div class="translator" id="translator">
          <div class="tl-head">
            <span class="tl-dots" aria-hidden="true"><i></i><i></i><i></i></span>
            <span class="tl-head-title">INTERPRET / LIVE SESSION</span>
            <span class="tl-live" id="tlLive"><i aria-hidden="true"></i><span id="tlLiveText">READY</span></span>
          </div>

          <div class="tl-pane">
            <div class="tl-row">
              <label class="sr-only" for="tlFrom" data-i18n="tl.from">Translate from</label>
              <select class="tl-select" id="tlFrom"></select>
              <button class="tl-mic" id="tlMic" type="button" aria-pressed="false" aria-label="Speak">
                <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M12 15a3.5 3.5 0 0 0 3.5-3.5v-6a3.5 3.5 0 1 0-7 0v6A3.5 3.5 0 0 0 12 15Zm6-3.5a1 1 0 1 0-2 0 4 4 0 0 1-8 0 1 1 0 1 0-2 0 6 6 0 0 0 5 5.91V20H9a1 1 0 1 0 0 2h6a1 1 0 1 0 0-2h-2v-2.59a6 6 0 0 0 5-5.91Z"/></svg>
                <span class="tl-mic-label" data-i18n="tl.speak">Speak</span>
              </button>
            </div>
            <label class="sr-only" for="tlInput" data-i18n="tl.inputLabel">Text to translate</label>
            <textarea class="tl-input" id="tlInput" maxlength="500" rows="3">Good morning, everyone. Welcome to today's meeting.</textarea>
            <div class="tl-meta">
              <div class="tl-wave" id="tlWave" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div>
              <span class="tl-count" id="tlCount">0/50 words</span>
            </div>
          </div>

          <div class="tl-divider">
            <button class="tl-swap" id="tlSwap" type="button" aria-label="Swap languages">⇅</button>
          </div>

          <div class="tl-pane tl-pane--out">
            <div class="tl-row">
              <label class="sr-only" for="tlTo" data-i18n="tl.to">Translate to</label>
              <select class="tl-select" id="tlTo"></select>
              <span class="tl-state" id="tlState" data-i18n="tl.translated">TRANSLATED</span>
            </div>
            <p class="tl-output" id="tlOutput" aria-live="polite">Selamat pagi semuanya. Selamat datang di rapat hari ini.</p>
            <div class="tl-actions">
              <button class="tl-btn" id="tlListen" type="button" data-i18n="tl.listen">🔊 Listen</button>
              <button class="tl-btn" id="tlCopy" type="button" data-i18n="tl.copy">Copy</button>
            </div>
          </div>

          <div class="tl-foot">
            <span data-i18n="tl.foot">Real-time voice translation</span>
            <span>Powered by MyMemory</span>
          </div>
        </div>
        <div class="translate-copy">
          <h2 class="translate-title" data-i18n="tr.title">TRANSLATE<br><span class="c-orange-text">IN REAL TIME.</span></h2>
          <p class="translate-lead" data-i18n="tr.lead">Instant voice-to-text translation for seamless global conversations.</p>
        </div>
      </div>
    </section>

    <!-- ============ 5. KEEP DETAIL ============ -->
    <section class="keep" id="keep-detail">
      <div class="wrap split">
        <div class="split-copy keep-copy">
          <h2 class="display c-white" data-i18n="keep.title">KEEP<br>EVERY DETAIL.</h2>
          <p class="accent-48 c-p2" data-i18n="keep.accent">Documented Your <br>Voice</p>
          <p class="lead c-white keep-lead" data-i18n="keep.lead">Transform your recordings into organized documents</p>
        </div>

        <div class="recorder" id="recorder">
          <div class="recorder-head">
            <h3 class="recorder-title" data-i18n="keep.hello">Say hello!</h3>
            <button class="rec-mic" id="recMic" type="button" aria-pressed="false" aria-label="Start recording">
              <img src="assets/icons/circle-microphone.svg" alt="" width="60" height="60">
            </button>
          </div>
          <div class="recorder-body">
            <img class="rec-caret" src="assets/icons/cursor-line.svg" alt="" width="53" height="4" aria-hidden="true">
            <label class="sr-only" for="recText" data-i18n="keep.label">Your notes</label>
            <textarea class="rec-text" id="recText" spellcheck="false"></textarea>
            <p class="rec-status" id="recStatus" aria-live="polite"></p>
            <button class="rec-download" id="recDownload" type="button" aria-label="Download as .txt">
              <img src="assets/icons/file-download.svg" alt="" width="50" height="50">
            </button>
          </div>
        </div>
      </div>
    </section>

    <!-- ============ 6. USE CASES ============ -->
    <section class="usecase grid-surface grid-surface--wide" id="use-cases">
      <div class="wrap">

        <h2 class="uc-title">
          <span class="uc-big" data-i18n="uc.title">SO USEFUL</span>
          <span class="uc-sub" data-i18n="uc.sub">Wherever ideas Happen.</span>
        </h2>

        <ul class="uc-grid">
          <li class="uc-card"><img src="assets/icons/conferences.svg" alt="" width="50" height="50"><span class="uc-label" data-i18n="uc.1">CONFERENCE</span></li>
          <li class="uc-card"><img src="assets/icons/business.svg" alt="" width="50" height="50"><span class="uc-label" data-i18n="uc.2">BUSINESS<br>MEETING</span></li>
          <li class="uc-card"><img src="assets/icons/interview.svg" alt="" width="50" height="50"><span class="uc-label" data-i18n="uc.3">INTERVIEWS</span></li>
          <li class="uc-card"><img src="assets/icons/talk-show.svg" alt="" width="50" height="50"><span class="uc-label" data-i18n="uc.4">TALK SHOW &amp;<br>PODCAST</span></li>
          <li class="uc-card"><img src="assets/icons/webinars.svg" alt="" width="50" height="50"><span class="uc-label" data-i18n="uc.5">WEBINARS</span></li>
          <li class="uc-card"><img src="assets/icons/classes.svg" alt="" width="50" height="50"><span class="uc-label" data-i18n="uc.6">CLASSES AND LECTURES</span></li>
          <li class="uc-card"><img src="assets/icons/workshops.svg" alt="" width="50" height="50"><span class="uc-label" data-i18n="uc.7">WORKSHOPS</span></li>
          <li class="uc-card"><img src="assets/icons/international.svg" alt="" width="50" height="50"><span class="uc-label uc-label--sm" data-i18n="uc.8">INTERNATIONAL EVENTS</span></li>
          <li class="uc-card"><img src="assets/icons/networking.svg" alt="" width="50" height="50"><span class="uc-label" data-i18n="uc.9">NETWORKING EVENTS</span></li>
          <li class="uc-card"><img src="assets/icons/public.svg" alt="" width="50" height="50"><span class="uc-label" data-i18n="uc.10">PUBLIC<br>DISCUSSIONS</span></li>
        </ul>
      </div>
    </section>

    <!-- ============ 7. FAQ ============ -->
    <section class="faq" id="faq">
      <div class="wrap faq-wrap">
        <div class="faq-intro">
          <h2 class="faq-title">
            <span class="faq-big" data-i18n="faq.title">GOOD TO KNOW!</span>
            <span class="faq-sub" data-i18n="faq.sub">A few helpful things to know before using</span>
          </h2>
          <div class="contact-card" id="contact">
            <p class="contact-title" data-i18n="faq.c.title">Still have a question?</p>
            <p class="contact-text" data-i18n="faq.c.text">Tell us what you’re planning and we’ll help you find the right setup.</p>
            <a class="pill pill--primary" href="mailto:" id="contactBtn" data-i18n="faq.c.btn">Contact us &nbsp;↗</a>
          </div>
        </div>

        <div class="faq-main">
          <div class="faq-tabs" role="tablist" aria-label="FAQ categories">
            <button class="faq-tab is-active" role="tab" aria-selected="true" data-cat="general" data-i18n="faq.cat.general">General</button>
            <button class="faq-tab" role="tab" aria-selected="false" data-cat="language" data-i18n="faq.cat.language">Language &amp; Translations</button>
            <button class="faq-tab" role="tab" aria-selected="false" data-cat="technical" data-i18n="faq.cat.technical">Technical</button>
            <button class="faq-tab" role="tab" aria-selected="false" data-cat="pricing" data-i18n="faq.cat.pricing">Pricing</button>
          </div>
          <div class="accordion" id="accordion"><!-- rendered by script.js --></div>
        </div>
      </div>
    </section>

    <!-- ============ 8. PRICING ============ -->
    <section class="pricing" id="pricing">
      <div class="wrap pricing-wrap">
        <h2 class="pricing-title" data-i18n="price.title"><span class="c-p2">RIGHT PLAN</span> FOR EVERY WORD!</h2>

        <div class="pricing-controls">
          <div class="seg" role="group" aria-label="Billing period">
            <button class="seg-btn" type="button" data-period="annual" aria-pressed="false" data-i18n="price.annual">Annual</button>
            <button class="seg-btn is-active" type="button" data-period="monthly" aria-pressed="true" data-i18n="price.monthly">Monthly</button>
          </div>
          <div class="seg" role="group" aria-label="Currency">
            <button class="seg-btn is-active" type="button" data-currency="IDR" aria-pressed="true">IDR</button>
            <button class="seg-btn" type="button" data-currency="USD" aria-pressed="false">USD</button>
          </div>
        </div>

        <div class="plans">
          <article class="plan">
            <div class="plan-details">
              <div class="plan-aud"><span data-i18n="price.s.aud">SINGLE EVENTS</span></div>
              <h3 class="plan-name" data-i18n="price.s.name">Starter</h3>
              <p class="plan-desc" data-i18n="price.s.desc">For small events taking their first step with live captions.</p>
              <div class="plan-price"><span class="plan-amount" data-plan="starter">Rp 299k</span><span class="plan-period" data-period-label>/ month</span></div>
              <hr class="plan-divider">
              <ul class="plan-features">
                <li data-i18n="price.s.f1">Live captions</li>
                <li data-i18n="price.s.f2">Session transcripts</li>
                <li data-i18n="price.s.f3">Single-event workflow</li>
              </ul>
            </div>
            <a class="plan-btn" href="register.php" data-i18n="price.s.btn">Choose Starter &nbsp;↗</a>
          </article>

          <article class="plan plan--featured">
            <div class="plan-details">
              <div class="plan-aud"><span data-i18n="price.p.aud">RECURRING EVENTS</span><span class="badge" data-i18n="price.p.badge">Featured</span></div>
              <h3 class="plan-name">Pro</h3>
              <p class="plan-desc" data-i18n="price.p.desc">For event teams reaching audiences in more than one language.</p>
              <div class="plan-price"><span class="plan-amount" data-plan="pro">Rp 899k</span><span class="plan-period" data-period-label>/ month</span></div>
              <hr class="plan-divider">
              <ul class="plan-features">
                <li data-i18n="price.p.f1">Everything in Starter</li>
                <li data-i18n="price.p.f2">Real-time translation</li>
                <li data-i18n="price.p.f3">Multilingual event workflow</li>
              </ul>
            </div>
            <a class="plan-btn plan-btn--filled" href="register.php" data-i18n="price.p.btn">Choose Pro &nbsp;↗</a>
          </article>

          <article class="plan">
            <div class="plan-details">
              <div class="plan-aud"><span data-i18n="price.e.aud">LARGE EVENTS</span></div>
              <h3 class="plan-name" data-i18n="price.e.name">Enterprise</h3>
              <p class="plan-desc" data-i18n="price.e.desc">For organizations planning larger or more complex events.</p>
              <div class="plan-price"><span class="plan-amount" data-i18n="price.e.price">Custom</span></div>
              <hr class="plan-divider">
              <ul class="plan-features">
                <li data-i18n="price.e.f1">Everything in Pro</li>
                <li data-i18n="price.e.f2">Tailored event setup</li>
                <li data-i18n="price.e.f3">Dedicated coordination</li>
              </ul>
            </div>
            <a class="plan-btn" href="#contact" data-i18n="price.e.btn">Contact sales &nbsp;↗</a>
          </article>
        </div>

        <p class="pricing-note">
          <strong data-i18n="price.note.b">Need help deciding?</strong>
          <span data-i18n="price.note">Tell us about your event and we’ll help you compare the options.</span>
        </p>
      </div>
    </section>
  </main>

  <!-- ============ 9. FOOTER ============ -->
  <footer class="footer grid-surface grid-surface--wide">
    <div class="wrap footer-wrap">

      <nav class="footer-links" aria-label="Footer">
        <a href="#features" data-i18n="nav.service">Service</a>
        <a href="#use-cases" data-i18n="nav.solutions">Solutions</a>
        <a href="#pricing" data-i18n="nav.pricing">Pricing</a>
        <a href="#contact" data-i18n="nav.contact">Contact Us</a>
      </nav>

      <div class="footer-side">
        <img class="footer-logo" src="assets/images/logo.png" alt="Katagonia" width="282" height="158" loading="lazy">
        <button class="back-top" id="backTop" type="button">
          <span data-i18n="footer.top">Back to top</span>
          <img src="assets/icons/angle-small-up.svg" alt="" width="50" height="50">
        </button>
      </div>
    </div>
    <div class="footer-bar"><p>©2026 Katagonia</p></div>
  </footer>

  <div class="toast" id="toast" role="status" aria-live="polite"></div>

  <script src="https://cdn.jsdelivr.net/npm/lenis@1.3.30/dist/lenis.min.js"></script>
  <script src="<?= asset('captions.js') ?>"></script>
  <script src="<?= asset('script.js') ?>"></script>
</body>
</html>
