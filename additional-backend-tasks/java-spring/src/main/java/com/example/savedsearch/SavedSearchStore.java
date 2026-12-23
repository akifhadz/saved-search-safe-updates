package com.example.savedsearch;
import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.stereotype.Component;

/** In-memory store. Shipped version — defects intact:
 *  no version check, null deletes a filter, no validation. */
@Component
public class SavedSearchStore {
    private SavedSearch search = new SavedSearch();

    public synchronized SavedSearch get(String id) {
        return id.equals(search.id) ? copy(search) : null;
    }

    public synchronized SavedSearch patch(String id, Map<String, Object> patch) {
        if (!id.equals(search.id)) return null;
        Map<String, Object> filters = new LinkedHashMap<>(search.filters);
        for (Map.Entry<String, Object> e : patch.entrySet()) {   // no validation, no version gate
            if (e.getValue() == null) filters.remove(e.getKey());
            else filters.put(e.getKey(), e.getValue());
        }
        search.filters = filters;
        search.version += 1;
        return copy(search);
    }

    private SavedSearch copy(SavedSearch s) {
        SavedSearch c = new SavedSearch();
        c.id = s.id; c.name = s.name; c.version = s.version;
        c.filters = new LinkedHashMap<>(s.filters);
        return c;
    }
}
