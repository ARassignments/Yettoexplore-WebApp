<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Schema;

class PlatformSetting extends Model
{
    protected $fillable = [
        'group',
        'key',
        'value',
        'updated_by',
    ];

    public static function getJson(string $key, array $defaults = []): array
    {
        if (!Schema::hasTable('platform_settings')) {
            return $defaults;
        }

        $cached = Cache::remember("platform_setting:{$key}", 120, function () use ($key) {
            $row = static::where('key', $key)->first();
            if (!$row || !$row->value) {
                return null;
            }
            $decoded = json_decode($row->value, true);
            return is_array($decoded) ? $decoded : null;
        });

        return is_array($cached) ? array_merge($defaults, $cached) : $defaults;
    }

    public static function setJson(string $group, string $key, array $data, ?int $userId = null): array
    {
        static::updateOrCreate(
            ['key' => $key],
            [
                'group' => $group,
                'value' => json_encode($data, JSON_UNESCAPED_UNICODE),
                'updated_by' => $userId,
            ]
        );

        Cache::forget("platform_setting:{$key}");
        return $data;
    }
}
