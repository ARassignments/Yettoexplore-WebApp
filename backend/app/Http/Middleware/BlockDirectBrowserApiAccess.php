<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class BlockDirectBrowserApiAccess
{
    /**
     * Block direct address-bar browser navigation and unauthorized scraping on /api/* routes.
     */
    public function handle(Request $request, Closure $next): Response
    {
        // Always allow CORS preflight OPTIONS requests
        if ($request->isMethod('OPTIONS')) {
            return $next($request);
        }

        $secFetchMode = strtolower((string) $request->header('Sec-Fetch-Mode', ''));
        $secFetchDest = strtolower((string) $request->header('Sec-Fetch-Dest', ''));
        $accept = strtolower((string) $request->header('Accept', ''));

        // 1. Direct browser URL-bar navigation sends Sec-Fetch-Mode: navigate / Sec-Fetch-Dest: document / Accept: text/html
        $isBrowserDocumentNavigation = $secFetchMode === 'navigate'
            || $secFetchDest === 'document'
            || (str_contains($accept, 'text/html') && !str_contains($accept, 'application/json'));

        if ($isBrowserDocumentNavigation) {
            return response()->json([
                'success' => false,
                'code' => 'DIRECT_BROWSER_ACCESS_FORBIDDEN',
                'message' => 'Direct browser access to API endpoints is restricted.',
            ], 403);
        }

        // 2. Outside automated unit/feature test runs, require our Angular SPA client header or a Bearer token
        if (!app()->environment('testing')) {
            $clientHeader = $request->header('X-YTE-Client');
            $xRequestedWith = $request->header('X-Requested-With');
            $hasBearer = str_starts_with((string) $request->header('Authorization', ''), 'Bearer ');

            if ($clientHeader !== 'Yettoexplore-Web' && $xRequestedWith !== 'XMLHttpRequest' && !$hasBearer) {
                return response()->json([
                    'success' => false,
                    'code' => 'CLIENT_VERIFICATION_REQUIRED',
                    'message' => 'Unauthorized API client.',
                ], 403);
            }
        }

        return $next($request);
    }
}
