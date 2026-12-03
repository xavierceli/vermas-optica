-- ===========================================================================
-- 202609240028_seguridad_storage_admin.sql
-- Correccion P1 de seguridad en Storage (sin lineas en blanco):
--   - inventario_imagenes: lectura para todos los usuarios autenticados;
--     subida, modificacion y borrado unicamente para administradores (es_admin()).
--   - comprobantes_pagos: lectura y subida de nuevos comprobantes para todos
--     los autenticados; modificacion/sobrescritura y borrado solo para admin.
-- ===========================================================================
begin;
drop policy if exists "ver_inventario_imagenes" on storage.objects;
drop policy if exists "subir_inventario_imagenes" on storage.objects;
drop policy if exists "editar_inventario_imagenes" on storage.objects;
drop policy if exists "borrar_inventario_imagenes" on storage.objects;
create policy "ver_inventario_imagenes" on storage.objects for select to authenticated using (bucket_id = 'inventario_imagenes');
create policy "subir_inventario_imagenes" on storage.objects for insert to authenticated with check (bucket_id = 'inventario_imagenes' and public.es_admin());
create policy "editar_inventario_imagenes" on storage.objects for update to authenticated using (bucket_id = 'inventario_imagenes' and public.es_admin()) with check (bucket_id = 'inventario_imagenes' and public.es_admin());
create policy "borrar_inventario_imagenes" on storage.objects for delete to authenticated using (bucket_id = 'inventario_imagenes' and public.es_admin());
drop policy if exists "ver_comprobantes_pagos" on storage.objects;
drop policy if exists "subir_comprobantes_pagos" on storage.objects;
drop policy if exists "editar_comprobantes_pagos" on storage.objects;
drop policy if exists "borrar_comprobantes_pagos" on storage.objects;
create policy "ver_comprobantes_pagos" on storage.objects for select to authenticated using (bucket_id = 'comprobantes_pagos');
create policy "subir_comprobantes_pagos" on storage.objects for insert to authenticated with check (bucket_id = 'comprobantes_pagos');
create policy "editar_comprobantes_pagos" on storage.objects for update to authenticated using (bucket_id = 'comprobantes_pagos' and public.es_admin()) with check (bucket_id = 'comprobantes_pagos' and public.es_admin());
create policy "borrar_comprobantes_pagos" on storage.objects for delete to authenticated using (bucket_id = 'comprobantes_pagos' and public.es_admin());
commit;