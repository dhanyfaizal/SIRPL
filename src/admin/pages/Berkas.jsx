// Unduh berkas pemohon (alur lama dan alur baru): per berkas atau satu ZIP per pemohon.
import { Fragment, useMemo, useState } from 'react'
import { ChevronDown, ChevronRight, Download, FileArchive, FileText } from 'lucide-react'
import toast from 'react-hot-toast'
import { supabase } from '../../lib/supabase'
import { buatZip, simpanBlob } from '../../lib/zip'
import { useAdmin } from '../AdminData'
import { STATUS } from '../../pemohon/konstanta'
import { Halaman, Kerangka, Lencana, Pemberitahuan, Tombol } from '../../pemohon/ui'

const BUCKET = 'rpl-documents'

// Label kolom berkas pada pengajuan_rpl. Kolom file_*_url lain (mis. dari alur lama) tetap ikut,
// dengan label dari nama kolomnya.
const LABEL_KOLOM = {
  file_ijazah_url: 'Ijazah perguruan tinggi asal',
  file_transkrip_url: 'Transkrip perguruan tinggi asal',
  file_ijazah_sma_url: 'Ijazah SLTA',
  file_transkrip_sma_url: 'Transkrip SLTA',
  file_f07_ttd_url: 'F07 Riwayat hidup bertanda tangan',
  file_sk_url: 'SK',
}
const gabung = (...v) => v.filter((x) => x !== undefined && x !== null && String(x).trim()).join(', ')
const LARIK = {
  sertifikat_kompetensi: { kelompok: 'Sertifikat', label: (x, i) => `Sertifikat ${i + 1} - ${gabung(x.nama || 'tanpa nama', x.penerbit, x.tahun)}` },
  pengalaman_kerja: { kelompok: 'Pengalaman kerja', label: (x, i) => `Pengalaman kerja ${i + 1} - ${gabung(x.posisi, x.perusahaan, x.durasi) || 'tanpa keterangan'}` },
}
const KOMPONEN = { pendaftaran: 'biaya pendaftaran', asesmen: 'biaya asesmen', lainnya: 'biaya lainnya' }

const labelKolom = (k) => LABEL_KOLOM[k] || k.replace(/^file_/, '').replace(/_url$/, '').replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase())
const aman = (s) => String(s || '').normalize('NFKD').replace(/[^\w\s.-]/g, '').trim().replace(/\s+/g, '_').slice(0, 80) || 'berkas'
const ekstensi = (path) => { const m = String(path).split('?')[0].match(/\.([a-z0-9]{2,5})$/i); return m ? `.${m[1].toLowerCase()}` : '' }
const http = (p) => /^https?:\/\//.test(p)

async function ambilDaftar(id) {
  const [a, b, c] = await Promise.all([
    supabase.from('pengajuan_rpl').select('*').eq('id', id).single(),
    supabase.from('bukti_portofolio').select('nomor, nama_dokumen, file_url').eq('pengajuan_id', id).not('file_url', 'is', null).order('nomor'),
    supabase.from('pembayaran_rpl').select('komponen, bukti_bayar_url, created_at').eq('pengajuan_id', id).not('bukti_bayar_url', 'is', null).order('created_at'),
  ])
  if (a.error) throw new Error(a.error.message)
  const daftar = []
  Object.entries(a.data || {})
    .filter(([k, v]) => /^file_.*_url$/.test(k) && typeof v === 'string' && v.trim())
    .forEach(([k, v]) => daftar.push({ kelompok: 'Berkas persyaratan', label: labelKolom(k), path: v.trim() }))
  // Alur lama menyimpan sertifikat dan pengalaman kerja sebagai larik JSON di pengajuan_rpl,
  // masing-masing dengan file_url. Larik lain yang berisi berkas ikut sebagai "Berkas lain".
  Object.entries(a.data || {})
    .filter(([, v]) => Array.isArray(v) && v.some((x) => x && typeof x === 'object'))
    .forEach(([k, v]) => v.forEach((x, i) => {
      if (!x || typeof x !== 'object') return
      Object.entries(x).filter(([kk, vv]) => /(^|_)url$/.test(kk) && typeof vv === 'string' && vv.trim()).forEach(([, vv]) => {
        const g = LARIK[k] || { kelompok: 'Berkas lain', label: () => `${labelKolom(k)} ${i + 1}` }
        daftar.push({ kelompok: g.kelompok, label: g.label(x, i), path: vv.trim() })
      })
    }))
  ;(b.data || []).forEach((x) => daftar.push({ kelompok: 'Bukti portofolio', label: `Bukti ${x.nomor} - ${x.nama_dokumen}`, path: x.file_url }))
  ;(c.data || []).forEach((x, i) => daftar.push({ kelompok: 'Bukti pembayaran', label: `Bukti bayar ${KOMPONEN[x.komponen] || x.komponen}${i ? ` (${i + 1})` : ''}`, path: x.bukti_bayar_url }))
  // Satu berkas yang dirujuk dua kali cukup diunduh sekali.
  const lihat = new Set()
  return daftar.filter((x) => (lihat.has(x.path) ? false : lihat.add(x.path))).map((x, i) => ({ ...x, namaBerkas: `${String(i + 1).padStart(2, '0')}_${aman(x.label)}${ekstensi(x.path)}` }))
}

