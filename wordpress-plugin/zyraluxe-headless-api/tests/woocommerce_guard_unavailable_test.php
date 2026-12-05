<?php
declare(strict_types=1);

// Run: php wordpress-plugin/zyraluxe-headless-api/tests/woocommerce_guard_unavailable_test.php
// Stubbed test: intentionally omits WooCommerce functions/classes to simulate unavailable WC.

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
class WP_REST_Response {
    public $data; public $status;
    public function __construct($data = null, $status = 200) { $this->data = $data; $this->status = $status; }
}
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

// Intentionally DO NOT define: wc_create_order, wc_get_order, wc_get_orders, wc_get_product, WC_Order.

require_once __DIR__ . '/../zyraluxe-headless-api.php';

function assert_true($cond, $msg) { if (!$cond) { fwrite(STDERR, "FAIL: $msg\n"); exit(1); } echo "PASS: $msg\n"; }
function assert_is_wp_error($v, $msg) { assert_true($v instanceof WP_Error, $msg . ' (is WP_Error)'); }
function assert_error($v, $expected_code, $expected_status, $msg) {
    assert_is_wp_error($v, $msg);
    assert_true($v->get_error_code() === $expected_code, $msg . " code={$expected_code}");
    $data = $v->get_error_data();
    $status = is_array($data) ? ($data['status'] ?? null) : null;
    assert_true($status === $expected_status, $msg . " status={$expected_status}");
    assert_true(strpos($v->get_error_message(), 'WooCommerce') !== false, $msg . ' safe message');
    assert_true(strpos(strtolower($v->get_error_message()), 'fatal') === false, $msg . ' no fatal details');
}

function call_private_static(string $method, array $args = []) {
    $ref = new ReflectionMethod('Zyra_Luxe_Headless_API', $method);
    $ref->setAccessible(true);
    return $ref->invokeArgs(null, $args);
}

// require_woocommerce() should fail closed when WC functions are missing.
$err = call_private_static('require_woocommerce');
assert_error($err, 'zyra_woocommerce_unavailable', 503, 'require_woocommerce unavailable');

// make_order() should propagate guard error (no WC order operations).
$make = call_private_static('make_order', [[
    'items' => [['product_id' => 1, 'quantity' => 1]],
    'billing' => ['email' => 'a@example.com'],
]]);
assert_error($make, 'zyra_woocommerce_unavailable', 503, 'make_order propagates guard');

// guest_order() should propagate guard error.
$guest = Zyra_Luxe_Headless_API::guest_order(new WP_REST_Request(['order_id' => 1, 'access_token' => 'tok']));
assert_error($guest, 'zyra_woocommerce_unavailable', 503, 'guest_order propagates guard');

echo "ALL PASS\n";
