-- Tampilan halaman login: gambar bergantian dan teks pesan, diatur Admin.
-- Dibaca publik (halaman login dibuka sebelum masuk), diubah hanya oleh Admin.
BEGIN;

CREATE TABLE IF NOT EXISTS public.pengaturan_tampilan (
  kunci text PRIMARY KEY,
  nilai jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL
);

ALTER TABLE public.pengaturan_tampilan ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "semua baca tampilan" ON public.pengaturan_tampilan;
CREATE POLICY "semua baca tampilan" ON public.pengaturan_tampilan FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "admin kelola tampilan" ON public.pengaturan_tampilan;
CREATE POLICY "admin kelola tampilan" ON public.pengaturan_tampilan FOR ALL TO authenticated
  USING (public.punya_peran('admin')) WITH CHECK (public.punya_peran('admin'));
GRANT SELECT ON public.pengaturan_tampilan TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.pengaturan_tampilan TO authenticated;

INSERT INTO public.pengaturan_tampilan (kunci, nilai) VALUES ('login', jsonb_build_object(
  'label', 'Rekognisi Pembelajaran Lampau',
  'judul', 'Lanjutkan kuliah tanpa mengulang yang sudah Anda kuasai.',
  'deskripsi', 'Ajukan pengakuan mata kuliah dari transkrip perguruan tinggi asal atau pengalaman kerja Anda.',
  'interval', 6,
  'gambar', '[]'::jsonb
)) ON CONFLICT (kunci) DO NOTHING;

-- Bucket publik khusus berkas tampilan (terpisah dari berkas pemohon di rpl-documents).
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('tampilan', 'tampilan', true, 2097152, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO UPDATE SET public = true, file_size_limit = 2097152,
  allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp'];

DROP POLICY IF EXISTS "tampilan dibaca publik" ON storage.objects;
CREATE POLICY "tampilan dibaca publik" ON storage.objects FOR SELECT TO anon, authenticated
  USING (bucket_id = 'tampilan');
DROP POLICY IF EXISTS "tampilan diunggah admin" ON storage.objects;
CREATE POLICY "tampilan diunggah admin" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'tampilan' AND public.punya_peran('admin'));
DROP POLICY IF EXISTS "tampilan diubah admin" ON storage.objects;
CREATE POLICY "tampilan diubah admin" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'tampilan' AND public.punya_peran('admin'));
DROP POLICY IF EXISTS "tampilan dihapus admin" ON storage.objects;
CREATE POLICY "tampilan dihapus admin" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'tampilan' AND public.punya_peran('admin'));

COMMIT;
