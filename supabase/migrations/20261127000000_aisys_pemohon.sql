-- AISYS untuk pemohon: usulan mata kuliah kurikulum yang serupa dengan isi
-- transkrip, ditampilkan di bagian "Mata kuliah yang diajukan".
-- Hasil hanya usulan; pemohon tetap memilih sendiri dan asesor tetap memeriksa.
BEGIN;

-- Usulan terakhir: { transkrip, waktu, jumlah_terbaca, usulan: [{ mk_id, asal, tingkat, alasan }] }
-- Ditulis oleh Edge Function "aisys" (service role).
ALTER TABLE public.pengajuan_rpl ADD COLUMN IF NOT EXISTS usulan_aisys jsonb;

CREATE OR REPLACE FUNCTION public.cek_aisys_pemohon(p_pengajuan uuid)
RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v record; v_n int;
BEGIN
  IF auth.uid() IS NULL THEN RETURN 'Silakan masuk terlebih dahulu'; END IF;
  SELECT user_id, status::text AS status, jenis_rpl::text AS jenis, file_transkrip_url
    INTO v FROM pengajuan_rpl WHERE id = p_pengajuan;
  IF NOT FOUND OR v.user_id IS DISTINCT FROM auth.uid() THEN RETURN 'Pengajuan tidak ditemukan'; END IF;
  IF v.status NOT IN ('draft', 'dikembalikan_sekretariat') THEN
    RETURN 'Usulan hanya tersedia saat pengajuan masih dapat diubah';
  END IF;
  IF v.jenis NOT IN ('transfer', 'gabungan') THEN RETURN 'Usulan hanya untuk jenis RPL transfer atau gabungan'; END IF;
  IF v.file_transkrip_url IS NULL THEN RETURN 'Unggah transkrip terlebih dahulu di bagian Berkas'; END IF;
  SELECT count(*) INTO v_n FROM penggunaan_aisys
   WHERE pengguna_id = auth.uid() AND tugas = 'usulan_pemohon' AND created_at > now() - interval '1 day';
  IF v_n >= 3 THEN RETURN 'Batas usulan AISYS hari ini (3 kali) sudah tercapai. Silakan pilih manual atau coba besok'; END IF;
  RETURN NULL;
END $$;

REVOKE ALL ON FUNCTION public.cek_aisys_pemohon(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cek_aisys_pemohon(uuid) TO authenticated;

COMMIT;
