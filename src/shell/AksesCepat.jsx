// Akses cepat: tombol di header + Ctrl/Cmd+K.
//  - Kosong: "Perlu tindakan" (menu yang berangka), "Disematkan" (pilihan pengguna), "Terakhir dibuka".
//  - Mengetik: cari menu dari sidebar peran ini, dan pengajuan (nama, email, nomor RPL, NIM) bila didukung.
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useLocation, useNavigate } from 'react-router-dom'
import { ArrowRight, Clock, FolderOpen, Pin, PinOff, Search, TriangleAlert } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../contexts/AuthContext'
import { STATUS } from '../pemohon/konstanta'

function baca(k, awal) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : awal } catch { return awal } }
function tulis(k, v) { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* abaikan */ } }

// Semua tautan di sidebar, beserta konteksnya (nama modul atau bagian).
function ratakan(nav) {
  const hasil = []
  let bagian = ''
  for (const n of nav || []) {
    if (n.section) { bagian = n.section; continue }
    if (n.to) hasil.push({ to: n.to, label: n.label, konteks: bagian, icon: n.icon, badge: n.badge })
    let sub = n.label
    for (const c of n.children || []) {
      if (c.section) { sub = `${n.label} · ${c.section}`; continue }
      if (c.to) hasil.push({ to: c.to, label: c.label, konteks: sub, icon: c.icon || n.icon, badge: c.badge })
    }
  }
  const lihat = new Set()
  return hasil.filter((h) => (lihat.has(h.to) ? false : lihat.add(h.to)))
}

const cocok = (teks, q) => q.toLowerCase().split(/\s+/).filter(Boolean).every((w) => teks.toLowerCase().includes(w))

