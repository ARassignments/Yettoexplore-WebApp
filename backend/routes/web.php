<?php

use Illuminate\Support\Facades\Route;

Route::get('/', function () {
    return response()->json([
        'success' => false,
        'code' => 'API_GATEWAY_RESTRICTED',
        'message' => 'Yettoexplore API Gateway. Direct browser access is disabled.',
    ], 403);
});

Route::fallback(function () {
    return response()->json([
        'success' => false,
        'code' => 'ENDPOINT_NOT_FOUND',
        'message' => 'Requested endpoint was not found.',
    ], 404);
});
