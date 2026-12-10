<?php

namespace App\Http\Middleware;

use App\Http\Controllers\Api\V1\PlatformSettingController;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class CheckMaintenanceMode
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();
        if ($user && $user->role === 'super_admin') {
            return $next($request);
        }

        $status = PlatformSettingController::computeMaintenanceState();
        if ($status['is_active']) {
            return response()->json([
                'success' => false,
                'code' => 'SYSTEM_MAINTENANCE',
                'message' => $status['message'] ?: 'Platform is currently under scheduled maintenance. Please try again shortly.',
                'maintenance' => $status,
            ], 503);
        }

        return $next($request);
    }
}
