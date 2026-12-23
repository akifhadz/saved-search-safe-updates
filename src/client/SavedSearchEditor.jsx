import React, { useEffect, useState } from 'react';
import { getSavedSearch, saveEdit } from './apiClient.js';

/**
 * The saved-search edit form. React frontend for the task.
 *
 * This is the candidate-facing UI. It is intentionally minimal — the exercise
 * is about the update contract between this client and the API, not about the
 * styling. The defects live in the client serializer, the API, and the store;
 * this component just drives them.
 */
export default function SavedSearchEditor({ baseUrl = '', id = 'cheap-laptops' }) {
  const [search, setSearch] = useState(null);
  const [form, setForm] = useState({});
  const [status, setStatus] = useState('');

  useEffect(() => {
    getSavedSearch(baseUrl, id).then((s) => {
      setSearch(s);
      setForm({ ...s.filters });
    });
  }, [baseUrl, id]);

  if (!search) return <p>Loading…</p>;

  function set(key, value) {
    setForm((f) => ({ ...f, [key]: value === '' ? null : value }));
  }

  async function onSave() {
    const { status: code, body } = await saveEdit(baseUrl, id, form);
    if (code === 200) { setSearch(body); setForm({ ...body.filters }); setStatus('Saved.'); }
    else if (code === 409) setStatus('Someone else changed this search. Reload and reapply your edit.');
    else setStatus(`Could not save (${code}): ${body.error || 'error'}`);
  }

  return (
    <form onSubmit={(e) => { e.preventDefault(); onSave(); }}>
      <h2>{search.name}</h2>
      {['query', 'category', 'dateFrom', 'dateTo', 'priceMax'].map((key) => (
        <label key={key}>
          {key}
          <input value={form[key] ?? ''} onChange={(e) => set(key, e.target.value)} />
        </label>
      ))}
      <button type="button" onClick={() => set('priceMax', null)}>Clear price cap</button>
      <button type="submit">Save</button>
      <p role="status">{status}</p>
    </form>
  );
}
