<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Country;
use App\Models\Destination;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Str;

class DestinationController extends Controller
{
    /**
     * List all destinations with country & tours count.
     */
    public function index(Request $request): JsonResponse
    {
        $hasFilters = $request->filled('search') || $request->filled('country_id');

        $fetch = function () use ($request) {
            $query = Destination::select([
                    'id', 'name', 'slug', 'country_id', 'country', 'city',
                    'image', 'description', 'weather', 'best_time_to_visit', 'is_featured', 'created_at',
                ])
                ->with('countryModel:id,name,code')
                ->withCount(['tours' => function ($q) {
                    $q->withoutGlobalScopes();
                }]);

            if ($request->filled('search')) {
                $s = $request->input('search');
                $query->where(function ($q) use ($s) {
                    $q->where('name', 'like', "%{$s}%")
                      ->orWhere('city', 'like', "%{$s}%")
                      ->orWhere('country', 'like', "%{$s}%");
                });
            }

            if ($request->filled('country_id')) {
                $query->where('country_id', $request->input('country_id'));
            }

            return $query->latest()->get()->toArray();
        };

        $destinations = $hasFilters
            ? $fetch()
            : Cache::remember('api_destinations_all', 300, $fetch);

        return response()->json([
            'success' => true,
            'count' => count($destinations),
            'data' => $destinations,
        ]);
    }

    /**
     * Create a new destination.
     */
    public function store(Request $request): JsonResponse
    {
        $user = $request->user();
        if (!$user || !$user->canManageAgency()) {
            return response()->json(['success' => false, 'message' => 'Unauthorized action'], 403);
        }

        $validated = $request->validate([
            'name' => 'required|string|max:150',
            'country_id' => 'nullable|exists:countries,id',
            'country' => 'nullable|string|max:120',
            'city' => 'nullable|string|max:120',
            'image' => 'nullable|string|max:500',
            'description' => 'nullable|string',
            'weather' => 'nullable|string|max:120',
            'best_time_to_visit' => 'nullable|string|max:120',
            'is_featured' => 'nullable|boolean',
        ]);

        $countryModel = !empty($validated['country_id'])
            ? Country::find($validated['country_id'])
            : null;

        $cleanName = trim($validated['name']);
        $targetCountryId = $countryModel?->id;
        $targetCountryName = $countryModel?->name ?? ($validated['country'] ?? 'Pakistan');
        $cleanCity = isset($validated['city']) && trim((string) $validated['city']) !== ''
            ? trim((string) $validated['city'])
            : null;

        $dupQuery = Destination::whereRaw('LOWER(name) = ?', [mb_strtolower($cleanName)]);
        if ($targetCountryId) {
            $dupQuery->where('country_id', $targetCountryId);
        } else {
            $dupQuery->whereRaw('LOWER(COALESCE(country, "")) = ?', [mb_strtolower($targetCountryName)]);
        }
        $dupQuery->whereRaw('LOWER(COALESCE(city, "")) = ?', [mb_strtolower($cleanCity ?? '')]);

        if ($dupQuery->exists()) {
            $locationLabel = $cleanCity ? "{$cleanCity}, {$targetCountryName}" : $targetCountryName;
            return response()->json([
                'success' => false,
                'message' => "Destination '{$cleanName}' already exists in {$locationLabel}.",
            ], 422);
        }

        $baseSlug = Str::slug($cleanName);
        $slug = Destination::where('slug', $baseSlug)->exists()
            ? $baseSlug . '-' . Str::lower(Str::random(4))
            : $baseSlug;

        $destination = Destination::create([
            'name' => $cleanName,
            'slug' => $slug,
            'country_id' => $targetCountryId,
            'country' => $targetCountryName,
            'city' => $cleanCity,
            'image' => $validated['image'] ?? 'https://images.unsplash.com/photo-1589182373726-e4f658ab50f0?auto=format&fit=crop&w=800&q=80',
            'description' => $validated['description'] ?? null,
            'weather' => $validated['weather'] ?? null,
            'best_time_to_visit' => $validated['best_time_to_visit'] ?? null,
            'is_featured' => $request->boolean('is_featured', false),
        ]);

        Cache::forget('api_destinations_all');
        Cache::forget('api_countries_all');

        return response()->json([
            'success' => true,
            'message' => "Destination '{$destination->name}' created successfully.",
            'data' => $destination->load('countryModel:id,name,code')->loadCount(['tours' => function ($q) {
                $q->withoutGlobalScopes();
            }]),
        ], 201);
    }

