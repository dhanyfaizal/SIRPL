import { useEffect, useMemo, useRef, useState } from 'react'
import { Outlet, useNavigate } from 'react-router-dom'
import {
  BookOpen, CalendarRange, ChartColumn, ChevronDown, FileArchive, FileCog, ImageIcon, FolderOpen, FolderTree, GraduationCap, History, House, ListChecks,
  LogOut, MessageCircle, MessageSquare, Moon, PenLine, RefreshCw, Send, Settings2, Sun, UserRound, Users,
} from 'lucide-react'
import { AppShell } from '../shell/AppShell'
import { PemilihModul } from '../shell/PemilihModul'
import { angka, useTugas } from '../alur/tugas'
import { useAuth } from '../contexts/AuthContext'
import { useTheme } from '../contexts/ThemeContext'
import { AdminDataProvider, useAdmin } from './AdminData'
import '../pemohon/pemohon.css'
import '../tim/tim.css'
import './admin.css'

const BRAND = { name: 'SIRPL', sub: 'Konsol Admin', logo: '/logo-sys.png' }

function useNav() {
  const { data } = useAdmin()
  const t = useTugas()
  return useMemo(() => {
    const belumVerif = (data?.pengguna || []).filter((u) => !u.is_verified && u.role !== 'calon_rpl').length || null
    const belumLapor = (data?.pengajuan || []).filter((p) => p.alur_versi !== 1 && ['sk_terbit', 'selesai'].includes(p.status) && p.status_pelaporan !== 'diinput_pddikti').length || null
    return [
      { id: 'beranda', label: 'Beranda', icon: House, to: '/admin' },
      { id: 'layanan', label: 'Pengajuan & laporan', icon: FolderOpen, children: [
        { to: '/admin/pengajuan', label: 'Semua pengajuan', icon: FolderOpen },
        { to: '/admin/pelaporan', label: 'Pelaporan', icon: Send, badge: belumLapor },
        { to: '/repositori', label: 'Repositori pelaporan', icon: FolderTree },
        { to: '/admin/berkas', label: 'Unduh berkas', icon: FileArchive },
        { to: '/pimpinan/laporan', label: 'Laporan dan analitik', icon: ChartColumn },
      ] },
      { id: 'ttd', label: 'Tanda tangan', icon: PenLine, to: '/admin/tanda-tangan', badge: angka(t.ttd) },
      { id: 'akademik', label: 'Data akademik', icon: GraduationCap, children: [
        { to: '/admin/prodi', label: 'Program studi', icon: GraduationCap },
        { to: '/admin/periode', label: 'Periode dan tarif', icon: CalendarRange },
        { section: 'Kurikulum' },
        { to: '/curriculum', label: 'Data kurikulum', icon: BookOpen },
        { to: '/kurikulum-rpl', label: 'Mata kuliah RPL', icon: ListChecks },
      ] },
      { id: 'pengguna', label: 'Pengguna', icon: Users, children: [
        { to: '/admin/pengguna', label: 'Pengguna dan peran', icon: Users, badge: belumVerif },
        { to: '/admin/log', label: 'Log aktivitas', icon: History },
        { to: '/feedback', label: 'Umpan balik layanan', icon: MessageSquare },
      ] },
      { id: 'sistem', label: 'Pengaturan sistem', icon: Settings2, children: [
        { to: '/pengaturan-dokumen', label: 'Pengaturan dokumen', icon: FileCog },
        { to: '/admin/notifikasi', label: 'Notifikasi WhatsApp', icon: MessageCircle },
        { to: '/admin/tampilan', label: 'Tampilan login', icon: ImageIcon },
      ] },
    ]
  }, [data, t])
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
  const nama = profile?.nama_lengkap || profile?.email || 'Admin'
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
          <button type="button" role="menuitem" onClick={() => { setBuka(false); navigate('/admin/profil') }}>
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
  const { muat, sinkron } = useAdmin()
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
  const { data } = useAdmin()
  const { profile } = useAuth()
  const aktif = data?.periode?.find((p) => p.is_aktif)
  return (
    <AppShell
      storageKey="sirpl-admin"
      pengajuanKe={(id) => `/tim/antrean/semua/${id}`}
      nav={nav}
      brand={BRAND}
      sidebarTop={<PemilihModul role="admin" modul="admin" periode={aktif?.nama || null} />}
      sidebarFooter={<div className="pm-kaki"><div className="pm-kaki-nama">{profile?.nama_lengkap || profile?.email}</div><div className="pm-kaki-sub">STIKOM Yos Sudarso</div></div>}
      headerRight={<AksiHeader />}
    >
      <div className="pm-isi">
        <Outlet />
      </div>
    </AppShell>
  )
}

export default function AdminLayout() {
  return (
    <AdminDataProvider>
      <Shell />
    </AdminDataProvider>
  )
}
