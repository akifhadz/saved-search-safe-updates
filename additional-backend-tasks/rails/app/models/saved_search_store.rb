# In-memory saved-search store. Shipped version - defects intact.
class SavedSearchStore
  INITIAL = {
    id: "cheap-laptops", name: "Cheap laptops", version: 1,
    filters: { "query" => "laptops", "category" => "Electronics",
               "dateFrom" => "2026-06-01", "dateTo" => "2026-06-15", "priceMax" => 500 }
  }.freeze

  def initialize
    @search = Marshal.load(Marshal.dump(INITIAL))
  end

  def get(id)
    id == @search[:id] ? Marshal.load(Marshal.dump(@search)) : nil
  end

  def patch(id, patch)
    return nil unless id == @search[:id]
    filters = @search[:filters].dup
    patch.each do |k, v|              # no validation, no version check
      v.nil? ? filters.delete(k) : filters[k] = v
    end
    @search = @search.merge(filters: filters, version: @search[:version] + 1)
    Marshal.load(Marshal.dump(@search))
  end
end
