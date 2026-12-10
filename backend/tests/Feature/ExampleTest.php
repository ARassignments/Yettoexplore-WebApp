<?php

namespace Tests\Feature;

use Tests\TestCase;

class ExampleTest extends TestCase
{
    public function test_api_gateway_root_is_restricted_and_health_check_is_up(): void
    {
        $this->get('/')
            ->assertStatus(403)
            ->assertJsonPath('code', 'API_GATEWAY_RESTRICTED');

        $this->get('/up')->assertStatus(200);
    }
}
