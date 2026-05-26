/*
  Iniciativas cerradas: solo el coordinador principal puede escribir (editar/eliminar/agregar).
  Otros coordinadores solo registran en iniciativas en curso (status = active).
*/

CREATE OR REPLACE FUNCTION public.finance_initiative_allows_coordinator_write(p_initiative_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.finance_initiatives AS i
    WHERE i.id = p_initiative_id
      AND (
        i.status = 'active'
        OR public.is_current_user_primary_coordinator()
      )
  );
$$;

REVOKE ALL ON FUNCTION public.finance_initiative_allows_coordinator_write(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.finance_initiative_allows_coordinator_write(uuid) TO authenticated;

DROP POLICY IF EXISTS "finance_initiative_inflows_insert_coordinator" ON public.finance_initiative_inflows;
CREATE POLICY "finance_initiative_inflows_insert_coordinator"
  ON public.finance_initiative_inflows FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_current_user_coordinator_admin()
    AND public.finance_initiative_allows_coordinator_write(initiative_id)
  );

DROP POLICY IF EXISTS "finance_initiative_outflows_insert_coordinator" ON public.finance_initiative_outflows;
CREATE POLICY "finance_initiative_outflows_insert_coordinator"
  ON public.finance_initiative_outflows FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_current_user_coordinator_admin()
    AND public.finance_initiative_allows_coordinator_write(initiative_id)
  );

CREATE OR REPLACE FUNCTION public.finance_initiative_outflows_enforce_update_scope()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  parent_status text;
BEGIN
  SELECT i.status INTO parent_status
  FROM public.finance_initiatives AS i
  WHERE i.id = OLD.initiative_id;

  IF public.is_current_user_primary_coordinator() THEN
    RETURN NEW;
  END IF;

  IF public.is_current_user_coordinator_admin() THEN
    IF parent_status = 'closed' THEN
      RAISE EXCEPTION 'La iniciativa está cerrada. Solo el coordinador principal puede modificar sus gastos.'
        USING ERRCODE = 'check_violation';
    END IF;

    IF NEW.id IS DISTINCT FROM OLD.id
      OR NEW.initiative_id IS DISTINCT FROM OLD.initiative_id
      OR NEW.title IS DISTINCT FROM OLD.title
      OR NEW.description IS DISTINCT FROM OLD.description
      OR NEW.amount_cents IS DISTINCT FROM OLD.amount_cents
      OR NEW.spent_at IS DISTINCT FROM OLD.spent_at
      OR NEW.created_by IS DISTINCT FROM OLD.created_by
      OR NEW.created_at IS DISTINCT FROM OLD.created_at
    THEN
      RAISE EXCEPTION 'Solo el coordinador principal puede modificar gastos ya registrados.'
        USING ERRCODE = 'check_violation';
    END IF;

    IF OLD.receipt_storage_path IS NOT NULL
      AND NEW.receipt_storage_path IS DISTINCT FROM OLD.receipt_storage_path
    THEN
      RAISE EXCEPTION 'Solo el coordinador principal puede cambiar el comprobante de un gasto.'
        USING ERRCODE = 'check_violation';
    END IF;

    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'No autorizado para modificar gastos de iniciativas.'
    USING ERRCODE = 'check_violation';
END;
$$;

CREATE OR REPLACE FUNCTION public.finance_initiatives_enforce_closed_update_scope()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  IF public.is_current_user_primary_coordinator() THEN
    RETURN NEW;
  END IF;

  IF OLD.status = 'closed' OR NEW.status = 'closed' THEN
    RAISE EXCEPTION 'Solo el coordinador principal puede editar o cerrar iniciativas.'
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS finance_initiatives_closed_update_scope ON public.finance_initiatives;

CREATE TRIGGER finance_initiatives_closed_update_scope
  BEFORE UPDATE ON public.finance_initiatives
  FOR EACH ROW
  EXECUTE FUNCTION public.finance_initiatives_enforce_closed_update_scope();
