package com.example.savedsearch;
import java.util.Map;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

/** Shipped version — reads body.filters as the patch, ignores expectedVersion. */
@RestController
@RequestMapping("/api/saved-searches")
public class SavedSearchController {
    private final SavedSearchStore store;
    public SavedSearchController(SavedSearchStore store) { this.store = store; }

    @GetMapping("/{id}")
    public ResponseEntity<?> get(@PathVariable String id) {
        SavedSearch s = store.get(id);
        return s != null ? ResponseEntity.ok(s) : ResponseEntity.status(404).body(Map.of("error", "not_found"));
    }

    @PatchMapping("/{id}")
    @SuppressWarnings("unchecked")
    public ResponseEntity<?> patch(@PathVariable String id, @RequestBody Map<String, Object> body) {
        Map<String, Object> filters = (Map<String, Object>) body.getOrDefault("filters", body);
        SavedSearch s = store.patch(id, filters);   // expectedVersion ignored; no validation
        return s != null ? ResponseEntity.ok(s) : ResponseEntity.status(404).body(Map.of("error", "not_found"));
    }
}
