<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class BookingPassenger extends Model
{
    use HasFactory;

    protected $fillable = [
        'agency_id',
        'booking_id',
        'full_name',
        'cnic_passport',
        'gender',
        'age',
        'is_lead',
        'phone',
    ];

    protected function casts(): array
    {
        return [
            'is_lead' => 'boolean',
            'age' => 'integer',
        ];
    }

    protected static function booted(): void
    {
        static::creating(function (BookingPassenger $model) {
            if (!$model->agency_id && $model->booking_id) {
                $model->agency_id = Booking::withoutGlobalScopes()
                    ->where('id', $model->booking_id)
                    ->value('agency_id');
            }
        });
    }

    public function agency(): BelongsTo
    {
        return $this->belongsTo(Agency::class);
    }

    public function booking(): BelongsTo
    {
        return $this->belongsTo(Booking::class);
    }
}
