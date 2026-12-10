<?php

$configuredOrigins = env('CORS_ALLOWED_ORIGINS');
$defaultOrigins = [
    'https://yettoexplore.com',
    'https://www.yettoexplore.com',
    'http://localhost:4200',
    'http://127.0.0.1:4200',
];

return [

    /*
    |--------------------------------------------------------------------------
    | Cross-Origin Resource Sharing (CORS) Configuration
    |--------------------------------------------------------------------------
    */

    'paths' => ['api/*', 'sanctum/csrf-cookie'],

    'allowed_methods' => ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],

    'allowed_origins' => $configuredOrigins
        ? array_map('trim', explode(',', $configuredOrigins))
        : $defaultOrigins,

    'allowed_origins_patterns' => [
        '#^https://[a-z0-9-]+\.netlify\.app$#',
    ],

    'allowed_headers' => [
        'Content-Type',
        'Accept',
        'Authorization',
        'X-Requested-With',
        'X-YTE-Client',
        'Origin',
    ],

    'exposed_headers' => [],

    'max_age' => 3600,

    'supports_credentials' => false,

];
