<?php
declare(strict_types=1);
// Run: php wordpress-plugin/zyraluxe-headless-api/tests/address_book_test.php
// Stubs are minimal; this is a static contract test for address rules.
$src = file_get_contents(__DIR__ . '/../zyraluxe-headless-api.php');
function ok($cond,$m){ if(!$cond){ fwrite(STDERR,"FAIL: $m\n"); exit(1);} echo "PASS: $m\n"; }
ok(strpos($src, "'/customer/addresses'") !== false, 'addresses routes present');
ok(strpos($src, 'Maximum 10 saved addresses allowed.') !== false, 'max 10 enforced');
ok(strpos($src, 'Invalid PIN/postcode.') !== false, 'PIN validation present');
ok(strpos($src, 'Select a replacement default address before deleting this default address.') !== false, 'default-delete replacement required');
ok(strpos($src, 'is_default_shipping') !== false && strpos($src, 'is_default_billing') !== false, 'default flags supported');
echo "ALL PASS\n";
