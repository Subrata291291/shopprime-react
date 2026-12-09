<?php
/**
 * Plugin Name: Zyra Luxe Headless API
 * Description: Headless authentication, customer data, WooCommerce checkout, and booking/order endpoints for the Zyra Luxe React storefront.
 * Version: 1.0.7
 * Author: Zyra Luxe
 * Requires at least: 6.4
 * Requires PHP: 7.4
 */

defined('ABSPATH') || exit;

final class Zyra_Luxe_Headless_API {
    private const NAMESPACE = 'zyra/v1';
    private const TOKEN_META = '_zyra_headless_tokens';
    private const TOKEN_TTL_SECONDS = 2592000; // 30 days
    private const GUEST_ORDER_TOKEN_META = '_zyra_headless_guest_order_token_hash';
    private const GUEST_ORDER_TOKEN_EXPIRES_META = '_zyra_headless_guest_order_token_expires';
    private static array $guest_order_tokens = [];

    public static function boot(): void {
        add_action('init', [__CLASS__, 'handle_preflight'], 0);
        add_action('send_headers', [__CLASS__, 'send_cors_headers_early'], 0);
        add_action('rest_api_init', [__CLASS__, 'register_routes']);
        add_filter('rest_pre_serve_request', [__CLASS__, 'cors_headers'], 10, 4);
        add_filter('woocommerce_get_return_url', [__CLASS__, 'return_to_storefront'], 99, 2);
        add_filter('allowed_redirect_hosts', [__CLASS__, 'allow_storefront_redirect_hosts']);
        add_action('woocommerce_admin_order_data_after_order_details', [__CLASS__, 'render_admin_order_details']);
    }

    public static function send_cors_headers_early(): void {
        if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'OPTIONS') return;

