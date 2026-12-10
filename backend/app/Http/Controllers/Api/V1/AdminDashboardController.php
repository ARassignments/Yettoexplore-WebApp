<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Agency;
use App\Models\Booking;
use App\Models\Destination;
use App\Models\Tour;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

class AdminDashboardController extends Controller
{
    /**
     * Get Platform-Wide KPI Analytics for Super Admin.
     */
    public function stats(Request $request): JsonResponse
    {
        $currentUserId = $request->user()?->id;

        // Single-pass SQL aggregates (replaces 10+ separate COUNT/SUM round-trips)
        $bookingAgg = Booking::withoutGlobalScopes()
            ->selectRaw("
                COUNT(*) as total_bookings,
                SUM(CASE WHEN status = 'confirmed' THEN 1 ELSE 0 END) as confirmed_bookings,
                COALESCE(SUM(CASE WHEN payment_status = 'paid' THEN total_amount ELSE 0 END), 0) as total_gmv,
                COALESCE(SUM(adults_count + children_count), 0) as total_passengers
            ")
            ->first();

        $agencyAgg = Agency::query()
            ->selectRaw('COUNT(*) as total_agencies, SUM(CASE WHEN is_verified = 1 THEN 1 ELSE 0 END) as verified_agencies')
            ->first();

        $tourAgg = Tour::withoutGlobalScopes()
            ->selectRaw("COUNT(*) as total_tours, SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) as active_tours")
            ->first();

        $userAgg = User::query()
            ->when($currentUserId, fn ($q) => $q->where('id', '!=', $currentUserId))
            ->selectRaw("COUNT(*) as total_users, SUM(CASE WHEN role = 'agency_owner' THEN 1 ELSE 0 END) as total_agency_owners")
            ->first();

        $totalGMV = (float) ($bookingAgg->total_gmv ?? 0);
        $totalBookings = (int) ($bookingAgg->total_bookings ?? 0);
        $confirmedBookings = (int) ($bookingAgg->confirmed_bookings ?? 0);
        $totalPassengers = (int) ($bookingAgg->total_passengers ?? 0);
        $totalAgencies = (int) ($agencyAgg->total_agencies ?? 0);
        $verifiedAgencies = (int) ($agencyAgg->verified_agencies ?? 0);
        $totalTours = (int) ($tourAgg->total_tours ?? 0);
        $activeTours = (int) ($tourAgg->active_tours ?? 0);
        $totalUsers = (int) ($userAgg->total_users ?? 0);
        $totalAgencyOwners = (int) ($userAgg->total_agency_owners ?? 0);

        $totalCommissionEarned = Booking::withoutGlobalScopes()
            ->where('payment_status', 'paid')
            ->join('agencies', 'bookings.agency_id', '=', 'agencies.id')
            ->selectRaw('SUM(bookings.total_amount * (agencies.commission_rate / 100)) as commission')
            ->value('commission') ?? ($totalGMV * 0.03);

        $recentBookings = Booking::withoutGlobalScopes()
            ->with([
                'tour:id,title,cover_image,category,destination_id',
                'tour.destination:id,name',
                'agency:id,name,is_verified',
                'user:id,name,email,phone,avatar',
                'passengers',
            ])
            ->latest()
            ->limit(8)
            ->get();

        $topAgencies = Agency::withCount(['tours', 'bookings'])
            ->withSum(['bookings' => function ($q) {
                $q->where('payment_status', 'paid');
            }], 'total_amount')
            ->orderBy('bookings_sum_total_amount', 'desc')
            ->limit(5)
            ->get();

        $destinations = Destination::withCount('tours')
            ->orderBy('tours_count', 'desc')
            ->limit(6)
            ->get();

        $recentUsers = User::with('agency:id,name')
            ->when($currentUserId, fn ($q) => $q->where('id', '!=', $currentUserId))
            ->latest()
            ->limit(6)
            ->get();

        return response()->json([
            'success' => true,
            'stats' => [
                'total_gmv' => (float) $totalGMV,
                'total_bookings' => (int) $totalBookings,
                'confirmed_bookings' => (int) $confirmedBookings,
                'total_agencies' => (int) $totalAgencies,
                'verified_agencies' => (int) $verifiedAgencies,
                'total_tours' => (int) $totalTours,
                'active_tours' => (int) $activeTours,
                'total_users' => (int) $totalUsers,
                'total_agency_owners' => (int) $totalAgencyOwners,
                'total_passengers' => (int) $totalPassengers,
                'total_commission' => (float) round($totalCommissionEarned, 2),
            ],
            'recent_bookings' => $recentBookings,
            'top_agencies' => $topAgencies,
            'destinations' => $destinations,
            'recent_users' => $recentUsers,
        ]);
    }

    /**
     * Get All SaaS Agencies with management metadata.
     */
    public function agencies(): JsonResponse
    {
        $agencies = Agency::withCount(['tours', 'bookings', 'users'])
            ->withSum(['bookings' => function ($q) {
                $q->where('payment_status', 'paid');
            }], 'total_amount')
            ->latest()
            ->get();

        return response()->json([
            'success' => true,
            'count' => $agencies->count(),
            'data' => $agencies,
        ]);
    }

    /**
     * Create & Onboard a new Travel Agency workspace (Super Admin only).
     */
    public function createAgency(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'email' => 'required|email|max:255|unique:agencies,email',
            'phone' => 'nullable|string|max:30',
            'city' => 'nullable|string|max:100',
            'country_region' => 'nullable|string|max:100',
            'currency' => 'nullable|string|max:10',
            'license_number' => 'nullable|string|max:100',
            'commission_rate' => 'nullable|numeric|min:0|max:100',
            'trial_days' => 'nullable|integer|min:1|max:365',
            'is_permanently_free' => 'nullable|boolean',
            'logo' => 'nullable|string|max:500',
            'logo_file' => 'nullable|image|mimes:jpg,jpeg,png,webp|max:2048',
            'owner_name' => 'required|string|max:255',
            'owner_email' => 'required|email|max:255|unique:users,email',
            'owner_password' => 'required|string|min:6',
        ]);

