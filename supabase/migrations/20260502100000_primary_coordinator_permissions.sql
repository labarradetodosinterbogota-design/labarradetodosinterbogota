/*
  Coordinador principal (legionbacainterbogota@gmail.com):
  - Único que puede INSERT/UPDATE/DELETE en public.users (gestión de integrantes).
  - Otros coordinator_admin conservan lectura de todas las filas users.
  - Único que puede escribir en tablas finance_initiative_*.
  - Comprobantes en storage bajo initiatives/ solo para el coordinador principal.
*/

CREATE OR REPLACE FUNCTION public.is_current_user_primary_coordinator()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.users u
    WHERE u.id = auth.uid()
      AND u.status = 'active'
      AND u.role = 'coordinator_admin'
      AND lower(trim(u.email)) = 'legionbacainterbogota@gmail.com'
  );
$$;

REVOKE ALL ON FUNCTION public.is_current_user_primary_coordinator() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_current_user_primary_coordinator() TO authenticated;

COMMENT ON FUNCTION public.is_current_user_primary_coordinator() IS
  'Coordinador principal activo (gestión de integrantes e iniciativas financieras).';

-- users: lectura para cualquier coordinador; escritura solo coordinador principal
DROP POLICY IF EXISTS "Admins can manage all users" ON public.users;

CREATE POLICY "Coordinators can read all users"
  ON public.users FOR SELECT
  TO authenticated
  USING (public.is_current_user_coordinator_admin());

CREATE POLICY "Primary coordinator manages users"
  ON public.users FOR INSERT
  TO authenticated
  WITH CHECK (public.is_current_user_primary_coordinator());

CREATE POLICY "Primary coordinator updates users"
  ON public.users FOR UPDATE
  TO authenticated
  USING (public.is_current_user_primary_coordinator())
  WITH CHECK (public.is_current_user_primary_coordinator());

CREATE POLICY "Primary coordinator deletes users"
  ON public.users FOR DELETE
  TO authenticated
  USING (public.is_current_user_primary_coordinator());

-- Triggers: edición de otros integrantes y cambio de rol solo coordinador principal
CREATE OR REPLACE FUNCTION public.users_enforce_integrant_update_scope()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF public.is_current_user_primary_coordinator() THEN
    RETURN NEW;
  END IF;

  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  IF NEW.id IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'Solo el coordinador principal puede editar el perfil de otros integrantes.'
      USING ERRCODE = 'check_violation';
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id THEN
    RAISE EXCEPTION 'No se puede cambiar el identificador del integrante.'
      USING ERRCODE = 'check_violation';
  END IF;

  IF (
    NEW.email IS DISTINCT FROM OLD.email OR
    NEW.phone IS DISTINCT FROM OLD.phone OR
    NEW.full_name IS DISTINCT FROM OLD.full_name OR
    NEW.photo_url IS DISTINCT FROM OLD.photo_url OR
    NEW.member_id IS DISTINCT FROM OLD.member_id OR
    NEW.join_date IS DISTINCT FROM OLD.join_date OR
    NEW.role IS DISTINCT FROM OLD.role OR
    NEW.status IS DISTINCT FROM OLD.status OR
    NEW.created_at IS DISTINCT FROM OLD.created_at
  ) THEN
    RAISE EXCEPTION 'Solo el coordinador principal puede modificar estos datos del integrante. Puedes actualizar la foto de verificación si aplica.'
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.users_enforce_role_change_by_admin_only()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF OLD.role IS DISTINCT FROM NEW.role THEN
    IF auth.uid() IS NOT NULL AND NOT public.is_current_user_primary_coordinator() THEN
      RAISE EXCEPTION 'Solo el coordinador principal puede modificar el rol de un integrante.'
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

-- finance_initiatives: escritura solo coordinador principal
DROP POLICY IF EXISTS "finance_initiatives_admin_all" ON public.finance_initiatives;
CREATE POLICY "finance_initiatives_primary_all"
  ON public.finance_initiatives FOR ALL
  TO authenticated
  USING (public.is_current_user_primary_coordinator())
  WITH CHECK (public.is_current_user_primary_coordinator());

DROP POLICY IF EXISTS "finance_initiative_inflows_admin_all" ON public.finance_initiative_inflows;
CREATE POLICY "finance_initiative_inflows_primary_all"
  ON public.finance_initiative_inflows FOR ALL
  TO authenticated
  USING (public.is_current_user_primary_coordinator())
  WITH CHECK (public.is_current_user_primary_coordinator());

DROP POLICY IF EXISTS "finance_initiative_outflows_admin_all" ON public.finance_initiative_outflows;
CREATE POLICY "finance_initiative_outflows_primary_all"
  ON public.finance_initiative_outflows FOR ALL
  TO authenticated
  USING (public.is_current_user_primary_coordinator())
  WITH CHECK (public.is_current_user_primary_coordinator());

-- Storage: comprobantes de iniciativas solo coordinador principal
DROP POLICY IF EXISTS "Finance receipts insert admin" ON storage.objects;

CREATE POLICY "Finance receipts insert coordinator"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'finance-receipts'
    AND (storage.foldername(name))[1] IS DISTINCT FROM 'initiatives'
    AND EXISTS (
      SELECT 1 FROM public.users
      WHERE users.id = auth.uid() AND users.role = 'coordinator_admin'
    )
  );

CREATE POLICY "Finance receipts insert primary initiatives"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'finance-receipts'
    AND (storage.foldername(name))[1] = 'initiatives'
    AND public.is_current_user_primary_coordinator()
  );