        self::add_cors_headers();
    }

    public static function handle_preflight(): void {
        if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'OPTIONS') return;

        $origin = isset($_SERVER['HTTP_ORIGIN']) ? esc_url_raw(wp_unslash($_SERVER['HTTP_ORIGIN'])) : '';
        $allowed = [
            'http://localhost:5173',
            'http://localhost:4173',
            'http://127.0.0.1:5173',
            'http://127.0.0.1:4173',
            'https://zyraluxe.in',
        ];
        $allowed = apply_filters('zyra_headless_allowed_origins', $allowed);

        if (!$origin || !in_array($origin, $allowed, true)) return;

        header('Access-Control-Allow-Origin: ' . $origin);
        header('Access-Control-Allow-Credentials: true');
        header('Access-Control-Allow-Headers: Authorization, Content-Type');
        header('Access-Control-Allow-Methods: GET, POST, PUT, PATCH, DELETE, OPTIONS');
        header('Access-Control-Max-Age: 600');
        header('Vary: Origin', false);
        status_header(204);
        exit;
    }

    public static function register_routes(): void {
        register_rest_route(self::NAMESPACE, '/auth/register', [
            'methods' => WP_REST_Server::CREATABLE,
            'callback' => [__CLASS__, 'register'],
            'permission_callback' => '__return_true',
        ]);
        register_rest_route(self::NAMESPACE, '/auth/login', [
            'methods' => WP_REST_Server::CREATABLE,
            'callback' => [__CLASS__, 'login'],
            'permission_callback' => '__return_true',
        ]);
        register_rest_route(self::NAMESPACE, '/auth/logout', [
            'methods' => WP_REST_Server::CREATABLE,
            'callback' => [__CLASS__, 'logout'],
            'permission_callback' => [__CLASS__, 'require_user'],
        ]);
        register_rest_route(self::NAMESPACE, '/auth/me', [
            'methods' => WP_REST_Server::READABLE,
            'callback' => [__CLASS__, 'me'],
            'permission_callback' => [__CLASS__, 'require_user'],
        ]);
        register_rest_route(self::NAMESPACE, '/auth/forgot-password', [
            'methods' => WP_REST_Server::CREATABLE,
            'callback' => [__CLASS__, 'forgot_password'],
            'permission_callback' => '__return_true',
        ]);

        register_rest_route(self::NAMESPACE, '/auth/reset-password', [
            'methods' => WP_REST_Server::CREATABLE,
            'callback' => [__CLASS__, 'reset_password_with_key'],
            'permission_callback' => '__return_true',
        ]);

        register_rest_route(self::NAMESPACE, '/orders', [
            'methods' => WP_REST_Server::CREATABLE,
            'callback' => [__CLASS__, 'create_order'],
            'permission_callback' => '__return_true',
        ]);
        register_rest_route(self::NAMESPACE, '/orders', [
            'methods' => WP_REST_Server::READABLE,
            'callback' => [__CLASS__, 'orders'],
            'permission_callback' => [__CLASS__, 'require_user'],
        ]);
        register_rest_route(self::NAMESPACE, '/payments/razorpay/order', [
            'methods' => WP_REST_Server::CREATABLE,
            'callback' => [__CLASS__, 'create_razorpay_order'],
            'permission_callback' => '__return_true',
        ]);
        register_rest_route(self::NAMESPACE, '/payments/razorpay/verify', [
            'methods' => WP_REST_Server::CREATABLE,
            'callback' => [__CLASS__, 'verify_razorpay_payment'],
            'permission_callback' => '__return_true',
        ]);
        register_rest_route(self::NAMESPACE, '/payments/razorpay/webhook', [
            'methods' => WP_REST_Server::CREATABLE,
            'callback' => [__CLASS__, 'razorpay_webhook'],
            'permission_callback' => '__return_true',
        ]);
        register_rest_route(self::NAMESPACE, '/orders/(?P<id>\d+)', [
            'methods' => WP_REST_Server::READABLE,
            'callback' => [__CLASS__, 'order'],
            'permission_callback' => [__CLASS__, 'require_user'],
        ]);
        register_rest_route(self::NAMESPACE, '/orders/guest', [
            'methods' => WP_REST_Server::CREATABLE,
            'callback' => [__CLASS__, 'guest_order'],
            'permission_callback' => '__return_true',
        ]);
        register_rest_route(self::NAMESPACE, '/orders/lookup', [
            'methods' => WP_REST_Server::CREATABLE,
            'callback' => [__CLASS__, 'lookup_order'],
            'permission_callback' => '__return_true',
        ]);
        register_rest_route(self::NAMESPACE, '/bookings', [
            'methods' => WP_REST_Server::CREATABLE,
            'callback' => [__CLASS__, 'create_booking'],
            'permission_callback' => '__return_true',
        ]);
        register_rest_route(self::NAMESPACE, '/coupon/validate', [
            'methods' => WP_REST_Server::CREATABLE,
            'callback' => [__CLASS__, 'validate_coupon'],
            'permission_callback' => '__return_true',
        ]);
        register_rest_route(self::NAMESPACE, '/customer/address', [
            'methods' => WP_REST_Server::READABLE,
            'callback' => [__CLASS__, 'get_address'],
            'permission_callback' => [__CLASS__, 'require_user'],
        ]);
        register_rest_route(self::NAMESPACE, '/customer/address', [
            'methods' => WP_REST_Server::EDITABLE,
            'callback' => [__CLASS__, 'save_address'],
            'permission_callback' => [__CLASS__, 'require_user'],
        ]);
        register_rest_route(self::NAMESPACE, '/customer/profile', [
            'methods' => WP_REST_Server::EDITABLE,
            'callback' => [__CLASS__, 'update_profile'],
            'permission_callback' => [__CLASS__, 'require_user'],
        ]);
        register_rest_route(self::NAMESPACE, '/customer/password', [
            'methods' => WP_REST_Server::CREATABLE,
            'callback' => [__CLASS__, 'change_password'],
            'permission_callback' => [__CLASS__, 'require_user'],
        ]);
        register_rest_route(self::NAMESPACE, '/customer/addresses', [
            'methods' => WP_REST_Server::READABLE,
            'callback' => [__CLASS__, 'get_addresses'],
            'permission_callback' => [__CLASS__, 'require_user'],
        ]);
        register_rest_route(self::NAMESPACE, '/customer/addresses', [
            'methods' => WP_REST_Server::CREATABLE,
            'callback' => [__CLASS__, 'create_address'],
            'permission_callback' => [__CLASS__, 'require_user'],
        ]);
        register_rest_route(self::NAMESPACE, '/customer/addresses/(?P<id>[A-Za-z0-9_-]+)', [
            'methods' => WP_REST_Server::EDITABLE,
            'callback' => [__CLASS__, 'update_address'],
            'permission_callback' => [__CLASS__, 'require_user'],
        ]);
        register_rest_route(self::NAMESPACE, '/customer/addresses/(?P<id>[A-Za-z0-9_-]+)', [
            'methods' => WP_REST_Server::DELETABLE,
            'callback' => [__CLASS__, 'delete_address'],
            'permission_callback' => [__CLASS__, 'require_user'],
        ]);
        register_rest_route(self::NAMESPACE, '/customer/addresses/(?P<id>[A-Za-z0-9_-]+)/default', [
            'methods' => WP_REST_Server::CREATABLE,
            'callback' => [__CLASS__, 'set_default_address'],
            'permission_callback' => [__CLASS__, 'require_user'],
        ]);
    }

    public static function cors_headers($served, $result, $request, $server) {
        self::add_cors_headers();

        return $served;
    }

    private static function add_cors_headers(): void {
        $origin = isset($_SERVER['HTTP_ORIGIN']) ? esc_url_raw(wp_unslash($_SERVER['HTTP_ORIGIN'])) : '';
        $allowed = apply_filters('zyra_headless_allowed_origins', [
            'http://localhost:5173',
            'http://localhost:4173',
            'http://127.0.0.1:5173',
            'http://127.0.0.1:4173',
            'https://zyraluxe.in',
        ]);

        if ($origin && in_array($origin, $allowed, true)) {
            header('Access-Control-Allow-Origin: ' . $origin);
            header('Access-Control-Allow-Credentials: true');
            header('Access-Control-Allow-Headers: Authorization, Content-Type');
            header('Access-Control-Allow-Methods: GET, POST, PUT, PATCH, DELETE, OPTIONS');
            header('Vary: Origin', false);
        }
    }

    private static function allowed_origins(): array {
        return apply_filters('zyra_headless_allowed_origins', [
            'http://localhost:5173',
            'http://localhost:4173',
            'http://127.0.0.1:5173',
            'http://127.0.0.1:4173',
            'https://zyraluxe.in',
        ]);
    }

    private static function storefront_url($value): string {
        $origin = rtrim(esc_url_raw((string) $value), '/');
        return in_array($origin, self::allowed_origins(), true) ? $origin : '';
    }

    public static function return_to_storefront($return_url, $order): string {
        if (!$order instanceof WC_Order) return $return_url;

        $storefront_url = self::storefront_url($order->get_meta('_zyra_headless_storefront_url'));
        return $storefront_url ? $storefront_url . '/thank-you' : $return_url;
    }

    public static function allow_storefront_redirect_hosts(array $hosts): array {
        foreach (self::allowed_origins() as $origin) {
            $host = wp_parse_url($origin, PHP_URL_HOST);
            if ($host) $hosts[] = $host;
        }
        return array_values(array_unique($hosts));
    }

    private static function error(string $message, int $status = 400, string $code = 'zyra_api_error'): WP_Error {
        return new WP_Error($code, $message, ['status' => $status]);
    }

    private static function require_woocommerce() {
        $required_functions = ['wc_create_order', 'wc_get_order', 'wc_get_orders', 'wc_get_product'];
        foreach ($required_functions as $function_name) {
            if (!function_exists($function_name)) {
                return self::error('WooCommerce is currently unavailable. Please try again later.', 503, 'zyra_woocommerce_unavailable');
            }
        }

        if (!class_exists('WC_Order')) {
            return self::error('WooCommerce is currently unavailable. Please try again later.', 503, 'zyra_woocommerce_unavailable');
        }

        return null;
    }

    private static function body(WP_REST_Request $request): array {
        $body = $request->get_json_params();
        return is_array($body) ? $body : [];
    }

    private static function token(): string {
        $header = $GLOBALS['wp']->query_vars['rest_route'] ?? '';
        unset($header);
        $authorization = isset($_SERVER['HTTP_AUTHORIZATION']) ? trim(wp_unslash($_SERVER['HTTP_AUTHORIZATION'])) : '';
        if (!$authorization && isset($_SERVER['REDIRECT_HTTP_AUTHORIZATION'])) {
            $authorization = trim(wp_unslash($_SERVER['REDIRECT_HTTP_AUTHORIZATION']));
        }
        if (!$authorization && function_exists('getallheaders')) {
            $headers = getallheaders();
            foreach (['Authorization', 'authorization'] as $key) {
                if (!empty($headers[$key])) {
                    $authorization = trim((string) $headers[$key]);
                    break;
                }
            }
        }
        return preg_match('/^Bearer\s+(.+)$/i', $authorization, $matches) ? trim((string) $matches[1]) : '';
    }

    private static function random_token(int $bytes = 32): string {
        return rtrim(strtr(base64_encode(random_bytes($bytes)), '+/', '-_'), '=');
    }

    private static function token_signature(string $payload): string {
        return hash_hmac('sha256', $payload, wp_salt('auth'));
    }

    private static function issue_token(int $user_id): string {
        $expires = time() + self::TOKEN_TTL_SECONDS;
        $random = self::random_token(32);
        $payload = 'v2.' . $user_id . '.' . $expires . '.' . $random;
        $signature = self::token_signature($payload);
        $token = $payload . '.' . $signature;
        $hash = hash('sha256', $token);

        $tokens = get_user_meta($user_id, self::TOKEN_META, true);
        $tokens = is_array($tokens) ? $tokens : [];
        // Keep revocation map bounded; prune expired entries.
        foreach ($tokens as $stored_hash => $stored_expiry) {
            if ((int) $stored_expiry < time()) unset($tokens[$stored_hash]);
        }
        $tokens[$hash] = $expires;
        update_user_meta($user_id, self::TOKEN_META, $tokens);

        return $token;
    }

    private static function revoke_token(string $token, ?int $user_id = null): void {
        if ($token === '') return;
        $hash = hash('sha256', $token);

        $candidate_user_ids = [];
        $parsed = self::parse_v2_token($token);
        if ($parsed && $parsed['user_id'] > 0) {
            $candidate_user_ids[] = $parsed['user_id'];
        }
        if ($user_id && $user_id > 0) {
            $candidate_user_ids[] = $user_id;
        }
        $candidate_user_ids = array_values(array_unique(array_map('intval', $candidate_user_ids)));

        // Fast path for v2 tokens (direct user lookup). Legacy fallback scans known token holders.
        if (!$candidate_user_ids) {
            $candidate_user_ids = array_map('intval', get_users([
                'meta_key' => self::TOKEN_META,
                'fields' => 'ID',
                'number' => 200,
            ]));
        }

        foreach ($candidate_user_ids as $candidate_user_id) {
            $tokens = get_user_meta($candidate_user_id, self::TOKEN_META, true);
            if (!is_array($tokens) || !isset($tokens[$hash])) continue;
            unset($tokens[$hash]);
            update_user_meta($candidate_user_id, self::TOKEN_META, $tokens);
            return;
        }
    }

    private static function parse_v2_token(string $token): ?array {
        $parts = explode('.', $token);
        if (count($parts) !== 5 || ($parts[0] ?? '') !== 'v2') return null;

        $user_id = absint($parts[1] ?? 0);
        $expires = absint($parts[2] ?? 0);
        $random = (string) ($parts[3] ?? '');
        $signature = (string) ($parts[4] ?? '');

        if ($user_id <= 0 || $expires <= 0 || $random === '' || $signature === '') return null;
        if (!preg_match('/^[A-Za-z0-9_-]+$/', $random) || !preg_match('/^[a-f0-9]{64}$/', $signature)) return null;

        $payload = 'v2.' . $user_id . '.' . $expires . '.' . $random;
        $expected = self::token_signature($payload);
        if (!hash_equals($expected, $signature)) return null;
        if ($expires < time()) return null;

        return [
            'user_id' => $user_id,
            'expires' => $expires,
            'hash' => hash('sha256', $token),
        ];
    }

    private static function user_from_token(): ?WP_User {
        $token = self::token();
        if ($token === '') return null;

        $parsed = self::parse_v2_token($token);
        if ($parsed) {
            $user = get_user_by('id', (int) $parsed['user_id']);
            if (!$user) return null;
            $tokens = get_user_meta($user->ID, self::TOKEN_META, true);
            $hash = (string) $parsed['hash'];
            if (!is_array($tokens) || !isset($tokens[$hash])) return null;
            if ((int) $tokens[$hash] < time()) {
                unset($tokens[$hash]);
                update_user_meta($user->ID, self::TOKEN_META, $tokens);
                return null;
            }
            return $user;
        }

        // Backward compatibility for legacy opaque tokens.
        $hash = hash('sha256', $token);
        foreach (get_users(['meta_key' => self::TOKEN_META, 'fields' => 'ID', 'number' => 200]) as $user_id) {
            $tokens = get_user_meta((int) $user_id, self::TOKEN_META, true);
            if (!is_array($tokens) || !isset($tokens[$hash])) continue;
            if ((int) $tokens[$hash] < time()) {
                unset($tokens[$hash]);
                update_user_meta((int) $user_id, self::TOKEN_META, $tokens);
                return null;
            }
            return get_user_by('id', (int) $user_id) ?: null;
        }
        return null;
    }

    public static function require_user() {
        $user = self::user_from_token();
        if ($user) {
            wp_set_current_user($user->ID);
            return true;
        }
        return self::error('Authentication required.', 401, 'zyra_auth_required');
    }

    private static function user_response(WP_User $user, string $token = ''): array {
        $customer = function_exists('wc_get_customer') ? new WC_Customer($user->ID) : null;
        return [
            'token' => $token,
            'user' => [
                'id' => $user->ID,
                'username' => $user->user_login,
                'name' => trim(($customer ? $customer->get_first_name() : '') . ' ' . ($customer ? $customer->get_last_name() : '')) ?: $user->display_name,
                'email' => $user->user_email,
                'avatar' => get_avatar_url($user->ID),
            ],
        ];
    }

    public static function register(WP_REST_Request $request) {
        $body = self::body($request);
        $username = sanitize_user((string) ($body['username'] ?? ''), true);
        $email = sanitize_email((string) ($body['email'] ?? ''));
        $password = (string) ($body['password'] ?? '');

        if (!$username || !is_email($email) || strlen($password) < 8) {
            return self::error('Username, valid email, and a password of at least 8 characters are required.');
        }
        if (username_exists($username)) return self::error('This username is already registered.', 409);
        if (email_exists($email)) return self::error('This email is already registered.', 409);

        $user_id = wp_create_user($username, $password, $email);
        if (is_wp_error($user_id)) return self::error($user_id->get_error_message(), 400);
        $user = new WP_User($user_id);
        $user->set_role('customer');
        wp_update_user(['ID' => $user_id, 'display_name' => sanitize_text_field((string) ($body['name'] ?? $username))]);

        return new WP_REST_Response(self::user_response(get_user_by('id', $user_id), self::issue_token($user_id)), 201);
    }

    public static function login(WP_REST_Request $request) {
        $body = self::body($request);
        $identity = sanitize_text_field((string) ($body['username'] ?? $body['email'] ?? ''));
        $password = (string) ($body['password'] ?? '');
        $user = is_email($identity) ? get_user_by('email', $identity) : get_user_by('login', $identity);
        $authenticated = $user ? wp_authenticate($user->user_login, $password) : new WP_Error('invalid_login');
        if (is_wp_error($authenticated)) return self::error('Invalid username/email or password.', 401);
        return self::user_response($authenticated, self::issue_token($authenticated->ID));
    }

    public static function logout() {
        $user = self::user_from_token();
        $token = self::token();
        self::revoke_token($token, $user ? (int) $user->ID : null);
        return ['success' => true];
    }

    public static function me() {
        $user = self::user_from_token();
        return $user ? self::user_response($user) : self::error('Authentication required.', 401, 'zyra_auth_required');
    }

    private static function storefront_reset_base_url(): string {
        $default = 'https://store.zyraluxe.in/reset-password';
        $configured = defined('ZYRA_STOREFRONT_RESET_URL') ? (string) ZYRA_STOREFRONT_RESET_URL : $default;
        $configured = trim($configured);
        $parts = wp_parse_url($configured);
        $scheme = strtolower((string) ($parts['scheme'] ?? ''));
        $host = strtolower((string) ($parts['host'] ?? ''));
        $path = (string) ($parts['path'] ?? '');
        $allowed_hosts = ['store.zyraluxe.in', 'zyraluxe.in', 'www.zyraluxe.in'];
        if ($scheme !== 'https' || !in_array($host, $allowed_hosts, true)) {
            return $default;
        }
        // Only allow the storefront reset path (or root) to prevent open redirects.
        $allowed = ($host === 'store.zyraluxe.in' && ($path === '/reset-password' || $path === '/reset-password/'));
        if (!$allowed) {
            return $default;
        }
        return 'https://store.zyraluxe.in/reset-password';
    }

    private static function password_reset_request_is_throttled(string $login): bool {
        $ip = isset($_SERVER['REMOTE_ADDR']) ? sanitize_text_field((string) $_SERVER['REMOTE_ADDR']) : 'unknown';
        $key = 'zyra_pwdreset_' . md5(strtolower($ip . '|' . $login));
        $count = (int) get_transient($key);
        if ($count >= 5) {
            return true;
        }
        set_transient($key, $count + 1, 15 * MINUTE_IN_SECONDS);
        return false;
    }

    public static function filter_retrieve_password_message($message, $key, $user_login, $user_data) {
        $base = self::storefront_reset_base_url();
        $reset_url = add_query_arg(
            [
                'key' => (string) $key,
                'login' => (string) $user_login,
            ],
            $base
        );

        $site_name = wp_specialchars_decode(get_option('blogname'), ENT_QUOTES);
        $text  = sprintf(__('Someone has requested a password reset for the following account on %s:'), $site_name) . "\r\n\r\n";
        $text .= sprintf(__('Site Name: %s'), $site_name) . "\r\n";
        $text .= sprintf(__('Username: %s'), $user_login) . "\r\n\r\n";
        $text .= __('If this was a mistake, ignore this email and nothing will happen.') . "\r\n\r\n";
        $text .= __('To reset your password, visit the following address:') . "\r\n\r\n";
        $text .= $reset_url . "\r\n";
        return $text;
    }

    public static function forgot_password(WP_REST_Request $request) {
        $body = self::body($request);
        $login = sanitize_text_field((string) ($body['email'] ?? $body['username'] ?? ''));
        if ($login === '') {
            return ['success' => true, 'message' => 'If the account exists, a password reset email has been sent.'];
        }
        if (self::password_reset_request_is_throttled($login)) {
            return ['success' => true, 'message' => 'If the account exists, a password reset email has been sent.'];
        }
        $user = is_email($login) ? get_user_by('email', $login) : get_user_by('login', $login);
        if ($user && function_exists('retrieve_password')) {
            add_filter('retrieve_password_message', [__CLASS__, 'filter_retrieve_password_message'], 10, 4);
            try {
                retrieve_password($user->user_login);
            } finally {
                remove_filter('retrieve_password_message', [__CLASS__, 'filter_retrieve_password_message'], 10);
            }
        }
        return ['success' => true, 'message' => 'If the account exists, a password reset email has been sent.'];
    }

    public static function reset_password_with_key(WP_REST_Request $request) {
        $body = self::body($request);
        $key = isset($body['key']) ? sanitize_text_field((string) $body['key']) : '';
        $login = isset($body['login']) ? sanitize_text_field(wp_unslash((string) $body['login'])) : '';
        $password = isset($body['password']) ? (string) $body['password'] : '';
        $confirm = isset($body['confirm_password']) ? (string) $body['confirm_password'] : (string) ($body['password_confirmation'] ?? '');

        if ($key === '' || $login === '' || $password === '' || $confirm === '') {
            return self::error('Invalid or expired reset link. Please request a new password reset.', 400, 'zyra_reset_invalid');
        }
        if ($password !== $confirm) {
            return self::error('Passwords do not match.', 400, 'zyra_reset_password_mismatch');
        }
        if (strlen($password) < 8) {
            return self::error('Password must be at least 8 characters.', 400, 'zyra_reset_password_weak');
        }

        $user = check_password_reset_key($key, $login);
        if (is_wp_error($user)) {
            return self::error('Invalid or expired reset link. Please request a new password reset.', 400, 'zyra_reset_invalid');
        }

        reset_password($user, $password);
        return ['success' => true, 'message' => 'Password has been reset successfully. You can now sign in.'];
    }

    private static function address(array $source): array {
        return [
            'first_name' => sanitize_text_field((string) ($source['first_name'] ?? '')),
            'last_name' => sanitize_text_field((string) ($source['last_name'] ?? '')),
            'company' => sanitize_text_field((string) ($source['company'] ?? '')),
            'address_1' => sanitize_text_field((string) ($source['address_1'] ?? $source['address'] ?? '')),
            'address_2' => sanitize_text_field((string) ($source['address_2'] ?? '')),
            'city' => sanitize_text_field((string) ($source['city'] ?? '')),
            'state' => sanitize_text_field((string) ($source['state'] ?? '')),
            'postcode' => sanitize_text_field((string) ($source['postcode'] ?? $source['postalCode'] ?? '')),
            'country' => sanitize_text_field((string) ($source['country'] ?? 'IN')),
            'email' => sanitize_email((string) ($source['email'] ?? '')),
            'phone' => sanitize_text_field((string) ($source['phone'] ?? '')),
        ];
    }

    private static function normalize_coupon_code($raw): string {
        if (function_exists('wc_format_coupon_code')) {
            $code = wc_format_coupon_code((string) $raw);
        } else {
            $code = strtolower(trim((string) $raw));
        }
        return sanitize_text_field($code);
    }

    private static function coupon_error_message($error, string $fallback = 'Coupon code could not be applied.'): string {
        if (is_wp_error($error)) {
            $msg = $error->get_error_message();
            if (is_string($msg) && trim($msg) !== '') return $msg;
        }
        if (is_string($error) && trim($error) !== '') return $error;
        return $fallback;
    }

    private static function coupon_discount_totals(WC_Order $order, string $code): array {
        $code = self::normalize_coupon_code($code);
        $discount_ex_tax = 0.0;
        $discount_tax = 0.0;
        foreach ($order->get_items('coupon') as $coupon_item) {
            $item_code = self::normalize_coupon_code($coupon_item->get_code());
            if ($item_code !== $code) continue;
            $discount_ex_tax += (float) $coupon_item->get_discount();
            $discount_tax += (float) $coupon_item->get_discount_tax();
        }
        return [
            'discount_ex_tax' => wc_round_discount($discount_ex_tax, 2),
            'discount_tax' => wc_round_discount($discount_tax, 2),
            'discount_total' => wc_round_discount($discount_ex_tax + $discount_tax, 2),
        ];
    }

    private static function apply_coupon_to_order(WC_Order $order, string $code) {
        $code = self::normalize_coupon_code($code);
        if ($code === '') return new WP_Error('zyra_coupon_required', 'Please enter a coupon code.');

        $coupon = new WC_Coupon($code);
        $coupon_id = $coupon->get_id();
        if (!$coupon_id) {
            return new WP_Error('zyra_coupon_invalid', 'Coupon code is not valid.');
        }

        // Pre-validate (gives clearer errors for restrictions/min spend/etc.) without mutating the order.
        if (class_exists('WC_Discounts')) {
            $discounts = new WC_Discounts($order);
            $is_valid = $discounts->is_coupon_valid($coupon);
            if (is_wp_error($is_valid)) {
                $msg = $is_valid->get_error_message();
                return new WP_Error('zyra_coupon_invalid', $msg ? $msg : 'Coupon code is not valid.');
            }
        }

        // Apply to the actual order once.
        $result = $order->apply_coupon($code);
        if (is_wp_error($result)) {
            $msg = $result->get_error_message();
            return new WP_Error('zyra_coupon_invalid', $msg ? $msg : 'Coupon code could not be applied.');
        }
        if ($result === false) {
            return new WP_Error('zyra_coupon_invalid', 'Coupon code could not be applied.');
        }

        // Ensure totals reflect the coupon.
        $order->calculate_totals(false);
        $totals = self::coupon_discount_totals($order, $code);
        if (($totals['discount_total'] ?? 0) <= 0) {
            // Remove coupon if it produced no discount.
            $order->remove_coupon($code);
            $order->calculate_totals(false);
            return new WP_Error('zyra_coupon_not_applicable', 'This coupon does not apply to the selected items.');
        }

        return $totals;
    }

    public static function validate_coupon(WP_REST_Request $request) {
        $woocommerce_error = self::require_woocommerce();
        if ($woocommerce_error) return $woocommerce_error;
        $body = self::body($request);
        $code = self::normalize_coupon_code((string) ($body['coupon_code'] ?? $body['code'] ?? $body['coupon'] ?? ''));
        if ($code === '') return self::error('Please enter a coupon code.', 400, 'zyra_coupon_required');

        try {
            // Build a temporary order from the same payload, but do not persist coupon metadata as a real checkout.
            $temp = self::make_order(array_merge($body, ['coupon_code' => $code]), false, true);
            if (is_wp_error($temp)) return $temp;

            $totals = self::coupon_discount_totals($temp, $code);
            $discount_total = (float) ($totals['discount_total'] ?? 0);
            $discount_ex_tax = (float) ($totals['discount_ex_tax'] ?? 0);
            $discount_tax = (float) ($totals['discount_tax'] ?? 0);
            $subtotal = (float) $temp->get_subtotal();
            $shipping_total = (float) $temp->get_shipping_total();
            $fee_total = 0.0;
            if (method_exists($temp, 'get_fee_total')) {
                $fee_total = (float) $temp->get_fee_total();
            } else {
                foreach ((array) $temp->get_items('fee') as $fee_item) {
                    if (is_object($fee_item) && method_exists($fee_item, 'get_total')) {
                        $fee_total += (float) $fee_item->get_total();
                    }
                }
            }
            $tax_total = (float) $temp->get_total_tax();
            $total = (float) $temp->get_total();
            $coupon = new WC_Coupon($code);
            $coupon_id = $temp->get_id() ? $coupon->get_id() : 0;
            // Clean up temporary order.
            $temp->delete(true);

            if ($discount_total <= 0) {
                return self::error('This coupon does not apply to the selected items.', 400, 'zyra_coupon_not_applicable');
            }

            return new WP_REST_Response([
                'valid' => true,
                'message' => 'Coupon applied successfully.',
                'coupon' => [
                    'code' => $code,
                    'id' => $coupon_id,
                    'discount_type' => $coupon->get_discount_type(),
                    'amount' => (float) $coupon->get_amount(),
                    'description' => (string) $coupon->get_description(),
                ],
                'discount' => wc_format_decimal($discount_ex_tax, 2),
                'discount_tax' => wc_format_decimal($discount_tax, 2),
                'discount_total' => wc_format_decimal($discount_total, 2),
                'subtotal' => wc_format_decimal($subtotal, 2),
                'shipping_total' => wc_format_decimal($shipping_total, 2),
                'fee_total' => wc_format_decimal($fee_total, 2),
                'tax_total' => wc_format_decimal($tax_total, 2),
                'total' => wc_format_decimal($total, 2),
            ], 200);
        } catch (\Throwable $e) {
            return self::error('Could not validate coupon: ' . $e->getMessage(), 500, 'zyra_coupon_validate_failed');
        }
    }

    private static function make_order(array $body, bool $booking = false, bool $for_validation = false) {
        $woocommerce_error = self::require_woocommerce();
        if ($woocommerce_error) return $woocommerce_error;
        $items = isset($body['items']) && is_array($body['items']) ? $body['items'] : [];
        if (!$items) return self::error('At least one product is required.');

        $order = wc_create_order();
        if (is_wp_error($order)) return self::error($order->get_error_message(), 500);
        foreach ($items as $item) {
            $product_id = absint($item['product_id'] ?? $item['productId'] ?? 0);
            $variation_id = absint($item['variation_id'] ?? $item['variationId'] ?? 0);
            $quantity = max(1, absint($item['quantity'] ?? $item['qty'] ?? 1));
            $product = wc_get_product($product_id);
            if (!$product) {
                $order->delete(true);
                return self::error('One of the selected products is unavailable.', 409);
            }

            $variation = null;
            $variation_attributes = [];
            $raw_attrs = $item['selectedAttributes'] ?? $item['variation'] ?? $item['attributes'] ?? [];
            if ($variation_id > 0) {
                $variation = wc_get_product($variation_id);
                if (!$variation || !$variation->is_type('variation')) {
                    $order->delete(true);
                    return self::error('The selected product option is invalid.', 409);
                }
                $variation_parent_id = (int) $variation->get_parent_id();
                if ($variation_parent_id !== $product_id) {
                    $order->delete(true);
                    return self::error('The selected product option does not match the product.', 409);
                }
                if (!$variation->is_purchasable() || !$variation->is_in_stock()) {
                    $order->delete(true);
                    return self::error('The selected product option is unavailable.', 409);
                }

                $submitted_attrs = [];
                if (is_array($raw_attrs)) {
                    $is_list = array_keys($raw_attrs) === range(0, count($raw_attrs) - 1);
                    if ($is_list) {
                        foreach ($raw_attrs as $entry) {
                            if (!is_array($entry)) continue;
                            $name = isset($entry['attribute']) ? (string) $entry['attribute'] : ((string) ($entry['name'] ?? $entry['key'] ?? ''));
                            $value = isset($entry['value']) ? (string) $entry['value'] : '';
                            if ($name === '' || $value === '') continue;
                            $submitted_attrs[$name] = $value;
                        }
                    } else {
                        foreach ($raw_attrs as $name => $value) {
                            if (is_array($value)) $value = $value['value'] ?? '';
                            $name = (string) $name;
                            $value = (string) $value;
                            if ($name === '' || $value === '') continue;
                            $submitted_attrs[$name] = $value;
                        }
                    }
                }

                $variation_attributes = $variation->get_variation_attributes(); // keys like attribute_pa_color
                foreach ($variation_attributes as $attr_key => $attr_value) {
                    if ($attr_value === '' || $attr_value === null) {
                        $submitted = '';
                        $plain_key = preg_replace('/^attribute_/', '', $attr_key);
                        foreach ($submitted_attrs as $s_key => $s_val) {
                            $normalized_s = preg_replace('/^attribute_/', '', (string) $s_key);
                            if ($normalized_s === $plain_key || wc_sanitize_taxonomy_name($normalized_s) === wc_sanitize_taxonomy_name($plain_key)) {
                                $submitted = sanitize_text_field((string) $s_val);
                                break;
                            }
                        }
                        if ($submitted === '') {
                            $order->delete(true);
                            return self::error('Please select all product options.', 400);
                        }
                        $variation_attributes[$attr_key] = $submitted;
                        continue;
                    }

                    $submitted_match = null;
                    $plain_key = preg_replace('/^attribute_/', '', $attr_key);
                    foreach ($submitted_attrs as $s_key => $s_val) {
                        $normalized_s = preg_replace('/^attribute_/', '', (string) $s_key);
                        $same_key = ($normalized_s === $plain_key) || (wc_sanitize_taxonomy_name($normalized_s) === wc_sanitize_taxonomy_name($plain_key));
                        if ($same_key) { $submitted_match = (string) $s_val; break; }
                    }
                    if ($submitted_match !== null) {
                        $normalized_submitted = sanitize_title($submitted_match);
                        $normalized_expected = sanitize_title((string) $attr_value);
                        if ($normalized_submitted !== $normalized_expected && $submitted_match !== (string) $attr_value) {
                            $order->delete(true);
                            return self::error('The selected product option is invalid.', 409);
                        }
                    }
                }
            } else {
                if ($product->is_type('variable')) {
                    $order->delete(true);
                    return self::error('Please select all product options before adding this product to your order.', 400);
                }
                if (!$product->is_purchasable() || !$product->is_in_stock()) {
                    $order->delete(true);
                    return self::error('One of the selected products is unavailable.', 409);
                }
            }

            $line_id = $variation
                ? $order->add_product($product, $quantity, ['variation_id' => $variation_id, 'variation' => $variation_attributes])
                : $order->add_product($product, $quantity);
            if (!$line_id) {
                $order->delete(true);
                return self::error('Could not add one of the selected products to the order.', 500);
            }
            $line_item = $order->get_item($line_id);
            if ($line_item) {
                foreach (['selectedColor' => 'Color', 'selectedSize' => 'Size'] as $input => $label) {
                    if (!empty($item[$input])) $line_item->add_meta_data($label, sanitize_text_field((string) $item[$input]), true);
                }
                if (is_array($raw_attrs)) {
                    $is_list = array_keys($raw_attrs) === range(0, count($raw_attrs) - 1);
                    $pairs = [];
                    if ($is_list) {
                        foreach ($raw_attrs as $entry) {
                            if (!is_array($entry)) continue;
                            $name = (string) ($entry['name'] ?? $entry['attribute'] ?? $entry['key'] ?? '');
                            $value = (string) ($entry['value'] ?? '');
                            if ($name !== '' && $value !== '') $pairs[$name] = $value;
                        }
                    } else {
                        foreach ($raw_attrs as $name => $value) {
                            if (is_array($value)) $value = $value['value'] ?? '';
                            $name = (string) $name; $value = (string) $value;
                            if ($name !== '' && $value !== '') $pairs[$name] = $value;
                        }
                    }
                    foreach ($pairs as $name => $value) {
                        $label = wc_attribute_label(preg_replace('/^attribute_/', '', $name), $product);
                        if (!$label) $label = ucwords(str_replace(['pa_', '_', '-'], ['', ' ', ' '], preg_replace('/^attribute_/', '', $name)));
                        if ($label && $line_item->get_meta($label, true) === '') {
                            $line_item->add_meta_data($label, sanitize_text_field($value), true);
                        }
                    }
                }
                $line_item->save();
            }
        }

        $billing = self::address((array) ($body['billing'] ?? $body['shipping'] ?? []));
        $shipping = self::address((array) ($body['shipping'] ?? []));
        $auth_user = self::user_from_token();
        if ($auth_user instanceof WP_User) {
            $order->set_customer_id($auth_user->ID);
            if (empty($billing['email'])) $billing['email'] = sanitize_email((string) $auth_user->user_email);
            if (empty($billing['first_name'])) $billing['first_name'] = sanitize_text_field((string) get_user_meta($auth_user->ID, 'first_name', true));
            if (empty($billing['last_name'])) $billing['last_name'] = sanitize_text_field((string) get_user_meta($auth_user->ID, 'last_name', true));
        }
        $order->set_address($billing, 'billing');
        $order->set_address($shipping, 'shipping');
        $payment_method = sanitize_key((string) ($body['payment_method'] ?? 'razorpay'));
        $payment_title = sanitize_text_field((string) ($body['payment_method_title'] ?? 'Pay by Razorpay'));
        $order->set_payment_method($payment_method);
        $order->set_payment_method_title($payment_title);
        // Shipping-rate selection is intentionally disabled (Shiprocket postponed).
        // Do not accept browser-submitted shipping amounts/methods; no fabricated shipping charge is added.

        $order->calculate_totals(false);

        // Apply WooCommerce coupon (validated server-side). For temporary validation orders we still
        // apply it so totals/discount are accurate, but we do not persist coupon meta on real orders.
        $coupon_code = self::normalize_coupon_code((string) ($body['coupon_code'] ?? $body['coupon'] ?? $body['couponCode'] ?? ''));
        if ($coupon_code !== '') {
            $coupon_result = self::apply_coupon_to_order($order, $coupon_code);
            if (is_wp_error($coupon_result)) {
                $order->delete(true);
                return self::error(self::coupon_error_message($coupon_result, 'Coupon code could not be applied.'), 400, $coupon_result->get_error_code() ?: 'zyra_coupon_invalid');
            }
            $order->update_meta_data('_zyra_coupon_code', $coupon_code);
            $order->update_meta_data('_zyra_coupon_discount', wc_format_decimal((float) ($coupon_result['discount_total'] ?? 0), 2));
            $order->calculate_totals(false);
        }
        $order->update_meta_data('_zyra_headless_source', 'react');
        $order->update_meta_data('_zyra_headless_payment_token', self::random_token(32));
        $guest_access_token = self::random_token(32);
        $order->update_meta_data(self::GUEST_ORDER_TOKEN_META, hash('sha256', $guest_access_token));
        $order->update_meta_data(self::GUEST_ORDER_TOKEN_EXPIRES_META, time() + (DAY_IN_SECONDS * 30));
        $storefront_url = self::storefront_url($body['storefront_url'] ?? '');
        if ($storefront_url) $order->update_meta_data('_zyra_headless_storefront_url', $storefront_url);
        $order->add_order_note($auth_user instanceof WP_User
            ? 'Order created by the Zyra Luxe React storefront for authenticated customer ID ' . $auth_user->ID . '.'
            : 'Order created by the Zyra Luxe React storefront (guest checkout).');
        if ($booking) {
            $booking_data = (array) ($body['booking'] ?? []);
            $order->update_meta_data('_zyra_booking', 'yes');
            foreach (['date', 'time', 'timezone', 'notes', 'service'] as $key) {
                if (isset($booking_data[$key])) $order->update_meta_data('_zyra_booking_' . $key, sanitize_text_field((string) $booking_data[$key]));
            }
            $order->add_order_note('Booking request details were saved to this order.');
        }
        $order->set_status('pending');
        $order->save();
        self::$guest_order_tokens[$order->get_id()] = $guest_access_token;
        return $order;
    }

    public static function create_order(WP_REST_Request $request) {
        $order = self::make_order(self::body($request));
        if (is_wp_error($order)) return $order;
        return new WP_REST_Response(self::order_response($order, true, true), 201);
    }

    public static function create_booking(WP_REST_Request $request) {
        $order = self::make_order(self::body($request), true);
        if (is_wp_error($order)) return $order;
        return new WP_REST_Response(self::order_response($order), 201);
    }

    private static function order_response(WC_Order $order, bool $include_payment_token = false, bool $include_guest_token = false): array {
        $line_items = [];
        foreach ($order->get_items() as $item) {
            $product = $item->get_product();
            $line_items[] = [
                'product_id' => $product ? $product->get_id() : 0,
                'name' => $item->get_name(),
                'quantity' => $item->get_quantity(),
                'price' => (float) $order->get_item_total($item, false, true),
                'image' => $product ? wp_get_attachment_image_url($product->get_image_id(), 'thumbnail') : '',
                'meta_data' => array_map(static function ($meta) {
                    return ['key' => $meta->key, 'value' => $meta->value];
                }, $item->get_meta_data()),
            ];
        }

        $response = [
            'id' => $order->get_id(),
            'number' => $order->get_order_number(),
            'status' => $order->get_status(),
            'total' => $order->get_total(),
            'total_tax' => $order->get_total_tax(),
            'shipping_total' => $order->get_shipping_total(),
            'discount_total' => $order->get_discount_total(),
            'discount_tax' => $order->get_discount_tax(),
            'coupon_codes' => $order->get_coupon_codes(),
            'date_created' => $order->get_date_created() ? $order->get_date_created()->date('c') : '',
            'date_modified' => $order->get_date_modified() ? $order->get_date_modified()->date('c') : '',
            'date_paid' => $order->get_date_paid() ? $order->get_date_paid()->date('c') : '',
            'line_items' => $line_items,
            'currency' => $order->get_currency(),
            'payment_url' => $order->get_checkout_payment_url(),
            'payment_method' => (string) $order->get_payment_method(),
            'payment_method_title' => (string) $order->get_payment_method_title(),
            'transaction_id' => (string) $order->get_transaction_id(),
        ];
        if ($include_payment_token) $response['payment_token'] = (string) $order->get_meta('_zyra_headless_payment_token');
        if ($include_guest_token) {
            $guest_token = self::$guest_order_tokens[$order->get_id()] ?? '';
            if ($guest_token !== '') {
                $response['guest_order_token'] = $guest_token;
            }
        }
        return $response;
    }

    private static function payment_order(WP_REST_Request $request) {
        $body = self::body($request);
        $order = wc_get_order(absint($body['order_id'] ?? 0));
        if (!$order) {
            return self::error('Invalid payment order.', 403);
        }

        $token = (string) ($body['payment_token'] ?? '');
        $token_valid = $token !== '' && hash_equals((string) $order->get_meta('_zyra_headless_payment_token'), $token);
        if ($token_valid) {
            return [$order, $body];
        }

        // Authenticated owner fallback (for My Account "Pay Now" on existing pending orders).
        // Never allow unauthenticated order-id-only access.
        $user = self::user_from_token();
        if ($user instanceof WP_User && self::order_belongs_to_user($order, $user)) {
            return [$order, $body];
        }

        return self::error('Invalid payment order.', 403);
    }

    private static function razorpay_credentials(): array {
        $settings = get_option('woocommerce_razorpay_settings', []);
        $credentials = [
            'key_id' => is_array($settings) ? ($settings['key_id'] ?? $settings['key'] ?? '') : '',
            'key_secret' => is_array($settings) ? ($settings['key_secret'] ?? $settings['secret'] ?? '') : '',
        ];
        return apply_filters('zyra_headless_razorpay_credentials', $credentials);
    }

    private static function razorpay_webhook_secret(): string {
        $settings = get_option('woocommerce_razorpay_settings', []);
        $secret = '';
        if (is_array($settings)) {
            $secret = (string) ($settings['webhook_secret'] ?? $settings['razorpay_webhook_secret'] ?? '');
        }
        $secret = (string) apply_filters('zyra_headless_razorpay_webhook_secret', $secret);
        return trim($secret);
    }

    private static function razorpay_amount_for_order(WC_Order $order): int {
        return (int) round(((float) $order->get_total()) * 100);
    }

    private static function find_order_by_razorpay_order_id(string $razorpay_order_id): ?WC_Order {
        if ($razorpay_order_id === '' || !function_exists('wc_get_orders')) return null;
        $orders = wc_get_orders([
            'limit' => 1,
            'return' => 'objects',
            'meta_key' => '_zyra_razorpay_order_id',
            'meta_value' => $razorpay_order_id,
        ]);
        if (empty($orders) || !($orders[0] instanceof WC_Order)) return null;
        return $orders[0];
    }

    private static function razorpay_event_already_processed(WC_Order $order, string $event_id): bool {
        if ($event_id === '') return false;
        $processed = $order->get_meta('_zyra_razorpay_processed_events');
        return is_array($processed) && in_array($event_id, $processed, true);
    }

    private static function mark_razorpay_event_processed(WC_Order $order, string $event_id): void {
        if ($event_id === '') return;
        $processed = $order->get_meta('_zyra_razorpay_processed_events');
        $processed = is_array($processed) ? array_values($processed) : [];
        if (in_array($event_id, $processed, true)) return;
        $processed[] = $event_id;
        if (count($processed) > 50) {
            $processed = array_slice($processed, -50);
        }
        $order->update_meta_data('_zyra_razorpay_processed_events', $processed);
    }

    private static function razorpay_order_lock_name(int $order_id): string {
        return 'zyra_rzp_order_' . $order_id;
    }

    private static function acquire_order_lock(int $order_id, int $timeout = 10) {
        global $wpdb;
        if (!isset($wpdb) || !is_object($wpdb) || !method_exists($wpdb, 'get_var')) {
            return self::error('Payment lock unavailable.', 503);
        }
        $name = self::razorpay_order_lock_name($order_id);
        $result = $wpdb->get_var($wpdb->prepare('SELECT GET_LOCK(%s, %d)', $name, $timeout));
        if ((string) $result === '1') return true;
        return self::error('Payment is being processed. Please retry.', 409);
    }

    private static function release_order_lock(int $order_id): void {
        global $wpdb;
        if (!isset($wpdb) || !is_object($wpdb) || !method_exists($wpdb, 'get_var')) return;
        $name = self::razorpay_order_lock_name($order_id);
        // RELEASE_LOCK releases only when owned by the current MySQL session/connection.
        $wpdb->get_var($wpdb->prepare('SELECT RELEASE_LOCK(%s)', $name));
    }

    public static function create_razorpay_order(WP_REST_Request $request) {
        $payment_order = self::payment_order($request);
        if (is_wp_error($payment_order)) return $payment_order;
        [$order] = $payment_order;
        $credentials = self::razorpay_credentials();
        $key_id = (string) ($credentials['key_id'] ?? '');
        $key_secret = (string) ($credentials['key_secret'] ?? '');
        if (!$key_id || !$key_secret) return self::error('Razorpay credentials are not configured.', 503);

        $order_id = (int) $order->get_id();
        $lock = self::acquire_order_lock($order_id);
        if (is_wp_error($lock)) return $lock;

        try {
            // Re-fetch after lock to avoid stale paid/order state.
            $order = wc_get_order($order_id);
            if (!$order) return self::error('Invalid payment order.', 403);

            if ($order->is_paid()) {
                return self::error('Order is already paid.', 409);
            }

            $amount = self::razorpay_amount_for_order($order);
            $currency = (string) $order->get_currency();
            $existing_razorpay_order_id = (string) $order->get_meta('_zyra_razorpay_order_id');
            $existing_amount = (int) $order->get_meta('_zyra_razorpay_order_amount');
            $existing_currency = (string) $order->get_meta('_zyra_razorpay_order_currency');

            // Idempotency: reuse existing Razorpay order for same unpaid WC order when amount/currency match.
            if ($existing_razorpay_order_id !== '' && $existing_amount === $amount && $existing_currency === $currency) {
                return [
                    'key' => $key_id,
                    'order_id' => $existing_razorpay_order_id,
                    'amount' => $amount,
                    'currency' => $currency,
                    'name' => get_bloginfo('name'),
                    'description' => 'Order #' . $order->get_order_number(),
                    'prefill' => [
                        'name' => trim($order->get_billing_first_name() . ' ' . $order->get_billing_last_name()),
                        'email' => $order->get_billing_email(),
                        'contact' => $order->get_billing_phone(),
                    ],
                ];
            }

            // External call is held under lock to prevent duplicate remote Razorpay order creation.
            $response = wp_remote_post('https://api.razorpay.com/v1/orders', [
                'timeout' => 30,
                'headers' => ['Authorization' => 'Basic ' . base64_encode($key_id . ':' . $key_secret)],
                'body' => [
                    'amount' => $amount,
                    'currency' => $currency,
                    'receipt' => 'wc-' . $order->get_id(),
                    'notes[woocommerce_order_id]' => (string) $order->get_id(),
                ],
            ]);
            if (is_wp_error($response)) return self::error('Could not create the Razorpay order.', 502);
            $data = json_decode(wp_remote_retrieve_body($response), true);
            if (wp_remote_retrieve_response_code($response) >= 300 || empty($data['id'])) {
                return self::error((string) ($data['error']['description'] ?? 'Could not create the Razorpay order.'), 502);
            }

            // Re-fetch before save to reduce stale writes.
            $order = wc_get_order($order_id);
            if (!$order) return self::error('Invalid payment order.', 403);
            if ($order->is_paid()) {
                // Razorpay order may already exist remotely; do not overwrite with a new mapping.
                return self::error('Order is already paid.', 409);
            }

            $razorpay_order_id = sanitize_text_field((string) $data['id']);
            $order->update_meta_data('_zyra_razorpay_order_id', $razorpay_order_id);
            $order->update_meta_data('_zyra_razorpay_order_amount', (int) ($data['amount'] ?? $amount));
            $order->update_meta_data('_zyra_razorpay_order_currency', sanitize_text_field((string) ($data['currency'] ?? $currency)));
            $order->save();

            return [
                'key' => $key_id,
                'order_id' => $razorpay_order_id,
                'amount' => (int) ($data['amount'] ?? $amount),
                'currency' => (string) ($data['currency'] ?? $currency),
                'name' => get_bloginfo('name'),
                'description' => 'Order #' . $order->get_order_number(),
                'prefill' => [
                    'name' => trim($order->get_billing_first_name() . ' ' . $order->get_billing_last_name()),
                    'email' => $order->get_billing_email(),
                    'contact' => $order->get_billing_phone(),
                ],
            ];
        } finally {
            self::release_order_lock($order_id);
        }
    }

    public static function verify_razorpay_payment(WP_REST_Request $request) {
        $payment_order = self::payment_order($request);
        if (is_wp_error($payment_order)) return $payment_order;
        [$order, $body] = $payment_order;
        $credentials = self::razorpay_credentials();
        $razorpay_order_id = sanitize_text_field((string) ($body['razorpay_order_id'] ?? ''));
        $payment_id = sanitize_text_field((string) ($body['razorpay_payment_id'] ?? ''));
        $signature = sanitize_text_field((string) ($body['razorpay_signature'] ?? ''));
        $key_secret = (string) ($credentials['key_secret'] ?? '');

        if ($razorpay_order_id === '' || $payment_id === '' || $signature === '' || $key_secret === '') {
            return self::error('Razorpay payment verification failed.', 400);
        }

        $order_id = (int) $order->get_id();
        $lock = self::acquire_order_lock($order_id);
        if (is_wp_error($lock)) return $lock;

        try {
            $order = wc_get_order($order_id);
            if (!$order) return self::error('Invalid payment order.', 403);

            $expected_order_id = (string) $order->get_meta('_zyra_razorpay_order_id');
            if ($expected_order_id === '' || !hash_equals($expected_order_id, $razorpay_order_id)) {
                return self::error('Razorpay payment verification failed.', 400);
            }

            $expected_signature = hash_hmac('sha256', $razorpay_order_id . '|' . $payment_id, $key_secret);
            if (!hash_equals($expected_signature, $signature)) {
                return self::error('Razorpay payment verification failed.', 400);
            }

            $existing_payment_id = (string) $order->get_meta('_zyra_razorpay_payment_id');
            if ($order->is_paid()) {
                if ($existing_payment_id !== '' && !hash_equals($existing_payment_id, $payment_id)) {
                    return self::error('Order is already paid with a different payment.', 409);
                }
                $order->update_meta_data('_zyra_razorpay_payment_id', $payment_id);
                $order->update_meta_data('_zyra_razorpay_payment_status', 'verified');
                $order->save();
                return ['success' => true, 'order_id' => $order->get_id(), 'status' => $order->get_status(), 'idempotent' => true];
            }

            if ($existing_payment_id !== '' && hash_equals($existing_payment_id, $payment_id)) {
                return ['success' => true, 'order_id' => $order->get_id(), 'status' => $order->get_status(), 'idempotent' => true];
            }

            $order->update_meta_data('_zyra_razorpay_payment_id', $payment_id);
            $order->update_meta_data('_zyra_razorpay_payment_status', 'verified');
            $order->add_order_note('Razorpay payment verified by storefront. Payment ID: ' . $payment_id);
            $order->payment_complete($payment_id);
            $order->save();

            return ['success' => true, 'order_id' => $order->get_id(), 'status' => $order->get_status()];
        } finally {
            self::release_order_lock($order_id);
        }
    }

    public static function razorpay_webhook(WP_REST_Request $request) {
        $secret = self::razorpay_webhook_secret();
        if ($secret === '') {
            return self::error('Razorpay webhook secret is not configured.', 503);
        }

        $signature = (string) $request->get_header('x-razorpay-signature');
        $raw_body = (string) $request->get_body();
        if ($signature === '' || $raw_body === '') {
            return self::error('Invalid webhook request.', 400);
        }

        $expected = hash_hmac('sha256', $raw_body, $secret);
        if (!hash_equals($expected, $signature)) {
            return self::error('Invalid webhook signature.', 400);
        }

        $event = json_decode($raw_body, true);
        if (!is_array($event)) {
            return self::error('Invalid webhook payload.', 400);
        }

        $event_name = sanitize_text_field((string) ($event['event'] ?? ''));
        $event_id = sanitize_text_field((string) ($event['id'] ?? $event['event_id'] ?? ''));
        $payload = is_array($event['payload'] ?? null) ? $event['payload'] : [];

        $payment_entity = $payload['payment']['entity'] ?? [];
        $order_entity = $payload['order']['entity'] ?? [];
        $payment_entity = is_array($payment_entity) ? $payment_entity : [];
        $order_entity = is_array($order_entity) ? $order_entity : [];

        $razorpay_order_id = sanitize_text_field((string) ($payment_entity['order_id'] ?? $order_entity['id'] ?? ''));
        $payment_id = sanitize_text_field((string) ($payment_entity['id'] ?? ''));
        $currency = sanitize_text_field((string) ($payment_entity['currency'] ?? $order_entity['currency'] ?? ''));
        $amount = isset($payment_entity['amount']) ? (int) $payment_entity['amount'] : (isset($order_entity['amount_paid']) ? (int) $order_entity['amount_paid'] : 0);

        if ($razorpay_order_id === '') {
            return self::error('Webhook missing Razorpay order ID.', 400);
        }

        $order = self::find_order_by_razorpay_order_id($razorpay_order_id);
        if (!$order) {
            // Unknown order - acknowledge to avoid noisy retries, but do not mutate anything.
            return ['success' => true, 'ignored' => true, 'reason' => 'order_not_found'];
        }

        $order_id = (int) $order->get_id();
        $lock = self::acquire_order_lock($order_id);
        if (is_wp_error($lock)) return $lock;

        try {
            // Re-fetch after lock to avoid stale state/races.
            $order = wc_get_order($order_id);
            if (!$order) {
                return ['success' => true, 'ignored' => true, 'reason' => 'order_not_found'];
            }

            $stored_razorpay_order_id = (string) $order->get_meta('_zyra_razorpay_order_id');
            if ($stored_razorpay_order_id !== '' && !hash_equals($stored_razorpay_order_id, $razorpay_order_id)) {
                return self::error('Webhook order mismatch.', 400);
            }

            if ($event_id !== '' && self::razorpay_event_already_processed($order, $event_id)) {
                return ['success' => true, 'idempotent' => true, 'order_id' => $order->get_id()];
            }

            $expected_amount = self::razorpay_amount_for_order($order);
            $expected_currency = (string) $order->get_currency();
            if ($currency !== '' && !hash_equals(strtolower($expected_currency), strtolower($currency))) {
                return self::error('Webhook currency mismatch.', 400);
            }
            if ($amount > 0 && $amount !== $expected_amount) {
                return self::error('Webhook amount mismatch.', 400);
            }

            $existing_payment_id = (string) $order->get_meta('_zyra_razorpay_payment_id');
            $successful_events = ['payment.captured', 'order.paid'];
            $failed_events = ['payment.failed'];

        if (in_array($event_name, $successful_events, true)) {
            if ($payment_id === '' && $event_name === 'payment.captured') {
                return self::error('Webhook missing payment ID.', 400);
            }

            if ($order->is_paid()) {
                if ($payment_id !== '' && $existing_payment_id !== '' && !hash_equals($existing_payment_id, $payment_id)) {
                    $order->add_order_note('Razorpay webhook reported a different payment ID for an already-paid order. Existing: ' . $existing_payment_id . ' New: ' . $payment_id);
                    self::mark_razorpay_event_processed($order, $event_id);
                    $order->save();
                    return ['success' => true, 'idempotent' => true, 'order_id' => $order->get_id(), 'status' => $order->get_status()];
                }
                if ($payment_id !== '' && $existing_payment_id === '') {
                    $order->update_meta_data('_zyra_razorpay_payment_id', $payment_id);
                }
                $order->update_meta_data('_zyra_razorpay_payment_status', 'captured');
                self::mark_razorpay_event_processed($order, $event_id);
                $order->save();
                return ['success' => true, 'idempotent' => true, 'order_id' => $order->get_id(), 'status' => $order->get_status()];
            }

            if ($payment_id !== '') $order->update_meta_data('_zyra_razorpay_payment_id', $payment_id);
            $order->update_meta_data('_zyra_razorpay_payment_status', 'captured');
            $order->add_order_note('Razorpay webhook confirmed payment. Event: ' . $event_name . ($payment_id ? ' Payment ID: ' . $payment_id : ''));
            self::mark_razorpay_event_processed($order, $event_id);
            if ($payment_id) {
                $order->payment_complete($payment_id);
            } else {
                $order->payment_complete();
            }
            $order->save();
            return ['success' => true, 'order_id' => $order->get_id(), 'status' => $order->get_status()];
        }

        if (in_array($event_name, $failed_events, true)) {
            if ($order->is_paid()) {
                self::mark_razorpay_event_processed($order, $event_id);
                $order->add_order_note('Razorpay failure webhook ignored because order is already paid. Payment ID: ' . $payment_id);
                $order->save();
                return ['success' => true, 'ignored' => true, 'reason' => 'already_paid'];
            }

            $order->update_meta_data('_zyra_razorpay_payment_status', 'failed');
            if ($payment_id !== '') $order->update_meta_data('_zyra_razorpay_last_failed_payment_id', $payment_id);
            $order->add_order_note('Razorpay payment failed. Payment ID: ' . $payment_id);
            self::mark_razorpay_event_processed($order, $event_id);
            $order->save();
            return ['success' => true, 'order_id' => $order->get_id(), 'status' => $order->get_status()];
        }

        // Unknown/unhandled event: acknowledge after signature validation.
        self::mark_razorpay_event_processed($order, $event_id);
        $order->save();
        return ['success' => true, 'ignored' => true, 'reason' => 'unhandled_event'];
        } finally {
            self::release_order_lock($order_id);
        }
    }

    public static function orders() {
        $user = self::user_from_token();
        $orders = array_values(array_filter(
            self::orders_for_user($user),
            static fn(WC_Order $order): bool => self::order_belongs_to_user($order, $user)
        ));
        return array_map(static function (WC_Order $order): array { return self::order_response($order, true, false); }, $orders);
    }

    public static function order(WP_REST_Request $request) {
        $user = self::user_from_token();
        $order = wc_get_order(absint($request['id']));
        if (!$order || !self::order_belongs_to_user($order, $user)) return self::error('Order not found.', 404);
        return self::order_response($order, true, false);
    }

    public static function guest_order(WP_REST_Request $request) {
        $woocommerce_error = self::require_woocommerce();
        if ($woocommerce_error) return $woocommerce_error;

        $body = self::body($request);
        $order_id = absint($body['order_id'] ?? $body['id'] ?? 0);
        $access_token = trim((string) ($body['access_token'] ?? $body['guest_order_token'] ?? ''));

        if ($order_id <= 0 || $access_token === '') {
            return self::error('Order ID and access token are required.', 400);
        }

        $order = wc_get_order($order_id);
        if (!$order || $order->get_meta('_zyra_headless_source') !== 'react') {
            return self::error('Order not found.', 404);
        }

        $stored_hash = (string) $order->get_meta(self::GUEST_ORDER_TOKEN_META);
        $expires = absint($order->get_meta(self::GUEST_ORDER_TOKEN_EXPIRES_META));
        if ($stored_hash === '' || $expires < time()) {
            return self::error('Order access token is invalid or expired.', 403);
        }

        $candidate_hash = hash('sha256', $access_token);
        if (!hash_equals($stored_hash, $candidate_hash)) {
            return self::error('Order access token is invalid or expired.', 403);
        }

        return self::order_response($order);
    }


    public static function lookup_order(WP_REST_Request $request) {
        $woocommerce_error = self::require_woocommerce();
        if ($woocommerce_error) return $woocommerce_error;

        $body = self::body($request);
        $order_id = absint($body['order_id'] ?? $body['id'] ?? 0);
        $billing_email = sanitize_email((string) ($body['billing_email'] ?? $body['email'] ?? ''));

        if ($order_id <= 0 || $billing_email === '') {
            return self::error('Order number and billing email are required.', 400);
        }

        $order = wc_get_order($order_id);
        if (!$order || $order->get_meta('_zyra_headless_source') !== 'react') {
            return self::error('Order not found.', 404);
        }

        $order_email = strtolower(trim(sanitize_email((string) $order->get_billing_email())));
        $request_email = strtolower(trim($billing_email));
        if ($order_email === '' || $request_email === '' || !hash_equals($order_email, $request_email)) {
            return self::error('Order not found.', 404);
        }

        return self::order_response($order);
    }
    private static function orders_for_user(WP_User $user): array {
        $orders = wc_get_orders(['customer_id' => $user->ID, 'limit' => 50, 'orderby' => 'date', 'order' => 'DESC']);
        $email_orders = wc_get_orders(['billing_email' => $user->user_email, 'limit' => 50, 'orderby' => 'date', 'order' => 'DESC']);
        $orders_by_id = [];
        foreach (array_merge($orders, $email_orders) as $order) {
            $orders_by_id[$order->get_id()] = $order;
        }
        usort($orders_by_id, static function (WC_Order $left, WC_Order $right): int {
            $left_date = $left->get_date_created();
            $right_date = $right->get_date_created();
            $left_ts = $left_date ? (int) $left_date->getTimestamp() : null;
            $right_ts = $right_date ? (int) $right_date->getTimestamp() : null;

            if ($left_ts !== $right_ts) {
                // Null/invalid dates sort after valid dates; valid dates sort newest first.
                if ($left_ts === null) return 1;
                if ($right_ts === null) return -1;
                return $right_ts <=> $left_ts;
            }

            return (int) $right->get_id() <=> (int) $left->get_id();
        });
        return array_slice($orders_by_id, 0, 50);
    }

    private static function order_belongs_to_user(WC_Order $order, WP_User $user): bool {
        $customer_id = (int) $order->get_customer_id();
        if ($customer_id > 0) {
            return $customer_id === (int) $user->ID;
        }

        $order_email = strtolower(trim((string) $order->get_billing_email()));
        $user_email = strtolower(trim((string) $user->user_email));
        return $order_email !== '' && $user_email !== '' && hash_equals($user_email, $order_email);
    }

    private static function addresses_meta_key(): string {
        return '_zyra_headless_addresses';
    }

    private static function normalize_address_book_entry(array $input, bool $partial = false): array {
        $label = sanitize_text_field((string) ($input['label'] ?? $input['tag'] ?? 'Home'));
        $name = sanitize_text_field((string) ($input['name'] ?? ''));
        $phone = sanitize_text_field((string) ($input['phone'] ?? ''));
        $email = sanitize_email((string) ($input['email'] ?? ''));
        $line1 = sanitize_text_field((string) ($input['address_1'] ?? $input['line1'] ?? $input['address'] ?? ''));
        $line2 = sanitize_text_field((string) ($input['address_2'] ?? $input['line2'] ?? ''));
        $city = sanitize_text_field((string) ($input['city'] ?? ''));
        $state = sanitize_text_field((string) ($input['state'] ?? ''));
        $postcode = sanitize_text_field((string) ($input['postcode'] ?? $input['pin'] ?? $input['postalCode'] ?? ''));
        $country = sanitize_text_field((string) ($input['country'] ?? 'IN'));

        $allowed_labels = ['Home', 'Office', 'Other'];
        if (!in_array($label, $allowed_labels, true)) $label = 'Other';

        $entry = [
            'id' => sanitize_text_field((string) ($input['id'] ?? '')),
            'label' => $label,
            'name' => $name,
            'phone' => $phone,
            'email' => $email,
            'address_1' => $line1,
            'address_2' => $line2,
            'city' => $city,
            'state' => $state,
            'postcode' => $postcode,
            'country' => $country,
            'is_default_billing' => !empty($input['is_default_billing']),
            'is_default_shipping' => !empty($input['is_default_shipping']),
        ];

        if (!$partial) {
            $required = ['name','phone','address_1','city','state','postcode','country'];
            foreach ($required as $field) {
                if (trim((string) $entry[$field]) === '') {
                    return ['__error' => 'Missing required address field: ' . $field];
                }
            }
            if (!preg_match('/^[A-Za-z0-9 -]{3,10}$/', $entry['postcode'])) {
                return ['__error' => 'Invalid PIN/postcode.'];
            }
            if ($entry['email'] !== '' && !is_email($entry['email'])) {
                return ['__error' => 'Invalid email address.'];
            }
        }

        return $entry;
    }

    private static function get_address_book(int $user_id): array {
        $book = get_user_meta($user_id, self::addresses_meta_key(), true);
        if (!is_array($book)) return [];

        $normalized = [];
        foreach ($book as $entry) {
            if (!is_array($entry)) continue;
            $item = self::normalize_address_book_entry($entry, true);
            if (!empty($item['__error'])) continue;
            if (trim((string) $item['id']) === '') continue;
            $normalized[] = $item;
        }
        return array_values($normalized);
    }

    private static function save_address_book(int $user_id, array $book): void {
        update_user_meta($user_id, self::addresses_meta_key(), array_values($book));
        self::sync_default_addresses_to_customer($user_id, $book);
    }

    private static function sync_default_addresses_to_customer(int $user_id, array $book): void {
        if (!function_exists('wc_get_customer')) return;
        $customer = new WC_Customer($user_id);
        $default_shipping = null;
        $default_billing = null;
        foreach ($book as $entry) {
            if (!$default_shipping && !empty($entry['is_default_shipping'])) $default_shipping = $entry;
            if (!$default_billing && !empty($entry['is_default_billing'])) $default_billing = $entry;
        }
        $default_shipping = $default_shipping ?: ($book[0] ?? null);
        $default_billing = $default_billing ?: ($book[0] ?? null);

        $map = static function ($entry): array {
            $parts = preg_split('/\s+/', trim((string) ($entry['name'] ?? '')), 2);
            return [
                'first_name' => sanitize_text_field($parts[0] ?? ''),
                'last_name' => sanitize_text_field($parts[1] ?? ''),
                'address_1' => sanitize_text_field((string) ($entry['address_1'] ?? '')),
                'address_2' => sanitize_text_field((string) ($entry['address_2'] ?? '')),
                'city' => sanitize_text_field((string) ($entry['city'] ?? '')),
                'state' => sanitize_text_field((string) ($entry['state'] ?? '')),
                'postcode' => sanitize_text_field((string) ($entry['postcode'] ?? '')),
                'country' => sanitize_text_field((string) ($entry['country'] ?? 'IN')),
                'phone' => sanitize_text_field((string) ($entry['phone'] ?? '')),
                'email' => sanitize_email((string) ($entry['email'] ?? '')),
            ];
        };

        if (is_array($default_billing)) $customer->set_billing($map($default_billing));
        if (is_array($default_shipping)) $customer->set_shipping($map($default_shipping));
        $customer->save();
    }

    public static function update_profile(WP_REST_Request $request) {
        $user = self::user_from_token();
        if (!$user) return self::error('Authentication required.', 401, 'zyra_auth_required');

        $body = self::body($request);
        $name = sanitize_text_field((string) ($body['name'] ?? $body['first_name'] ?? ''));
        $name = trim(preg_replace('/\s+/', ' ', $name));
        if ($name === '' || strlen($name) < 2 || strlen($name) > 60) {
            return self::error('Please enter a valid name (2-60 characters).', 400, 'zyra_invalid_name');
        }

        $parts = preg_split('/\s+/', $name, 2);
        $first_name = sanitize_text_field($parts[0] ?? $name);
        $last_name = sanitize_text_field($parts[1] ?? '');

        wp_update_user([
            'ID' => $user->ID,
            'display_name' => $name,
            'first_name' => $first_name,
            'last_name' => $last_name,
        ]);

        if (function_exists('wc_get_customer')) {
            $customer = new WC_Customer($user->ID);
            $customer->set_first_name($first_name);
            $customer->set_last_name($last_name);
            $customer->set_display_name($name);
            $customer->save();
        }

        $updated = get_user_by('id', $user->ID);
        return self::user_response($updated ?: $user, '');
    }

    public static function change_password(WP_REST_Request $request) {
        $user = self::user_from_token();
        if (!$user) return self::error('Authentication required.', 401, 'zyra_auth_required');

        $body = self::body($request);
        $current = (string) ($body['current_password'] ?? '');
        $new = (string) ($body['new_password'] ?? '');
        $confirm = (string) ($body['confirm_password'] ?? '');

        if ($current === '' || $new === '' || $confirm === '') {
            return self::error('Current password, new password, and confirmation are required.', 400, 'zyra_password_invalid');
        }
        if (!wp_check_password($current, $user->user_pass, $user->ID)) {
            return self::error('Current password is incorrect.', 403, 'zyra_password_incorrect');
        }
        if (strlen($new) < 8) {
            return self::error('New password must be at least 8 characters.', 400, 'zyra_password_weak');
        }
        if (hash_equals($new, $current)) {
            return self::error('New password must be different from current password.', 400, 'zyra_password_same');
        }
        if (!hash_equals($new, $confirm)) {
            return self::error('New password and confirmation do not match.', 400, 'zyra_password_mismatch');
        }

        wp_set_password($new, $user->ID);
        // Re-issue token so the current session remains usable after password change.
        $token = self::issue_token($user->ID);
        $fresh = get_user_by('id', $user->ID);
        return self::user_response($fresh ?: $user, $token);
    }

    public static function get_address() {
        $user = self::user_from_token();
        $customer = new WC_Customer($user->ID);
        return ['billing' => $customer->get_billing(), 'shipping' => $customer->get_shipping()];
    }

    public static function save_address(WP_REST_Request $request) {
        $user = self::user_from_token();
        $body = self::body($request);
        $customer = new WC_Customer($user->ID);
        if (isset($body['billing'])) $customer->set_billing(self::address((array) $body['billing']));
        if (isset($body['shipping'])) $customer->set_shipping(self::address((array) $body['shipping']));
        $customer->save();
        return self::get_address();
    }

    public static function get_addresses() {
        $user = self::user_from_token();
        return ['addresses' => self::get_address_book($user->ID)];
    }

    public static function create_address(WP_REST_Request $request) {
        $user = self::user_from_token();
        $book = self::get_address_book($user->ID);
        if (count($book) >= 10) return self::error('Maximum 10 saved addresses allowed.', 400);

        $entry = self::normalize_address_book_entry(self::body($request), false);
        if (!empty($entry['__error'])) return self::error((string) $entry['__error'], 400);

        $entry['id'] = 'addr_' . self::random_token(12);
        if (empty($book)) {
            $entry['is_default_billing'] = true;
            $entry['is_default_shipping'] = true;
        }
        if (!empty($entry['is_default_billing'])) {
            foreach ($book as &$existing) $existing['is_default_billing'] = false;
            unset($existing);
        }
        if (!empty($entry['is_default_shipping'])) {
            foreach ($book as &$existing) $existing['is_default_shipping'] = false;
            unset($existing);
        }
        // Ensure at least one default remains.
        $book[] = $entry;
        $has_billing = count(array_filter($book, static fn($a) => !empty($a['is_default_billing']))) > 0;
        $has_shipping = count(array_filter($book, static fn($a) => !empty($a['is_default_shipping']))) > 0;
        if (!$has_billing) $book[0]['is_default_billing'] = true;
        if (!$has_shipping) $book[0]['is_default_shipping'] = true;

        self::save_address_book($user->ID, $book);
        return ['addresses' => self::get_address_book($user->ID), 'address' => $entry];
    }

    public static function update_address(WP_REST_Request $request) {
        $user = self::user_from_token();
        $id = sanitize_text_field((string) $request['id']);
        $book = self::get_address_book($user->ID);
        $found = false;
        foreach ($book as $index => $existing) {
            if ((string) ($existing['id'] ?? '') !== $id) continue;
            $payload = self::body($request);
            $payload['id'] = $id;
            $entry = self::normalize_address_book_entry(array_merge($existing, $payload), false);
            if (!empty($entry['__error'])) return self::error((string) $entry['__error'], 400);

            if (!empty($entry['is_default_billing'])) {
                foreach ($book as &$other) $other['is_default_billing'] = false;
                unset($other);
            }
            if (!empty($entry['is_default_shipping'])) {
                foreach ($book as &$other) $other['is_default_shipping'] = false;
                unset($other);
            }
            $book[$index] = $entry;
            $found = true;
            break;
        }
        if (!$found) return self::error('Address not found.', 404);

        $has_billing = count(array_filter($book, static fn($a) => !empty($a['is_default_billing']))) > 0;
        $has_shipping = count(array_filter($book, static fn($a) => !empty($a['is_default_shipping']))) > 0;
        if (!$has_billing) $book[0]['is_default_billing'] = true;
        if (!$has_shipping) $book[0]['is_default_shipping'] = true;

        self::save_address_book($user->ID, $book);
        return ['addresses' => self::get_address_book($user->ID)];
    }

    public static function delete_address(WP_REST_Request $request) {
        $user = self::user_from_token();
        $id = sanitize_text_field((string) $request['id']);
        $book = self::get_address_book($user->ID);
        $index = null;
        foreach ($book as $i => $entry) {
            if ((string) ($entry['id'] ?? '') === $id) { $index = $i; break; }
        }
        if ($index === null) return self::error('Address not found.', 404);

        $target = $book[$index];
        $remaining = array_values(array_filter($book, static fn($entry) => (string) ($entry['id'] ?? '') !== $id));

        if (!empty($target['is_default_billing']) || !empty($target['is_default_shipping'])) {
            $replacement = sanitize_text_field((string) (self::body($request)['replacement_id'] ?? ''));
            if ($replacement === '' && count($remaining) === 1) $replacement = (string) ($remaining[0]['id'] ?? '');
            if ($replacement === '' && count($remaining) > 0) {
                return self::error('Select a replacement default address before deleting this default address.', 400);
            }
            foreach ($remaining as &$entry) {
                if ($replacement !== '' && (string) $entry['id'] === $replacement) {
                    if (!empty($target['is_default_billing'])) $entry['is_default_billing'] = true;
                    if (!empty($target['is_default_shipping'])) $entry['is_default_shipping'] = true;
                }
            }
            unset($entry);
        }

        $has_billing = count(array_filter($remaining, static fn($a) => !empty($a['is_default_billing']))) > 0;
        $has_shipping = count(array_filter($remaining, static fn($a) => !empty($a['is_default_shipping']))) > 0;
        if (!$has_billing && isset($remaining[0])) $remaining[0]['is_default_billing'] = true;
        if (!$has_shipping && isset($remaining[0])) $remaining[0]['is_default_shipping'] = true;

        self::save_address_book($user->ID, $remaining);
        return ['addresses' => self::get_address_book($user->ID)];
    }

    public static function set_default_address(WP_REST_Request $request) {
        $user = self::user_from_token();
        $id = sanitize_text_field((string) $request['id']);
        $body = self::body($request);
        $type = sanitize_text_field((string) ($body['type'] ?? 'shipping'));
        $book = self::get_address_book($user->ID);
        $found = false;
        foreach ($book as $entry) {
            if ((string) ($entry['id'] ?? '') === $id) { $found = true; break; }
        }
        if (!$found) return self::error('Address not found.', 404);

        foreach ($book as &$entry) {
            $is_target = (string) ($entry['id'] ?? '') === $id;
            if ($type === 'billing' || $type === 'both') $entry['is_default_billing'] = $is_target;
            if ($type === 'shipping' || $type === 'both') $entry['is_default_shipping'] = $is_target;
        }
        unset($entry);

        self::save_address_book($user->ID, $book);
        return ['addresses' => self::get_address_book($user->ID)];
    }

    public static function render_admin_order_details($order): void {
        if (!$order instanceof WC_Order || $order->get_meta('_zyra_headless_source') !== 'react') return;

        echo '<div class="zyra-headless-order-details" style="margin-top:16px;padding:12px;border:1px solid #dcdcde;background:#f6f7f7;">';
        echo '<h3 style="margin:0 0 8px;">Zyra Luxe React order</h3>';
        echo '<p style="margin:0 0 8px;">This order was created through the headless React storefront.</p>';

        if ($order->get_meta('_zyra_booking') === 'yes') {
            echo '<strong>Booking details</strong><ul style="margin:6px 0 0 18px;">';
            foreach (['service' => 'Service', 'date' => 'Date', 'time' => 'Time', 'timezone' => 'Timezone', 'notes' => 'Notes'] as $key => $label) {
                $value = $order->get_meta('_zyra_booking_' . $key);
                if ($value !== '') echo '<li><strong>' . esc_html($label) . ':</strong> ' . esc_html($value) . '</li>';
            }
            echo '</ul>';
        }
        echo '</div>';
    }
}

Zyra_Luxe_Headless_API::boot();
