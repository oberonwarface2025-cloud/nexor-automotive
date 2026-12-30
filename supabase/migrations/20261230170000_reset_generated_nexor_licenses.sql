-- User-requested reset: invalidate every previously generated paid license ID.
-- Special trial/admin codes are not stored in this table and remain unchanged.
-- Orders, customers, payment events, and download records are intentionally preserved.
DELETE FROM public.launcher_licenses;
