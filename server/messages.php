<?php
// Teks pesan (bahasa Inggris). Terjemahan Indonesia ada di web/auth.js
// (halaman login/daftar, dipilih lewat atribut data-key pada HTML) dan
// di web/script.js (toast di beranda, lewat body[data-flash]).
return [
    'required'    => 'This field is required.',
    'name'        => 'Please enter your name (at least 2 characters).',
    'email'       => 'Enter a valid email address.',
    'password'    => 'Use at least 8 characters, with letters and numbers.',
    'passwordLong' => 'Password is too long (max 72 bytes).',
    'confirm'     => "Passwords don't match.",
    'terms'       => 'Please accept the terms to continue.',
    'exists'      => 'An account with this email already exists. Try logging in.',
    'wrong'       => 'Email or password is incorrect.',
    'rateLimited' => 'Too many attempts. Please try again later.',
    'server'      => 'Something went wrong on our side. Please try again.',
    'csrf'        => 'Your session expired. Please try again.',
    'pleaseLogin' => 'Your account is ready. Please log in.',
    'welcome'     => 'Logged in! Welcome back.',
    'loggedOut'   => 'You have been logged out.',
];
