<?php
use App\Http\Controllers\SavedSearchController;
use Illuminate\Support\Facades\Route;

Route::get('/saved-searches/{id}', [SavedSearchController::class, 'show']);
Route::patch('/saved-searches/{id}', [SavedSearchController::class, 'update']);
