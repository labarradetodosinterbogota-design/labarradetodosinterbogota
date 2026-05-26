/*
  Iniciativas financieras:
  - INSERT (registrar): cualquier coordinator_admin activo.
  - UPDATE / DELETE (editar o eliminar): solo coordinador principal (legionbacainterbogota@gmail.com).
  - Coordinadores pueden adjuntar comprobante al crear un gasto (UPDATE solo receipt_storage_path vía trigger).
*/

-- finance_initiatives
DROP POLICY IF EXISTS "finance_initiatives_primary_all" ON public.finance_initiatives;

DROP POLICY IF EXISTS "finance_initiatives_insert_coordinator" ON public.finance_initiatives;
CREATE POLICY "finance_initiatives_insert_coordinator"
  ON public.finance_initiatives FOR INSERT
  TO authenticated
  WITH CHECK (public.is_current_user_coordinator_admin());

DROP POLICY IF EXISTS "finance_initiatives_update_primary" ON public.finance_initiatives;
CREATE POLICY "finance_initiatives_update_primary"
  ON public.finance_initiatives FOR UPDATE
  TO authenticated
  USING (public.is_current_user_primary_coordinator())
  WITH CHECK (public.is_current_user_primary_coordinator());

DROP POLICY IF EXISTS "finance_initiatives_delete_primary" ON public.finance_initiatives;
CREATE POLICY "finance_initiatives_delete_primary"
  ON public.finance_initiatives FOR DELETE
  TO authenticated
  USING (public.is_current_user_primary_coordinator());

-- finance_initiative_inflows
DROP POLICY IF EXISTS "finance_initiative_inflows_primary_all" ON public.finance_initiative_inflows;

DROP POLICY IF EXISTS "finance_initiative_inflows_insert_coordinator" ON public.finance_initiative_inflows;
CREATE POLICY "finance_initiative_inflows_insert_coordinator"
  ON public.finance_initiative_inflows FOR INSERT
  TO authenticated
  WITH CHECK (public.is_current_user_coordinator_admin());

DROP POLICY IF EXISTS "finance_initiative_inflows_update_primary" ON public.finance_initiative_inflows;
CREATE POLICY "finance_initiative_inflows_update_primary"
  ON public.finance_initiative_inflows FOR UPDATE
  TO authenticated
  USING (public.is_current_user_primary_coordinator())
  WITH CHECK (public.is_current_user_primary_coordinator());

DROP POLICY IF EXISTS "finance_initiative_inflows_delete_primary" ON public.finance_initiative_inflows;
CREATE POLICY "finance_initiative_inflows_delete_primary"
  ON public.finance_initiative_inflows FOR DELETE
  TO authenticated
  USING (public.is_current_user_primary_coordinator());

-- finance_initiative_outflows
DROP POLICY IF EXISTS "finance_initiative_outflows_primary_all" ON public.finance_initiative_outflows;

DROP POLICY IF EXISTS "finance_initiative_outflows_insert_coordinator" ON public.finance_initiative_outflows;
CREATE POLICY "finance_initiative_outflows_insert_coordinator"
  ON public.finance_initiative_outflows FOR INSERT
  TO authenticated
  WITH CHECK (public.is_current_user_coordinator_admin());

DROP POLICY IF EXISTS "finance_initiative_outflows_update_coordinator" ON public.finance_initiative_outflows;
CREATE POLICY "finance_initiative_outflows_update_coordinator"
  ON public.finance_initiative_outflows FOR UPDATE
  TO authenticated
  USING (public.is_current_user_coordinator_admin())
  WITH CHECK (public.is_current_user_coordinator_admin());

DROP POLICY IF EXISTS "finance_initiative_outflows_delete_primary" ON public.finance_initiative_outflows;
CREATE POLICY "finance_initiative_outflows_delete_primary"
  ON public.finance_initiative_outflows FOR DELETE
  TO authenticated
  USING (public.is_current_user_primary_coordinator());

CREATE OR REPLACE FUNCTION public.finance_initiative_outflows_enforce_update_scope()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF public.is_current_user_primary_coordinator() THEN
    RETURN NEW;
  END IF;

  IF public.is_current_user_coordinator_admin() THEN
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

DROP TRIGGER IF EXISTS finance_initiative_outflows_update_scope ON public.finance_initiative_outflows;

CREATE TRIGGER finance_initiative_outflows_update_scope
  BEFORE UPDATE ON public.finance_initiative_outflows
  FOR EACH ROW
  EXECUTE FUNCTION public.finance_initiative_outflows_enforce_update_scope();

-- Storage: cualquier coordinador puede subir comprobantes (incl. iniciativas/)
DROP POLICY IF EXISTS "Finance receipts insert coordinator" ON storage.objects;
DROP POLICY IF EXISTS "Finance receipts insert primary initiatives" ON storage.objects;

CREATE POLICY "Finance receipts insert coordinator"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'finance-receipts'
    AND EXISTS (
      SELECT 1 FROM public.users
      WHERE users.id = auth.uid() AND users.role = 'coordinator_admin'
    )
  );
