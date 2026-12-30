-- Store the paid license code encrypted so it can be shown again to the verified order owner.
-- The plaintext credential is never stored in the database.
alter table public.launcher_licenses
  add column if not exists code_ciphertext text;
