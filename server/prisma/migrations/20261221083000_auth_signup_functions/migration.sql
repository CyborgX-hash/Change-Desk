-- Public-safe organisation listing & user registration SECURITY DEFINER functions
CREATE OR REPLACE FUNCTION auth_list_organisations()
RETURNS TABLE (
  id UUID,
  name TEXT,
  slug TEXT
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT id, name, slug
  FROM organisations
  ORDER BY name ASC;
$$;

CREATE OR REPLACE FUNCTION auth_lookup_organisation_by_slug(p_slug TEXT)
RETURNS TABLE (
  id UUID,
  name TEXT,
  slug TEXT
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT id, name, slug
  FROM organisations
  WHERE slug = lower(trim(p_slug))
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION auth_register_user(
  p_organisation_id UUID,
  p_email TEXT,
  p_password_hash TEXT,
  p_full_name TEXT,
  p_role "Role"
)
RETURNS TABLE (
  id UUID,
  organisation_id UUID,
  email TEXT,
  full_name TEXT,
  role "Role",
  is_active BOOLEAN,
  organisation_name TEXT,
  organisation_slug TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id UUID := gen_random_uuid();
BEGIN
  INSERT INTO users (id, organisation_id, email, password_hash, full_name, role, is_active, created_at, updated_at)
  VALUES (v_user_id, p_organisation_id, lower(trim(p_email)), p_password_hash, trim(p_full_name), p_role, true, now(), now());

  RETURN QUERY
  SELECT
    u.id,
    u.organisation_id,
    u.email,
    u.full_name,
    u.role,
    u.is_active,
    o.name AS organisation_name,
    o.slug AS organisation_slug
  FROM users u
  INNER JOIN organisations o ON o.id = u.organisation_id
  WHERE u.id = v_user_id;
END;
$$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'change_desk_app') THEN
    REVOKE ALL ON FUNCTION auth_list_organisations() FROM PUBLIC;
    REVOKE ALL ON FUNCTION auth_lookup_organisation_by_slug(TEXT) FROM PUBLIC;
    REVOKE ALL ON FUNCTION auth_register_user(UUID, TEXT, TEXT, TEXT, "Role") FROM PUBLIC;

    GRANT EXECUTE ON FUNCTION auth_list_organisations() TO change_desk_app;
    GRANT EXECUTE ON FUNCTION auth_lookup_organisation_by_slug(TEXT) TO change_desk_app;
    GRANT EXECUTE ON FUNCTION auth_register_user(UUID, TEXT, TEXT, TEXT, "Role") TO change_desk_app;
  END IF;
END $$;
