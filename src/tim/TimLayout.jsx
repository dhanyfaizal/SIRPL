import { useEffect, useMemo, useRef, useState } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  CalendarDays, ChevronDown, CreditCard, FileBadge, FileCog, FolderOpen, FolderTree, Gavel, House, PenLine, LayoutDashboard, Send, ListChecks, LogOut, MessageCircle, Moon, RefreshCw, Sun, UserRound,
} from 'lucide-react'
import { AppShell } from '../shell/AppShell'
import { useAuth } from '../contexts/AuthContext'
import { useTheme } from '../contexts/ThemeContext'
import { TimDataProvider, useTim } from './TimData'
import { KELOMPOK } from './aturan'
import { jumlahWaMenunggu } from '../notifikasi/jenis'
import { angka, useTugas } from '../alur/tugas'
import '../pemohon/pemohon.css'
import './tim.css'

const BRAND = { name: 'SIRPL', sub: 'Tim Pengelola RPL', logo: '/logo-sys.png' }
const LABEL_PERAN = { admin: 'Admin', ketua_tim: 'Ketua Tim Pengelola', sekretaris: 'Sekretaris / Sekretariat', baak: 'BAAK' }

function useNav() {
  const { data, role } = useTim()
  const { pathname } = useLocation()
  const t = useTugas()
  // Badge pesan WhatsApp yang menunggu dikirim manual; dihitung ulang saat pindah halaman.
  const [wa, setWa] = useState(null)
  useEffect(() => {
    let batal = false
    jumlahWaMenunggu().then((n) => { if (!batal) setWa(n || null) })
    return () => { batal = true }
  }, [pathname])
  return useMemo(() => {
    // Angka hanya menghitung pekerjaan yang menunggu tindakan peran ini (fungsi hitung_tugas).
    const badgeKelompok = { verifikasi: angka(t.verifikasi), siap: angka(t.tanpa_asesor), hasil: angka(t.kembali_komite, t.dokumen_hasil) }
    const badgePleno = role === 'sekretaris' ? angka(t.siap_pleno) : role === 'ketua_tim' ? angka(t.pleno_draf) : angka(t.siap_pleno, t.pleno_draf)
    const nav = [
      { section: 'Beranda' },
      { id: 'beranda', label: 'Beranda', icon: House, to: '/tim' },
      { section: 'Layanan' },
      { id: 'pengajuan', label: 'Pengajuan', icon: FolderOpen, children: [
        { section: 'Kelompok status' },
        ...KELOMPOK.map((k) => ({ to: `/tim/antrean/${k.id}`, label: k.label, icon: ListChecks, badge: badgeKelompok[k.id] || null })),
        { to: '/tim/antrean/semua', label: 'Semua pengajuan', icon: FolderOpen },
      ] },
      { id: 'jadwal', label: 'Jadwal asesmen', icon: CalendarDays, to: '/tim/jadwal', badge: angka(t.jadwal_belum) },
      { id: 'pleno', label: 'Pleno', icon: Gavel, to: '/tim/pleno', badge: badgePleno },
      { id: 'pembayaran', label: 'Pembayaran', icon: CreditCard, to: '/tim/pembayaran', badge: angka(t.bayar) },
      { id: 'akhir', label: 'Komite, SK, dan NIM', icon: FileBadge, to: '/pimpinan', badge: angka(t.menunggu_sk) },
      { section: 'Dokumen' },
      { id: 'ttd', label: 'Tanda tangan', icon: PenLine, to: '/tim/tanda-tangan', badge: angka(t.ttd) },
      { id: 'wa', label: 'WA keluar', icon: MessageCircle, to: '/tim/wa', badge: wa },
      { id: 'repo', label: 'Repositori pelaporan', icon: FolderTree, to: '/repositori' },
      { id: 'atur-dok', label: 'Pengaturan dokumen', icon: FileCog, to: '/pengaturan-dokumen' },
      { section: 'Akun' },
      { id: 'profil', label: 'Profil', icon: UserRound, to: '/tim/profil' },
    ]
    if (role === 'baak') {
      // BAAK: verifikasi kelengkapan berkas, NIM, dan pelaporan.
      const sembunyi = new Set(['jadwal', 'pleno', 'atur-dok', 'akhir'])
      const i = nav.findIndex((n) => n.id === 'pembayaran')
      const hasil = nav.filter((n) => !sembunyi.has(n.id))
      hasil.splice(hasil.findIndex((n) => n.id === 'pembayaran') + 1, 0,
        { id: 'nim', label: 'Penetapan NIM', icon: FileBadge, to: '/pimpinan/nim', badge: angka(t.nim) },
        { id: 'pelaporan', label: 'Pelaporan', icon: Send, to: '/tim/pelaporan', badge: angka(t.pelaporan) })
      return i >= 0 ? hasil : nav
    }
    if (role === 'admin') nav.push({ id: 'admin', label: 'Konsol Admin', icon: LayoutDashboard, to: '/admin' })
    return nav
  }, [data, role, wa, t])
}

