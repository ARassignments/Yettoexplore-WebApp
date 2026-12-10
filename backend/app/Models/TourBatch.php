<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class TourBatch extends Model
{
    use HasFactory;

    protected $fillable = [
        'agency_id',
        'tour_id',
        'start_date',
        'end_date',
        'total_seats',
        'available_seats',
        'price_override',
        'guide_name',
        'status',
    ];

    protected function casts(): array
    {
        return [
            'start_date' => 'date',
            'end_date' => 'date',
            'total_seats' => 'integer',
            'available_seats' => 'integer',
            'price_override' => 'decimal:2',
        ];
    }

    protected static function booted(): void
    {
        static::creating(function (TourBatch $model) {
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

    public function bookings(): HasMany
    {
        return $this->hasMany(Booking::class, 'batch_id');
    }
}
