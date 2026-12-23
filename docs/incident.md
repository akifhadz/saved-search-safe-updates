# INC-702: Saved searches lose filters when one is edited

Users report that editing a single filter on a saved search removes the other
filters they never touched. Reproduction from support:

1. Open the "Cheap laptops" saved search (has query, category, dates, price cap).
2. Change only the end date and save.
3. Reload — the category, price cap and other filters are gone.

The existing tests are green. A second, quieter report: two teammates editing the
same saved search at once, and one person's change vanishing without an error.

Finance-style expectation: an edit changes what the user changed and nothing else.
