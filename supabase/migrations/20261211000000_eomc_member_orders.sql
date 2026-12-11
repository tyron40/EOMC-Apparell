-- Restricted member-order API. No Wix customer records are imported.
-- Run only on the EOMC database after reviewing the existing orders schema and RLS.
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon;
GRANT USAGE ON SCHEMA private TO authenticated;
CREATE OR REPLACE FUNCTION private.eomc_member_orders_private()
RETURNS TABLE (id text, order_number text, status text, total numeric, created_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT j->>'id', COALESCE(j->>'order_number',j->>'id'),
    COALESCE(j->>'status','pending'),
    COALESCE(NULLIF(j->>'total','')::numeric,NULLIF(j->>'total_amount','')::numeric,0),
    (j->>'created_at')::timestamptz
  FROM public.orders o
  CROSS JOIN LATERAL (SELECT to_jsonb(o) AS j) d
  JOIN auth.users u ON u.id = auth.uid()
  WHERE auth.uid() IS NOT NULL
    AND (
      j->>'user_id' = u.id::text
      OR (
        NULLIF(j->>'user_id','') IS NULL
        AND u.email_confirmed_at IS NOT NULL
        AND lower(COALESCE(j->>'customer_email',j->>'email','')) = lower(u.email)
      )
    )
  ORDER BY (j->>'created_at')::timestamptz DESC NULLS LAST;
$$;
REVOKE ALL ON FUNCTION private.eomc_member_orders_private() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.eomc_member_orders_private() TO authenticated;
CREATE OR REPLACE FUNCTION public.eomc_member_orders()
RETURNS TABLE (id text, order_number text, status text, total numeric, created_at timestamptz)
LANGUAGE sql STABLE SECURITY INVOKER
SET search_path = ''
AS $$ SELECT * FROM private.eomc_member_orders_private(); $$;
REVOKE ALL ON FUNCTION public.eomc_member_orders() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.eomc_member_orders() TO authenticated;