export function AksesCepat({ nav, kunci, pengajuanKe }) {
  const { user } = useAuth()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [buka, setBuka] = useState(false)
  const [q, setQ] = useState('')
  const [pilih, setPilih] = useState(0)
  const [hasilPengajuan, setHasilPengajuan] = useState([])
  const [cariSibuk, setCariSibuk] = useState(false)
  const inputRef = useRef(null)
  const kSemat = `${kunci}:semat:${user?.id || 'tamu'}`
  const kBaru = `${kunci}:baru:${user?.id || 'tamu'}`
  const [semat, setSemat] = useState(() => baca(kSemat, []))
  const [baru, setBaru] = useState(() => baca(kBaru, []))

  const menu = useMemo(() => ratakan(nav), [nav])
  const perMenu = useMemo(() => Object.fromEntries(menu.map((m) => [m.to, m])), [menu])

  // Catat menu yang dibuka (maks. 5), untuk "Terakhir dibuka".
  useEffect(() => {
    if (!perMenu[pathname]) return
    setBaru((b) => { const v = [pathname, ...b.filter((x) => x !== pathname)].slice(0, 5); tulis(kBaru, v); return v })
  }, [pathname, perMenu, kBaru])

  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'k') { e.preventDefault(); setBuka((v) => !v) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    if (!buka) return undefined
    setQ(''); setPilih(0); setHasilPengajuan([])
    const t = setTimeout(() => inputRef.current?.focus(), 20)
    return () => clearTimeout(t)
  }, [buka])

  // Cari pengajuan (ditunda 250 ms setelah berhenti mengetik).
  useEffect(() => {
    if (!buka || !pengajuanKe) return undefined
    const kata = q.trim()
    if (kata.length < 2) { setHasilPengajuan([]); return undefined }
    let batal = false
    setCariSibuk(true)
    const t = setTimeout(async () => {
      const { data } = await supabase.rpc('cari_pengajuan', { p_q: kata })
      if (!batal) { setHasilPengajuan(data || []); setCariSibuk(false) }
    }, 250)
    return () => { batal = true; clearTimeout(t) }
  }, [q, buka, pengajuanKe])

  const kelompok = useMemo(() => {
    const kata = q.trim()
    if (!kata) {
      const tindakan = menu.filter((m) => m.badge)
      const disemat = semat.map((to) => perMenu[to]).filter(Boolean)
      const terakhir = baru.filter((to) => to !== pathname && !semat.includes(to)).map((to) => perMenu[to]).filter(Boolean).slice(0, 4)
      return [
        { judul: 'Perlu tindakan', ikon: TriangleAlert, item: tindakan.map((m) => ({ ...m, jenis: 'menu' })) },
        { judul: 'Disematkan', ikon: Pin, item: disemat.map((m) => ({ ...m, jenis: 'menu' })), kosong: 'Sematkan menu yang sering dipakai dengan ikon pin di sebelah kanannya.' },
        { judul: 'Terakhir dibuka', ikon: Clock, item: terakhir.map((m) => ({ ...m, jenis: 'menu' })) },
      ].filter((g) => g.item.length || g.kosong)
    }
    const hasilMenu = menu.filter((m) => cocok(`${m.label} ${m.konteks}`, kata)).slice(0, 8).map((m) => ({ ...m, jenis: 'menu' }))
    const g = [{ judul: 'Menu', item: hasilMenu }]
    if (pengajuanKe) {
      g.push({
        judul: 'Pengajuan',
        item: hasilPengajuan.map((p) => ({
          jenis: 'pengajuan', to: pengajuanKe(p.id), label: p.nama || 'Pemohon', icon: FolderOpen,
          konteks: [p.nomor, p.nim ? `NIM ${p.nim}` : null, STATUS[p.status]?.label || p.status].filter(Boolean).join(' · '),
        })),
        kosong: kata.length < 2 ? 'Ketik minimal 2 huruf untuk mencari pengajuan.' : cariSibuk ? 'Mencari…' : 'Tidak ada pengajuan yang cocok.',
      })
    }
    return g
  }, [q, menu, perMenu, semat, baru, pathname, hasilPengajuan, cariSibuk, pengajuanKe])

  const datar = kelompok.flatMap((g) => g.item)
  useEffect(() => { if (pilih >= datar.length) setPilih(Math.max(0, datar.length - 1)) }, [datar.length, pilih])

  const pergi = (item) => { if (!item) return; setBuka(false); navigate(item.to) }
  const alihSemat = (to) => setSemat((s) => { const v = s.includes(to) ? s.filter((x) => x !== to) : [...s, to].slice(0, 8); tulis(kSemat, v); return v })

  const onKey = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setPilih((i) => Math.min(datar.length - 1, i + 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setPilih((i) => Math.max(0, i - 1)) }
    else if (e.key === 'Enter') { e.preventDefault(); pergi(datar[pilih]) }
    else if (e.key === 'Escape') { e.preventDefault(); setBuka(false) }
  }

  const mac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || '')
  let urut = -1

  return (
    <>
      <button type="button" className="ak-pemicu" onClick={() => setBuka(true)} aria-label="Akses cepat dan pencarian" title={`Akses cepat (${mac ? '⌘' : 'Ctrl'}+K)`}>
        <Search size={15} aria-hidden="true" />
        <span className="ak-pemicu-teks">Cari atau buka cepat</span>
        <kbd className="ak-pemicu-kbd">{mac ? '⌘' : 'Ctrl'} K</kbd>
      </button>
      {buka ? createPortal(
        <div className="ak-latar" onMouseDown={(e) => { if (e.target === e.currentTarget) setBuka(false) }}>
          <div className="ak-kotak" role="dialog" aria-modal="true" aria-label="Akses cepat">
            <div className="ak-cari">
              <Search size={16} aria-hidden="true" />
              <input ref={inputRef} value={q} onChange={(e) => { setQ(e.target.value); setPilih(0) }} onKeyDown={onKey}
                placeholder={pengajuanKe ? 'Cari menu, nama pemohon, nomor RPL, atau NIM' : 'Cari menu'}
                aria-label="Kata kunci" role="combobox" aria-expanded="true" aria-controls="ak-daftar"
                aria-activedescendant={datar.length ? `ak-i-${pilih}` : undefined} />
              <kbd className="ak-pemicu-kbd">Esc</kbd>
            </div>
            <div className="ak-daftar" id="ak-daftar" role="listbox">
              {kelompok.map((g) => (
                <div key={g.judul} className="ak-kelompok">
                  <div className="ak-judul">{g.ikon ? <g.ikon size={12} aria-hidden="true" /> : null}{g.judul}</div>
                  {!g.item.length ? <div className="ak-kosong">{g.kosong || 'Tidak ada yang cocok.'}</div> : null}
                  {g.item.map((it) => {
                    urut += 1
                    const i = urut
                    const Ikon = it.icon || ArrowRight
                    const disemat = semat.includes(it.to)
                    return (
                      <div key={`${it.jenis}-${it.to}`} id={`ak-i-${i}`} role="option" aria-selected={i === pilih}
                        className={`ak-item${i === pilih ? ' is-pilih' : ''}`} onMouseMove={() => setPilih(i)}>
                        <button type="button" className="ak-item-utama" onClick={() => pergi(it)}>
                          <Ikon size={15} aria-hidden="true" className="ak-ikon" />
                          <span className="ak-teks">
                            <span className="ak-label">{it.label}</span>
                            {it.konteks ? <span className="ak-konteks">{it.konteks}</span> : null}
                          </span>
                          {it.badge ? <span className="shell-item-badge">{it.badge}</span> : null}
                        </button>
                        {it.jenis === 'menu' ? (
                          <button type="button" className={`ak-pin${disemat ? ' is-on' : ''}`} onClick={() => alihSemat(it.to)}
                            aria-label={disemat ? `Lepas sematan ${it.label}` : `Sematkan ${it.label}`} title={disemat ? 'Lepas sematan' : 'Sematkan'}>
                            {disemat ? <PinOff size={14} /> : <Pin size={14} />}
                          </button>
                        ) : null}
                      </div>
                    )
                  })}
                </div>
              ))}
            </div>
            <div className="ak-kaki">
              <span><kbd>↑</kbd><kbd>↓</kbd> pilih</span><span><kbd>Enter</kbd> buka</span><span><kbd>{mac ? '⌘' : 'Ctrl'}</kbd><kbd>K</kbd> buka/tutup</span>
            </div>
          </div>
        </div>,
        document.body,
      ) : null}
    </>
  )
}
