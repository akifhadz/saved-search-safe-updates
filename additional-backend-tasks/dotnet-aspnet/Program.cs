// ASP.NET minimal API — saved-search service. Shipped version, defects intact.
// dotnet run
using System.Collections.Concurrent;

var builder = WebApplication.CreateBuilder(args);
var app = builder.Build();

var store = new SavedSearchStore();

app.MapGet("/api/saved-searches/{id}", (string id) =>
{
    var s = store.Get(id);
    return s is null ? Results.NotFound(new { error = "not_found" }) : Results.Ok(s);
});

app.MapPatch("/api/saved-searches/{id}", async (string id, HttpRequest req) =>
{
    var body = await System.Text.Json.JsonDocument.ParseAsync(req.Body);
    var filters = new Dictionary<string, object?>();
    var root = body.RootElement;
    var src = root.TryGetProperty("filters", out var f) ? f : root; // ignores expectedVersion
    foreach (var p in src.EnumerateObject())
        filters[p.Name] = p.Value.ValueKind == System.Text.Json.JsonValueKind.Null ? null : p.Value.ToString();
    var s = store.Patch(id, filters);   // no validation, no version gate, priceMax kept as string
    return s is null ? Results.NotFound(new { error = "not_found" }) : Results.Ok(s);
});

app.Run();

public record SavedSearch(string Id, string Name, int Version, Dictionary<string, object?> Filters);

public class SavedSearchStore
{
    private SavedSearch _s = new("cheap-laptops", "Cheap laptops", 1, new()
    {
        ["query"] = "laptops", ["category"] = "Electronics",
        ["dateFrom"] = "2026-06-01", ["dateTo"] = "2026-06-15", ["priceMax"] = 500
    });
    private readonly object _lock = new();

    public SavedSearch? Get(string id) { lock (_lock) return id == _s.Id ? Clone(_s) : null; }

    public SavedSearch? Patch(string id, Dictionary<string, object?> patch)
    {
        lock (_lock)
        {
            if (id != _s.Id) return null;
            var filters = new Dictionary<string, object?>(_s.Filters);
            foreach (var (k, v) in patch)      // no validation, no version check
                if (v is null) filters.Remove(k); else filters[k] = v;
            _s = _s with { Filters = filters, Version = _s.Version + 1 };
            return Clone(_s);
        }
    }
    private static SavedSearch Clone(SavedSearch s) => s with { Filters = new(s.Filters) };
}
