// Angka tugas di menu: jumlah pekerjaan yang menunggu tindakan pengguna yang sedang masuk.
// Satu RPC ringan (hitung_tugas) dibagi semua komponen; dimuat ulang saat pindah halaman
// (paling sering tiap 10 detik), saat jendela kembali aktif, dan setiap 1 menit.
import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { supabase } from '../lib/supabase'

let cache = {}
let terakhir = 0
let jalan = null
const pendengar = new Set()

function muat(paksa) {
  if (!paksa && Date.now() - terakhir < 10000) return Promise.resolve(cache)
  if (jalan) return jalan
  jalan = supabase.rpc('hitung_tugas')
    .then(({ data, error }) => {
      if (!error && data && typeof data === 'object') {
        cache = data
        terakhir = Date.now()
        pendengar.forEach((f) => f(cache))
      }
      return cache
    })
    .catch(() => cache)
    .finally(() => { jalan = null })
  return jalan
}

// Panggil setelah aksi yang mengubah antrean (mis. verifikasi, tanda tangan) agar angka segera berubah.
export function segarkanTugas() { return muat(true) }

export function useTugas() {
  const [hitung, setHitung] = useState(cache)
  const { pathname } = useLocation()
  useEffect(() => {
    pendengar.add(setHitung)
    return () => { pendengar.delete(setHitung) }
  }, [])
  useEffect(() => { muat(false) }, [pathname])
  useEffect(() => {
    const t = setInterval(() => { if (document.visibilityState === 'visible') muat(true) }, 60000)
    const aktif = () => muat(true)
    window.addEventListener('focus', aktif)
    return () => { clearInterval(t); window.removeEventListener('focus', aktif) }
  }, [])
  return hitung
}

// Angka untuk badge menu: kosong bila 0.
export function angka(...nilai) {
  const n = nilai.reduce((a, v) => a + (Number(v) || 0), 0)
  if (n <= 0) return null
  return n > 99 ? '99+' : n
}
