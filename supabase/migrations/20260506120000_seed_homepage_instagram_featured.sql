/*
  Semilla: perfil oficial + reel fijado (primer video del grid público)
  para que la home muestre el embed aunque no haya carga manual previa.
*/

UPDATE public.homepage_instagram_profile
SET
  profile_url = 'https://www.instagram.com/legionbacatainterbogota/',
  updated_at = now()
WHERE id = 1
  AND (profile_url IS NULL OR btrim(profile_url) = '');

INSERT INTO public.homepage_instagram_embeds (title, permalink, sort_order)
SELECT
  'Video fijado · Instagram oficial',
  'https://www.instagram.com/reel/DXzyPbEP_4t/',
  0
WHERE NOT EXISTS (
  SELECT 1 FROM public.homepage_instagram_embeds LIMIT 1
);
