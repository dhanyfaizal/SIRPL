// Panel gambar halaman login (pilihan A): foto kampus bergantian, logo, dan kotak pesan.
// Dipakai di halaman Login dan di pratinjau Admin → Tampilan login.
import { useEffect, useState } from 'react'
import { supabase, isMock } from '../../lib/supabase'

export const BAWAAN_LOGIN = {
  label: 'Rekognisi Pembelajaran Lampau',
  judul: 'Lanjutkan kuliah tanpa mengulang yang sudah Anda kuasai.',
  deskripsi: 'Ajukan pengakuan mata kuliah dari transkrip perguruan tinggi asal atau pengalaman kerja Anda.',
  interval: 6,
  gambar: [],
}

export const FOKUS = { atas: 'center top', tengah: 'center center', bawah: 'center bottom' }

export function urlGambar(path) {
  if (!path) return ''
  return supabase.storage.from('tampilan').getPublicUrl(path).data.publicUrl
}

// Disimpan sementara agar halaman login tidak berkedip saat dibuka ulang.
const KUNCI_SIMPAN = 'sirpl-tampilan-login'
let cache = null
function bacaSimpanan() {
  try { const v = sessionStorage.getItem(KUNCI_SIMPAN); return v ? JSON.parse(v) : null } catch { return null }
}

export function useTampilanLogin() {
  const [atur, setAtur] = useState(() => cache || bacaSimpanan() || BAWAAN_LOGIN)
  useEffect(() => {
    if (isMock) return undefined
    let batal = false
    supabase.from('pengaturan_tampilan').select('nilai').eq('kunci', 'login').maybeSingle()
      .then(({ data }) => {
        if (batal || !data?.nilai) return
        cache = { ...BAWAAN_LOGIN, ...data.nilai }
        try { sessionStorage.setItem(KUNCI_SIMPAN, JSON.stringify(cache)) } catch { /* abaikan */ }
        setAtur(cache)
      })
    return () => { batal = true }
  }, [])
  return atur
}

function useGerakDikurangi() {
  const [kurangi, setKurangi] = useState(false)
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)')
    if (!mq) return undefined
    setKurangi(mq.matches)
    const ubah = (e) => setKurangi(e.matches)
    mq.addEventListener?.('change', ubah)
    return () => mq.removeEventListener?.('change', ubah)
  }, [])
  return kurangi
}

export function PanelGambar({ atur, pratinjau = false }) {
  const gambar = (atur.gambar || []).filter((g) => g?.path)
  const [aktif, setAktif] = useState(0)
  const [jeda, setJeda] = useState(false)
  const kurangi = useGerakDikurangi()
  const detik = Math.min(20, Math.max(3, Number(atur.interval) || 6))

  useEffect(() => { if (aktif >= gambar.length) setAktif(0) }, [gambar.length, aktif])
  useEffect(() => {
    if (gambar.length < 2 || jeda || kurangi) return undefined
    const t = setInterval(() => setAktif((i) => (i + 1) % gambar.length), detik * 1000)
    return () => clearInterval(t)
  }, [gambar.length, jeda, kurangi, detik])

  return (
    <section className={`lg-kiri${pratinjau ? ' lg-pratinjau' : ''}`} aria-label="STIKOM Yos Sudarso"
      onMouseEnter={() => setJeda(true)} onMouseLeave={() => setJeda(false)}>
      {gambar.map((g, i) => (
        <img key={g.path} className={`lg-foto${i === aktif ? ' is-aktif' : ''}`} src={urlGambar(g.path)} alt=""
          aria-hidden="true" loading={i === 0 ? 'eager' : 'lazy'} style={{ objectPosition: FOKUS[g.fokus] || FOKUS.tengah }} />
      ))}
      <div className="lg-tirai" aria-hidden="true" />

      <div className="lg-identitas">
        <img src="/logo-sys.png" alt="Logo STIKOM Yos Sudarso" className="lg-logo" />
        <div>
          <div className="lg-nama">STIKOM Yos Sudarso</div>
          <div className="lg-sub">SIRPL · Sistem Informasi RPL</div>
        </div>
      </div>

      <div className="lg-bawah">
        {atur.judul || atur.deskripsi ? (
          <div className="lg-pesan">
            {atur.label ? <span className="lg-label">{atur.label}</span> : null}
            {atur.judul ? <p className="lg-judul">{atur.judul}</p> : null}
            {atur.deskripsi ? <p className="lg-deskripsi">{atur.deskripsi}</p> : null}
          </div>
        ) : null}
        {gambar.length > 1 ? (
          <div className="lg-titik">
            {gambar.map((g, i) => (
              <button key={g.path} type="button" className={i === aktif ? 'is-aktif' : ''}
                aria-label={`Tampilkan gambar ${i + 1} dari ${gambar.length}`} aria-current={i === aktif}
                onClick={() => setAktif(i)} />
            ))}
          </div>
        ) : null}
      </div>
    </section>
  )
}
