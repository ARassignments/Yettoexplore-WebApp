<?php

namespace App\Models;

use App\Models\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Tour extends Model
{
    use HasFactory, BelongsToTenant;

    protected $fillable = [
        'agency_id',
        'destination_id',
        'title',
        'slug',
        'category',
        'duration_days',
        'duration_nights',
        'group_size_min',
        'group_size_max',
        'difficulty',
        'base_price',
        'discount_price',
        'cover_image',
        'brochure_url',
        'gallery',
        'overview',
        'highlights',
        'show_highlights',
        'inclusions',
        'exclusions',
        'cancellation_policy',
        'show_cancellation_policy',
        'faqs',
        'show_faqs',
        'extra_services',
        'package_options',
        'meeting_point',
        'live_guide',
        'mobile_ticket',
        'rating',
        'reviews_count',
        'is_featured',
        'status',
        'launch_at',
    ];

    protected function casts(): array
    {
        return [
            'base_price' => 'decimal:2',
            'discount_price' => 'decimal:2',
            'rating' => 'decimal:2',
            'gallery' => 'array',
            'highlights' => 'array',
            'inclusions' => 'array',
            'exclusions' => 'array',
            'extra_services' => 'array',
            'package_options' => 'array',
            'show_highlights' => 'boolean',
            'show_cancellation_policy' => 'boolean',
            'faqs' => 'array',
            'show_faqs' => 'boolean',
            'is_featured' => 'boolean',
            'duration_days' => 'integer',
            'duration_nights' => 'integer',
            'group_size_min' => 'integer',
            'group_size_max' => 'integer',
            'reviews_count' => 'integer',
            'launch_at' => 'datetime',
        ];
    }

    public function agency(): BelongsTo
    {
        return $this->belongsTo(Agency::class);
    }

    public function destination(): BelongsTo
    {
        return $this->belongsTo(Destination::class);
    }

    public function itineraries(): HasMany
    {
        return $this->hasMany(TourItinerary::class)->orderBy('day_number');
    }

    public function batches(): HasMany
    {
        return $this->hasMany(TourBatch::class)->orderBy('start_date');
    }

    public function bookings(): HasMany
    {
        return $this->hasMany(Booking::class);
    }

    public function reviews(): HasMany
    {
        return $this->hasMany(TourReview::class);
    }
}
