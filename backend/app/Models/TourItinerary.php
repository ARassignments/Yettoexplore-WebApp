<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class TourItinerary extends Model
{
    use HasFactory;

    protected $fillable = [
        'agency_id',
        'tour_id',
        'day_number',
        'title',
        'description',
        'meal_plan',
        'hotel_name',
        'activities',
    ];

    protected function casts(): array
    {
        return [
            'day_number' => 'integer',
            'activities' => 'array',
        ];
    }

    protected static function booted(): void
    {
        static::creating(function (TourItinerary $model) {
            if (!$model->agency_id && $model->tour_id) {
                $model->agency_id = Tour::withoutGlobalScopes()
                    ->where('id', $model->tour_id)
                    ->value('agency_id');
            }
        });
    }

    public function agency(): BelongsTo
    {
        return $this->belongsTo(Agency::class);
    }

    public function tour(): BelongsTo
    {
        return $this->belongsTo(Tour::class);
    }
}
