# Shipped version - reads params[:filters] as the patch, ignores expectedVersion.
module Api
  class SavedSearchesController < ApplicationController
    STORE = SavedSearchStore.new

    def show
      s = STORE.get(params[:id])
      s ? render(json: s) : render(json: { error: "not_found" }, status: :not_found)
    end

    def update
      patch = params[:filters] || params.except(:id, :controller, :action, :expectedVersion)
      s = STORE.patch(params[:id], patch.to_unsafe_h.transform_values { |v| v == "" ? nil : v })
      s ? render(json: s) : render(json: { error: "not_found" }, status: :not_found)
    end
  end
end
