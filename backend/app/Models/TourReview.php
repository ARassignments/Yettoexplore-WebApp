<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Facades\Cache;

class TourReview extends Model
{
    use HasFactory;

    protected $fillable = [
        'tour_id',
        'agency_id',
        'user_id',
        'reviewer_name',
        'reviewer_email',
        'reviewer_avatar',
        'rating',
        'guide_rating',
        'service_rating',
        'transportation_rating',
        'organization_rating',
        'title',
        'comment',
        'status',
        'is_verified_booking',
        'helpful_count',
    ];

    protected function casts(): array
    {
        return [
            'rating' => 'float',
            'guide_rating' => 'integer',
            'service_rating' => 'integer',
            'transportation_rating' => 'integer',
            'organization_rating' => 'integer',
            'is_verified_booking' => 'boolean',
            'helpful_count' => 'integer',
        ];
    }

    public function tour(): BelongsTo
    {
        return $this->belongsTo(Tour::class);
    }

    public function agency(): BelongsTo
    {
        return $this->belongsTo(Agency::class);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /**
     * Recompute the tour's aggregate rating and reviews_count from approved reviews,
     * and invalidate public tour list caches.
     */
    public static function syncTourRating(int $tourId): void
    {
        $stats = self::where('tour_id', $tourId)
            ->where('status', 'approved')
            ->selectRaw('COUNT(*) as cnt, COALESCE(AVG(rating), 0) as avg_rating')
            ->first();

        $count = (int) ($stats->cnt ?? 0);
        $avg = $count > 0 ? round((float) $stats->avg_rating, 2) : 0.0;

        Tour::withoutGlobalScopes()
            ->where('id', $tourId)
            ->update([
                'rating' => $avg,
                'reviews_count' => $count,
            ]);

        Cache::increment('api_tours_cache_version');
        Cache::forget('api_tours_featured');
    }
}
