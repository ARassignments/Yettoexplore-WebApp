<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Booking;
use App\Models\Tour;
use App\Models\TourReview;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ReviewController extends Controller
{
    /**
     * Public: Get paginated approved reviews + category summary for a tour.
     */
    public function indexByTour(Request $request, string $slugOrId): JsonResponse
    {
        $tour = $this->resolveTour($slugOrId);
        if (!$tour) {
            return response()->json([
                'success' => false,
                'message' => 'Tour not found.',
            ], 404);
        }

        $perPage = min(max((int) $request->query('per_page', 5), 1), 50);
        $sortBy = $request->query('sort_by', 'newest');
        $ratingFilter = $request->query('rating');

        $query = TourReview::where('tour_id', $tour->id)
            ->where('status', 'approved');

        if ($ratingFilter && is_numeric($ratingFilter)) {
            $star = (int) $ratingFilter;
            $query->where('rating', '>=', $star - 0.5)
                  ->where('rating', '<', $star + 0.5);
        }

        switch ($sortBy) {
            case 'highest':
                $query->orderByDesc('rating')->orderByDesc('created_at');
                break;
            case 'lowest':
                $query->orderBy('rating')->orderByDesc('created_at');
                break;
            case 'helpful':
                $query->orderByDesc('helpful_count')->orderByDesc('created_at');
                break;
            default:
                $query->orderByDesc('created_at');
                break;
        }

        $paginated = $query->paginate($perPage);

        return response()->json([
            'success' => true,
            'data' => $paginated->items(),
            'summary' => $this->buildSummary($tour->id),
            'meta' => [
                'current_page' => $paginated->currentPage(),
                'last_page' => $paginated->lastPage(),
                'per_page' => $paginated->perPage(),
                'total' => $paginated->total(),
            ],
        ]);
    }

    /**
     * Public (or Authenticated): Submit a new customer review for a tour.
     */
    public function storeForTour(Request $request, string $slugOrId): JsonResponse
    {
        $tour = $this->resolveTour($slugOrId);
        if (!$tour) {
            return response()->json([
                'success' => false,
                'message' => 'Tour not found.',
            ], 404);
        }

        $validated = $request->validate([
            'reviewer_name' => 'required|string|min:2|max:120',
            'reviewer_email' => 'nullable|email|max:160',
            'guide_rating' => 'required|integer|min:1|max:5',
            'service_rating' => 'required|integer|min:1|max:5',
            'transportation_rating' => 'required|integer|min:1|max:5',
            'organization_rating' => 'required|integer|min:1|max:5',
            'title' => 'nullable|string|max:160',
            'comment' => 'required|string|min:10|max:2000',
        ]);

        $user = $request->user('sanctum');
        $email = $validated['reviewer_email'] ?? $user?->email;

        $overallRating = round((
            $validated['guide_rating'] +
            $validated['service_rating'] +
            $validated['transportation_rating'] +
            $validated['organization_rating']
        ) / 4, 1);

        // Check if this user/email has a confirmed booking on this tour
        $isVerifiedBooking = false;
        if ($user) {
            $isVerifiedBooking = Booking::withoutGlobalScopes()
                ->where('tour_id', $tour->id)
                ->where('user_id', $user->id)
                ->whereIn('booking_status', ['confirmed', 'completed'])
                ->exists();
        } elseif ($email) {
            $isVerifiedBooking = Booking::withoutGlobalScopes()
                ->where('tour_id', $tour->id)
                ->where('customer_email', $email)
                ->whereIn('booking_status', ['confirmed', 'completed'])
                ->exists();
        }

        $review = TourReview::create([
            'tour_id' => $tour->id,
            'agency_id' => $tour->agency_id,
            'user_id' => $user?->id,
            'reviewer_name' => trim($validated['reviewer_name']),
            'reviewer_email' => $email,
            'reviewer_avatar' => $user?->avatar,
            'rating' => $overallRating,
            'guide_rating' => $validated['guide_rating'],
            'service_rating' => $validated['service_rating'],
            'transportation_rating' => $validated['transportation_rating'],
            'organization_rating' => $validated['organization_rating'],
            'title' => isset($validated['title']) ? trim($validated['title']) : null,
            'comment' => trim($validated['comment']),
            'status' => 'approved',
            'is_verified_booking' => $isVerifiedBooking,
            'helpful_count' => 0,
        ]);

        TourReview::syncTourRating($tour->id);

        return response()->json([
            'success' => true,
            'message' => 'Thank you! Your review has been published.',
            'data' => $review,
            'summary' => $this->buildSummary($tour->id),
        ], 201);
    }

    /**
     * Public: Increment helpful counter on a review.
     */
    public function markHelpful(int $id): JsonResponse
    {
        $review = TourReview::where('id', $id)->where('status', 'approved')->first();
        if (!$review) {
            return response()->json(['success' => false, 'message' => 'Review not found.'], 404);
        }

        $review->increment('helpful_count');

        return response()->json([
            'success' => true,
            'data' => ['id' => $review->id, 'helpful_count' => $review->helpful_count],
        ]);
    }

    /**
     * Dashboard (Super Admin / Agency Owner): List all reviews with filters.
     */
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $query = TourReview::with(['tour:id,title,slug'])
            ->orderByDesc('created_at');

        if ($user->role !== 'super_admin') {
            $query->where('agency_id', $user->agency_id);
        }

        if ($status = $request->query('status')) {
            if ($status !== 'all') {
                $query->where('status', $status);
            }
        }

        if ($tourId = $request->query('tour_id')) {
            $query->where('tour_id', (int) $tourId);
        }

        if ($search = trim((string) $request->query('search', ''))) {
            $query->where(function ($q) use ($search) {
                $q->where('reviewer_name', 'like', "%{$search}%")
                  ->orWhere('reviewer_email', 'like', "%{$search}%")
                  ->orWhere('comment', 'like', "%{$search}%")
                  ->orWhere('title', 'like', "%{$search}%");
            });
        }

        $reviews = $query->get();

        return response()->json([
            'success' => true,
            'data' => $reviews,
        ]);
    }

    /**
     * Dashboard (Super Admin / Agency Owner): Update moderation status (approved/pending/rejected).
     */
    public function updateStatus(Request $request, int $id): JsonResponse
    {
        $validated = $request->validate([
            'status' => 'required|in:approved,pending,rejected',
        ]);

        $review = TourReview::find($id);
        if (!$review) {
            return response()->json(['success' => false, 'message' => 'Review not found.'], 404);
        }

        $user = $request->user();
        if ($user->role !== 'super_admin' && (int) $review->agency_id !== (int) $user->agency_id) {
            return response()->json(['success' => false, 'message' => 'Unauthorized.'], 403);
        }

        $review->update(['status' => $validated['status']]);
        TourReview::syncTourRating($review->tour_id);

        return response()->json([
            'success' => true,
            'message' => 'Review status updated.',
            'data' => $review->fresh('tour:id,title,slug'),
        ]);
    }

    /**
     * Dashboard (Super Admin / Agency Owner): Delete a review.
     */
    public function destroy(Request $request, int $id): JsonResponse
    {
        $review = TourReview::find($id);
        if (!$review) {
            return response()->json(['success' => false, 'message' => 'Review not found.'], 404);
        }

        $user = $request->user();
        if ($user->role !== 'super_admin' && (int) $review->agency_id !== (int) $user->agency_id) {
            return response()->json(['success' => false, 'message' => 'Unauthorized.'], 403);
        }

        $tourId = $review->tour_id;
        $review->delete();
        TourReview::syncTourRating($tourId);

        return response()->json([
            'success' => true,
            'message' => 'Review deleted successfully.',
        ]);
    }

    private function resolveTour(string $slugOrId): ?Tour
    {
        return Tour::withoutGlobalScopes()
            ->where('slug', $slugOrId)
            ->orWhere(function ($q) use ($slugOrId) {
                if (is_numeric($slugOrId)) {
                    $q->where('id', (int) $slugOrId);
                }
            })
            ->first();
    }

    private function buildSummary(int $tourId): array
    {
        $agg = TourReview::where('tour_id', $tourId)
            ->where('status', 'approved')
            ->selectRaw('
                COUNT(*) as total,
                COALESCE(AVG(rating), 0) as overall,
                COALESCE(AVG(guide_rating), 0) as guide,
                COALESCE(AVG(service_rating), 0) as service,
                COALESCE(AVG(transportation_rating), 0) as transportation,
                COALESCE(AVG(organization_rating), 0) as organization
            ')
            ->first();

        $total = (int) ($agg->total ?? 0);
        $overall = $total > 0 ? round((float) $agg->overall, 1) : 0.0;
        $guide = $total > 0 ? round((float) $agg->guide, 1) : 0.0;
        $service = $total > 0 ? round((float) $agg->service, 1) : 0.0;
        $transportation = $total > 0 ? round((float) $agg->transportation, 1) : 0.0;
        $organization = $total > 0 ? round((float) $agg->organization, 1) : 0.0;

        return [
            'overall_rating' => $overall,
            'total_reviews' => $total,
            'categories' => [
                'guide' => [
                    'label' => 'Guide',
                    'score' => $guide,
                    'pct' => $total > 0 ? (int) round(($guide / 5) * 100) : 0,
                ],
                'service' => [
                    'label' => 'Service',
                    'score' => $service,
                    'pct' => $total > 0 ? (int) round(($service / 5) * 100) : 0,
                ],
                'transportation' => [
                    'label' => 'Transportation',
                    'score' => $transportation,
                    'pct' => $total > 0 ? (int) round(($transportation / 5) * 100) : 0,
                ],
                'organization' => [
                    'label' => 'Organization',
                    'score' => $organization,
                    'pct' => $total > 0 ? (int) round(($organization / 5) * 100) : 0,
                ],
            ],
        ];
    }
}
