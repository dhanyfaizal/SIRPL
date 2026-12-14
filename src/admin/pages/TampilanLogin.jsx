// Admin → Tampilan login: gambar bergantian dan teks pesan di halaman login.
import { useEffect, useState } from 'react'
import { ArrowDown, ArrowUp, ImagePlus, RotateCcw, Save, Trash2 } from 'lucide-react'
import toast from 'react-hot-toast'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../contexts/AuthContext'
import { BAWAAN_LOGIN, PanelGambar, urlGambar } from '../../pages/auth/PanelLogin'
import { Bidang, Dialog, Halaman, Kartu, Kerangka, Pemberitahuan, Tombol } from '../../pemohon/ui'
import '../../pages/auth/login.css'

const MAKS_GAMBAR = 8
const SISI = 1920

// Foto diperkecil di peramban (sisi terpanjang 1920 px, JPEG 82%) agar halaman login tetap ringan.
async function siapkanFoto(file) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error('Gunakan gambar JPG, PNG, atau WebP')
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise((ok, gagal) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => gagal(new Error('Gambar tidak dapat dibaca')); i.src = url })
    const k = Math.min(1, SISI / Math.max(img.naturalWidth, img.naturalHeight))
    const c = document.createElement('canvas')
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k)
    const ctx = c.getContext('2d')
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height)
    ctx.drawImage(img, 0, 0, c.width, c.height)
    const blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.82))
    if (!blob) throw new Error('Gambar gagal diproses')
    if (blob.size > 2 * 1024 * 1024) throw new Error('Gambar masih lebih dari 2 MB setelah diperkecil')
    return { blob, lebar: c.width, tinggi: c.height }
  } finally { URL.revokeObjectURL(url) }
}

