<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\PlatformSetting;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PlatformSettingController extends Controller
{
    public const MAINTENANCE_DEFAULTS = [
        'is_enabled' => false,
        'title' => 'Scheduled System Maintenance',
        'message' => 'We are upgrading YettoExplore to serve you better. Services will be back online shortly.',
        'scheduled_start_at' => null,
        'scheduled_end_at' => null,
        'show_banner_before_minutes' => 60,
        'allow_public_browsing' => false,
    ];

    public const SUPPORT_DEFAULTS = [
        'brand_name' => 'Yet To Explore',
        'tagline' => 'Curated Travel Packages & Multi-Agency Booking Platform',
        'support_email' => 'support@yettoexplore.com',
        'support_phone' => '+92 300 0000000',
        'whatsapp_number' => '+92 300 0000000',
        'office_address' => 'Blue Area, Islamabad, Pakistan',
        'office_hours' => 'Mon – Sat, 9:00 AM – 7:00 PM (PKT)',
        'facebook_url' => '',
        'instagram_url' => '',
        'youtube_url' => '',
        'footer_credit' => 'Powered by Yet To Explore',
    ];

    public const LEGAL_DEFAULTS = [
        'terms_title' => 'Terms & Conditions',
        'terms_content' => "Welcome to Yet To Explore. By accessing or booking any tour package on our platform, you agree to comply with our booking, payment, and travel guidelines.\n\n1. Bookings & Confirmations\nAll tour bookings are subject to hotel and seat availability.\n\n2. Traveler Responsibilities\nTravelers must carry valid identification/passports and adhere to departure schedules.",
        'privacy_title' => 'Privacy Policy',
        'privacy_content' => "Yet To Explore respects your privacy and protects your personal travel information.\n\n1. Information We Collect\nWe collect your name, contact details, and passenger information strictly to process tour reservations.\n\n2. Data Security\nWe never sell your personal information to third parties.",
        'refund_title' => 'Refund & Cancellation Policy',
        'refund_content' => "Cancellation requests must be submitted in writing through our support channels.\n\n• 14+ days before departure: 80% refund\n• 7–13 days before departure: 50% refund\n• Less than 7 days before departure: Non-refundable (rescheduling may apply subject to hotel policy).",
        'last_updated' => null,
    ];

    /**
     * Compute real-time maintenance state (instant toggle OR active scheduled window).
     */
    public static function computeMaintenanceState(): array
    {
        $cfg = PlatformSetting::getJson('maintenance', self::MAINTENANCE_DEFAULTS);
        $now = Carbon::now();

        $startAt = !empty($cfg['scheduled_start_at']) ? Carbon::parse($cfg['scheduled_start_at']) : null;
        $endAt = !empty($cfg['scheduled_end_at']) ? Carbon::parse($cfg['scheduled_end_at']) : null;

        $inScheduledWindow = false;
        $isUpcoming = false;

        if ($startAt) {
            if ($endAt) {
                $inScheduledWindow = $now->between($startAt, $endAt);
            } else {
                $inScheduledWindow = $now->greaterThanOrEqualTo($startAt);
            }

            $leadMinutes = max(5, (int) ($cfg['show_banner_before_minutes'] ?? 60));
            if (!$inScheduledWindow && $startAt->isFuture() && $now->diffInMinutes($startAt) <= $leadMinutes) {
                $isUpcoming = true;
            }
        }

        $isInstant = (bool) ($cfg['is_enabled'] ?? false);
        $isActive = $isInstant || $inScheduledWindow;

        return [
            'is_active' => $isActive,
            'is_instant' => $isInstant,
            'is_scheduled_active' => $inScheduledWindow,
            'is_upcoming' => $isUpcoming,
            'title' => $cfg['title'] ?? self::MAINTENANCE_DEFAULTS['title'],
            'message' => $cfg['message'] ?? self::MAINTENANCE_DEFAULTS['message'],
            'scheduled_start_at' => $cfg['scheduled_start_at'] ?? null,
            'scheduled_end_at' => $cfg['scheduled_end_at'] ?? null,
            'show_banner_before_minutes' => (int) ($cfg['show_banner_before_minutes'] ?? 60),
            'allow_public_browsing' => (bool) ($cfg['allow_public_browsing'] ?? false),
            'server_time' => $now->toIso8601String(),
        ];
    }

    // ── PUBLIC ENDPOINTS ─────────────────────────────────────

    public function publicMaintenanceStatus(): JsonResponse
    {
        return response()->json([
            'success' => true,
            'data' => self::computeMaintenanceState(),
        ]);
    }

    public function publicSupportInfo(): JsonResponse
    {
        return response()->json([
            'success' => true,
            'data' => PlatformSetting::getJson('support_settings', self::SUPPORT_DEFAULTS),
        ]);
    }

    public function publicLegalContent(): JsonResponse
    {
        return response()->json([
            'success' => true,
            'data' => PlatformSetting::getJson('legal_settings', self::LEGAL_DEFAULTS),
        ]);
    }

    // ── SUPER ADMIN MAINTENANCE ENDPOINTS ────────────────────

    public function getMaintenance(): JsonResponse
    {
        return response()->json([
            'success' => true,
            'data' => self::computeMaintenanceState(),
        ]);
    }

    public function updateMaintenance(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'is_enabled' => 'nullable|boolean',
            'title' => 'required|string|max:160',
            'message' => 'required|string|max:1000',
            'scheduled_start_at' => 'nullable|date',
            'scheduled_end_at' => 'nullable|date|after_or_equal:scheduled_start_at',
            'show_banner_before_minutes' => 'nullable|integer|min:5|max:1440',
            'allow_public_browsing' => 'nullable|boolean',
        ]);

        $current = PlatformSetting::getJson('maintenance', self::MAINTENANCE_DEFAULTS);
        $merged = array_merge($current, [
            'is_enabled' => $request->has('is_enabled') ? $request->boolean('is_enabled') : (bool) ($current['is_enabled'] ?? false),
            'title' => trim($validated['title']),
            'message' => trim($validated['message']),
            'scheduled_start_at' => $validated['scheduled_start_at'] ?? null,
            'scheduled_end_at' => $validated['scheduled_end_at'] ?? null,
            'show_banner_before_minutes' => (int) ($validated['show_banner_before_minutes'] ?? 60),
            'allow_public_browsing' => $request->boolean('allow_public_browsing', false),
        ]);

        PlatformSetting::setJson('maintenance', 'maintenance', $merged, $request->user()?->id);

        return response()->json([
            'success' => true,
            'message' => 'Maintenance settings saved successfully.',
            'data' => self::computeMaintenanceState(),
        ]);
    }

    public function toggleInstantMaintenance(Request $request): JsonResponse
    {
        $current = PlatformSetting::getJson('maintenance', self::MAINTENANCE_DEFAULTS);
        $nextState = $request->has('is_enabled')
            ? $request->boolean('is_enabled')
            : !((bool) ($current['is_enabled'] ?? false));

        $current['is_enabled'] = $nextState;
        PlatformSetting::setJson('maintenance', 'maintenance', $current, $request->user()?->id);

        return response()->json([
            'success' => true,
            'message' => $nextState
                ? 'Maintenance Mode is now ACTIVE.'
                : 'Maintenance Mode has been turned OFF. Platform is live.',
            'data' => self::computeMaintenanceState(),
        ]);
    }

    // ── SUPER ADMIN SUPPORT SETTINGS ─────────────────────────

    public function getSupportSettings(): JsonResponse
    {
        return response()->json([
            'success' => true,
            'data' => PlatformSetting::getJson('support_settings', self::SUPPORT_DEFAULTS),
        ]);
    }

    public function updateSupportSettings(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'brand_name' => 'required|string|max:120',
            'tagline' => 'nullable|string|max:240',
            'support_email' => 'required|email|max:160',
            'support_phone' => 'nullable|string|max:40',
            'whatsapp_number' => 'nullable|string|max:40',
            'office_address' => 'nullable|string|max:255',
            'office_hours' => 'nullable|string|max:160',
            'facebook_url' => 'nullable|string|max:255',
            'instagram_url' => 'nullable|string|max:255',
            'youtube_url' => 'nullable|string|max:255',
            'footer_credit' => 'nullable|string|max:180',
        ]);

        $saved = PlatformSetting::setJson(
            'support',
            'support_settings',
            array_merge(self::SUPPORT_DEFAULTS, $validated),
            $request->user()?->id
        );

        return response()->json([
            'success' => true,
            'message' => 'Support & platform branding settings updated successfully.',
            'data' => $saved,
        ]);
    }

    // ── SUPER ADMIN LEGAL CMS SETTINGS ───────────────────────

    public function getLegalSettings(): JsonResponse
    {
        return response()->json([
            'success' => true,
            'data' => PlatformSetting::getJson('legal_settings', self::LEGAL_DEFAULTS),
        ]);
    }

    public function updateLegalSettings(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'terms_title' => 'required|string|max:160',
            'terms_content' => 'required|string',
            'privacy_title' => 'required|string|max:160',
            'privacy_content' => 'required|string',
            'refund_title' => 'required|string|max:160',
            'refund_content' => 'required|string',
        ]);

        $validated['last_updated'] = Carbon::now()->toIso8601String();

        $saved = PlatformSetting::setJson(
            'legal',
            'legal_settings',
            array_merge(self::LEGAL_DEFAULTS, $validated),
            $request->user()?->id
        );

        return response()->json([
            'success' => true,
            'message' => 'Legal policies updated successfully.',
            'data' => $saved,
        ]);
    }
}
