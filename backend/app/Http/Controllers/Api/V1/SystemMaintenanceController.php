<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Schema;
use Throwable;

class SystemMaintenanceController extends Controller
{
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
     * Super Admin ONLY: Run pending database migrations safely (ideal for cPanel deployments).
     */
    public function runMigrations(): JsonResponse
    {
        try {
            if (function_exists('set_time_limit')) {
                @set_time_limit(120);
            }

            $exitCode = Artisan::call('migrate', ['--force' => true]);
            $output = trim(Artisan::output());

            // Also clear stale application cache after schema updates
            try {
                Artisan::call('cache:clear');
            } catch (Throwable) {
            }

            $status = $this->collectMigrationStatus();

            return response()->json([
                'success' => $exitCode === 0,
                'message' => $exitCode === 0
                    ? ($output !== '' ? 'Migrations executed successfully.' : 'Nothing to migrate. Database is already up to date.')
                    : 'Migration command finished with warnings.',
                'output' => $output !== '' ? $output : 'Nothing to migrate.',
                'data' => $status,
            ], $exitCode === 0 ? 200 : 500);
        } catch (Throwable $e) {
            return response()->json([
                'success' => false,
                'message' => 'Migration failed: ' . $e->getMessage(),
                'output' => $e->getMessage(),
            ], 500);
        }
    }

    /**
     * Super Admin ONLY: Clear Laravel caches (config, routes, views, app cache) on cPanel.
     */
    public function clearCache(): JsonResponse
    {
        try {
            Artisan::call('optimize:clear');
            $output = trim(Artisan::output());

            return response()->json([
                'success' => true,
                'message' => 'Application caches cleared successfully.',
                'output' => $output !== '' ? $output : 'Caches cleared.',
            ]);
        } catch (Throwable $e) {
            return response()->json([
                'success' => false,
                'message' => 'Cache clear failed: ' . $e->getMessage(),
            ], 500);
        }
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
