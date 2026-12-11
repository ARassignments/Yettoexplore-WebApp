<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Schema;
use Throwable;

class SystemMaintenanceController extends Controller
{
    /**
     * Whitelisted operational tables that Super Admin may safely truncate,
     * along with any dependent child tables that must be cleared together.
     * Critical tables (users, agencies, migrations, personal_access_tokens, platform_settings)
     * are strictly excluded to prevent self-lockout.
     */
    private const TRUNCATABLE_TABLES = [
        'bookings' => [
            'label' => 'Bookings & Passengers',
            'description' => 'Clears all traveler bookings and passenger manifests.',
            'related' => ['booking_passengers'],
        ],
        'tours' => [
            'label' => 'Tour Packages & Itineraries',
            'description' => 'Clears all tour packages, day-by-day itineraries, batches, reviews & bookings.',
            'related' => ['tour_itineraries', 'tour_batches', 'tour_reviews', 'booking_passengers', 'bookings'],
        ],
        'invoices' => [
            'label' => 'Invoices & Billing',
            'description' => 'Clears all generated agency billing invoices.',
            'related' => [],
        ],
        'tour_reviews' => [
            'label' => 'Customer Reviews',
            'description' => 'Clears all submitted tour reviews and ratings.',
            'related' => [],
        ],
        'contact_messages' => [
            'label' => 'Contact Messages',
            'description' => 'Clears all public Contact Us enquiries.',
            'related' => [],
        ],
        'support_tickets' => [
            'label' => 'Support Tickets & Replies',
            'description' => 'Clears all help desk tickets and conversation replies.',
            'related' => ['support_ticket_replies'],
        ],
        'destinations' => [
            'label' => 'Destinations',
            'description' => 'Clears all travel destinations.',
            'related' => [],
        ],
        'cities' => [
            'label' => 'Cities & Destinations',
            'description' => 'Clears all cities and their linked destinations.',
            'related' => ['destinations'],
        ],
        'countries' => [
            'label' => 'Countries, Cities & Destinations',
            'description' => 'Clears all countries along with dependent cities and destinations.',
            'related' => ['destinations', 'cities'],
        ],
        'cache' => [
            'label' => 'Database Cache',
            'description' => 'Clears cached database entries and locks.',
            'related' => ['cache_locks'],
        ],
    ];
    /**
     * Super Admin ONLY: Inspect all database migration files vs ran migrations.
     */
    public function migrationStatus(): JsonResponse
    {
        return response()->json([
            'success' => true,
            'data' => $this->collectMigrationStatus(),
        ]);
    }

    /**
     * Super Admin ONLY: Run pending database migrations safely (cPanel & shared hosting safe).
     * Uses Laravel's Migrator directly instead of Artisan::call('migrate') to avoid Termwind's
     * DOMDocument (ext-dom) dependency when php-xml is disabled on shared hosting.
     */
    public function runMigrations(): JsonResponse
    {
        try {
            if (function_exists('set_time_limit')) {
                @set_time_limit(120);
            }

            /** @var \Illuminate\Database\Migrations\Migrator $migrator */
            $migrator = app('migrator');
            $repository = $migrator->getRepository();
            if (!$repository->repositoryExists()) {
                $repository->createRepository();
            }

            $ranFiles = $migrator->run([database_path('migrations')]);
            $ranNames = array_map(fn ($path) => pathinfo($path, PATHINFO_FILENAME), $ranFiles);

            // Clear application cache directly without invoking Termwind/DOMDocument
            try {
                Cache::flush();
            } catch (Throwable) {
            }

            $status = $this->collectMigrationStatus();
            $output = count($ranNames) > 0
                ? implode("\n", array_map(fn ($n) => "DONE  {$n}", $ranNames))
                : 'Nothing to migrate. Database is already up to date.';

            return response()->json([
                'success' => true,
                'message' => count($ranNames) > 0
                    ? count($ranNames) . ' pending migration(s) executed successfully.'
                    : 'Nothing to migrate. Database is already up to date.',
                'output' => $output,
                'data' => $status,
            ]);
        } catch (Throwable $e) {
            return response()->json([
                'success' => false,
                'message' => 'Migration failed: ' . $e->getMessage(),
                'output' => $e->getMessage(),
            ], 500);
        }
    }

    /**
     * Super Admin ONLY: Clear Laravel caches (config, routes, views, app cache) without DOMDocument.
     */
    public function clearCache(): JsonResponse
    {
        try {
            $cleared = [];

            // 1. Application cache
            try {
                Cache::flush();
                $cleared[] = 'Application cache flushed';
            } catch (Throwable) {
            }

            // 2. Compiled Blade views
            $viewsDir = storage_path('framework/views');
            if (File::isDirectory($viewsDir)) {
                $viewCount = 0;
                foreach (File::glob($viewsDir . '/*.php') ?: [] as $viewFile) {
                    if (@unlink($viewFile)) {
                        $viewCount++;
                    }
                }
                $cleared[] = "Compiled views cleared ({$viewCount} files)";
            }

            // 3. Bootstrap caches (config, routes, events)
            foreach (['config.php', 'routes-v7.php', 'events.php'] as $cacheFile) {
                $full = base_path('bootstrap/cache/' . $cacheFile);
                if (File::exists($full) && @unlink($full)) {
                    $cleared[] = "Removed bootstrap/cache/{$cacheFile}";
                }
            }

            return response()->json([
                'success' => true,
                'message' => 'Application caches cleared successfully.',
                'output' => count($cleared) > 0 ? implode("\n", $cleared) : 'Caches cleared.',
            ]);
        } catch (Throwable $e) {
            return response()->json([
                'success' => false,
                'message' => 'Cache clear failed: ' . $e->getMessage(),
            ], 500);
        }
    }

