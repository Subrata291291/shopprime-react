<?php
declare(strict_types=1);

// Minimal WP/WooCommerce stubs for isolated reconciliation tests.
// Run: php wordpress-plugin/zyraluxe-headless-api/tests/payment_reconciliation_test.php

define('ABSPATH', __DIR__);
const DAY_IN_SECONDS = 86400;
const MINUTE_IN_SECONDS = 60;

class WP_Error {
    public $code; public $message; public $data;
    public function __construct($code = '', $message = '', $data = []) { $this->code=$code; $this->message=$message; $this->data=$data; }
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
class WP_REST_Server { const READABLE='GET'; const CREATABLE='POST'; const EDITABLE='PUT, PATCH'; }

function add_action(...$args) {}
function add_filter(...$args) { return $args[1] ?? null; }
function register_rest_route(...$args) {}
function apply_filters($name, $value) { return $value; }
function esc_url_raw($v) { return $v; }
function wp_unslash($v) { return $v; }
function sanitize_text_field($v) { return trim((string)$v); }
function sanitize_key($v) { return strtolower(trim((string)$v)); }
function sanitize_email($v) { return trim((string)$v); }
function absint($v) { return abs((int)$v); }
function get_option($name, $default = []) { global $TEST_OPTIONS; return $TEST_OPTIONS[$name] ?? $default; }
function get_bloginfo($name) { return 'Zyraluxe'; }
function wp_salt($v='auth') { return 'test-salt'; }
function get_user_meta($user_id, $key, $single=false) { global $TEST_USER_META; return $TEST_USER_META[$user_id][$key] ?? ($single ? '' : []); }
function update_user_meta($user_id, $key, $value) { global $TEST_USER_META; $TEST_USER_META[$user_id][$key] = $value; }
function get_users($args) { return []; }
function get_user_by($field, $value) { return null; }
function wp_set_current_user($id) {}
function is_email($v) { return strpos($v,'@') !== false; }
function wp_generate_password($len=12,$special=true,$extra=false){ return rtrim(strtr(base64_encode(random_bytes($len)), '+/', '-_'), '='); }
function wp_generate_uuid4(){ return 'uuid'; }
function wp_remote_post($url,$args){ global $TEST_REMOTE_POST; return $TEST_REMOTE_POST; }
function wp_remote_retrieve_body($r){ return $r['body'] ?? ''; }
function wp_remote_retrieve_response_code($r){ return $r['code'] ?? 200; }
function is_wp_error($v){ return $v instanceof WP_Error; }
function wc_get_orders($args){ global $TEST_ORDERS; $id = $args['meta_value'] ?? null; if ($id && isset($TEST_ORDERS_BY_RZP[$id])) return [$TEST_ORDERS_BY_RZP[$id]]; return []; }
function wc_get_order($id){ global $TEST_ORDERS; return $TEST_ORDERS[$id] ?? null; }
function wc_create_order(){ return null; }

class WC_Order_Item_Shipping { public function set_method_title($v){} public function set_method_id($v){} public function set_total($v){} }
class WC_Order {
    public int $id; public array $meta = []; public bool $paid = false; public string $status='pending'; public float $total = 500.00; public string $currency='INR';
    public function __construct($id){ $this->id=$id; }
    public function get_id(){ return $this->id; }
    public function get_order_number(){ return (string)$this->id; }
    public function get_total(){ return $this->total; }
    public function get_currency(){ return $this->currency; }
    public function get_meta($key){ return $this->meta[$key] ?? ''; }
    public function update_meta_data($key,$value){ $this->meta[$key]=$value; }
    public function save(){}
    public function is_paid(){ return $this->paid; }
    public function payment_complete($id=''){ $this->paid=true; $this->status='processing'; $this->meta['_transaction_id']=$id; }
    public function add_order_note($note){}
    public function get_status(){ return $this->status; }
    public function get_items(){ return []; }
    public function get_billing_first_name(){ return 'A'; }
    public function get_billing_last_name(){ return 'B'; }
    public function get_billing_email(){ return 'a@example.com'; }
    public function get_billing_phone(){ return '9999999999'; }
    public function get_checkout_payment_url(){ return 'https://example.com/pay'; }
}

require_once __DIR__ . '/../zyraluxe-headless-api.php';

function assert_true($cond, $msg) { if (!$cond) { fwrite(STDERR, "FAIL: $msg\n"); exit(1); } echo "PASS: $msg\n"; }

global $TEST_OPTIONS, $TEST_ORDERS, $TEST_ORDERS_BY_RZP;
$TEST_OPTIONS = ['woocommerce_razorpay_settings' => ['webhook_secret' => 'whsec_test', 'key_id'=>'rzp_test', 'key_secret'=>'secret']];
$order = new WC_Order(101);
$order->update_meta_data('_zyra_razorpay_order_id', 'order_abc');
$order->update_meta_data('_zyra_headless_payment_token', 'paytok');
$TEST_ORDERS = [101 => $order];
$TEST_ORDERS_BY_RZP = ['order_abc' => $order];

$payload = [
  'event' => 'payment.captured',
  'id' => 'evt_1',
  'payload' => ['payment' => ['entity' => ['id'=>'pay_1','order_id'=>'order_abc','amount'=>50000,'currency'=>'INR','status'=>'captured']]]
];
$raw = json_encode($payload);
$sig = hash_hmac('sha256', $raw, 'whsec_test');
$req = new WP_REST_Request([], ['x-razorpay-signature' => $sig], $raw, $payload);
$res = Zyra_Luxe_Headless_API::razorpay_webhook($req);
assert_true(is_array($res) && !empty($res['success']), 'captured webhook marks success');
assert_true($order->is_paid(), 'order marked paid');
assert_true($order->get_meta('_zyra_razorpay_payment_id') === 'pay_1', 'payment id stored');

// Duplicate event
$res2 = Zyra_Luxe_Headless_API::razorpay_webhook($req);
assert_true(!empty($res2['idempotent']), 'duplicate event is idempotent');

// Failed event after paid should not downgrade
$payloadFail = $payload; $payloadFail['event']='payment.failed'; $payloadFail['id']='evt_2'; $payloadFail['payload']['payment']['entity']['id']='pay_fail';
$rawFail = json_encode($payloadFail); $sigFail = hash_hmac('sha256', $rawFail, 'whsec_test');
$res3 = Zyra_Luxe_Headless_API::razorpay_webhook(new WP_REST_Request([], ['x-razorpay-signature'=>$sigFail], $rawFail, $payloadFail));
assert_true($order->is_paid(), 'failed event does not downgrade paid order');
assert_true(!empty($res3['ignored']), 'failed-after-paid ignored');

// Bad signature
$bad = Zyra_Luxe_Headless_API::razorpay_webhook(new WP_REST_Request([], ['x-razorpay-signature'=>'bad'], $raw, $payload));
assert_true($bad instanceof WP_Error, 'bad signature rejected');

echo "ALL PASS\n";