    /**
     * Update an existing destination.
     */
    public function update(Request $request, int $id): JsonResponse
    {
        $user = $request->user();
        if (!$user || !$user->canManageAgency()) {
            return response()->json(['success' => false, 'message' => 'Unauthorized action'], 403);
        }

        $destination = Destination::findOrFail($id);

        $validated = $request->validate([
            'name' => 'sometimes|required|string|max:150',
            'country_id' => 'nullable|exists:countries,id',
            'country' => 'nullable|string|max:120',
            'city' => 'nullable|string|max:120',
            'image' => 'nullable|string|max:500',
            'description' => 'nullable|string',
            'weather' => 'nullable|string|max:120',
            'best_time_to_visit' => 'nullable|string|max:120',
            'is_featured' => 'nullable|boolean',
        ]);

        if (!empty($validated['country_id'])) {
            $countryModel = Country::find($validated['country_id']);
            if ($countryModel) {
                $validated['country'] = $countryModel->name;
            }
        }

        $targetName = isset($validated['name']) ? trim($validated['name']) : $destination->name;
        $targetCountryId = array_key_exists('country_id', $validated) ? $validated['country_id'] : $destination->country_id;
        $targetCountryName = $validated['country'] ?? $destination->country ?? 'Pakistan';
        $targetCity = array_key_exists('city', $validated)
            ? (trim((string) $validated['city']) !== '' ? trim((string) $validated['city']) : null)
            : $destination->city;

        $dupQuery = Destination::where('id', '!=', $destination->id)
            ->whereRaw('LOWER(name) = ?', [mb_strtolower($targetName)]);
        if ($targetCountryId) {
            $dupQuery->where('country_id', $targetCountryId);
        } else {
            $dupQuery->whereRaw('LOWER(COALESCE(country, "")) = ?', [mb_strtolower($targetCountryName)]);
        }
        $dupQuery->whereRaw('LOWER(COALESCE(city, "")) = ?', [mb_strtolower($targetCity ?? '')]);

        if ($dupQuery->exists()) {
            $locationLabel = $targetCity ? "{$targetCity}, {$targetCountryName}" : $targetCountryName;
            return response()->json([
                'success' => false,
                'message' => "Destination '{$targetName}' already exists in {$locationLabel}.",
            ], 422);
        }

        if (isset($validated['name'])) {
            $validated['name'] = $targetName;
        }
        if (array_key_exists('city', $validated)) {
            $validated['city'] = $targetCity;
        }

        $destination->fill($validated);
        $destination->save();

        Cache::forget('api_destinations_all');
        Cache::forget('api_countries_all');

        return response()->json([
            'success' => true,
            'message' => "Destination '{$destination->name}' updated successfully.",
            'data' => $destination->fresh(['countryModel:id,name,code'])->loadCount(['tours' => function ($q) {
                $q->withoutGlobalScopes();
            }]),
        ]);
    }

    /**
     * Direct image upload for Destinations (stored in public/uploads/destinations for cPanel compatibility).
     */
    public function uploadImage(Request $request): JsonResponse
    {
        $user = $request->user();
        if (!$user || !$user->canManageAgency()) {
            return response()->json(['success' => false, 'message' => 'Unauthorized action'], 403);
        }

        $request->validate([
            'file' => 'required|image|mimes:jpeg,png,jpg,webp|max:5120',
        ]);

        $file = $request->file('file');
        $ext = strtolower($file->getClientOriginalExtension() ?: 'jpg');
        $filename = 'dest_' . Str::lower(Str::random(10)) . '_' . time() . '.' . $ext;
        $dir = public_path('uploads/destinations');
        if (!is_dir($dir)) {
            @mkdir($dir, 0755, true);
        }
        $file->move($dir, $filename);

        return response()->json([
            'success' => true,
            'message' => 'Destination image uploaded successfully.',
            'data' => [
                'url' => url('uploads/destinations/' . $filename),
            ],
        ]);
    }

    /**
     * Delete a destination.
     */
    public function destroy(Request $request, int $id): JsonResponse
    {
        $user = $request->user();
        if (!$user || !$user->canManageAgency()) {
            return response()->json(['success' => false, 'message' => 'Unauthorized action'], 403);
        }

        $destination = Destination::findOrFail($id);
        $name = $destination->name;
        $destination->delete();

        Cache::forget('api_destinations_all');
        Cache::forget('api_countries_all');

        return response()->json([
            'success' => true,
            'message' => "Destination '{$name}' deleted successfully.",
        ]);
    }
}
