-- Dedicated private state, one row per invitation. No client roles can access it.
CREATE TABLE public.pg_pairing_invitations (
  id text PRIMARY KEY CHECK (id ~ '^[A-Za-z0-9_-]{24}$'),
  revision bigint NOT NULL CHECK (revision > 0),
  payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object'),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.pg_pairing_invitations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.pg_pairing_invitations FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.pg_pairing_invitations TO service_role;

-- Atomic compare-and-swap prevents lost writes across overlapping requests.
-- This is SECURITY INVOKER: API service_role only; never an anonymous RPC.
CREATE FUNCTION public.pg_pairing_cas(record_id text, expected_revision bigint, next_payload jsonb)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp AS $$
DECLARE affected integer;
BEGIN
  IF expected_revision = 0 THEN
    INSERT INTO public.pg_pairing_invitations(id, revision, payload)
    VALUES (record_id, 1, next_payload) ON CONFLICT (id) DO NOTHING;
  ELSE
    UPDATE public.pg_pairing_invitations
    SET revision = revision + 1, payload = next_payload, updated_at = now()
    WHERE id = record_id AND revision = expected_revision;
  END IF;
  GET DIAGNOSTICS affected = ROW_COUNT;
  RETURN affected = 1;
END;
$$;
REVOKE ALL ON FUNCTION public.pg_pairing_cas(text, bigint, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.pg_pairing_cas(text, bigint, jsonb) TO service_role;
