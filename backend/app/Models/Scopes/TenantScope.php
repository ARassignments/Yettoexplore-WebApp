<?php

namespace App\Models\Scopes;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Scope;
use Illuminate\Support\Facades\Auth;

class TenantScope implements Scope
{
    /**
     * Apply the scope to a given Eloquent query builder.
     */
    public function apply(Builder $builder, Model $model): void
    {
        if (Auth::check()) {
            $user = Auth::user();

            // Scope agency-owned records strictly to the agency_owner's tenant
            if ($user->agency_id && !$user->isSuperAdmin()) {
                $builder->where($model->getTable() . '.agency_id', $user->agency_id);
            }
        }
    }
}
