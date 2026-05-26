/*
  Corrige el correo del coordinador principal (typo: bacainter vs bacatainter).
  Debe coincidir con public.users / Auth del usuario Frank Duran.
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
      AND lower(trim(u.email)) = 'legionbacatainterbogota@gmail.com'
  );
$$;

COMMENT ON FUNCTION public.is_current_user_primary_coordinator() IS
  'Coordinador principal activo (legionbacatainterbogota@gmail.com).';
