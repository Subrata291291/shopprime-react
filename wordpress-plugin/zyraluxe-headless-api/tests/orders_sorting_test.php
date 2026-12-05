<?php
declare(strict_types=1);

// Run: php wordpress-plugin/zyraluxe-headless-api/tests/orders_sorting_test.php
// Stubbed test for orders_for_user() null-date sorting safety.

define('ABSPATH', __DIR__);
const DAY_IN_SECONDS = 86400;
const MINUTE_IN_SECONDS = 60;

class WP_Error {
    public $code; public $message; public $data;
    public function __construct($code = '', $message = '', $data = []) { $this->code=$code; $this->message=$message; $this->data=$data; }
    public function get_error_code() { return $this->code; }
    public function get_error_message() { return $this->message; }
    public function get_error_data() { return $this->data; }
}
class WP_User {
    public $ID;
    public $user_email;
    public function __construct($id, $email = 'user@example.com') { $this->ID = $id; $this->user_email = $email; }
}
class WP_REST_Request {
    private array $params; private array $headers; private string $body; private array $json;
    public function __construct(array $params = [], array $headers = [], string $body = '', array $json = []) { $this->params=$params; $this->headers=$headers; $this->body=$body; $this->json=$json; }
    public function get_param($key) { return $this->params[$key] ?? null; }
    public function get_header($key) { return $this->headers[strtolower($key)] ?? ''; }
    public function get_body() { return $this->body; }
    public function get_json_params() { return $this->json; }
    public function offsetGet($key) { return $this->params[$key] ?? null; }
    public function offsetExists($key) { return isset($this->params[$key]); }
}
class WP_REST_Response { public $data; public $status; public function __construct($data = null, $status = 200) { $this->data=$data; $this->status=$status; } }
class WP_REST_Server { const READABLE='GET'; const CREATABLE='POST'; const EDITABLE='PUT, PATCH'; const DELETABLE='DELETE'; }

function add_action(...$args) {}
function add_filter(...$args) { return $args[1] ?? null; }
function register_rest_route(...$args) {}
function apply_filters($name, $value) { return $value; }
function esc_url_raw($v) { return $v; }
function wp_unslash($v) { return $v; }
function sanitize_text_field($v) { return is_scalar($v) ? trim((string)$v) : ''; }
function sanitize_key($v) { return strtolower(trim((string)$v)); }
function sanitize_email($v) { return trim((string)$v); }
function absint($v) { return abs((int)$v); }
function get_option($name, $default = []) { return $default; }
function get_bloginfo($name) { return 'Zyraluxe'; }
function wp_salt($v='auth') { return 'test-salt'; }
function get_user_meta($user_id, $key, $single=false) { return $single ? '' : []; }
function update_user_meta($user_id, $key, $value) {}
function get_users($args) { return []; }
function get_user_by($field, $value) { return null; }
function wp_set_current_user($id) {}
function is_email($v) { return strpos((string)$v,'@') !== false; }
function wp_generate_password($len=12,$special=true,$extra=false){ return 'pass'; }
function wp_generate_uuid4(){ return 'uuid'; }
function wp_remote_post($url,$args){ return ['code'=>200,'body'=>'{}']; }
function wp_remote_retrieve_body($r){ return $r['body'] ?? ''; }
function wp_remote_retrieve_response_code($r){ return $r['code'] ?? 200; }
function is_wp_error($v){ return $v instanceof WP_Error; }
function getallheaders(){ return []; }
function wp_parse_url($url, $component = -1) { return parse_url($url, $component); }
function wp_check_password($p,$h,$u=0){ return false; }
function wp_set_password($p,$u){ }
function wp_update_user($a){ return 1; }
function wp_insert_user($a){ return 1; }
function wp_hash_password($p){ return 'hashed'; }
function get_userdata($id){ return null; }
function wp_get_current_user(){ return (object)['ID'=>0]; }
function current_time($type='mysql'){ return time(); }

class FakeDate {
    private int $ts;
    public function __construct(int $ts) { $this->ts = $ts; }
    public function getTimestamp() { return $this->ts; }
    public function date($fmt) { return gmdate($fmt, $this->ts); }
}

class WC_Order {
    public int $id;
    public $created;
    public string $status = 'pending';
    public string $currency = 'INR';
    public string $total = '100.00';
    public string $billing_email = 'user@example.com';
    public int $customer_id = 7;
    public array $meta = [];
    public function __construct($id, $created) { $this->id = $id; $this->created = $created; }
    public function get_id(){ return $this->id; }
    public function get_date_created(){ return $this->created; }
    public function get_date_modified(){ return $this->created; }
    public function get_date_paid(){ return null; }
    public function get_status(){ return $this->status; }
    public function get_currency(){ return $this->currency; }
    public function get_total(){ return $this->total; }
    public function get_total_tax(){ return '0'; }
    public function get_shipping_total(){ return '0'; }
    public function get_order_number(){ return (string)$this->id; }
    public function get_items(){ return []; }
    public function get_checkout_payment_url(){ return 'https://example.com/pay'; }
    public function get_payment_method(){ return 'razorpay'; }
    public function get_payment_method_title(){ return 'Razorpay'; }
    public function get_transaction_id(){ return ''; }
    public function get_meta($key){ return $this->meta[$key] ?? ''; }
    public function get_billing_email(){ return $this->billing_email; }
    public function get_customer_id(){ return $this->customer_id; }
    public function get_user_id(){ return $this->customer_id; }
}

