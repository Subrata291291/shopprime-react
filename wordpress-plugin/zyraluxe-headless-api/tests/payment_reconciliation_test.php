<?php
declare(strict_types=1);

// Minimal WP/WooCommerce stubs for isolated reconciliation tests.
// Run: php wordpress-plugin/zyraluxe-headless-api/tests/payment_reconciliation_test.php
// NOTE: This is a stubbed single-process test. It simulates lock/concurrency scenarios;
// it does NOT prove real MySQL concurrency behavior.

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
function wp_generate_password($len=12,$special=true,$extra=false){ return rtrim(strtr(base64_encode(random_bytes(max(4,$len))), '+/', '-_'), '='); }
function wp_generate_uuid4(){ return 'uuid'; }
function wp_remote_post($url,$args){ global $TEST_REMOTE_POST, $TEST_REMOTE_POST_COUNT; $TEST_REMOTE_POST_COUNT++; return $TEST_REMOTE_POST; }
function wp_remote_retrieve_body($r){ return $r['body'] ?? ''; }
function wp_remote_retrieve_response_code($r){ return $r['code'] ?? 200; }
function is_wp_error($v){ return $v instanceof WP_Error; }
function wc_get_orders($args){ global $TEST_ORDERS_BY_RZP; $id = $args['meta_value'] ?? null; if ($id && isset($TEST_ORDERS_BY_RZP[$id])) return [$TEST_ORDERS_BY_RZP[$id]]; return []; }
function wc_get_order($id){ global $TEST_ORDERS, $TEST_WC_GET_ORDER_SEQ; if (isset($TEST_WC_GET_ORDER_SEQ[$id]) && count($TEST_WC_GET_ORDER_SEQ[$id]) > 0) { return array_shift($TEST_WC_GET_ORDER_SEQ[$id]); } return $TEST_ORDERS[$id] ?? null; }
function wc_create_order(){ return null; }

class FakeWPDB {
    public $lock_calls = [];
    public $release_calls = [];
    public $get_lock_result = '1';
    public $release_lock_result = '1';
    public function prepare($sql, ...$args) { return ['sql'=>$sql,'args'=>$args]; }
    public function get_var($query) {
        $sql = is_array($query) ? $query['sql'] : (string)$query;
        $args = is_array($query) ? $query['args'] : [];
        if (strpos($sql, 'GET_LOCK') !== false) { $this->lock_calls[] = $args; return $this->get_lock_result; }
        if (strpos($sql, 'RELEASE_LOCK') !== false) { $this->release_calls[] = $args; return $this->release_lock_result; }
        return null;
    }
}

