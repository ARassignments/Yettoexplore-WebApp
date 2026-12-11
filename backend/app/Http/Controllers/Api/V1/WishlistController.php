<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Tour;
use App\Models\TourWishlist;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class WishlistController extends Controller
{
    /**
     * GET /api/v1/wishlist (Authenticated)
     * Returns the logged-in user's wishlisted tour IDs and full tour cards.
     */
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $ids = TourWishlist::where('user_id', $user->id)
            ->orderByDesc('created_at')
            ->pluck('tour_id')
            ->map(fn ($id) => (int) $id)
            ->values()
            ->all();

        $tours = $this->fetchToursByOrderedIds($ids);

        return response()->json([
            'success' => true,
            'ids' => $ids,
            'data' => $tours,
        ]);
    }

    /**
     * POST /api/v1/wishlist/toggle (Authenticated)
     * Toggles a tour in the logged-in user's wishlist.
     */
    public function toggle(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'tour_id' => 'required|integer|exists:tours,id',
        ]);

        $user = $request->user();
        $tourId = (int) $validated['tour_id'];

        $existing = TourWishlist::where('user_id', $user->id)
            ->where('tour_id', $tourId)
            ->first();

        if ($existing) {
            $existing->delete();
            $wishlisted = false;
        } else {
            TourWishlist::create([
                'user_id' => $user->id,
                'tour_id' => $tourId,
            ]);
            $wishlisted = true;
        }

        $ids = TourWishlist::where('user_id', $user->id)
            ->orderByDesc('created_at')
            ->pluck('tour_id')
            ->map(fn ($id) => (int) $id)
            ->values()
            ->all();

        return response()->json([
            'success' => true,
            'wishlisted' => $wishlisted,
            'ids' => $ids,
        ]);
    }

    /**
     * POST /api/v1/wishlist/sync (Authenticated)
     * Merges guest localStorage tour IDs into the user's database wishlist upon login.
     */
    public function sync(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'tour_ids' => 'nullable|array|max:100',
            'tour_ids.*' => 'integer',
        ]);

        $user = $request->user();
        $incoming = array_values(array_unique(array_map('intval', $validated['tour_ids'] ?? [])));

        if (!empty($incoming)) {
            $validIds = Tour::withoutGlobalScopes()
                ->whereIn('id', $incoming)
                ->pluck('id')
                ->map(fn ($id) => (int) $id)
                ->all();

            foreach ($validIds as $tourId) {
                TourWishlist::firstOrCreate([
                    'user_id' => $user->id,
                    'tour_id' => $tourId,
                ]);
            }
        }

        $ids = TourWishlist::where('user_id', $user->id)
            ->orderByDesc('created_at')
            ->pluck('tour_id')
            ->map(fn ($id) => (int) $id)
            ->values()
            ->all();

        return response()->json([
            'success' => true,
            'ids' => $ids,
            'data' => $this->fetchToursByOrderedIds($ids),
        ]);
    }

    /**
     * GET /api/v1/wishlist/tours?ids=1,2,3 (Public — for Guest Wishlist page)
     */
    public function publicByIds(Request $request): JsonResponse
    {
        $raw = (string) $request->query('ids', '');
        $ids = array_values(array_unique(array_filter(
            array_map('intval', explode(',', $raw)),
            fn ($id) => $id > 0
        )));
        $ids = array_slice($ids, 0, 50);

        return response()->json([
            'success' => true,
            'ids' => $ids,
            'data' => $this->fetchToursByOrderedIds($ids),
        ]);
    }

    private function fetchToursByOrderedIds(array $ids): array
    {
        if (empty($ids)) {
            return [];
        }

        $tours = Tour::withoutGlobalScopes()
            ->with(['destination:id,name,city,country,slug', 'agency:id,name,slug,logo'])
            ->whereIn('id', $ids)
            ->whereIn('status', ['active', 'coming_soon', 'sold_out', 'discontinued'])
            ->get()
            ->keyBy('id');

        $ordered = [];
        foreach ($ids as $id) {
            if (isset($tours[$id])) {
                $ordered[] = $tours[$id];
            }
        }
        return $ordered;
    }
}