$TEST_ORDERS_BY_CUSTOMER = [];
$TEST_ORDERS_BY_EMAIL = [];
function wc_create_order(){ return new WC_Order(0, null); }
function wc_get_order($id){ return null; }
function wc_get_orders($args=[]){
    global $TEST_ORDERS_BY_CUSTOMER, $TEST_ORDERS_BY_EMAIL;
    if (isset($args['customer_id'])) return $TEST_ORDERS_BY_CUSTOMER;
    if (isset($args['billing_email'])) return $TEST_ORDERS_BY_EMAIL;
    return [];
}
function wc_get_product($id){ return false; }

require_once __DIR__ . '/../zyraluxe-headless-api.php';

function assert_true($cond, $msg) { if (!$cond) { fwrite(STDERR, "FAIL: $msg\n"); exit(1); } echo "PASS: $msg\n"; }

function call_private_static(string $method, array $args = []) {
    $ref = new ReflectionMethod('Zyra_Luxe_Headless_API', $method);
    $ref->setAccessible(true);
    return $ref->invokeArgs(null, $args);
}

function ids(array $orders): array {
    return array_map(static fn($o) => $o->get_id(), $orders);
}

// 1) Valid dates sort newest first.
$TEST_ORDERS_BY_CUSTOMER = [
    new WC_Order(10, new FakeDate(1000)),
    new WC_Order(11, new FakeDate(3000)),
    new WC_Order(12, new FakeDate(2000)),
];
$TEST_ORDERS_BY_EMAIL = [];
$sorted = call_private_static('orders_for_user', [new WP_User(7, 'user@example.com')]);
assert_true(ids($sorted) === [11, 12, 10], 'valid dates sort newest first');

// 2) Null date does not cause a fatal error and sorts after valid dates.
$TEST_ORDERS_BY_CUSTOMER = [
    new WC_Order(20, null),
    new WC_Order(21, new FakeDate(5000)),
];
$TEST_ORDERS_BY_EMAIL = [];
$sorted = call_private_static('orders_for_user', [new WP_User(7, 'user@example.com')]);
assert_true(ids($sorted) === [21, 20], 'null date does not fatal and sorts after valid date');

// 3) Multiple null-date orders handled deterministically (tie-breaker by order ID desc).
$TEST_ORDERS_BY_CUSTOMER = [
    new WC_Order(30, null),
    new WC_Order(32, null),
    new WC_Order(31, null),
];
$TEST_ORDERS_BY_EMAIL = [];
$sorted = call_private_static('orders_for_user', [new WP_User(7, 'user@example.com')]);
assert_true(ids($sorted) === [32, 31, 30], 'multiple null-date orders deterministic by id desc');

// 4) Equal timestamps use documented tie-breaker (order ID desc).
$TEST_ORDERS_BY_CUSTOMER = [
    new WC_Order(40, new FakeDate(9000)),
    new WC_Order(42, new FakeDate(9000)),
    new WC_Order(41, new FakeDate(9000)),
];
$TEST_ORDERS_BY_EMAIL = [];
$sorted = call_private_static('orders_for_user', [new WP_User(7, 'user@example.com')]);
assert_true(ids($sorted) === [42, 41, 40], 'equal timestamps tie-break by order id desc');

// 5) Existing order response mapping remains intact.
$order = new WC_Order(55, new FakeDate(1700000000));
$order->status = 'processing';
$order->currency = 'INR';
$order->total = '123.45';
$order->meta['_zyra_headless_payment_token'] = 'ptok';
$response = call_private_static('order_response', [$order, true, false]);
assert_true($response['id'] === 55, 'order response id intact');
assert_true($response['number'] === '55', 'order response number intact');
assert_true($response['status'] === 'processing', 'order response status intact');
assert_true($response['currency'] === 'INR', 'order response currency intact');
assert_true($response['total'] === '123.45', 'order response total intact');
assert_true($response['payment_token'] === 'ptok', 'order response payment token intact');
assert_true($response['date_created'] !== '', 'order response date_created intact');

// 6) Customer order ownership filtering remains intact.
$owned = new WC_Order(60, new FakeDate(100));
$owned->customer_id = 7;
$owned->billing_email = 'user@example.com';
$not_owned = new WC_Order(61, new FakeDate(200));
$not_owned->customer_id = 999;
$not_owned->billing_email = 'other@example.com';
$TEST_ORDERS_BY_CUSTOMER = [$owned, $not_owned];
$TEST_ORDERS_BY_EMAIL = [];
$list = call_private_static('orders_for_user', [new WP_User(7, 'user@example.com')]);
$filtered = array_values(array_filter($list, static fn($o) => call_private_static('order_belongs_to_user', [$o, new WP_User(7, 'user@example.com')])));
assert_true(ids($filtered) === [60], 'ownership filtering excludes other customer orders');

echo "ALL PASS\n";