class WC_Order_Item_Shipping { public function set_method_title($v){} public function set_method_id($v){} public function set_total($v){} }
class WC_Order {
    public int $id; public array $meta = []; public bool $paid = false; public string $status='pending'; public float $total = 500.00; public string $currency='INR';
    public array $notes = []; public int $saves = 0; public int $payment_complete_calls = 0;
    public function __construct($id){ $this->id=$id; }
    public function get_id(){ return $this->id; }
    public function get_order_number(){ return (string)$this->id; }
    public function get_total(){ return $this->total; }
    public function get_currency(){ return $this->currency; }
    public function get_meta($key){ return $this->meta[$key] ?? ''; }
    public function update_meta_data($key,$value){ $this->meta[$key]=$value; }
    public function save(){ $this->saves++; }
    public function is_paid(){ return $this->paid; }
    public function payment_complete($id=''){ $this->paid=true; $this->status='processing'; $this->meta['_transaction_id']=$id; $this->payment_complete_calls++; }
    public function add_order_note($note){ $this->notes[] = $note; }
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

function reset_env() {
    global $TEST_OPTIONS, $TEST_ORDERS, $TEST_ORDERS_BY_RZP, $TEST_USER_META, $TEST_REMOTE_POST, $TEST_REMOTE_POST_COUNT, $TEST_WC_GET_ORDER_SEQ, $wpdb;
    $TEST_OPTIONS = ['woocommerce_razorpay_settings' => ['webhook_secret' => 'whsec_test', 'key_id'=>'rzp_test', 'key_secret'=>'secret']];
    $TEST_ORDERS = [];
    $TEST_ORDERS_BY_RZP = [];
    $TEST_USER_META = [];
    $TEST_REMOTE_POST = ['code'=>200,'body'=>json_encode(['id'=>'order_new','amount'=>50000,'currency'=>'INR'])];
    $TEST_REMOTE_POST_COUNT = 0;
    $TEST_WC_GET_ORDER_SEQ = [];
    $wpdb = new FakeWPDB();
}

global $TEST_OPTIONS, $TEST_ORDERS, $TEST_ORDERS_BY_RZP, $TEST_USER_META, $TEST_REMOTE_POST, $TEST_REMOTE_POST_COUNT, $TEST_WC_GET_ORDER_SEQ, $wpdb;

// --- Webhook baseline (existing behavior) ---
reset_env();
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
assert_true(count($wpdb->lock_calls) === 1, 'webhook acquires lock');
assert_true(count($wpdb->release_calls) === 1, 'webhook releases lock');

// Duplicate event (simulated sequential duplicate delivery)
$res2 = Zyra_Luxe_Headless_API::razorpay_webhook($req);
assert_true(!empty($res2['idempotent']), 'duplicate event is idempotent');
assert_true(count($wpdb->release_calls) === 2, 'duplicate event still releases lock');

// Failed event after paid should not downgrade
$payloadFail = $payload; $payloadFail['event']='payment.failed'; $payloadFail['id']='evt_2'; $payloadFail['payload']['payment']['entity']['id']='pay_fail';
$rawFail = json_encode($payloadFail); $sigFail = hash_hmac('sha256', $rawFail, 'whsec_test');
$res3 = Zyra_Luxe_Headless_API::razorpay_webhook(new WP_REST_Request([], ['x-razorpay-signature'=>$sigFail], $rawFail, $payloadFail));
assert_true($order->is_paid(), 'failed event does not downgrade paid order');
assert_true(!empty($res3['ignored']), 'failed-after-paid ignored');

// Bad signature
$bad = Zyra_Luxe_Headless_API::razorpay_webhook(new WP_REST_Request([], ['x-razorpay-signature'=>'bad'], $raw, $payload));
assert_true($bad instanceof WP_Error, 'bad signature rejected');
// --- Lock timeout (simulated contention) ---
reset_env();
$order = new WC_Order(102);
$order->update_meta_data('_zyra_razorpay_order_id', 'order_timeout');
$TEST_ORDERS = [102 => $order];
$TEST_ORDERS_BY_RZP = ['order_timeout' => $order];
$wpdb->get_lock_result = '0';
$payloadT = ['event'=>'payment.captured','id'=>'evt_timeout','payload'=>['payment'=>['entity'=>['id'=>'pay_t','order_id'=>'order_timeout','amount'=>50000,'currency'=>'INR','status'=>'captured']]]];
$rawT = json_encode($payloadT); $sigT = hash_hmac('sha256', $rawT, 'whsec_test');
$timeoutRes = Zyra_Luxe_Headless_API::razorpay_webhook(new WP_REST_Request([], ['x-razorpay-signature'=>$sigT], $rawT, $payloadT));
assert_true($timeoutRes instanceof WP_Error, 'lock timeout returns error');
assert_true($timeoutRes->data['status'] === 409, 'lock timeout returns 409');
assert_true($order->is_paid() === false, 'lock timeout causes no payment mutation');
assert_true(count($wpdb->release_calls) === 0, 'lock not released when not acquired');

// --- Create order: reuses existing Razorpay order (simulated repeated request) ---
reset_env();
$order = new WC_Order(201);
$order->update_meta_data('_zyra_headless_payment_token', 'tok201');
$order->update_meta_data('_zyra_razorpay_order_id', 'order_existing');
$order->update_meta_data('_zyra_razorpay_order_amount', 50000);
$order->update_meta_data('_zyra_razorpay_order_currency', 'INR');
$TEST_ORDERS = [201 => $order];
$reqCreate = new WP_REST_Request(['order_id'=>201,'payment_token'=>'tok201'], [], '', ['order_id'=>201,'payment_token'=>'tok201']);
$r1 = Zyra_Luxe_Headless_API::create_razorpay_order($reqCreate);
$r2 = Zyra_Luxe_Headless_API::create_razorpay_order($reqCreate);
assert_true(is_array($r1) && $r1['order_id'] === 'order_existing', 'create returns existing razorpay order');
assert_true(is_array($r2) && $r2['order_id'] === 'order_existing', 'second create reuses existing razorpay order (simulated concurrent duplicate)');
assert_true($TEST_REMOTE_POST_COUNT === 0, 'no remote Razorpay create when existing order reused');
assert_true(count($wpdb->lock_calls) === 2, 'create acquires lock per request');
assert_true(count($wpdb->release_calls) === 2, 'create releases lock per request');

// --- Create order: lock timeout blocks mutation/remote call ---
reset_env();
$order = new WC_Order(202);
$order->update_meta_data('_zyra_headless_payment_token', 'tok202');
$TEST_ORDERS = [202 => $order];
$wpdb->get_lock_result = '0';
$rTimeout = Zyra_Luxe_Headless_API::create_razorpay_order(new WP_REST_Request(['order_id'=>202,'payment_token'=>'tok202'], [], '', ['order_id'=>202,'payment_token'=>'tok202']));
assert_true($rTimeout instanceof WP_Error, 'create lock timeout returns error');
assert_true($TEST_REMOTE_POST_COUNT === 0, 'create lock timeout makes no remote call');
assert_true($order->get_meta('_zyra_razorpay_order_id') === '', 'create lock timeout stores no order id');

// --- Verify: idempotent repeated verify (simulated concurrent duplicate verify) ---
reset_env();
$order = new WC_Order(301);
$order->update_meta_data('_zyra_headless_payment_token', 'tok301');
$order->update_meta_data('_zyra_razorpay_order_id', 'order_v1');
$TEST_ORDERS = [301 => $order];
$paySig = hash_hmac('sha256', 'order_v1|pay_v1', 'secret');
$verifyReq = new WP_REST_Request(['order_id'=>301,'payment_token'=>'tok301'], [], '', ['order_id'=>301,'payment_token'=>'tok301','razorpay_order_id'=>'order_v1','razorpay_payment_id'=>'pay_v1','razorpay_signature'=>$paySig]);
$v1 = Zyra_Luxe_Headless_API::verify_razorpay_payment($verifyReq);
$v2 = Zyra_Luxe_Headless_API::verify_razorpay_payment($verifyReq);
assert_true(is_array($v1) && !empty($v1['success']), 'verify succeeds');
assert_true(is_array($v2) && !empty($v2['idempotent']), 'second verify is idempotent (simulated duplicate)');
assert_true($order->payment_complete_calls === 1, 'payment_complete called once');
assert_true(count($wpdb->release_calls) === 2, 'verify releases lock on both calls');

// --- Verify: different payment ID on already-paid order ---
reset_env();
$order = new WC_Order(302);
$order->paid = true; $order->status='processing';
$order->update_meta_data('_zyra_headless_payment_token', 'tok302');
$order->update_meta_data('_zyra_razorpay_order_id', 'order_v2');
$order->update_meta_data('_zyra_razorpay_payment_id', 'pay_original');
$TEST_ORDERS = [302 => $order];
$badSig = hash_hmac('sha256', 'order_v2|pay_other', 'secret');
$badReq = new WP_REST_Request(['order_id'=>302,'payment_token'=>'tok302'], [], '', ['order_id'=>302,'payment_token'=>'tok302','razorpay_order_id'=>'order_v2','razorpay_payment_id'=>'pay_other','razorpay_signature'=>$badSig]);
$bad = Zyra_Luxe_Headless_API::verify_razorpay_payment($badReq);
assert_true($bad instanceof WP_Error, 'different payment id on paid order is rejected');
assert_true($bad->data['status'] === 409, 'different payment id returns conflict');
assert_true($order->get_meta('_zyra_razorpay_payment_id') === 'pay_original', 'original payment id preserved');

// --- Verify + webhook arriving together (simulated sequentially) ---
reset_env();
$order = new WC_Order(303);
$order->update_meta_data('_zyra_headless_payment_token', 'tok303');
$order->update_meta_data('_zyra_razorpay_order_id', 'order_v3');
$TEST_ORDERS = [303 => $order];
$TEST_ORDERS_BY_RZP = ['order_v3' => $order];
$vsig = hash_hmac('sha256', 'order_v3|pay_v3', 'secret');
$vreq = new WP_REST_Request(['order_id'=>303,'payment_token'=>'tok303'], [], '', ['order_id'=>303,'payment_token'=>'tok303','razorpay_order_id'=>'order_v3','razorpay_payment_id'=>'pay_v3','razorpay_signature'=>$vsig]);
$vr = Zyra_Luxe_Headless_API::verify_razorpay_payment($vreq);
assert_true(is_array($vr) && !empty($vr['success']), 'verify succeeds before webhook');
$wPayload = ['event'=>'payment.captured','id'=>'evt_v3','payload'=>['payment'=>['entity'=>['id'=>'pay_v3','order_id'=>'order_v3','amount'=>50000,'currency'=>'INR','status'=>'captured']]]];
$wRaw = json_encode($wPayload); $wSig = hash_hmac('sha256', $wRaw, 'whsec_test');
$wr = Zyra_Luxe_Headless_API::razorpay_webhook(new WP_REST_Request([], ['x-razorpay-signature'=>$wSig], $wRaw, $wPayload));
assert_true(is_array($wr) && !empty($wr['idempotent']), 'webhook after verify is idempotent (simulated together)');
assert_true($order->payment_complete_calls === 1, 'payment_complete once across verify+webhook');

// --- Webhook then verify (reverse order) ---
reset_env();
$order = new WC_Order(304);
$order->update_meta_data('_zyra_headless_payment_token', 'tok304');
$order->update_meta_data('_zyra_razorpay_order_id', 'order_v4');
$TEST_ORDERS = [304 => $order];
$TEST_ORDERS_BY_RZP = ['order_v4' => $order];
$wPayload2 = ['event'=>'payment.captured','id'=>'evt_v4','payload'=>['payment'=>['entity'=>['id'=>'pay_v4','order_id'=>'order_v4','amount'=>50000,'currency'=>'INR','status'=>'captured']]]];
$wRaw2 = json_encode($wPayload2); $wSig2 = hash_hmac('sha256', $wRaw2, 'whsec_test');
$wr2 = Zyra_Luxe_Headless_API::razorpay_webhook(new WP_REST_Request([], ['x-razorpay-signature'=>$wSig2], $wRaw2, $wPayload2));
assert_true(is_array($wr2) && !empty($wr2['success']) && empty($wr2['idempotent']), 'webhook succeeds first');
$vsig2 = hash_hmac('sha256', 'order_v4|pay_v4', 'secret');
$vreq2 = new WP_REST_Request(['order_id'=>304,'payment_token'=>'tok304'], [], '', ['order_id'=>304,'payment_token'=>'tok304','razorpay_order_id'=>'order_v4','razorpay_payment_id'=>'pay_v4','razorpay_signature'=>$vsig2]);
$vr2 = Zyra_Luxe_Headless_API::verify_razorpay_payment($vreq2);
assert_true(is_array($vr2) && !empty($vr2['idempotent']), 'verify after webhook is idempotent');
assert_true($order->payment_complete_calls === 1, 'payment_complete once across webhook+verify');

// --- Re-fetch after lock (simulated): order becomes paid between pre-lock read and post-lock refetch ---
reset_env();
$stale = new WC_Order(401);
$stale->update_meta_data('_zyra_razorpay_order_id', 'order_refetch');
$stale->update_meta_data('_zyra_headless_payment_token', 'tok401');
$fresh = new WC_Order(401);
$fresh->paid = true; $fresh->status='processing';
$fresh->update_meta_data('_zyra_razorpay_order_id', 'order_refetch');
$fresh->update_meta_data('_zyra_razorpay_payment_id', 'pay_other');
$fresh->update_meta_data('_zyra_headless_payment_token', 'tok401');
$TEST_ORDERS = [401 => $stale];
$TEST_ORDERS_BY_RZP = ['order_refetch' => $stale];
// First wc_get_order call (after lock) returns fresh/paid order.
$TEST_WC_GET_ORDER_SEQ[401] = [$fresh];
$rp = ['event'=>'payment.captured','id'=>'evt_refetch','payload'=>['payment'=>['entity'=>['id'=>'pay_new','order_id'=>'order_refetch','amount'=>50000,'currency'=>'INR','status'=>'captured']]]];
$rr = json_encode($rp); $rs = hash_hmac('sha256', $rr, 'whsec_test');
$rres = Zyra_Luxe_Headless_API::razorpay_webhook(new WP_REST_Request([], ['x-razorpay-signature'=>$rs], $rr, $rp));
assert_true(is_array($rres) && !empty($rres['idempotent']), 're-fetch after lock sees paid order and returns idempotent');
assert_true($fresh->payment_complete_calls === 0, 'no second payment_complete after re-fetch shows paid');
assert_true(count($wpdb->release_calls) === 1, 'lock released after refetch-idempotent path');

// --- Lock release on early return (bad signature before lock = no lock; missing payment id after lock = releases) ---
reset_env();
$order = new WC_Order(501);
$order->update_meta_data('_zyra_razorpay_order_id', 'order_early');
$TEST_ORDERS = [501 => $order];
$TEST_ORDERS_BY_RZP = ['order_early' => $order];
$ep = ['event'=>'payment.captured','id'=>'evt_early','payload'=>['payment'=>['entity'=>['id'=>'','order_id'=>'order_early','amount'=>50000,'currency'=>'INR','status'=>'captured']]]];
$eraw = json_encode($ep); $esig = hash_hmac('sha256', $eraw, 'whsec_test');
$eres = Zyra_Luxe_Headless_API::razorpay_webhook(new WP_REST_Request([], ['x-razorpay-signature'=>$esig], $eraw, $ep));
assert_true($eres instanceof WP_Error, 'missing payment id returns error');
assert_true(count($wpdb->lock_calls) === 1, 'lock acquired before validation');
assert_true(count($wpdb->release_calls) === 1, 'lock released on early return/error path');

// --- Create order: lock released on remote/API error path ---
reset_env();
$order = new WC_Order(203);
$order->update_meta_data('_zyra_headless_payment_token', 'tok203');
$TEST_ORDERS = [203 => $order];
$TEST_REMOTE_POST = ['code'=>500,'body'=>json_encode(['error'=>['description'=>'boom']])];
$err = Zyra_Luxe_Headless_API::create_razorpay_order(new WP_REST_Request(['order_id'=>203,'payment_token'=>'tok203'], [], '', ['order_id'=>203,'payment_token'=>'tok203']));
assert_true($err instanceof WP_Error, 'remote create failure returns error');
assert_true(count($wpdb->lock_calls) === 1, 'lock acquired on create error path');
assert_true(count($wpdb->release_calls) === 1, 'lock released on create error path');
assert_true($order->get_meta('_zyra_razorpay_order_id') === '', 'no order id stored on remote failure');

echo "ALL PASS\n";
