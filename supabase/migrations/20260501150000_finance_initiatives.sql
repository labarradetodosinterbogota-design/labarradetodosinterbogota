/*
  Iniciativas de recaudación (recibimientos, banderas, etc.):
  - finance_initiatives: campaña / proyecto concreto.
  - finance_initiative_inflows: aportes por integrante (o nombre libre).
  - finance_initiative_outflows: gastos con comprobante opcional (bucket finance-receipts).
  - Lectura: integrantes activos. Escritura: coordinator_admin.
*/

CREATE TABLE IF NOT EXISTS public.finance_initiatives (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  kind text NOT NULL DEFAULT 'otro'
    CHECK (kind IN ('recibimiento', 'bandera', 'otro')),
  description text,
  status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'closed')),
  created_by uuid NOT NULL REFERENCES public.users (id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS finance_initiatives_status_idx ON public.finance_initiatives (status);
CREATE INDEX IF NOT EXISTS finance_initiatives_created_at_idx ON public.finance_initiatives (created_at DESC);

CREATE TABLE IF NOT EXISTS public.finance_initiative_inflows (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  initiative_id uuid NOT NULL REFERENCES public.finance_initiatives (id) ON DELETE CASCADE,
  member_user_id uuid REFERENCES public.users (id) ON DELETE SET NULL,
  contributor_name text,
  amount_cents integer NOT NULL CHECK (amount_cents > 0),
  received_at date NOT NULL DEFAULT CURRENT_DATE,
  notes text,
  created_by uuid NOT NULL REFERENCES public.users (id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT finance_initiative_inflows_contributor_check CHECK (
    member_user_id IS NOT NULL OR (contributor_name IS NOT NULL AND btrim(contributor_name) <> '')
  )
);

CREATE INDEX IF NOT EXISTS finance_initiative_inflows_initiative_idx
  ON public.finance_initiative_inflows (initiative_id);

CREATE TABLE IF NOT EXISTS public.finance_initiative_outflows (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  initiative_id uuid NOT NULL REFERENCES public.finance_initiatives (id) ON DELETE CASCADE,
  title text NOT NULL,
  description text,
  amount_cents integer NOT NULL CHECK (amount_cents > 0),
  spent_at date NOT NULL DEFAULT CURRENT_DATE,
  receipt_storage_path text,
  created_by uuid NOT NULL REFERENCES public.users (id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS finance_initiative_outflows_initiative_idx
  ON public.finance_initiative_outflows (initiative_id);

ALTER TABLE public.finance_initiatives ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.finance_initiative_inflows ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.finance_initiative_outflows ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "finance_initiatives_select_active" ON public.finance_initiatives;
CREATE POLICY "finance_initiatives_select_active"
  ON public.finance_initiatives FOR SELECT
  TO authenticated
  USING (public.is_current_user_active());

DROP POLICY IF EXISTS "finance_initiatives_admin_all" ON public.finance_initiatives;
CREATE POLICY "finance_initiatives_admin_all"
  ON public.finance_initiatives FOR ALL
  TO authenticated
  USING (public.is_current_user_coordinator_admin())
  WITH CHECK (public.is_current_user_coordinator_admin());

DROP POLICY IF EXISTS "finance_initiative_inflows_select_active" ON public.finance_initiative_inflows;
CREATE POLICY "finance_initiative_inflows_select_active"
  ON public.finance_initiative_inflows FOR SELECT
  TO authenticated
  USING (public.is_current_user_active());

DROP POLICY IF EXISTS "finance_initiative_inflows_admin_all" ON public.finance_initiative_inflows;
CREATE POLICY "finance_initiative_inflows_admin_all"
  ON public.finance_initiative_inflows FOR ALL
  TO authenticated
  USING (public.is_current_user_coordinator_admin())
  WITH CHECK (public.is_current_user_coordinator_admin());

DROP POLICY IF EXISTS "finance_initiative_outflows_select_active" ON public.finance_initiative_outflows;
CREATE POLICY "finance_initiative_outflows_select_active"
  ON public.finance_initiative_outflows FOR SELECT
  TO authenticated
  USING (public.is_current_user_active());

DROP POLICY IF EXISTS "finance_initiative_outflows_admin_all" ON public.finance_initiative_outflows;
CREATE POLICY "finance_initiative_outflows_admin_all"
  ON public.finance_initiative_outflows FOR ALL
  TO authenticated
  USING (public.is_current_user_coordinator_admin())
  WITH CHECK (public.is_current_user_coordinator_admin());

COMMENT ON TABLE public.finance_initiatives IS 'Iniciativas concretas de recaudación (recibimientos, banderas, etc.).';
COMMENT ON COLUMN public.finance_initiative_inflows.amount_cents IS 'Monto en COP (entero, mismo criterio que finance_expenses).';
