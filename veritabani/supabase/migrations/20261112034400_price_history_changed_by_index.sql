-- ============================================================================
-- 09 | listing_price_history.changed_by için indeks
-- profiles satırı silindiğinde "on delete set null" eyleminin büyük günlük
-- tablosunu baştan sona taramaması için.
-- ============================================================================
create index listing_price_history_changed_by_idx
  on public.listing_price_history (changed_by) where changed_by is not null;