async function unduhSatu(b) {
  if (http(b.path)) { window.open(b.path, '_blank', 'noopener'); return }
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(b.path, 600, { download: b.namaBerkas })
  if (error) throw new Error(`${b.label}: ${error.message}`)
  const a = document.createElement('a')
  a.href = data.signedUrl
  document.body.appendChild(a); a.click(); a.remove()
}

async function isiBerkas(b) {
  if (http(b.path)) {
    const r = await fetch(b.path)
    if (!r.ok) throw new Error(`HTTP ${r.status}`)
    return new Uint8Array(await r.arrayBuffer())
  }
  const { data, error } = await supabase.storage.from(BUCKET).download(b.path)
  if (error || !data) throw new Error(error?.message || 'tidak ditemukan')
  return new Uint8Array(await data.arrayBuffer())
}

export default function Berkas() {
  const { siap, data, peta, galat } = useAdmin()
  const [periode, setPeriode] = useState('')
  const [alur, setAlur] = useState('')
  const [cari, setCari] = useState('')
  const [buka, setBuka] = useState({})
  const [cache, setCache] = useState({})
  const [zip, setZip] = useState(null)

  const nama = (p) => peta.orang[p.user_id]?.nama_lengkap || peta.orang[p.user_id]?.email || 'Pemohon'
  const baris = useMemo(() => {
    const q = cari.trim().toLowerCase()
    return (data?.pengajuan || [])
      .filter((p) => p.status !== 'draft' || p.alur_versi === 1)
      .filter((p) => !periode || p.periode_id === periode)
      .filter((p) => !alur || (alur === 'lama' ? p.alur_versi === 1 : p.alur_versi !== 1))
      .filter((p) => {
        if (!q) return true
        const u = peta.orang[p.user_id]
        return [u?.nama_lengkap, u?.email, p.nomor_pendaftaran, p.nim, p.pt_asal].some((v) => (v || '').toLowerCase().includes(q))
      })
  }, [data, periode, alur, cari, peta])

  if (galat && !siap) return <Halaman judul="Unduh berkas"><Pemberitahuan jenis="red" judul="Data tidak dapat dimuat">{galat}</Pemberitahuan></Halaman>
  if (!siap) return <Kerangka />

  const muatDaftar = async (p) => {
    if (cache[p.id]?.daftar) return cache[p.id].daftar
    setCache((c) => ({ ...c, [p.id]: { memuat: true } }))
    try {
      const daftar = await ambilDaftar(p.id)
      setCache((c) => ({ ...c, [p.id]: { daftar } }))
      return daftar
    } catch (e) {
      setCache((c) => ({ ...c, [p.id]: { galat: e.message } }))
      throw e
    }
  }

  const alih = (p) => {
    const jadi = !buka[p.id]
    setBuka((b) => ({ ...b, [p.id]: jadi }))
    if (jadi && !cache[p.id]?.daftar) muatDaftar(p).catch(() => {})
  }

  const unduhZip = async (p) => {
    setZip({ id: p.id, teks: 'Menyiapkan daftar berkas' })
    try {
      const daftar = await muatDaftar(p)
      if (!daftar.length) { toast.error('Pemohon ini belum mengunggah berkas'); return }
      const folder = aman(`${p.nomor_pendaftaran || 'tanpa-nomor'}_${nama(p)}`)
      const isi = []
      const gagal = []
      for (let i = 0; i < daftar.length; i++) {
        setZip({ id: p.id, teks: `Mengunduh ${i + 1} dari ${daftar.length}` })
        try { isi.push({ nama: `${folder}/${daftar[i].namaBerkas}`, data: await isiBerkas(daftar[i]) }) } catch (e) { gagal.push(`${daftar[i].label}: ${e.message}`) }
      }
      if (gagal.length) isi.push({ nama: `${folder}/BERKAS_GAGAL_DIUNDUH.txt`, data: new TextEncoder().encode(gagal.join('\r\n')) })
      if (!isi.length) throw new Error('Tidak ada berkas yang berhasil diunduh')
      simpanBlob(buatZip(isi), `${folder}.zip`)
      if (gagal.length) toast.error(`${gagal.length} berkas gagal diunduh; rinciannya ada di dalam ZIP`)
      else toast.success(`${isi.length} berkas diunduh`)
    } catch (e) { toast.error(e.message) } finally { setZip(null) }
  }

  const per = (kelompok, daftar) => daftar.filter((x) => x.kelompok === kelompok)

  return (
    <Halaman judul="Unduh berkas" sub="Berkas yang diunggah pemohon, alur lama dan alur baru. Unduh per berkas atau satu ZIP per pemohon.">
      <section className="card">
        <div className="pm-mk-alat">
          <div className="pm-baris-aksi">
            <div className="pm-input-ikon pm-cari">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" /></svg>
              <input className="input" type="search" placeholder="Cari nama, email, nomor, NIM, atau PT asal" value={cari} onChange={(e) => setCari(e.target.value)} aria-label="Cari pemohon" />
            </div>
            <select className="input tm-saring" value={alur} onChange={(e) => setAlur(e.target.value)} aria-label="Saring alur">
              <option value="">Semua alur</option>
              <option value="lama">Alur lama</option>
              <option value="baru">Alur baru</option>
            </select>
            <select className="input tm-saring" value={periode} onChange={(e) => setPeriode(e.target.value)} aria-label="Saring periode">
              <option value="">Semua periode</option>
              {data.periode.map((x) => <option key={x.id} value={x.id}>{x.nama}{x.is_aktif ? ' (aktif)' : ''}</option>)}
            </select>
          </div>
          <span className="pm-kecil">{baris.length} pemohon</span>
        </div>
        <div className="table-wrap">
          <table className="pm-tabel pm-tabel-belang">
            <thead><tr>
              <th style={{ width: 36 }}><span className="sr-only">Buka</span></th><th>Pemohon</th><th style={{ width: 180 }}>Program studi</th>
              <th style={{ width: 110 }}>Alur</th><th style={{ width: 200 }}>Status</th><th style={{ width: 200 }}><span className="sr-only">Aksi</span></th>
            </tr></thead>
            <tbody>
              {baris.map((p) => {
                const c = cache[p.id]
                const sedangZip = zip?.id === p.id
                return (
                  <Fragment key={p.id}>
                    <tr>
                      <td>
                        <button type="button" className="btn btn-ghost btn-icon" onClick={() => alih(p)} aria-expanded={!!buka[p.id]} aria-label={`${buka[p.id] ? 'Tutup' : 'Lihat'} berkas ${nama(p)}`}>
                          {buka[p.id] ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                        </button>
                      </td>
                      <td>
                        <button type="button" className="ad-tautan-teks pm-tebal" onClick={() => alih(p)}>{nama(p)}</button>
                        <div className="pm-kecil">{p.nomor_pendaftaran || 'tanpa nomor'}{p.nim ? ` · NIM ${p.nim}` : ''}{peta.orang[p.user_id]?.email ? ` · ${peta.orang[p.user_id].email}` : ''}</div>
                      </td>
                      <td>{peta.prodi[p.prodi_pilihan_id]?.nama || '-'}</td>
                      <td>{p.alur_versi === 1 ? <Lencana warna="amber">Alur lama</Lencana> : <Lencana warna="indigo">Alur baru</Lencana>}</td>
                      <td className="pm-kecil">{STATUS[p.status]?.label || p.status}</td>
                      <td style={{ textAlign: 'right' }}>
                        <Tombol ikon={FileArchive} sibuk={sedangZip} disabled={!!zip && !sedangZip} onClick={() => unduhZip(p)}>
                          {sedangZip ? zip.teks : 'Unduh semua (ZIP)'}
                        </Tombol>
                      </td>
                    </tr>
                    {buka[p.id] ? (
                      <tr className="ad-berkas-rinci">
                        <td />
                        <td colSpan={5}>
                          {!c || c.memuat ? <p className="pm-kecil">Memuat daftar berkas…</p>
                            : c.galat ? <p className="pm-kecil pm-merah">{c.galat}</p>
                            : !c.daftar.length ? <p className="pm-kecil">Pemohon ini belum mengunggah berkas.</p>
                            : ['Berkas persyaratan', 'Sertifikat', 'Pengalaman kerja', 'Bukti portofolio', 'Berkas lain', 'Bukti pembayaran'].filter((k) => per(k, c.daftar).length).map((k) => (
                              <div key={k} className="ad-berkas-kelompok">
                                <div className="pm-kecil pm-tebal">{k}</div>
                                <ul className="ad-berkas-daftar">
                                  {per(k, c.daftar).map((b) => (
                                    <li key={b.path}>
                                      <FileText size={14} aria-hidden="true" />
                                      <span className="pm-grow">{b.label}<span className="pm-kecil"> · {b.namaBerkas}</span></span>
                                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => unduhSatu(b).catch((e) => toast.error(e.message))}>
                                        <Download size={13} aria-hidden="true" /> Unduh
                                      </button>
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            ))}
                        </td>
                      </tr>
                    ) : null}
                  </Fragment>
                )
              })}
            </tbody>
          </table>
          {!baris.length ? <p className="pm-kosong">Tidak ada pemohon yang cocok.</p> : null}
        </div>
      </section>
    </Halaman>
  )
}
