<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureSuperAdmin
{
    /**
     * Allow access strictly to authenticated Platform Super Admins.
     */
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        if (!$user || !$user->isSuperAdmin()) {
            return response()->json([
                'success' => false,
                'code' => 'FORBIDDEN_SUPER_ADMIN_ONLY',
                'message' => 'Unauthorized. Platform Super Admin privileges are required.',
            ], 403);
        }

        return $next($request);
    }
}
