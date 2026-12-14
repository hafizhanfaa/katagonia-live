<?php
require __DIR__ . '/../../server/lib.php';

guard('POST', 'logout', 30, 60);
destroy_session();
json_out(200, ['ok' => true]);
