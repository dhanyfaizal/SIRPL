-- Angka tugas di menu: jumlah pekerjaan yang menunggu tindakan pengguna yang sedang masuk.
-- Satu panggilan ringan (RPC) dipanggil aplikasi saat pindah halaman dan setiap 1 menit.
-- Hanya mengembalikan angka, tanpa isi data, dan hanya kunci yang relevan untuk perannya.
BEGIN;

CREATE OR REPLACE FUNCTION public.hitung_tugas()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  u uuid := auth.uid();
  r text;
  semua boolean;
  h jsonb := '{}'::jsonb;
BEGIN
  IF u IS NULL THEN RETURN h; END IF;
  SELECT role::text INTO r FROM profiles WHERE id = u;
  IF r IS NULL THEN RETURN h; END IF;
  semua := r = 'admin';

  -- Dokumen yang menunggu tanda tangan saya (semua peran).
  h := h || jsonb_build_object('ttd', (
    SELECT count(DISTINCT t.dokumen_id) FROM tanda_tangan_dokumen t
      JOIN dokumen_terbit d ON d.id = t.dokumen_id
     WHERE t.penandatangan_id = u AND t.status = 'menunggu' AND d.status = 'menunggu_ttd'));

  -- Pemohon: hanya pengajuan miliknya.
  IF r = 'calon_rpl' THEN
    RETURN h || (
      SELECT jsonb_build_object(
        'perbaiki', count(*) FILTER (WHERE p.status IN ('dikembalikan_sekretariat', 'menunggu_bukti_tambahan')),
        'hasil', count(*) FILTER (WHERE p.status = 'hasil_disampaikan'),
        'bayar', count(*) FILTER (WHERE
            COALESCE((SELECT sum(t.nominal - t.potongan) FROM tagihan_rpl t WHERE t.pengajuan_id = p.id), 0)
          > COALESCE((SELECT sum(b.jumlah) FROM pembayaran_rpl b WHERE b.pengajuan_id = p.id AND b.status IN ('lunas', 'menunggu')), 0)),
        'jadwal', (SELECT count(*) FROM jadwal_asesmen j JOIN pengajuan_rpl q ON q.id = j.pengajuan_id
                    WHERE q.user_id = u AND j.status = 'dijadwalkan' AND j.waktu > now()))
      FROM pengajuan_rpl p
      WHERE p.user_id = u AND COALESCE(p.is_archived, false) = false);
  END IF;

  -- Asesor (termasuk Kaprodi atau staf yang ditugaskan): pengajuan yang menunggu penilaiannya.
  h := h || jsonb_build_object('dinilai', (
    SELECT count(DISTINCT p.id) FROM penugasan_asesor pa JOIN pengajuan_rpl p ON p.id = pa.pengajuan_id
     WHERE pa.asesor_id = u AND p.status IN ('asesmen', 'penilaian_lanjutan', 'klarifikasi')));

  IF semua OR r = 'baak' THEN
    h := h || (SELECT jsonb_build_object(
      'verifikasi', count(*) FILTER (WHERE p.status = 'diajukan'),
      'nim', count(*) FILTER (WHERE p.status = 'sk_terbit'),
      'pelaporan', count(*) FILTER (WHERE p.status IN ('sk_terbit', 'selesai') AND p.status_pelaporan <> 'diinput_pddikti'))
      FROM pengajuan_rpl p WHERE COALESCE(p.is_archived, false) = false AND COALESCE(p.alur_versi, 2) <> 1);
  END IF;

  IF semua OR r = 'ketua_tim' THEN
    h := h || (SELECT jsonb_build_object(
      'tanpa_asesor', count(*) FILTER (WHERE p.status = 'terverifikasi'
        AND NOT EXISTS (SELECT 1 FROM penugasan_asesor pa WHERE pa.pengajuan_id = p.id)),
      'kembali_komite', count(*) FILTER (WHERE p.status = 'dikembalikan_komite'),
      'dokumen_hasil', count(*) FILTER (WHERE p.status = 'hasil_disampaikan' AND NOT EXISTS (
        SELECT 1 FROM dokumen_terbit d WHERE d.pengajuan_id = p.id AND d.jenis_kode = 'SURAT_HASIL'
          AND d.status <> 'dicabut' AND d.created_at >= COALESCE(p.hasil_disampaikan_at, '-infinity'::timestamptz))))
      FROM pengajuan_rpl p WHERE COALESCE(p.is_archived, false) = false AND COALESCE(p.alur_versi, 2) <> 1);
    h := h || jsonb_build_object('pleno_draf', (SELECT count(*) FROM pleno_rpl WHERE status = 'draft'));
  END IF;

  IF semua OR r = 'sekretaris' THEN
    h := h || (SELECT jsonb_build_object(
      'siap_pleno', count(*) FILTER (WHERE p.status IN ('pleno_awal', 'pleno') AND NOT EXISTS (
        SELECT 1 FROM pleno_pengajuan pp JOIN pleno_rpl pl ON pl.id = pp.pleno_id
         WHERE pp.pengajuan_id = p.id AND pl.status = 'draft')),
      'jadwal_belum', count(*) FILTER (WHERE p.status = 'penilaian_lanjutan' AND NOT EXISTS (
        SELECT 1 FROM jadwal_asesmen j WHERE j.pengajuan_id = p.id AND j.status IN ('dijadwalkan', 'selesai'))),
      'menunggu_sk', count(*) FILTER (WHERE p.status = 'menunggu_sk'))
      FROM pengajuan_rpl p WHERE COALESCE(p.is_archived, false) = false AND COALESCE(p.alur_versi, 2) <> 1);
  END IF;

  IF semua OR r = 'komite' THEN
    h := h || jsonb_build_object('komite', (
      SELECT count(*) FROM pengajuan_rpl p WHERE p.status = 'menunggu_komite' AND COALESCE(p.is_archived, false) = false));
  END IF;

  IF semua OR r IN ('pmb', 'ketua_tim', 'sekretaris') THEN
    h := h || jsonb_build_object('bayar', (SELECT count(*) FROM pembayaran_rpl WHERE status = 'menunggu'));
  END IF;

  RETURN h;
END $$;

REVOKE ALL ON FUNCTION public.hitung_tugas() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.hitung_tugas() TO authenticated;

COMMIT;
