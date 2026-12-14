-- Akses cepat (Ctrl+K): cari pengajuan lewat nama pemohon, email, nomor RPL, atau NIM.
-- SECURITY INVOKER: hasil mengikuti hak akses (RLS) pengguna yang mencari.
BEGIN;

CREATE OR REPLACE FUNCTION public.cari_pengajuan(p_q text)
RETURNS TABLE (id uuid, nomor text, nama text, status text, nim text)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
  SELECT p.id, p.nomor_pendaftaran::text, COALESCE(pr.nama_lengkap, pr.email)::text, p.status::text, p.nim::text
    FROM pengajuan_rpl p
    LEFT JOIN profiles pr ON pr.id = p.user_id
   WHERE length(trim(coalesce(p_q, ''))) >= 2
     AND COALESCE(p.alur_versi, 2) <> 1
     AND p.status::text <> 'draft'
     AND (p.nomor_pendaftaran ILIKE '%' || trim(p_q) || '%'
       OR p.nim ILIKE '%' || trim(p_q) || '%'
       OR pr.nama_lengkap ILIKE '%' || trim(p_q) || '%'
       OR pr.email ILIKE '%' || trim(p_q) || '%')
   ORDER BY p.created_at DESC NULLS LAST
   LIMIT 8
$$;

REVOKE ALL ON FUNCTION public.cari_pengajuan(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cari_pengajuan(text) TO authenticated;

COMMIT;
