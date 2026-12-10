<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ContactMessage extends Model
{
    use HasFactory;

    protected $fillable = [
        'agency_id',
        'title',
        'first_name',
        'last_name',
        'email',
        'phone',
        'country',
        'subject',
        'message',
        'newsletter_opt_in',
        'status',
        'admin_notes',
        'replied_at',
        'ip_address',
    ];

    protected function casts(): array
    {
        return [
            'newsletter_opt_in' => 'boolean',
            'replied_at' => 'datetime',
        ];
    }

    public function agency(): BelongsTo
    {
        return $this->belongsTo(Agency::class);
    }
}
