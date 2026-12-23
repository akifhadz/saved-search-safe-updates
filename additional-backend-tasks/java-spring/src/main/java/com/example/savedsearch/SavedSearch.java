package com.example.savedsearch;
import java.util.LinkedHashMap;
import java.util.Map;

/** Saved search + version. Shipped version — mutated in place by the store. */
public class SavedSearch {
    public String id = "cheap-laptops";
    public String name = "Cheap laptops";
    public int version = 1;
    public Map<String, Object> filters = new LinkedHashMap<>(Map.of(
        "query", "laptops", "category", "Electronics",
        "dateFrom", "2026-06-01", "dateTo", "2026-06-15", "priceMax", 500));
}
