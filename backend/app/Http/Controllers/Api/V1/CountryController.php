<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Country;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Str;

class CountryController extends Controller
{
    /**
     * List all countries with destination counts.
     */
    public function index(Request $request): JsonResponse
    {
        $hasFilters = $request->filled('search') || $request->filled('status');

        $fetch = function () use ($request) {
            $query = Country::select(['id', 'name', 'code', 'slug', 'region', 'currency', 'flag_image', 'is_active', 'created_at'])
                ->withCount(['cities', 'destinations']);

            if ($request->filled('search')) {
                $s = $request->input('search');
                $query->where(function ($q) use ($s) {
                    $q->where('name', 'like', "%{$s}%")
                      ->orWhere('code', 'like', "%{$s}%")
                      ->orWhere('region', 'like', "%{$s}%");
                });
            }

            if ($request->filled('status')) {
                $status = $request->input('status');
                if ($status === 'active') {
                    $query->where('is_active', true);
                } elseif ($status === 'inactive') {
                    $query->where('is_active', false);
                }
            }

            return $query->orderBy('name')->get()->toArray();
        };

        $countries = $hasFilters
            ? $fetch()
            : Cache::remember('api_countries_all', 300, $fetch);

        return response()->json([
            'success' => true,
            'count' => count($countries),
            'data' => $countries,
        ]);
    }

    /**
     * Create a new country.
     */
    public function store(Request $request): JsonResponse
    {
        $user = $request->user();
        if (!$user || !$user->canManageAgency()) {
            return response()->json(['success' => false, 'message' => 'Unauthorized action'], 403);
        }

        $validated = $request->validate([
            'name' => 'required|string|max:120',
            'code' => 'required|string|max:10',
            'region' => 'nullable|string|max:100',
            'currency' => 'nullable|string|max:10',
            'flag_image' => 'nullable|string|max:500',
            'is_active' => 'nullable|boolean',
        ]);

        $cleanName = trim($validated['name']);
        $cleanCode = strtoupper(trim($validated['code']));

        if (Country::whereRaw('LOWER(name) = ?', [mb_strtolower($cleanName)])->exists()) {
            return response()->json([
                'success' => false,
                'message' => "Country '{$cleanName}' already exists.",
            ], 422);
        }

        if (Country::whereRaw('LOWER(code) = ?', [mb_strtolower($cleanCode)])->exists()) {
            return response()->json([
                'success' => false,
                'message' => "ISO code '{$cleanCode}' is already assigned to another country.",
            ], 422);
        }

        $country = Country::create([
            'name' => $cleanName,
            'code' => $cleanCode,
            'slug' => Str::slug($cleanName),
            'region' => $validated['region'] ?? 'Asia',
            'currency' => strtoupper(trim($validated['currency'] ?? 'USD')),
            'flag_image' => $validated['flag_image'] ?? null,
            'is_active' => $request->has('is_active') ? $request->boolean('is_active') : true,
        ]);

        Cache::forget('api_countries_all');

        return response()->json([
            'success' => true,
            'message' => "Country '{$country->name}' added successfully.",
            'data' => $country->loadCount('destinations'),
        ], 201);
    }

    /**
     * Update an existing country.
     */
    public function update(Request $request, int $id): JsonResponse
    {
        $user = $request->user();
        if (!$user || !$user->canManageAgency()) {
            return response()->json(['success' => false, 'message' => 'Unauthorized action'], 403);
        }

        $country = Country::findOrFail($id);

        $validated = $request->validate([
            'name' => 'sometimes|required|string|max:120',
            'code' => 'sometimes|required|string|max:10',
            'region' => 'nullable|string|max:100',
            'currency' => 'nullable|string|max:10',
            'flag_image' => 'nullable|string|max:500',
            'is_active' => 'nullable|boolean',
        ]);

        if (isset($validated['name'])) {
            $validated['name'] = trim($validated['name']);
            if (Country::where('id', '!=', $country->id)->whereRaw('LOWER(name) = ?', [mb_strtolower($validated['name'])])->exists()) {
                return response()->json([
                    'success' => false,
                    'message' => "Country '{$validated['name']}' already exists.",
                ], 422);
            }
            $validated['slug'] = Str::slug($validated['name']);
        }
        if (isset($validated['code'])) {
            $validated['code'] = strtoupper(trim($validated['code']));
            if (Country::where('id', '!=', $country->id)->whereRaw('LOWER(code) = ?', [mb_strtolower($validated['code'])])->exists()) {
                return response()->json([
                    'success' => false,
                    'message' => "ISO code '{$validated['code']}' is already assigned to another country.",
                ], 422);
            }
        }
        if (isset($validated['currency'])) {
            $validated['currency'] = strtoupper(trim($validated['currency']));
        }

        $country->fill($validated);
        $country->save();

        // Keep legacy string column on linked destinations synchronized
        $country->destinations()->update(['country' => $country->name]);

        Cache::forget('api_countries_all');
        Cache::forget('api_cities_all');
        Cache::forget('api_destinations_all');

        return response()->json([
            'success' => true,
            'message' => "Country '{$country->name}' updated successfully.",
            'data' => $country->fresh()->loadCount('destinations'),
        ]);
    }

    /**
     * Delete a country.
     */
    public function destroy(Request $request, int $id): JsonResponse
    {
        $user = $request->user();
        if (!$user || !$user->canManageAgency()) {
            return response()->json(['success' => false, 'message' => 'Unauthorized action'], 403);
        }

        $country = Country::findOrFail($id);
        $name = $country->name;
        // Delete child cities explicitly as well for SQLite/MySQL cascade consistency
        $country->cities()->delete();
        $country->delete();

        Cache::forget('api_countries_all');
        Cache::forget('api_cities_all');
        Cache::forget('api_destinations_all');

        return response()->json([
            'success' => true,
            'message' => "Country '{$name}' deleted successfully.",
        ]);
    }
}
