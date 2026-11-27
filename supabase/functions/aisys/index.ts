// Edge Function "aisys": membaca transkrip dan mengusulkan padanan mata kuliah.
// Hasil hanya usulan; keputusan tetap di tangan asesor.
//
//   POST { tugas: 'transkrip', pengajuan_id, teks?, gambar?: string[] (data URL) }
//     Asesor: padanan MK asal untuk MK transfer yang sudah diajukan.
//   POST { tugas: 'usulan_pemohon', pengajuan_id, teks?, gambar? }
//     Pemohon: MK kurikulum prodi tujuan yang serupa dengan isi transkripnya,
//     disimpan di pengajuan_rpl.usulan_aisys (diperiksa cek_aisys_pemohon).
//   -> { terbaca: [{ nama, kode, sks, nilai }], usulan: [{ mk_id, asal, tingkat, alasan }] }
//
// Kunci API hanya ada di variabel lingkungan Supabase (AISYS_API_KEY), tidak
// pernah dikirim ke peramban. Pemanggil diperiksa dengan fungsi cek_aisys.
import { createClient } from 'npm:@supabase/supabase-js@2'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (isi: unknown, status = 200) =>
  new Response(JSON.stringify(isi), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

const SKALA = ['A', 'AB', 'B', 'BC', 'C', 'CD', 'D', 'E']
const MAKS_GAMBAR = 6
const MAKS_UKURAN_GAMBAR = 2_000_000 // karakter data URL
const MAKS_TEKS = 60_000

type Asal = { nama: string; kode: string | null; sks: number | null; nilai: string | null }

function bersihkanNilai(v: unknown): string | null {
  const s = String(v ?? '').toUpperCase().replace(/\s+/g, '').replace('+', '')
  return SKALA.includes(s) ? s : null
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return json({ galat: 'Metode tidak didukung' }, 405)

  const auth = req.headers.get('Authorization') ?? ''
  if (!auth.startsWith('Bearer ')) return json({ galat: 'Silakan masuk terlebih dahulu' }, 401)

  let m: { tugas?: string; pengajuan_id?: string; teks?: string; gambar?: string[] }
  try { m = await req.json() } catch { return json({ galat: 'Permintaan tidak valid' }, 400) }
  const pemohon = m.tugas === 'usulan_pemohon'
  if (m.tugas !== 'transkrip' && !pemohon) return json({ galat: 'Tugas AISYS tidak dikenal' }, 400)
  if (!m.pengajuan_id || !/^[0-9a-f-]{36}$/i.test(m.pengajuan_id)) return json({ galat: 'Pengajuan tidak valid' }, 400)
  const teks = typeof m.teks === 'string' ? m.teks.slice(0, MAKS_TEKS) : ''
  const gambar = (Array.isArray(m.gambar) ? m.gambar : [])
    .filter((g) => typeof g === 'string' && /^data:image\/(png|jpe?g|webp);base64,/.test(g) && g.length <= MAKS_UKURAN_GAMBAR)
    .slice(0, MAKS_GAMBAR)
  if (!teks.trim() && !gambar.length) return json({ galat: 'Transkrip kosong atau tidak dapat dibaca' }, 400)

  const url = Deno.env.get('SUPABASE_URL')!
  // Klien atas nama pengguna: memeriksa hak memakai AISYS.
  const pengguna = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: auth } }, auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data: userData } = await pengguna.auth.getUser()
  const uid = userData?.user?.id
  if (!uid) return json({ galat: 'Sesi tidak berlaku. Silakan masuk ulang' }, 401)
  const { data: alasan, error: eCek } = await pengguna.rpc(pemohon ? 'cek_aisys_pemohon' : 'cek_aisys', { p_pengajuan: m.pengajuan_id })
  if (eCek) return json({ galat: 'Hak akses tidak dapat diperiksa' }, 500)
  if (alasan) return json({ galat: alasan }, 403)

  const kunci = Deno.env.get('AISYS_API_KEY')
  if (!kunci) return json({ galat: 'AISYS belum dikonfigurasi. Hubungi Admin (AISYS_API_KEY)' }, 503)
  const apiUrl = (Deno.env.get('AISYS_API_URL') || 'https://ai.sumopod.com/v1').replace(/\/$/, '')
  const model = Deno.env.get('AISYS_MODEL') || 'gpt-5-mini'

  const db = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false, autoRefreshToken: false } })
  let tujuan: { id: string; kode_mk: string; nama_mk: string; sks: number }[] = []
  let transkripPath: string | null = null
  if (pemohon) {
    // Semua MK kurikulum prodi tujuan yang dibuka untuk RPL.
    const { data: p } = await db.from('pengajuan_rpl').select('prodi_pilihan_id, file_transkrip_url').eq('id', m.pengajuan_id).single()
    transkripPath = p?.file_transkrip_url ?? null
    if (!p?.prodi_pilihan_id) return json({ galat: 'Pilih program studi tujuan terlebih dahulu' }, 400)
    const { data } = await db.from('mata_kuliah_kurikulum').select('id, kode_mk, nama_mk, sks, is_tugas_akhir, rangkaian_ta, dapat_rpl')
      .eq('prodi_id', p.prodi_pilihan_id)
    tujuan = (data ?? []).filter((t) => !t.is_tugas_akhir && !t.rangkaian_ta && t.dapat_rpl !== false)
  } else {
    const { data: diajukan } = await db.from('mk_diajukan').select('mk_id').eq('pengajuan_id', m.pengajuan_id).eq('mekanisme', 'transfer')
    const idDiajukan = (diajukan ?? []).map((x) => x.mk_id)
    if (!idDiajukan.length) return json({ galat: 'Tidak ada mata kuliah transfer yang diajukan' }, 400)
    const { data } = await db.from('mata_kuliah_kurikulum').select('id, kode_mk, nama_mk, sks').in('id', idDiajukan)
    tujuan = data ?? []
  }
  const ids = tujuan.map((t) => t.id)
  if (!ids.length) return json({ galat: 'Kurikulum program studi tujuan belum tersedia' }, 400)
  // Tanpa UUID: model mudah salah menyalin id panjang ke baris tetangga sehingga
  // usulan bergeser satu baris. Tujuan dirujuk lewat kode + nama, lalu dipetakan di server.
  const daftarTujuan = tujuan.map((t) => ({ kode: t.kode_mk, nama: t.nama_mk, sks: t.sks }))

  const perintah = `Anda membantu ${pemohon ? 'pemohon' : 'asesor'} RPL STIKOM Yos Sudarso membaca transkrip nilai untuk transfer kredit.

Langkah:
1. Baca SEMUA mata kuliah pada transkrip (nama, kode bila ada, SKS, nilai huruf). Jangan menebak baris yang tidak terbaca. Nilai dikonversi ke skala A, AB, B, BC, C, CD, D, E (A- atau B+ ditulis apa adanya tanpa tanda bila skala berbeda, atau null bila tidak dapat dipastikan).
2. Untuk setiap mata kuliah tujuan di bawah, pilih SATU mata kuliah asal yang isi keilmuannya setara, terutama berdasarkan NAMA. Tulis nama mata kuliah asal PERSIS seperti di daftar "terbaca" pada kolom asal_nama.
   - Bila tidak ada yang setara, isi asal_nama dengan null. Lebih baik null daripada memaksakan pasangan.
   - Jangan memasangkan mata kuliah yang bidangnya berbeda (mis. Pancasila dengan Basis Data, Statistika dengan Tugas Akhir).
   - Tugas Akhir/Skripsi, Kerja Praktik/PKL, dan KKN hanya boleh dipasangkan dengan tujuan yang sejenis.
   - Satu mata kuliah asal boleh dipakai untuk lebih dari satu tujuan hanya bila memang setara.
3. Beri tingkat: "cocok" bila nama sama atau sinonim jelas (mis. "Pendidikan Agama" = "Agama", "Bahasa Inggris" = "Bahasa Inggris I") dan SKS sama atau selisih 1; "mirip" bila isinya beririsan nyata tetapi nama atau SKS berbeda.

Mata kuliah tujuan (kode, nama, sks):
${JSON.stringify(daftarTujuan)}

Jawab HANYA dengan JSON:
{"terbaca":[{"nama":"...","kode":"..."|null,"sks":3|null,"nilai":"B"|null}],
 "usulan":[{"kode_tujuan":"<kode tujuan>","nama_tujuan":"<nama tujuan persis>","asal_nama":"<nama persis dari terbaca>"|null,"tingkat":"cocok"|"mirip","alasan":"singkat, maks 15 kata"}]}`

  const isi: unknown[] = [{ type: 'text', text: perintah }]
  if (teks.trim()) isi.push({ type: 'text', text: `Teks transkrip (hasil ekstraksi PDF):\n${teks}` })
  for (const g of gambar) isi.push({ type: 'image_url', image_url: { url: g } })

  const catat = (berhasil: boolean, pakai?: { prompt_tokens?: number; completion_tokens?: number }) =>
    db.from('penggunaan_aisys').insert({ pengguna_id: uid, pengajuan_id: m.pengajuan_id, tugas: pemohon ? 'usulan_pemohon' : 'transkrip', berhasil, model,
      token_masuk: pakai?.prompt_tokens ?? null, token_keluar: pakai?.completion_tokens ?? null })

  let hasil: { terbaca?: unknown[]; usulan?: unknown[] }
  try {
    const r = await fetch(`${apiUrl}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${kunci}` },
      body: JSON.stringify({
        model, temperature: 0, response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: 'Anda asisten akademik yang teliti. Jawaban selalu JSON valid tanpa teks lain.' },
          { role: 'user', content: isi },
        ],
      }),
      signal: AbortSignal.timeout(110_000),
    })
    const badan = await r.json().catch(() => null)
    if (!r.ok) {
      await catat(false)
      // Pesan yang dapat ditindaklanjuti: 401/403 hampir selalu kunci API yang salah/dicabut atau tanpa akses model.
      const pesan = r.status === 401 || r.status === 403
        ? `Kunci layanan AISYS ditolak penyedia (${r.status}). Admin: periksa secret AISYS_API_KEY (kunci aktif, saldo, dan akses model ${model})`
        : r.status === 402 || r.status === 429
          ? `Kuota atau saldo layanan AISYS habis/terbatas (${r.status}). Coba lagi nanti atau isi manual`
          : `Layanan AISYS menolak permintaan (${r.status})`
      console.error('aisys: penyedia menolak', r.status, JSON.stringify(badan)?.slice(0, 300))
      return json({ galat: pesan }, 502)
    }
    const konten = String(badan?.choices?.[0]?.message?.content ?? '').replace(/^```(json)?|```$/g, '').trim()
    hasil = JSON.parse(konten)
    await catat(true, badan?.usage)
  } catch (_e) {
    await catat(false)
    return json({ galat: 'AISYS tidak dapat membaca transkrip saat ini. Coba lagi atau isi manual' }, 502)
  }

  // Validasi keluaran: hanya mata kuliah tujuan yang diajukan, nilai sesuai skala.
  const semua: Asal[] = (Array.isArray(hasil?.terbaca) ? hasil.terbaca : []).slice(0, 200).map((x: any) => ({
    nama: String(x?.nama ?? '').trim().slice(0, 160),
    kode: x?.kode ? String(x.kode).trim().slice(0, 30) : null,
    sks: Number.isFinite(Number(x?.sks)) && Number(x.sks) > 0 && Number(x.sks) <= 12 ? Number(x.sks) : null,
    nilai: bersihkanNilai(x?.nilai),
  }))
  const terbaca = semua.filter((x) => x.nama)
  // Pasangan dicocokkan lewat NAMA, bukan indeks: model sering salah hitung indeks
  // pada daftar panjang sehingga usulan bergeser satu baris.
  const norm = (v: unknown) => String(v ?? '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, ' ').trim()
  const cariAsal = (nama: unknown, indeks: unknown): Asal | null => {
    const n = norm(nama)
    if (n) {
      return terbaca.find((x) => norm(x.nama) === n)
        ?? terbaca.find((x) => norm(x.nama).startsWith(n) || n.startsWith(norm(x.nama)))
        ?? null
    }
    // Cadangan untuk jawaban format lama (indeks).
    const i = Number.isInteger(indeks) ? indeks as number : -1
    return i >= 0 && i < semua.length && semua[i].nama ? semua[i] : null
  }
  // Petakan tujuan lewat nama (lebih andal), lalu kode sebagai cadangan.
  const tujuanPerNama = new Map(tujuan.map((t) => [norm(t.nama_mk), t.id]))
  const tujuanPerKode = new Map(tujuan.map((t) => [norm(t.kode_mk), t.id]))
  const idTujuan = (u: any) => tujuanPerNama.get(norm(u?.nama_tujuan)) ?? tujuanPerKode.get(norm(u?.kode_tujuan)) ?? String(u?.mk_id ?? '')
  // Pengaman: "cocok" hanya bila nama tujuan dan asal berbagi kata bermakna.
  const UMUM = new Set(['dan', 'dasar', 'pengantar', 'i', 'ii', 'iii', 'mata', 'kuliah', 'sistem', 'pendidikan', 'teknologi', 'informasi'])
  const kata = (v: unknown) => new Set(norm(v).split(' ').filter((w) => w.length > 2 && !UMUM.has(w)))
  const namaTujuan = new Map(tujuan.map((t) => [t.id, t.nama_mk]))
  const adaIrisan = (id: string, asal: unknown) => {
    const a = kata(namaTujuan.get(id)); const b = kata(asal)
    return [...a].some((w) => b.has(w)) || norm(namaTujuan.get(id)) === norm(asal)
  }
  const sah = new Set(ids)
  const usulan = (Array.isArray(hasil?.usulan) ? hasil.usulan : []).map((u: any) => {
    return {
      mk_id: idTujuan(u), asal: cariAsal(u?.asal_nama, u?.asal),
      tingkat: u?.tingkat === 'cocok' && adaIrisan(idTujuan(u), u?.asal_nama) ? 'cocok' : 'mirip', alasan: String(u?.alasan ?? '').slice(0, 160),
    }
  }).filter((u, i, semuaU) => sah.has(u.mk_id) && semuaU.findIndex((x) => x.mk_id === u.mk_id) === i)

  if (pemohon) {
    // Simpan agar tidak perlu membaca ulang; berlaku untuk berkas transkrip ini saja.
    const simpan = { transkrip: transkripPath, waktu: new Date().toISOString(), jumlah_terbaca: terbaca.length,
      usulan: usulan.filter((u) => u.asal) }
    await db.from('pengajuan_rpl').update({ usulan_aisys: simpan }).eq('id', m.pengajuan_id)
    return json({ ...simpan, terbaca, model })
  }

  return json({ terbaca, usulan, model })
})
