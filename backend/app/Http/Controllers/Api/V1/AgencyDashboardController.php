<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Booking;
use App\Models\Tour;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AgencyDashboardController extends Controller
{
    /**
     * Get Agency Analytics & KPI Summary.
     */
    public function stats(Request $request): JsonResponse
    {
        $user = $request->user();

        if (!$user->canManageAgency()) {
            return response()->json(['success' => false, 'message' => 'Unauthorized access'], 403);
        }

        $agencyId = $user->isSuperAdmin() ? $request->input('agency_id', 1) : $user->agency_id;

        // Single-pass SQL aggregates (2 queries instead of 7)
        $tourAgg = Tour::withoutGlobalScopes()
            ->where('agency_id', $agencyId)
            ->selectRaw("COUNT(*) as total_tours, SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) as active_tours")
            ->first();

        $bookingAgg = Booking::withoutGlobalScopes()
            ->where('agency_id', $agencyId)
            ->selectRaw("
                COUNT(*) as total_bookings,
                SUM(CASE WHEN status = 'confirmed' THEN 1 ELSE 0 END) as confirmed_bookings,
                COALESCE(SUM(CASE WHEN payment_status = 'paid' THEN total_amount ELSE 0 END), 0) as total_revenue,
                COALESCE(SUM(adults_count + children_count), 0) as total_passengers
            ")
            ->first();

        $totalTours = (int) ($tourAgg->total_tours ?? 0);
        $activeTours = (int) ($tourAgg->active_tours ?? 0);
        $totalBookings = (int) ($bookingAgg->total_bookings ?? 0);
        $confirmedBookings = (int) ($bookingAgg->confirmed_bookings ?? 0);
        $totalRevenue = (float) ($bookingAgg->total_revenue ?? 0);
        $totalPassengers = (int) ($bookingAgg->total_passengers ?? 0);

        $recentBookings = Booking::withoutGlobalScopes()
            ->with(['tour:id,title,cover_image', 'user:id,name,email,phone', 'passengers'])
            ->where('agency_id', $agencyId)
            ->latest()
            ->limit(5)
            ->get();

        return response()->json([
            'success' => true,
            'stats' => [
                'total_gmv' => (float) $totalRevenue,
                'total_revenue' => (float) $totalRevenue,
                'total_tours' => $totalTours,
                'active_tours' => $activeTours,
                'total_bookings' => $totalBookings,
                'confirmed_bookings' => $confirmedBookings,
                'total_passengers' => (int) $totalPassengers,
            ],
            'recent_bookings' => $recentBookings,
        ]);
    }

    /**
     * Get all agency bookings.
     */
    public function bookings(Request $request): JsonResponse
    {
        $user = $request->user();

        if (!$user->canManageAgency()) {
            return response()->json(['success' => false, 'message' => 'Unauthorized access'], 403);
        }

        $agencyId = $user->isSuperAdmin() ? $request->input('agency_id', 1) : $user->agency_id;

        $query = Booking::withoutGlobalScopes()
            ->with([
                'tour:id,title,cover_image,duration_days,destination_id',
                'tour.destination:id,name,country',
                'agency:id,name,email,phone,country_region',
                'user:id,name,email,phone',
                'passengers',
                'batch',
            ])
            ->where('agency_id', $agencyId);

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
     * Update booking status (Enforces module permissions for bookings & refunds).
     */
    public function updateBookingStatus(Request $request, int $id): JsonResponse
    {
        $user = $request->user();

        if (!$user->canManageAgency()) {
            return response()->json(['success' => false, 'message' => 'Unauthorized access'], 403);
        }

        $validated = $request->validate([
            'status' => 'nullable|in:pending,confirmed,completed,cancelled',
            'payment_status' => 'nullable|in:unpaid,paid,refunded',
        ]);

        $booking = Booking::withoutGlobalScopes()->findOrFail($id);

        if (!$user->isSuperAdmin() && $booking->agency_id !== $user->agency_id) {
            return response()->json(['success' => false, 'message' => 'Unauthorized action'], 403);
        }

        if (!empty($validated['status'])) {
            $booking->status = $validated['status'];
        }

        if (!empty($validated['payment_status'])) {
            $booking->payment_status = $validated['payment_status'];
        }

        $booking->save();

        return response()->json([
            'success' => true,
            'message' => 'Booking status updated successfully',
            'data' => $booking->load(['tour', 'user', 'passengers']),
        ]);
    }

    /**
     * Get agency tours.
     */
    public function tours(Request $request): JsonResponse
    {
        $user = $request->user();

        if (!$user->canManageAgency()) {
            return response()->json(['success' => false, 'message' => 'Unauthorized access'], 403);
        }

        $agencyId = $user->isSuperAdmin() ? $request->input('agency_id', 1) : $user->agency_id;

        $tours = Tour::withoutGlobalScopes()
            ->with(['destination', 'itineraries', 'batches', 'agency:id,name,rating,is_verified,city'])
            ->where('agency_id', $agencyId)
            ->latest()
            ->get();

        return response()->json([
            'success' => true,
            'count' => $tours->count(),
            'data' => $tours,
        ]);
    }
}
