<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\City;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class CityController extends Controller
{
    /**
     * List cities (optionally filtered by country_id, status, or search).
     */
    public function index(Request $request): JsonResponse
    {
        $hasFilters = $request->filled('country_id') || $request->filled('search') || $request->filled('status');

        $fetch = function () use ($request) {
            $query = City::select(['id', 'country_id', 'name', 'slug', 'state_province', 'is_active', 'created_at'])
                ->with('country:id,name,code,region');

            if ($request->filled('country_id')) {
                $query->where('country_id', $request->input('country_id'));
            }

            if ($request->filled('search')) {
                $s = $request->input('search');
                $query->where(function ($q) use ($s) {
                    $q->where('name', 'like', "%{$s}%")
                      ->orWhere('state_province', 'like', "%{$s}%")
                      ->orWhereHas('country', function ($cq) use ($s) {
                          $cq->where('name', 'like', "%{$s}%")
                             ->orWhere('code', 'like', "%{$s}%");
                      });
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

        $cities = $hasFilters
            ? $fetch()
            : Cache::remember('api_cities_all', 300, $fetch);

        return response()->json([
            'success' => true,
            'count' => count($cities),
            'data' => $cities,
        ]);
    }

    /**
     * Create a new city linked to a country.
     */
    public function store(Request $request): JsonResponse
    {
        $user = $request->user();
        if (!$user || !$user->canManageAgency()) {
            return response()->json(['success' => false, 'message' => 'Unauthorized action'], 403);
        }

        $validated = $request->validate([
            'country_id' => 'required|exists:countries,id',
            'name' => 'required|string|max:120',
            'state_province' => 'nullable|string|max:120',
            'is_active' => 'nullable|boolean',
        ]);

        $cleanName = trim($validated['name']);

        $duplicate = City::where('country_id', $validated['country_id'])
            ->whereRaw('LOWER(name) = ?', [mb_strtolower($cleanName)])
            ->exists();

        if ($duplicate) {
            return response()->json([
                'success' => false,
                'message' => "City '{$cleanName}' already exists in the selected country.",
            ], 422);
        }

        $city = City::create([
            'country_id' => $validated['country_id'],
            'name' => $cleanName,
            'slug' => Str::slug($cleanName),
            'state_province' => $validated['state_province'] ?? null,
            'is_active' => $request->has('is_active') ? $request->boolean('is_active') : true,
        ]);

        Cache::forget('api_cities_all');
        Cache::forget('api_countries_all');

        return response()->json([
            'success' => true,
            'message' => "City '{$city->name}' added successfully.",
            'data' => $city->load('country:id,name,code,region'),
        ], 201);
    }

    /**
     * Update an existing city.
     */
    public function update(Request $request, int $id): JsonResponse
    {
        $user = $request->user();
        if (!$user || !$user->canManageAgency()) {
            return response()->json(['success' => false, 'message' => 'Unauthorized action'], 403);
        }

        $city = City::findOrFail($id);
        $targetCountryId = $request->input('country_id', $city->country_id);

        $validated = $request->validate([
            'country_id' => 'sometimes|required|exists:countries,id',
            'name' => 'sometimes|required|string|max:120',
            'state_province' => 'nullable|string|max:120',
            'is_active' => 'nullable|boolean',
        ]);

        $targetName = isset($validated['name']) ? trim($validated['name']) : $city->name;

        $duplicate = City::where('id', '!=', $city->id)
            ->where('country_id', $targetCountryId)
            ->whereRaw('LOWER(name) = ?', [mb_strtolower($targetName)])
            ->exists();

        if ($duplicate) {
            return response()->json([
                'success' => false,
                'message' => "City '{$targetName}' already exists in the selected country.",
            ], 422);
        }

        if (isset($validated['name'])) {
            $validated['name'] = $targetName;
            $validated['slug'] = Str::slug($targetName);
        }

        $city->fill($validated);
        $city->save();

        Cache::forget('api_cities_all');
        Cache::forget('api_countries_all');

        return response()->json([
            'success' => true,
            'message' => "City '{$city->name}' updated successfully.",
            'data' => $city->fresh('country:id,name,code,region'),
        ]);
    }

    /**
     * Delete a city.
     */
    public function destroy(Request $request, int $id): JsonResponse
    {
        $user = $request->user();
        if (!$user || !$user->canManageAgency()) {
            return response()->json(['success' => false, 'message' => 'Unauthorized action'], 403);
        }

        $city = City::findOrFail($id);
        $name = $city->name;
        $city->delete();

        Cache::forget('api_cities_all');
        Cache::forget('api_countries_all');

        return response()->json([
            'success' => true,
            'message' => "City '{$name}' deleted successfully.",
        ]);
    }
}
