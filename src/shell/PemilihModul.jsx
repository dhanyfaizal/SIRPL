/**
 * PemilihModul — kartu di atas sidebar: peran pengguna, modul yang sedang dibuka,
 * dan (bila peran punya lebih dari satu modul) daftar untuk berpindah modul.
 * Daftar modul mengikuti penjaga rute di src/router/index.jsx.
 */
import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  Check, ChevronsUpDown, ClipboardCheck, FileBadge, FolderOpen, GraduationCap, Settings2, Wallet,
} from 'lucide-react'

const MODUL = [
  { id: 'admin', awal: '/admin', label: 'Konsol Admin', icon: Settings2, peran: ['admin'] },
  { id: 'tim', awal: '/tim', label: 'Tim Pengelola', icon: FolderOpen, peran: ['admin', 'ketua_tim', 'sekretaris', 'baak'] },
  { id: 'pimpinan', awal: '/pimpinan', label: 'Komite, SK, dan NIM', icon: FileBadge, peran: ['admin', 'komite', 'eksekutif', 'lpmp'] },
  { id: 'asesor', awal: '/asesor', label: 'Penilaian asesor', icon: ClipboardCheck, peran: ['admin', 'asessor', 'ketua_tim', 'kaprodi_si', 'kaprodi_ti', 'kaprodi_dkv', 'kaprodi_ka'] },
  { id: 'keuangan', awal: '/keuangan', label: 'PMB dan keuangan', icon: Wallet, peran: ['admin', 'pmb'] },
  { id: 'pemohon', awal: '/pemohon', label: 'Pengajuan RPL', icon: GraduationCap, peran: ['calon_rpl'] },
]

const LABEL_PERAN = {
  admin: 'Admin', ketua_tim: 'Ketua Tim Pengelola', sekretaris: 'Sekretariat RPL', baak: 'BAAK',
  komite: 'Komite RPL', eksekutif: 'Pimpinan', lpmp: 'LPMP', asessor: 'Asesor', pmb: 'PMB',
  kaprodi_si: 'Ka. Prodi SI', kaprodi_ti: 'Ka. Prodi TI', kaprodi_dkv: 'Ka. Prodi DKV', kaprodi_ka: 'Ka. Prodi KA',
  calon_rpl: 'Pemohon RPL',
}

/** Modul yang sedang dibuka ditentukan oleh `modul` (id) atau awalan URL. */
export function PemilihModul({ role, modul, periode }) {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const [buka, setBuka] = useState(false)
  const ref = useRef(null)
  const daftar = MODUL.filter((m) => m.peran.includes(role))
  const kini = MODUL.find((m) => m.id === modul) || MODUL.find((m) => pathname.startsWith(m.awal)) || daftar[0]
  const bisaPindah = daftar.length > 1

  useEffect(() => {
    if (!buka) return undefined
    const tutup = (e) => { if (!ref.current?.contains(e.target)) setBuka(false) }
    const esc = (e) => { if (e.key === 'Escape') setBuka(false) }
    document.addEventListener('mousedown', tutup)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', tutup); document.removeEventListener('keydown', esc) }
  }, [buka])

  const Ikon = kini?.icon || FolderOpen
  const isi = (
    <>
      <span className="shell-modul-ikon"><Ikon size={15} aria-hidden="true" /></span>
      <span className="shell-modul-teks">
        <span className="shell-modul-nama">{kini?.label || 'SIRPL'}</span>
        <span className="shell-modul-sub">{LABEL_PERAN[role] || 'Pengguna'}</span>
      </span>
    </>
  )

  return (
    <div className="shell-modul" ref={ref}>
      {bisaPindah ? (
        <button type="button" className="shell-modul-btn" aria-haspopup="menu" aria-expanded={buka}
          onClick={() => setBuka((v) => !v)} title="Pindah modul">
          {isi}
          <ChevronsUpDown size={15} className="shell-modul-chev" aria-hidden="true" />
        </button>
      ) : (
        <div className="shell-modul-btn" style={{ cursor: 'default' }}>{isi}</div>
      )}
      {buka ? (
        <div className="shell-modul-daftar" role="menu" aria-label="Pindah modul">
          <div className="shell-modul-judul">Pindah modul</div>
          {daftar.map((m) => {
            const I = m.icon
            const aktif = m.id === kini?.id
            return (
              <button key={m.id} type="button" role="menuitem"
                className={`shell-modul-opsi${aktif ? ' is-aktif' : ''}`}
                onClick={() => { setBuka(false); if (!aktif) navigate(m.awal) }}>
                <I size={15} aria-hidden="true" />
                <span>{m.label}</span>
                {aktif ? <Check size={14} className="shell-modul-cek" aria-hidden="true" /> : null}
              </button>
            )
          })}
        </div>
      ) : null}
      {periode !== undefined ? (
        <div className="shell-modul-periode">{periode ? `Periode ${periode}` : 'Belum ada periode aktif'}</div>
      ) : null}
    </div>
  )
}
