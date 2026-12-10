<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Destination;
use App\Models\Tour;
use App\Models\TourBatch;
use App\Models\TourItinerary;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class TourController extends Controller
{
    /**
     * Get list of active tours for the public storefront (Server-Side Paginated + Indexed + Cached).
     */
    public function index(Request $request): JsonResponse
    {
        $page = max(1, (int) $request->input('page', 1));
        $perPage = min(50, max(1, (int) $request->input('per_page', 9)));
        $sortBy = (string) $request->input('sort_by', 'popular');

        $hasFilters = $request->filled('search')
            || $request->filled('destination_id')
            || $request->filled('destination_ids')
            || $request->filled('category')
            || $request->filled('categories')
            || $request->filled('difficulty')
            || $request->filled('difficulties')
            || $request->filled('durations')
            || $request->filled('max_price')
            || $request->filled('min_price')
            || $request->filled('guests')
            || $request->boolean('is_featured');

        $cacheVersion = (int) Cache::get('api_tours_cache_version', 1);

        // Global catalog price bounds (cached 5 min) so slider always reflects full catalog
        $priceBounds = Cache::remember("api_tours_price_bounds_v{$cacheVersion}", 300, function () {
            $row = Tour::withoutGlobalScopes()
                ->where('status', 'active')
                ->selectRaw('COALESCE(MAX(COALESCE(discount_price, base_price)), 5000) as max_price')
                ->first();
            $maxRaw = max(100, (float) ($row->max_price ?? 5000));
            $step = $maxRaw > 10000 ? 1000 : ($maxRaw > 1000 ? 100 : 10);
            return [
                'min' => 0,
                'max' => (int) (ceil($maxRaw / $step) * $step),
            ];
        });

        $fetch = function () use ($request, $page, $perPage, $sortBy) {
            $query = Tour::withoutGlobalScopes()
                ->select([
                    'id', 'agency_id', 'destination_id', 'title', 'slug', 'category',
                    'duration_days', 'duration_nights', 'group_size_max', 'difficulty',
                    'base_price', 'discount_price', 'cover_image', 'gallery', 'overview',
                    'meeting_point', 'rating', 'reviews_count', 'is_featured', 'status', 'created_at',
                ])
                ->with([
                    'agency:id,name,rating,is_verified,city',
                    'destination:id,name,city,country',
                    'batches:id,tour_id,start_date,end_date,total_seats,available_seats,price_override,status',
                ])
                ->where('status', 'active');

            if ($request->filled('search')) {
                $search = trim((string) $request->input('search'));
                $query->where(function ($q) use ($search) {
                    $q->where('title', 'like', "%{$search}%")
                      ->orWhere('overview', 'like', "%{$search}%")
                      ->orWhere('category', 'like', "%{$search}%")
                      ->orWhereHas('destination', function ($dq) use ($search) {
                          $dq->where('name', 'like', "%{$search}%")
                             ->orWhere('city', 'like', "%{$search}%")
                             ->orWhere('country', 'like', "%{$search}%");
                      });
                });
            }

            if ($request->filled('destination_ids')) {
                $ids = array_filter(array_map('intval', explode(',', (string) $request->input('destination_ids'))));
                if (!empty($ids)) {
                    $query->whereIn('destination_id', $ids);
                }
            } elseif ($request->filled('destination_id')) {
                $query->where('destination_id', (int) $request->input('destination_id'));
            }

            if ($request->filled('categories')) {
                $cats = array_values(array_filter(array_map(fn ($v) => mb_strtolower(trim($v)), explode(',', (string) $request->input('categories')))));
                if (!empty($cats)) {
                    $placeholders = implode(',', array_fill(0, count($cats), '?'));
                    $query->whereRaw("LOWER(category) IN ({$placeholders})", $cats);
                }
            } elseif ($request->filled('category')) {
                $query->whereRaw('LOWER(category) = ?', [mb_strtolower(trim((string) $request->input('category')))]);
            }

            if ($request->filled('difficulties')) {
                $diffs = array_values(array_filter(array_map(fn ($v) => mb_strtolower(trim($v)), explode(',', (string) $request->input('difficulties')))));
                if (!empty($diffs)) {
                    $placeholders = implode(',', array_fill(0, count($diffs), '?'));
                    $query->whereRaw("LOWER(difficulty) IN ({$placeholders})", $diffs);
                }
            } elseif ($request->filled('difficulty')) {
                $query->whereRaw('LOWER(difficulty) = ?', [mb_strtolower(trim((string) $request->input('difficulty')))]);
            }

            if ($request->filled('durations')) {
                $durs = array_values(array_filter(array_map('trim', explode(',', (string) $request->input('durations')))));
                if (!empty($durs)) {
                    $query->where(function ($dq) use ($durs) {
                        foreach ($durs as $dur) {
                            if ($dur === '1-3') {
                                $dq->orWhereBetween('duration_days', [1, 3]);
                            } elseif ($dur === '4-6') {
                                $dq->orWhereBetween('duration_days', [4, 6]);
                            } elseif ($dur === '7+') {
                                $dq->orWhere('duration_days', '>=', 7);
                            }
                        }
                    });
                }
            }

            if ($request->filled('min_price')) {
                $minP = (float) $request->input('min_price');
                $query->whereRaw('COALESCE(discount_price, base_price) >= ?', [$minP]);
            }

            if ($request->filled('max_price')) {
                $maxP = (float) $request->input('max_price');
                $query->whereRaw('COALESCE(discount_price, base_price) <= ?', [$maxP]);
            }

            if ($request->filled('guests') && (int) $request->input('guests') > 0) {
                $query->where('group_size_max', '>=', (int) $request->input('guests'));
            }

            if ($request->boolean('is_featured')) {
                $query->where('is_featured', true);
            }

            if ($sortBy === 'price_low') {
                $query->orderByRaw('COALESCE(discount_price, base_price) ASC');
            } elseif ($sortBy === 'price_high') {
                $query->orderByRaw('COALESCE(discount_price, base_price) DESC');
            } elseif ($sortBy === 'best_seller') {
                $query->orderBy('reviews_count', 'desc')->orderBy('rating', 'desc');
            } elseif ($sortBy === 'newest') {
                $query->orderBy('id', 'desc');
            } elseif ($sortBy === 'title_asc') {
                $query->orderBy('title', 'asc');
            } elseif ($sortBy === 'title_desc') {
                $query->orderBy('title', 'desc');
            } elseif ($sortBy === 'rating') {
                $query->orderBy('rating', 'desc');
            } elseif ($sortBy === 'duration') {
                $query->orderBy('duration_days', 'desc');
            } else {
                $query->orderBy('is_featured', 'desc')->orderBy('rating', 'desc')->latest();
            }

            $paginator = $query->paginate($perPage, ['*'], 'page', $page);

            return [
                'data' => collect($paginator->items())->map(fn ($item) => $item->toArray())->all(),
                'meta' => [
                    'current_page' => $paginator->currentPage(),
                    'last_page' => $paginator->lastPage(),
                    'per_page' => $paginator->perPage(),
                    'total' => $paginator->total(),
                    'from' => $paginator->firstItem() ?? 0,
                    'to' => $paginator->lastItem() ?? 0,
                ],
            ];
        };

        $cacheKey = "api_tours_v{$cacheVersion}_p{$page}_pp{$perPage}_s{$sortBy}";
        $result = $hasFilters
            ? $fetch()
            : Cache::remember($cacheKey, 300, $fetch);

        return response()->json([
            'success' => true,
            'count' => count($result['data']),
            'data' => $result['data'],
            'meta' => $result['meta'],
            'price_range' => $priceBounds,
        ]);
    }

    /**
     * Get featured tours.
     */
    public function featured(): JsonResponse
    {
        $tours = Cache::remember('api_tours_featured', 300, function () {
            return Tour::withoutGlobalScopes()
                ->select([
                    'id', 'agency_id', 'destination_id', 'title', 'slug', 'category',
                    'duration_days', 'duration_nights', 'difficulty', 'base_price',
                    'discount_price', 'cover_image', 'rating', 'reviews_count', 'is_featured', 'status',
                ])
                ->with([
                    'agency:id,name,rating,is_verified,city',
                    'destination:id,name,city,country',
                    'batches:id,tour_id,start_date,end_date,available_seats,price_override,status',
                ])
                ->where('is_featured', true)
                ->where('status', 'active')
                ->limit(6)
                ->get()
                ->toArray();
        });

        return response()->json([
            'success' => true,
            'data' => $tours,
        ]);
    }

    /**
     * Get list of destinations with tours count.
     */
    public function destinations(): JsonResponse
    {
        $destinations = Destination::withCount(['tours' => function ($q) {
            $q->withoutGlobalScopes()->where('status', 'active');
        }])->get();

        return response()->json([
            'success' => true,
            'data' => $destinations,
        ]);
    }

    /**
     * Get single tour details.
     */
    public function show(string $slugOrId): JsonResponse
    {
        $query = Tour::withoutGlobalScopes()->with([
            'agency:id,name,slug,logo,cover_image,city,country_region,rating,total_reviews,is_verified',
            'destination:id,name,slug,city,country,weather,best_time_to_visit',
            'itineraries' => function ($q) {
                $q->orderBy('day_number', 'asc');
            },
            'batches' => function ($q) {
                $q->where('start_date', '>=', now()->toDateString())
                  ->orderBy('start_date', 'asc');
            },
        ]);

        if (is_numeric($slugOrId)) {
            $tour = $query->find($slugOrId);
        } else {
            $tour = $query->where('slug', $slugOrId)->first();
        }

        if (!$tour) {
            return response()->json([
                'success' => false,
                'message' => 'Tour package not found',
            ], 404);
        }

        return response()->json([
            'success' => true,
            'data' => $tour,
        ]);
    }

    /**
     * Store a new Tour (Requires 'packages' add_edit permission).
     */
    public function store(Request $request): JsonResponse
    {
        $user = $request->user();
        if (!$user || !$user->canManageAgency()) {
            return response()->json([
                'success' => false,
                'code' => 'MODULE_PERMISSION_DENIED',
                'message' => 'Unauthorized. You do not have permission to create tour packages.',
            ], 403);
        }

        $validated = $request->validate([
            'title' => 'required|string|max:255',
            'destination_id' => 'nullable|exists:destinations,id',
            'category' => 'nullable|string|max:100',
            'duration_days' => 'nullable|integer|min:1',
            'duration_nights' => 'nullable|integer|min:0',
            'group_size_min' => 'nullable|integer|min:1',
            'group_size_max' => 'nullable|integer|min:1',
            'difficulty' => 'nullable|in:Easy,Moderate,Challenging,Strenuous',
            'base_price' => 'nullable|numeric|min:0',
            'discount_price' => 'nullable|numeric|min:0',
            'cover_image' => 'nullable|string',
            'brochure_url' => 'nullable|string|max:500',
            'gallery' => 'nullable|array',
            'gallery.*' => 'nullable|string|max:500',
            'overview' => 'nullable|string',
            'highlights' => 'nullable|array',
            'highlights.*' => 'nullable|string|max:500',
            'inclusions' => 'nullable|array',
            'inclusions.*' => 'nullable|string|max:500',
            'exclusions' => 'nullable|array',
            'exclusions.*' => 'nullable|string|max:500',
            'extra_services' => 'nullable|array',
            'extra_services.*.name' => 'required_with:extra_services|string|max:120',
            'extra_services.*.description' => 'nullable|string|max:300',
            'extra_services.*.price' => 'required_with:extra_services|numeric|min:0',
            'extra_services.*.icon' => 'nullable|string|max:255',
            'package_options' => 'nullable|array',
            'package_options.*.name' => 'required_with:package_options|string|max:120',
            'package_options.*.price_per_pax' => 'required_with:package_options|numeric|min:0',
            'package_options.*.min_pax' => 'nullable|integer|min:1',
            'package_options.*.badge' => 'nullable|string|max:60',
            'package_options.*.stays' => 'nullable|array',
            'package_options.*.stays.*.area' => 'nullable|string|max:100',
            'package_options.*.stays.*.nights' => 'nullable|integer|min:1',
            'package_options.*.stays.*.hotel_name' => 'required_with:package_options.*.stays|string|max:180',
            'meeting_point' => 'nullable|string|max:255',
            'status' => 'nullable|in:draft,active,sold_out,archived',
            'is_featured' => 'nullable|boolean',
            'itineraries' => 'nullable|array',
            'itineraries.*.day_number' => 'nullable|integer|min:1',
            'itineraries.*.title' => 'required_with:itineraries|string|max:255',
            'itineraries.*.description' => 'nullable|string',
            'itineraries.*.meal_plan' => 'nullable|string|max:120',
            'itineraries.*.hotel_name' => 'nullable|string|max:180',
            'itineraries.*.activities' => 'nullable|array',
            'itineraries.*.activities.*' => 'nullable|string|max:300',
            'batches' => 'nullable|array',
            'batches.*.start_date' => 'required_with:batches|date',
            'batches.*.end_date' => 'nullable|date',
            'batches.*.total_seats' => 'nullable|integer|min:1',
            'batches.*.available_seats' => 'nullable|integer|min:0',
            'batches.*.price_override' => 'nullable|numeric|min:0',
            'batches.*.guide_name' => 'nullable|string|max:120',
            'batches.*.status' => 'nullable|in:open,full,cancelled,completed',
        ]);

        $agencyId = $user->isSuperAdmin() ? $request->input('agency_id', 1) : $user->agency_id;
        $defaultDestId = $validated['destination_id'] ?? (Destination::first()?->id ?? 1);

        $cleanArray = fn ($arr) => array_values(array_filter(array_map(fn ($v) => trim((string) $v), $arr ?? []), fn ($v) => $v !== ''));
        $cleanExtraServices = fn ($arr) => array_values(array_map(fn ($s) => [
            'name' => trim((string) ($s['name'] ?? '')),
            'description' => trim((string) ($s['description'] ?? '')),
            'price' => round((float) ($s['price'] ?? 0), 2),
            'icon' => trim((string) ($s['icon'] ?? 'assets/user/img/tour/details/icon-1.svg')) ?: 'assets/user/img/tour/details/icon-1.svg',
        ], array_filter($arr ?? [], fn ($s) => is_array($s) && trim((string) ($s['name'] ?? '')) !== '')));

        $cleanPackageOptions = fn ($arr) => $this->sanitizePackageOptions($arr ?? []);

        $tour = DB::transaction(function () use ($validated, $user, $request, $agencyId, $defaultDestId, $cleanArray, $cleanExtraServices, $cleanPackageOptions) {
            $cleanedOptions = $cleanPackageOptions($validated['package_options'] ?? []);
            $effectiveBasePrice = isset($validated['base_price']) && $validated['base_price'] !== ''
                ? (float) $validated['base_price']
                : 0.0;
            if (!empty($cleanedOptions)) {
                $minOptPrice = (float) min(array_column($cleanedOptions, 'price_per_pax'));
                if ($effectiveBasePrice <= 0 || $minOptPrice < $effectiveBasePrice) {
                    $effectiveBasePrice = $minOptPrice;
                }
            }

            $tour = Tour::create([
                'agency_id' => $agencyId,
                'destination_id' => $defaultDestId,
                'title' => $validated['title'],
                'slug' => Str::slug($validated['title']) . '-' . Str::random(5),
                'category' => $validated['category'] ?? 'Adventure',
                'duration_days' => $validated['duration_days'] ?? 5,
                'duration_nights' => $validated['duration_nights'] ?? 4,
                'group_size_min' => $validated['group_size_min'] ?? 1,
                'group_size_max' => $validated['group_size_max'] ?? 20,
                'difficulty' => $validated['difficulty'] ?? 'Moderate',
                'base_price' => $effectiveBasePrice,
                'discount_price' => $validated['discount_price'] ?? null,
                'cover_image' => $validated['cover_image'] ?? 'https://images.unsplash.com/photo-1589182373726-e4f658ab50f0?auto=format&fit=crop&w=800&q=80',
                'brochure_url' => isset($validated['brochure_url']) && trim($validated['brochure_url']) !== '' ? trim($validated['brochure_url']) : null,
                'gallery' => $cleanArray($validated['gallery'] ?? []),
                'overview' => $validated['overview'] ?? null,
                'highlights' => $cleanArray($validated['highlights'] ?? []),
                'inclusions' => $cleanArray($validated['inclusions'] ?? []),
                'exclusions' => $cleanArray($validated['exclusions'] ?? []),
                'extra_services' => $cleanExtraServices($validated['extra_services'] ?? []),
                'package_options' => $cleanedOptions,
                'meeting_point' => $validated['meeting_point'] ?? 'Islamabad Airport / I-8 Markaz',
                'is_featured' => $user->isSuperAdmin() ? $request->boolean('is_featured', false) : false,
                'status' => $validated['status'] ?? 'active',
            ]);

            if (!empty($validated['itineraries'])) {
                foreach ($validated['itineraries'] as $idx => $item) {
                    TourItinerary::create([
                        'agency_id' => $agencyId,
                        'tour_id' => $tour->id,
                        'day_number' => (int) ($item['day_number'] ?? ($idx + 1)),
                        'title' => trim($item['title']),
                        'description' => trim((string) ($item['description'] ?? '')),
                        'meal_plan' => isset($item['meal_plan']) && trim($item['meal_plan']) !== '' ? trim($item['meal_plan']) : null,
                        'hotel_name' => isset($item['hotel_name']) && trim($item['hotel_name']) !== '' ? trim($item['hotel_name']) : null,
                        'activities' => $cleanArray($item['activities'] ?? []),
                    ]);
                }
            }

            if (!empty($validated['batches'])) {
                foreach ($validated['batches'] as $batch) {
                    $totalSeats = (int) ($batch['total_seats'] ?? $tour->group_size_max ?? 20);
                    $availSeats = isset($batch['available_seats']) ? (int) $batch['available_seats'] : $totalSeats;
                    $startDate = $batch['start_date'];
                    $endDate = !empty($batch['end_date'])
                        ? $batch['end_date']
                        : date('Y-m-d', strtotime($startDate . ' +' . max(0, ($tour->duration_days - 1)) . ' days'));

                    TourBatch::create([
                        'agency_id' => $agencyId,
                        'tour_id' => $tour->id,
                        'start_date' => $startDate,
                        'end_date' => $endDate,
                        'total_seats' => $totalSeats,
                        'available_seats' => min($availSeats, $totalSeats),
                        'price_override' => $batch['price_override'] ?? null,
                        'guide_name' => isset($batch['guide_name']) && trim($batch['guide_name']) !== '' ? trim($batch['guide_name']) : null,
                        'status' => $batch['status'] ?? 'open',
                    ]);
                }
            }

            return $tour;
        });

        Cache::increment('api_tours_cache_version');
        Cache::forget('api_tours_all');
        Cache::forget('api_tours_featured');
        Cache::forget('api_destinations_all');

        return response()->json([
            'success' => true,
            'message' => 'Tour created successfully',
            'data' => $tour->load(['destination', 'agency', 'itineraries', 'batches']),
        ], 201);
    }

    /**
     * Update an existing Tour package (Super Admin or owning Agency Owner).
     */
    public function update(Request $request, int $id): JsonResponse
    {
        $user = $request->user();
        if (!$user || !$user->canManageAgency()) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized. You do not have permission to update tour packages.',
            ], 403);
        }

        $tour = Tour::withoutGlobalScopes()->findOrFail($id);

        if (!$user->isSuperAdmin() && $tour->agency_id !== $user->agency_id) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized. You can only edit your own agency tour packages.',
            ], 403);
        }

        $validated = $request->validate([
            'title' => 'sometimes|required|string|max:255',
            'destination_id' => 'nullable|exists:destinations,id',
            'category' => 'nullable|string|max:100',
            'duration_days' => 'nullable|integer|min:1',
            'duration_nights' => 'nullable|integer|min:0',
            'group_size_min' => 'nullable|integer|min:1',
            'group_size_max' => 'nullable|integer|min:1',
            'difficulty' => 'nullable|in:Easy,Moderate,Challenging,Strenuous',
            'base_price' => 'sometimes|nullable|numeric|min:0',
            'discount_price' => 'nullable|numeric|min:0',
            'cover_image' => 'nullable|string',
            'brochure_url' => 'nullable|string|max:500',
            'gallery' => 'nullable|array',
            'gallery.*' => 'nullable|string|max:500',
            'overview' => 'nullable|string',
            'highlights' => 'nullable|array',
            'highlights.*' => 'nullable|string|max:500',
            'inclusions' => 'nullable|array',
            'inclusions.*' => 'nullable|string|max:500',
            'exclusions' => 'nullable|array',
            'exclusions.*' => 'nullable|string|max:500',
            'extra_services' => 'nullable|array',
            'extra_services.*.name' => 'required_with:extra_services|string|max:120',
            'extra_services.*.description' => 'nullable|string|max:300',
            'extra_services.*.price' => 'required_with:extra_services|numeric|min:0',
            'extra_services.*.icon' => 'nullable|string|max:255',
            'package_options' => 'nullable|array',
            'package_options.*.name' => 'required_with:package_options|string|max:120',
            'package_options.*.price_per_pax' => 'required_with:package_options|numeric|min:0',
            'package_options.*.min_pax' => 'nullable|integer|min:1',
            'package_options.*.badge' => 'nullable|string|max:60',
            'package_options.*.stays' => 'nullable|array',
            'package_options.*.stays.*.area' => 'nullable|string|max:100',
            'package_options.*.stays.*.nights' => 'nullable|integer|min:1',
            'package_options.*.stays.*.hotel_name' => 'required_with:package_options.*.stays|string|max:180',
            'meeting_point' => 'nullable|string|max:255',
            'status' => 'sometimes|in:draft,active,sold_out,archived',
            'is_featured' => 'nullable|boolean',
            'itineraries' => 'nullable|array',
            'itineraries.*.day_number' => 'nullable|integer|min:1',
            'itineraries.*.title' => 'required_with:itineraries|string|max:255',
            'itineraries.*.description' => 'nullable|string',
            'itineraries.*.meal_plan' => 'nullable|string|max:120',
            'itineraries.*.hotel_name' => 'nullable|string|max:180',
            'itineraries.*.activities' => 'nullable|array',
            'itineraries.*.activities.*' => 'nullable|string|max:300',
            'batches' => 'nullable|array',
            'batches.*.id' => 'nullable|integer',
            'batches.*.start_date' => 'required_with:batches|date',
            'batches.*.end_date' => 'nullable|date',
            'batches.*.total_seats' => 'nullable|integer|min:1',
            'batches.*.available_seats' => 'nullable|integer|min:0',
            'batches.*.price_override' => 'nullable|numeric|min:0',
            'batches.*.guide_name' => 'nullable|string|max:120',
            'batches.*.status' => 'nullable|in:open,full,cancelled,completed',
        ]);

        if (!$user->isSuperAdmin()) {
            unset($validated['is_featured']);
        }

        $cleanArray = fn ($arr) => array_values(array_filter(array_map(fn ($v) => trim((string) $v), $arr ?? []), fn ($v) => $v !== ''));

        foreach (['gallery', 'highlights', 'inclusions', 'exclusions'] as $listKey) {
            if (array_key_exists($listKey, $validated)) {
                $validated[$listKey] = $cleanArray($validated[$listKey]);
            }
        }
        if (array_key_exists('extra_services', $validated)) {
            $validated['extra_services'] = array_values(array_map(fn ($s) => [
                'name' => trim((string) ($s['name'] ?? '')),
                'description' => trim((string) ($s['description'] ?? '')),
                'price' => round((float) ($s['price'] ?? 0), 2),
                'icon' => trim((string) ($s['icon'] ?? 'assets/user/img/tour/details/icon-1.svg')) ?: 'assets/user/img/tour/details/icon-1.svg',
            ], array_filter($validated['extra_services'] ?? [], fn ($s) => is_array($s) && trim((string) ($s['name'] ?? '')) !== '')));
        }

        if (array_key_exists('package_options', $validated)) {
            $validated['package_options'] = $this->sanitizePackageOptions($validated['package_options'] ?? []);
            if (!empty($validated['package_options'])) {
                $minOptPrice = (float) min(array_column($validated['package_options'], 'price_per_pax'));
                if (!isset($validated['base_price']) || $validated['base_price'] === null || (float) $validated['base_price'] <= 0) {
                    $validated['base_price'] = $minOptPrice;
                }
            }
        }
        if (array_key_exists('base_price', $validated) && $validated['base_price'] === null) {
            unset($validated['base_price']);
        }

        $itinerariesPayload = $request->has('itineraries') ? ($validated['itineraries'] ?? []) : null;
        $batchesPayload = $request->has('batches') ? ($validated['batches'] ?? []) : null;
        unset($validated['itineraries'], $validated['batches']);

        DB::transaction(function () use ($tour, $validated, $itinerariesPayload, $batchesPayload, $cleanArray) {
            $tour->fill($validated);
            $tour->save();

            if ($itinerariesPayload !== null) {
                TourItinerary::where('tour_id', $tour->id)->delete();
                foreach ($itinerariesPayload as $idx => $item) {
                    TourItinerary::create([
                        'agency_id' => $tour->agency_id,
                        'tour_id' => $tour->id,
                        'day_number' => (int) ($item['day_number'] ?? ($idx + 1)),
                        'title' => trim($item['title']),
                        'description' => trim((string) ($item['description'] ?? '')),
                        'meal_plan' => isset($item['meal_plan']) && trim($item['meal_plan']) !== '' ? trim($item['meal_plan']) : null,
                        'hotel_name' => isset($item['hotel_name']) && trim($item['hotel_name']) !== '' ? trim($item['hotel_name']) : null,
                        'activities' => $cleanArray($item['activities'] ?? []),
                    ]);
                }
            }

            if ($batchesPayload !== null) {
                $keptIds = [];
                foreach ($batchesPayload as $batch) {
                    $totalSeats = (int) ($batch['total_seats'] ?? $tour->group_size_max ?? 20);
                    $availSeats = isset($batch['available_seats']) ? (int) $batch['available_seats'] : $totalSeats;
                    $startDate = $batch['start_date'];
                    $endDate = !empty($batch['end_date'])
                        ? $batch['end_date']
                        : date('Y-m-d', strtotime($startDate . ' +' . max(0, ($tour->duration_days - 1)) . ' days'));

                    $data = [
                        'agency_id' => $tour->agency_id,
                        'tour_id' => $tour->id,
                        'start_date' => $startDate,
                        'end_date' => $endDate,
                        'total_seats' => $totalSeats,
                        'available_seats' => min($availSeats, $totalSeats),
                        'price_override' => $batch['price_override'] ?? null,
                        'guide_name' => isset($batch['guide_name']) && trim($batch['guide_name']) !== '' ? trim($batch['guide_name']) : null,
                        'status' => $batch['status'] ?? 'open',
                    ];

                    if (!empty($batch['id'])) {
                        $existing = TourBatch::where('tour_id', $tour->id)->where('id', (int) $batch['id'])->first();
                        if ($existing) {
                            $existing->update($data);
                            $keptIds[] = $existing->id;
                            continue;
                        }
                    }

                    $created = TourBatch::create($data);
                    $keptIds[] = $created->id;
                }

                // Remove deleted batches only if they have no linked bookings
                TourBatch::where('tour_id', $tour->id)
                    ->when(!empty($keptIds), fn ($q) => $q->whereNotIn('id', $keptIds))
                    ->doesntHave('bookings')
                    ->delete();
            }
        });

        Cache::increment('api_tours_cache_version');
        Cache::forget('api_tours_all');
        Cache::forget('api_tours_featured');
        Cache::forget('api_destinations_all');

        return response()->json([
            'success' => true,
            'message' => 'Tour package updated successfully',
            'data' => $tour->fresh(['destination', 'agency', 'itineraries', 'batches']),
        ]);
    }

    /**
     * Delete a Tour package (Super Admin or owning Agency Owner).
     */
    public function destroy(Request $request, int $id): JsonResponse
    {
        $user = $request->user();
        if (!$user || !$user->canManageAgency()) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized. You do not have permission to delete tour packages.',
            ], 403);
        }

        $tour = Tour::withoutGlobalScopes()->findOrFail($id);

        if (!$user->isSuperAdmin() && $tour->agency_id !== $user->agency_id) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized. You can only delete your own agency tour packages.',
            ], 403);
        }

        $tour->delete();

        Cache::increment('api_tours_cache_version');
        Cache::forget('api_tours_all');
        Cache::forget('api_tours_featured');
        Cache::forget('api_destinations_all');

        return response()->json([
            'success' => true,
            'message' => 'Tour package deleted successfully',
        ]);
    }

    /**
     * Direct file upload for Tour Cover, Gallery Photos, or Flyer/Brochure (Image/PDF).
     * Stores inside public/uploads/tours for zero-symlink cPanel compatibility.
     */
    public function uploadMedia(Request $request): JsonResponse
    {
        $user = $request->user();
        if (!$user || !$user->canManageAgency()) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized. You do not have permission to upload tour media.',
            ], 403);
        }

        $request->validate([
            'file' => 'required|file|mimes:jpg,jpeg,png,webp,pdf|max:8192',
        ]);

        $file = $request->file('file');
        $ext = strtolower($file->getClientOriginalExtension() ?: 'jpg');
        $filename = 'tour_' . date('Ymd_His') . '_' . Str::random(8) . '.' . $ext;
        $targetDir = public_path('uploads/tours');

        if (!is_dir($targetDir)) {
            @mkdir($targetDir, 0755, true);
        }

        $file->move($targetDir, $filename);
        $url = url('uploads/tours/' . $filename);

        return response()->json([
            'success' => true,
            'message' => 'File uploaded successfully.',
            'data' => [
                'url' => $url,
                'filename' => $filename,
            ],
        ], 201);
    }

    private function sanitizePackageOptions(array $options): array
    {
        $cleaned = [];
        foreach ($options as $opt) {
            if (!is_array($opt)) continue;
            $name = trim((string) ($opt['name'] ?? ''));
            if ($name === '') continue;

            $stays = [];
            if (!empty($opt['stays']) && is_array($opt['stays'])) {
                foreach ($opt['stays'] as $stay) {
                    if (!is_array($stay)) continue;
                    $hotelName = trim((string) ($stay['hotel_name'] ?? ''));
                    if ($hotelName === '') continue;
                    $stays[] = [
                        'area' => trim((string) ($stay['area'] ?? '')),
                        'nights' => max(1, (int) ($stay['nights'] ?? 1)),
                        'hotel_name' => $hotelName,
                    ];
                }
            }

            $cleaned[] = [
                'name' => $name,
                'price_per_pax' => round((float) ($opt['price_per_pax'] ?? 0), 2),
                'min_pax' => isset($opt['min_pax']) && (int) $opt['min_pax'] > 0 ? (int) $opt['min_pax'] : null,
                'badge' => isset($opt['badge']) && trim((string) $opt['badge']) !== '' ? trim((string) $opt['badge']) : null,
                'stays' => $stays,
            ];
        }
        return $cleaned;
    }
}