    /**
     * Super Admin ONLY: List whitelisted operational tables with live row counts.
     */
    public function truncatableTables(): JsonResponse
    {
        return response()->json([
            'success' => true,
            'data' => $this->collectTruncatableTables(),
        ]);
    }

    /**
     * Super Admin ONLY: Safely truncate selected operational tables and their related child tables.
     */
    public function truncateTables(Request $request): JsonResponse
    {
        $allowedKeys = array_keys(self::TRUNCATABLE_TABLES);

        $validated = $request->validate([
            'tables' => 'required|array|min:1',
            'tables.*' => 'required|string|in:' . implode(',', $allowedKeys),
        ]);

        $toTruncate = [];
        foreach ($validated['tables'] as $table) {
            $meta = self::TRUNCATABLE_TABLES[$table];
            foreach ($meta['related'] as $child) {
                $toTruncate[$child] = true;
            }
            $toTruncate[$table] = true;
        }

        $targetList = array_keys($toTruncate);
        $driver = DB::getDriverName();
        $truncated = [];

        try {
            if ($driver === 'mysql' || $driver === 'mariadb') {
                DB::statement('SET FOREIGN_KEY_CHECKS=0');
            } elseif ($driver === 'sqlite') {
                DB::statement('PRAGMA foreign_keys = OFF');
            }

            foreach ($targetList as $tbl) {
                if (Schema::hasTable($tbl)) {
                    DB::table($tbl)->truncate();
                    $truncated[] = $tbl;
                }
            }
        } catch (Throwable $e) {
            return response()->json([
                'success' => false,
                'message' => 'Truncate failed: ' . $e->getMessage(),
            ], 500);
        } finally {
            if ($driver === 'mysql' || $driver === 'mariadb') {
                DB::statement('SET FOREIGN_KEY_CHECKS=1');
            } elseif ($driver === 'sqlite') {
                DB::statement('PRAGMA foreign_keys = ON');
            }
        }

        try {
            Cache::increment('api_tours_cache_version');
            Cache::forget('api_tours_featured');
        } catch (Throwable) {
        }

        return response()->json([
            'success' => true,
            'message' => 'Truncated ' . count($truncated) . ' table(s): ' . implode(', ', $truncated),
            'truncated' => $truncated,
            'data' => $this->collectTruncatableTables(),
        ]);
    }

    private function collectTruncatableTables(): array
    {
        $items = [];
        foreach (self::TRUNCATABLE_TABLES as $table => $meta) {
            if (!Schema::hasTable($table)) {
                continue;
            }
            $count = (int) DB::table($table)->count();
            $relatedCounts = [];
            foreach ($meta['related'] as $rel) {
                if (Schema::hasTable($rel)) {
                    $relatedCounts[$rel] = (int) DB::table($rel)->count();
                }
            }
            $items[] = [
                'table' => $table,
                'label' => $meta['label'],
                'description' => $meta['description'],
                'rows' => $count,
                'related' => $meta['related'],
                'related_counts' => $relatedCounts,
            ];
        }
        return $items;
    }

    private function collectMigrationStatus(): array
    {
        $migrationFiles = File::glob(database_path('migrations/*.php')) ?: [];
        sort($migrationFiles);

        $ranMap = [];
        if (Schema::hasTable('migrations')) {
            $rows = DB::table('migrations')->select('migration', 'batch')->get();
            foreach ($rows as $row) {
                $ranMap[$row->migration] = (int) $row->batch;
            }
        }

        $items = [];
        $ranCount = 0;
        $pendingCount = 0;

        foreach ($migrationFiles as $filePath) {
            $name = pathinfo($filePath, PATHINFO_FILENAME);
            $isRan = array_key_exists($name, $ranMap);
            if ($isRan) {
                $ranCount++;
            } else {
                $pendingCount++;
            }

            $items[] = [
                'name' => $name,
                'status' => $isRan ? 'ran' : 'pending',
                'batch' => $isRan ? $ranMap[$name] : null,
            ];
        }

        // Show pending migrations first, then newest ran migrations first
        usort($items, function ($a, $b) {
            if ($a['status'] !== $b['status']) {
                return $a['status'] === 'pending' ? -1 : 1;
            }
            return strcmp($b['name'], $a['name']);
        });

        $connection = config('database.default');
        $dbName = config("database.connections.{$connection}.database");

        return [
            'database_connection' => $connection,
            'database_name' => $dbName,
            'total_count' => count($items),
            'ran_count' => $ranCount,
            'pending_count' => $pendingCount,
            'migrations' => $items,
        ];
    }
}