        $trialDays = (int) ($validated['trial_days'] ?? 14);
        $isFree = $request->boolean('is_permanently_free', false);
        $logoUrl = !empty($validated['logo']) ? trim($validated['logo']) : null;
        if ($request->hasFile('logo_file')) {
            $file = $request->file('logo_file');
            $ext = strtolower($file->getClientOriginalExtension() ?: 'png');
            $filename = 'agency_' . date('Ymd_His') . '_' . Str::random(6) . '.' . $ext;
            $targetDir = public_path('uploads/agencies');
            if (!is_dir($targetDir)) {
                @mkdir($targetDir, 0755, true);
            }
            $file->move($targetDir, $filename);
            $logoUrl = url('uploads/agencies/' . $filename);
        }

        $agency = Agency::create([
            'name' => $validated['name'],
            'slug' => Str::slug($validated['name']) . '-' . Str::random(4),
            'logo' => $logoUrl,
            'email' => strtolower(trim($validated['email'])),
            'phone' => $validated['phone'] ?: '+92 300 0000000',
            'city' => $validated['city'] ?: 'Islamabad',
            'country_region' => $validated['country_region'] ?: 'Pakistan',
            'currency' => $validated['currency'] ?: 'USD',
            'license_number' => $validated['license_number'] ?? ('DTS-PK-' . rand(1000, 9999)),
            'commission_rate' => $validated['commission_rate'] ?? 3.00,
            'trial_status' => $isFree ? 'none' : 'trialing',
            'trial_ends_at' => $isFree ? null : Carbon::now()->addDays($trialDays),
            'is_permanently_free' => $isFree,
            'is_verified' => true,
            'status' => 'active',
        ]);

