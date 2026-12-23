<?php
// Shipped version - reads $request['filters'] as the patch, ignores expectedVersion.
namespace App\Http\Controllers;

use App\Support\SavedSearchStore;
use Illuminate\Http\Request;

class SavedSearchController extends Controller
{
    public function __construct(private SavedSearchStore $store) {}

    public function show(string $id)
    {
        $s = $this->store->get($id);
        return $s ? response()->json($s) : response()->json(['error' => 'not_found'], 404);
    }

    public function update(Request $request, string $id)
    {
        $filters = $request->input('filters', $request->except(['expectedVersion']));
        $s = $this->store->patch($id, $filters);   // no validation, no version gate
        return $s ? response()->json($s) : response()->json(['error' => 'not_found'], 404);
    }
}