function MenuAkun() {
  const { profile, signOut } = useAuth()
  const navigate = useNavigate()
  const [buka, setBuka] = useState(false)
  const ref = useRef(null)
  useEffect(() => {
    if (!buka) return undefined
    const tutup = (e) => { if (!ref.current?.contains(e.target)) setBuka(false) }
    const esc = (e) => { if (e.key === 'Escape') setBuka(false) }
    document.addEventListener('mousedown', tutup)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', tutup); document.removeEventListener('keydown', esc) }
  }, [buka])
  const nama = profile?.nama_lengkap || profile?.email || 'Tim RPL'
  const inisial = nama.split(/\s+/).map((s) => s[0]).slice(0, 2).join('').toUpperCase()
  return (
    <div className="pm-akun" ref={ref}>
      <button type="button" className="pm-avatar-btn" aria-haspopup="menu" aria-expanded={buka} onClick={() => setBuka((v) => !v)}>
        <span className="pm-avatar">{inisial}</span>
        <span className="pm-avatar-nama">{nama}</span>
        <ChevronDown size={14} aria-hidden="true" />
      </button>
      {buka ? (
        <div className="pm-menu" role="menu">
          <div className="pm-menu-kepala">
            <div className="pm-menu-nama">{nama}</div>
            <div className="pm-menu-sub">{profile?.email}</div>
          </div>
          <button type="button" role="menuitem" onClick={() => { setBuka(false); navigate('/tim/profil') }}>
            <UserRound size={14} aria-hidden="true" /> Profil
          </button>
          <button type="button" role="menuitem" onClick={() => signOut()}>
            <LogOut size={14} aria-hidden="true" /> Keluar
          </button>
        </div>
      ) : null}
    </div>
  )
}

function AksiHeader() {
  const { muat, sinkron } = useTim()
  const { theme, toggleTheme } = useTheme()
  return (
    <>
      {sinkron ? <span className="pm-sinkron" aria-live="polite">Menyegarkan</span> : null}
      <button type="button" className="shell-icon-btn" onClick={muat} aria-label="Muat ulang data" title="Muat ulang data" disabled={sinkron}>
        <RefreshCw size={17} className={sinkron ? 'pm-putar' : ''} />
      </button>
      <button type="button" className="shell-icon-btn" onClick={toggleTheme}
        aria-label={theme === 'dark' ? 'Tema terang' : 'Tema gelap'} title={theme === 'dark' ? 'Tema terang' : 'Tema gelap'}>
        {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
      </button>
      <MenuAkun />
    </>
  )
}

function Shell() {
  const nav = useNav()
  const { data, role } = useTim()
  const { profile } = useAuth()
  const aktif = data?.periode?.find((p) => p.is_aktif)
  return (
    <AppShell
      storageKey="sirpl-tim"
      pengajuanKe={(id) => `/tim/antrean/semua/${id}`}
      nav={nav}
      brand={BRAND}
      sidebarTop={
        <div className="pm-peran">
          <span className="badge-pill badge-indigo">{LABEL_PERAN[role] || 'Tim RPL'}</span>
          {aktif ? <span className="badge-pill badge-slate">Periode {aktif.nama}</span> : null}
        </div>
      }
      sidebarFooter={<div className="pm-kaki"><div className="pm-kaki-nama">{profile?.nama_lengkap || profile?.email}</div><div className="pm-kaki-sub">STIKOM Yos Sudarso</div></div>}
      headerRight={<AksiHeader />}
    >
      <div className="pm-isi">
        <Outlet />
      </div>
    </AppShell>
  )
}

export default function TimLayout() {
  return (
    <TimDataProvider>
      <Shell />
    </TimDataProvider>
  )
}