export default function TampilanLogin() {
  const { profile } = useAuth()
  const [asal, setAsal] = useState(null)
  const [atur, setAtur] = useState(null)
  const [galat, setGalat] = useState(null)
  const [unggah, setUnggah] = useState(false)
  const [simpan, setSimpan] = useState(false)
  const [hapus, setHapus] = useState(null)

  useEffect(() => {
    supabase.from('pengaturan_tampilan').select('nilai').eq('kunci', 'login').maybeSingle()
      .then(({ data, error }) => {
        if (error) { setGalat(error.message); return }
        const v = { ...BAWAAN_LOGIN, ...(data?.nilai || {}) }
        setAsal(v); setAtur(v)
      })
  }, [])

  if (galat) {
    return (
      <Halaman judul="Tampilan login">
        <Pemberitahuan jenis="red" judul="Pengaturan tampilan tidak dapat dimuat">{galat}. Pastikan migrasi tampilan login sudah dijalankan.</Pemberitahuan>
      </Halaman>
    )
  }
  if (!atur) return <Kerangka />

  const ubah = (k) => (e) => setAtur((a) => ({ ...a, [k]: e.target.value }))
  const ubahGambar = (i, isi) => setAtur((a) => ({ ...a, gambar: a.gambar.map((g, j) => (j === i ? { ...g, ...isi } : g)) }))
  const geser = (i, arah) => setAtur((a) => {
    const g = [...a.gambar]; const j = i + arah
    if (j < 0 || j >= g.length) return a
    ;[g[i], g[j]] = [g[j], g[i]]
    return { ...a, gambar: g }
  })
  const berubah = JSON.stringify(atur) !== JSON.stringify(asal)

  const pilih = async (e) => {
    const berkas = [...(e.target.files || [])]
    e.target.value = ''
    if (!berkas.length) return
    const sisa = MAKS_GAMBAR - atur.gambar.length
    if (sisa <= 0) { toast.error(`Maksimal ${MAKS_GAMBAR} gambar`); return }
    setUnggah(true)
    const baru = []
    for (const f of berkas.slice(0, sisa)) {
      try {
        const { blob, lebar, tinggi } = await siapkanFoto(f)
        const path = `login/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`
        const { error } = await supabase.storage.from('tampilan').upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' })
        if (error) throw new Error(error.message)
        baru.push({ path, fokus: 'tengah', lebar, tinggi })
      } catch (err) { toast.error(`${f.name}: ${err.message}`) }
    }
    if (baru.length) {
      setAtur((a) => ({ ...a, gambar: [...a.gambar, ...baru] }))
      toast.success(`${baru.length} gambar ditambahkan. Tekan Simpan agar tampil di halaman login.`)
    }
    if (berkas.length > sisa) toast.error(`Hanya ${sisa} gambar yang ditambahkan (maksimal ${MAKS_GAMBAR})`)
    setUnggah(false)
  }

  const simpanAtur = async () => {
    setSimpan(true)
    try {
      const nilai = { ...atur, interval: Math.min(20, Math.max(3, Number(atur.interval) || 6)) }
      const { error } = await supabase.from('pengaturan_tampilan')
        .upsert({ kunci: 'login', nilai, updated_at: new Date().toISOString(), updated_by: profile?.id || null })
      if (error) throw new Error(error.message)
      // Gambar yang dikeluarkan dari daftar dihapus dari penyimpanan.
      const dipakai = new Set(nilai.gambar.map((g) => g.path))
      const lepas = (asal.gambar || []).map((g) => g.path).filter((p) => p && !dipakai.has(p))
      if (lepas.length) await supabase.storage.from('tampilan').remove(lepas)
      try { sessionStorage.removeItem('sirpl-tampilan-login') } catch { /* abaikan */ }
      setAsal(nilai); setAtur(nilai)
      toast.success('Tampilan login disimpan')
    } catch (e) { toast.error(e.message) } finally { setSimpan(false) }
  }

  const fokusPilihan = [['atas', 'Atas'], ['tengah', 'Tengah'], ['bawah', 'Bawah']]

  return (
    <Halaman judul="Tampilan login" sub="Gambar bergantian dan teks pesan di sisi kiri halaman login."
      aksi={(
        <>
          <Tombol ikon={RotateCcw} disabled={!berubah || simpan} onClick={() => setAtur(asal)}>Batalkan perubahan</Tombol>
          <Tombol jenis="primary" ikon={Save} sibuk={simpan} disabled={!berubah || unggah} onClick={simpanAtur}>Simpan</Tombol>
        </>
      )}>
      <div className="ad-tampilan">
        <div className="ad-tampilan-atur">
          <Kartu judul="Gambar bergantian" sub={`${atur.gambar.length} dari ${MAKS_GAMBAR} gambar · diperkecil otomatis ke 1920 px`}
            aksi={(
              <label className={`btn btn-secondary${unggah || atur.gambar.length >= MAKS_GAMBAR ? ' is-nonaktif' : ''}`}>
                <ImagePlus size={14} aria-hidden="true" /> {unggah ? 'Mengunggah…' : 'Tambah gambar'}
                <input type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={pilih} disabled={unggah || atur.gambar.length >= MAKS_GAMBAR} />
              </label>
            )}>
            {!atur.gambar.length ? (
              <p className="pm-kecil">Belum ada gambar. Halaman login menampilkan latar indigo polos. Gunakan foto kampus mendatar (lanskap), minimal 1600 px.</p>
            ) : (
              <ul className="ad-gambar-daftar">
                {atur.gambar.map((g, i) => (
                  <li key={g.path}>
                    <img src={urlGambar(g.path)} alt={`Gambar ${i + 1}`} style={{ objectPosition: g.fokus === 'atas' ? 'center top' : g.fokus === 'bawah' ? 'center bottom' : 'center' }} />
                    <div className="ad-gambar-isi">
                      <span className="pm-tebal">Gambar {i + 1}{g.lebar ? <span className="pm-kecil"> · {g.lebar} × {g.tinggi} px</span> : null}</span>
                      <div className="ad-gambar-fokus" role="group" aria-label={`Titik fokus gambar ${i + 1}`}>
                        <span className="pm-kecil">Fokus</span>
                        {fokusPilihan.map(([v, l]) => (
                          <button key={v} type="button" className={`btn btn-sm ${g.fokus === v ? 'btn-primary' : 'btn-ghost'}`} aria-pressed={g.fokus === v}
                            onClick={() => ubahGambar(i, { fokus: v })}>{l}</button>
                        ))}
                      </div>
                    </div>
                    <div className="ad-gambar-aksi">
                      <button type="button" className="btn btn-ghost btn-icon" onClick={() => geser(i, -1)} disabled={i === 0} aria-label={`Naikkan gambar ${i + 1}`}><ArrowUp size={15} /></button>
                      <button type="button" className="btn btn-ghost btn-icon" onClick={() => geser(i, 1)} disabled={i === atur.gambar.length - 1} aria-label={`Turunkan gambar ${i + 1}`}><ArrowDown size={15} /></button>
                      <button type="button" className="btn btn-ghost btn-icon" onClick={() => setHapus(i)} aria-label={`Hapus gambar ${i + 1}`}><Trash2 size={15} /></button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Kartu>

          <Kartu judul="Teks pesan" sub="Tampil di kotak gelap di atas gambar. Kosongkan judul dan deskripsi untuk menyembunyikan kotak.">
            <div className="form-grid">
              <Bidang label="Label kecil" lebar><input className="input" value={atur.label} onChange={ubah('label')} maxLength={60} /></Bidang>
              <Bidang label="Judul" lebar hint={`${(atur.judul || '').length}/90 karakter`}><input className="input" value={atur.judul} onChange={ubah('judul')} maxLength={90} /></Bidang>
              <Bidang label="Deskripsi" lebar hint={`${(atur.deskripsi || '').length}/180 karakter`}>
                <textarea className="input" rows={3} value={atur.deskripsi} onChange={ubah('deskripsi')} maxLength={180} />
              </Bidang>
              <Bidang label="Ganti gambar setiap (detik)" hint="3 sampai 20 detik">
                <input className="input" type="number" min={3} max={20} value={atur.interval} onChange={ubah('interval')} />
              </Bidang>
            </div>
          </Kartu>
        </div>

        <Kartu judul="Pratinjau" sub="Sisi kiri halaman login di layar laptop">
          <div className="ad-tampilan-pratinjau"><PanelGambar atur={atur} pratinjau /></div>
          {berubah ? <p className="pm-kecil" style={{ marginTop: 10 }}>Ada perubahan yang belum disimpan.</p> : null}
        </Kartu>
      </div>

      <Dialog buka={hapus !== null} judul="Hapus gambar" onTutup={() => setHapus(null)}
        kaki={(
          <>
            <Tombol onClick={() => setHapus(null)}>Batal</Tombol>
            <Tombol jenis="danger" ikon={Trash2} onClick={() => { setAtur((a) => ({ ...a, gambar: a.gambar.filter((_, j) => j !== hapus) })); setHapus(null) }}>Hapus</Tombol>
          </>
        )}>
        <p style={{ margin: 0 }}>Gambar {hapus !== null ? hapus + 1 : ''} dikeluarkan dari daftar. Berkasnya dihapus dari penyimpanan saat Anda menekan Simpan.</p>
      </Dialog>
    </Halaman>
  )
}