        $owner = User::create([
            'agency_id' => $agency->id,
            'name' => $validated['owner_name'],
            'email' => strtolower(trim($validated['owner_email'])),
            'phone' => $validated['phone'] ?: '+92 300 0000000',
            'role' => 'agency_owner',
            'password' => Hash::make($validated['owner_password']),
            'is_active' => true,
            'profile_completed' => false,
            'avatar' => 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?auto=format&fit=crop&w=400&q=80',
        ]);

        return response()->json([
            'success' => true,
            'message' => "Agency '{$agency->name}' and Owner account created successfully.",
            'data' => [
                'agency' => $agency,
                'owner' => $owner,
            ],
        ], 201);
    }

    /**
     * Extend Agency Free Trial or Set Permanently Free (Accepts 'days' or 'extra_days').
     */
    public function extendTrial(Request $request, int $id): JsonResponse
    {
        $agency = Agency::findOrFail($id);

        $validated = $request->validate([
            'days' => 'nullable|integer|min:1|max:365',
            'extra_days' => 'nullable|integer|min:1|max:365',
            'is_permanently_free' => 'nullable|boolean',
        ]);

        if ($request->has('is_permanently_free')) {
            $agency->is_permanently_free = $request->boolean('is_permanently_free');
            if ($agency->is_permanently_free) {
                $agency->trial_status = 'none';
                $agency->status = 'active';
            }
        }

        $daysToAdd = $validated['extra_days'] ?? $validated['days'] ?? null;
        if ($daysToAdd && !$agency->is_permanently_free) {
            $baseDate = ($agency->trial_ends_at && $agency->trial_ends_at->isFuture())
                ? $agency->trial_ends_at
                : Carbon::now();
            $agency->trial_ends_at = $baseDate->copy()->addDays((int) $daysToAdd);
            $agency->trial_status = 'trialing';
            $agency->status = 'active';
        }

        $agency->save();

        return response()->json([
            'success' => true,
            'message' => "Agency trial updated for '{$agency->name}'.",
            'data' => [
                'agency' => $agency,
                'trial_remaining' => $agency->trialRemaining(),
            ],
        ]);
    }

    /**
     * Super Admin ONLY: Permanently delete an Agency and ALL related tenant records atomically.
     */
    public function deleteAgency(int $id): JsonResponse
    {
        $agency = Agency::find($id);
        if (!$agency) {
            return response()->json([
                'success' => false,
                'message' => 'Agency not found.',
            ], 404);
        }

        $agencyName = $agency->name;

        DB::transaction(function () use ($agency) {
            $agencyId = $agency->id;

            // 1. Collect related IDs before deleting
            $tourIds = DB::table('tours')->where('agency_id', $agencyId)->pluck('id')->all();
            $bookingIds = DB::table('bookings')
                ->where('agency_id', $agencyId)
                ->when(!empty($tourIds), fn ($q) => $q->orWhereIn('tour_id', $tourIds))
                ->pluck('id')
                ->all();
            $hotelIds = Schema::hasTable('hotels')
                ? DB::table('hotels')->where('agency_id', $agencyId)->pluck('id')->all()
                : [];
            $agencyUserIds = DB::table('users')
                ->where('agency_id', $agencyId)
                ->where('role', '!=', 'super_admin')
                ->pluck('id')
                ->all();

            // 2. Revoke Sanctum tokens for all agency users so they are immediately signed out
            if (!empty($agencyUserIds) && Schema::hasTable('personal_access_tokens')) {
                DB::table('personal_access_tokens')
                    ->where('tokenable_type', User::class)
                    ->whereIn('tokenable_id', $agencyUserIds)
                    ->delete();
            }

            // 3. Delete bookings & booking passengers
            if (!empty($bookingIds)) {
                if (Schema::hasTable('booking_passengers')) {
                    DB::table('booking_passengers')->whereIn('booking_id', $bookingIds)->delete();
                }
                DB::table('bookings')->whereIn('id', $bookingIds)->delete();
            }

            // 4. Delete tour reviews, itineraries, batches, and tours
            if (Schema::hasTable('tour_reviews')) {
                DB::table('tour_reviews')
                    ->where('agency_id', $agencyId)
                    ->when(!empty($tourIds), fn ($q) => $q->orWhereIn('tour_id', $tourIds))
                    ->delete();
            }
            if (!empty($tourIds)) {
                if (Schema::hasTable('tour_itineraries')) {
                    DB::table('tour_itineraries')->whereIn('tour_id', $tourIds)->delete();
                }
                if (Schema::hasTable('tour_batches')) {
                    DB::table('tour_batches')->whereIn('tour_id', $tourIds)->delete();
                }
                DB::table('tours')->whereIn('id', $tourIds)->delete();
            }

            // 5. Delete hotels, rooms & quotas
            if (!empty($hotelIds)) {
                if (Schema::hasTable('hotel_rooms')) {
                    $roomIds = DB::table('hotel_rooms')->whereIn('hotel_id', $hotelIds)->pluck('id')->all();
                    if (!empty($roomIds) && Schema::hasTable('hotel_quotas')) {
                        DB::table('hotel_quotas')->whereIn('hotel_room_id', $roomIds)->delete();
                    }
                    DB::table('hotel_rooms')->whereIn('hotel_id', $hotelIds)->delete();
                }
                DB::table('hotels')->whereIn('id', $hotelIds)->delete();
            }

            // 5. Delete invoices & agency branches
            foreach (['invoices', 'agency_branches'] as $table) {
                if (Schema::hasTable($table)) {
                    DB::table($table)->where('agency_id', $agencyId)->delete();
                }
            }
            if (Schema::hasTable('contact_messages') && Schema::hasColumn('contact_messages', 'agency_id')) {
                DB::table('contact_messages')->where('agency_id', $agencyId)->delete();
            }

            // 7. Delete non-super_admin users belonging to this agency (and detach any super_admin if ever linked)
            if (!empty($agencyUserIds)) {
                DB::table('users')->whereIn('id', $agencyUserIds)->delete();
            }
            DB::table('users')
                ->where('agency_id', $agencyId)
                ->where('role', 'super_admin')
                ->update(['agency_id' => null]);

            // 8. Permanently delete the agency itself
            $agency->delete();
        });

        // Invalidate public tour caches immediately
        Cache::increment('api_tours_cache_version');
        Cache::forget('api_tours_featured');

        return response()->json([
            'success' => true,
            'message' => "Agency '{$agencyName}' and all associated records have been permanently deleted.",
        ]);
    }

    /**
     * Update Agency Profile, Verification, Commission or Status (Super Admin only).
     */
    public function updateAgency(Request $request, int $id): JsonResponse
    {
        $agency = Agency::findOrFail($id);

        $validated = $request->validate([
            'name' => 'sometimes|string|max:255',
            'email' => 'sometimes|email|max:255|unique:agencies,email,' . $agency->id,
            'phone' => 'sometimes|nullable|string|max:40',
            'city' => 'sometimes|nullable|string|max:100',
            'country_region' => 'sometimes|nullable|string|max:100',
            'address' => 'sometimes|nullable|string|max:255',
            'currency' => 'sometimes|nullable|string|max:10',
            'license_number' => 'sometimes|nullable|string|max:100',
            'is_verified' => 'sometimes|boolean',
            'is_permanently_free' => 'sometimes|boolean',
            'status' => 'sometimes|in:active,pending,suspended',
            'commission_rate' => 'sometimes|numeric|min:0|max:100',
            'logo' => 'sometimes|nullable|string|max:500',
            'remove_logo' => 'sometimes|boolean',
            'logo_file' => 'sometimes|nullable|image|mimes:jpg,jpeg,png,webp|max:2048',
        ]);

        if (isset($validated['email'])) {
            $validated['email'] = strtolower(trim($validated['email']));
        }
        if (isset($validated['name'])) {
            $validated['name'] = trim($validated['name']);
        }

        unset($validated['logo_file'], $validated['remove_logo']);
        $agency->fill($validated);

        if ($request->boolean('remove_logo')) {
            $agency->logo = null;
        } elseif ($request->hasFile('logo_file')) {
            $file = $request->file('logo_file');
            $ext = strtolower($file->getClientOriginalExtension() ?: 'png');
            $filename = 'agency_' . $agency->id . '_' . date('Ymd_His') . '_' . Str::random(6) . '.' . $ext;
            $targetDir = public_path('uploads/agencies');
            if (!is_dir($targetDir)) {
                @mkdir($targetDir, 0755, true);
            }
            $file->move($targetDir, $filename);
            $agency->logo = url('uploads/agencies/' . $filename);
        }

        if ($request->has('is_permanently_free') && $request->boolean('is_permanently_free')) {
            $agency->trial_status = 'none';
        }
        $agency->save();

        return response()->json([
            'success' => true,
            'message' => "Agency '{$agency->name}' updated successfully.",
            'data' => $agency,
        ]);
    }

    /**
     * Get All Tours across platform for Super Admin.
     */
    public function tours(Request $request): JsonResponse
    {
        $query = Tour::withoutGlobalScopes()
            ->with(['agency:id,name,rating,is_verified,city', 'destination:id,name,city', 'itineraries', 'batches']);

        if ($request->filled('agency_id')) {
            $query->where('agency_id', $request->input('agency_id'));
        }

        if ($request->filled('status')) {
            $query->where('status', $request->input('status'));
        }

        $tours = $query->latest()->get();

        return response()->json([
            'success' => true,
            'count' => $tours->count(),
            'data' => $tours,
        ]);
    }

    /**
     * Toggle Tour Featured status or Active status.
     */
    public function updateTour(Request $request, int $id): JsonResponse
    {
        $tour = Tour::withoutGlobalScopes()->findOrFail($id);

        $validated = $request->validate([
            'is_featured' => 'sometimes|boolean',
            'status' => 'sometimes|in:draft,active,sold_out,archived',
        ]);

        $tour->fill($validated);
        $tour->save();

        return response()->json([
            'success' => true,
            'message' => "Tour '{$tour->title}' updated successfully.",
            'data' => $tour,
        ]);
    }

    /**
     * Get All Global Bookings.
     */
    public function bookings(Request $request): JsonResponse
    {
        $query = Booking::withoutGlobalScopes()
            ->with([
                'tour:id,title,cover_image,duration_days,destination_id',
                'tour.destination:id,name,country',
                'agency:id,name,email,phone,country_region',
                'user:id,name,email,phone',
                'passengers',
                'batch',
            ]);

        if ($request->filled('status')) {
            $query->where('status', $request->input('status'));
        }

        if ($request->filled('payment_status')) {
            $query->where('payment_status', $request->input('payment_status'));
        }

        $bookings = $query->latest()->get();

        return response()->json([
            'success' => true,
            'count' => $bookings->count(),
            'data' => $bookings,
        ]);
    }

    /**
     * Get All Users across platform (excluding currently authenticated user).
     */
    public function users(Request $request): JsonResponse
    {
        $currentUserId = $request->user()?->id;

        $users = User::with('agency:id,name')
            ->when($currentUserId, fn ($q) => $q->where('id', '!=', $currentUserId))
            ->latest()
            ->get();

        return response()->json([
            'success' => true,
            'count' => $users->count(),
            'data' => $users,
        ]);
    }

    /**
     * Toggle User Active Status or Update Role.
     */
    public function updateUser(Request $request, int $id): JsonResponse
    {
        $targetUser = User::findOrFail($id);

        $validated = $request->validate([
            'is_active' => 'sometimes|boolean',
            'role' => 'sometimes|in:super_admin,agency_owner',
        ]);

        $targetUser->fill($validated);
        $targetUser->save();

        return response()->json([
            'success' => true,
            'message' => "User '{$targetUser->name}' updated successfully.",
            'data' => $targetUser->load('agency'),
        ]);
    }
}
