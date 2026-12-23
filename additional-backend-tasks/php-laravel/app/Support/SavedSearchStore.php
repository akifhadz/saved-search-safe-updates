<?php
// In-memory saved-search store (singleton). Shipped version - defects intact.
namespace App\Support;

class SavedSearchStore
{
    private array $search;

    public function __construct()
    {
        $this->search = [
            'id' => 'cheap-laptops', 'name' => 'Cheap laptops', 'version' => 1,
            'filters' => ['query' => 'laptops', 'category' => 'Electronics',
                'dateFrom' => '2026-06-01', 'dateTo' => '2026-06-15', 'priceMax' => 500],
        ];
    }

    public function get(string $id): ?array
    {
        return $id === $this->search['id'] ? $this->search : null;
    }

    public function patch(string $id, array $patch): ?array
    {
        if ($id !== $this->search['id']) return null;
        $filters = $this->search['filters'];
        foreach ($patch as $k => $v) {          // no validation, no version check
            if ($v === null) unset($filters[$k]);
            else $filters[$k] = $v;
        }
        $this->search['filters'] = $filters;
        $this->search['version'] += 1;
        return $this->search;
    }
}
