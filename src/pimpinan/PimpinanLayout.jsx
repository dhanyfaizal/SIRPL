import { useEffect, useMemo, useRef, useState } from 'react'
import { Outlet, useNavigate } from 'react-router-dom'
import {
  ChartColumn, ChevronDown, FileBadge, FileStack, FolderTree, Gavel, PenLine, House, IdCard, LogOut, Moon, RefreshCw, Sun, UserRound,
} from 'lucide-react'
import { AppShell } from '../shell/AppShell'
import { PemilihModul } from '../shell/PemilihModul'
import { PERAN_TIM, useNavTim } from '../tim/navTim'
import { useAuth } from '../contexts/AuthContext'
import { useTheme } from '../contexts/ThemeContext'
import { PimpinanDataProvider, usePimpinan } from './PimpinanData'
import { bolehLihat } from './aturan'
import { angka, useTugas } from '../alur/tugas'
import '../pemohon/pemohon.css'
import '../tim/tim.css'
import './pimpinan.css'

const BRAND = { name: 'SIRPL', sub: 'Komite dan Pimpinan', logo: '/logo-sys.png' }
const BRAND_TIM = { name: 'SIRPL', sub: 'Tim Pengelola RPL', logo: '/logo-sys.png' }

function useNav() {
  const { data, role } = usePimpinan()
  const t = useTugas()
  const navTim = useNavTim(role)
  return useMemo(() => {
    // Peran tim memakai menu Tim Pengelola agar sidebar tidak berganti saat membuka Komite, SK, atau NIM.
    if (PERAN_TIM.includes(role) && role !== 'admin') return navTim
    const nav = [{ id: 'beranda', label: 'Beranda', icon: House, to: '/pimpinan' }]
    if (bolehLihat(role, 'komite')) nav.push({ id: 'komite', label: 'Persetujuan Komite', icon: Gavel, to: '/pimpinan/komite', badge: angka(t.komite) })
    if (bolehLihat(role, 'sk')) nav.push({ id: 'sk', label: 'SK Rekognisi', icon: FileBadge, to: '/pimpinan/sk', badge: angka(t.menunggu_sk) })
    if (bolehLihat(role, 'nim')) nav.push({ id: 'nim', label: 'Penetapan NIM', icon: IdCard, to: '/pimpinan/nim', badge: angka(t.nim) })
    nav.push({ id: 'laporan', label: 'Laporan dan analitik', icon: ChartColumn, to: '/pimpinan/laporan' })
    nav.push({ id: 'dokumen', label: 'Dokumen', icon: FileStack, children: [
      { to: '/pimpinan/tanda-tangan', label: 'Tanda tangan dokumen', icon: PenLine, badge: angka(t.ttd) },
      { to: '/repositori', label: 'Repositori pelaporan', icon: FolderTree },
    ] })
    return nav
  }, [data, role, t, navTim])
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
  const nama = profile?.nama_lengkap || profile?.email || 'Pengguna'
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
          <button type="button" role="menuitem" onClick={() => { setBuka(false); navigate('/pimpinan/profil') }}>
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
  const { muat, sinkron } = usePimpinan()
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
  const { data, role } = usePimpinan()
  const { profile } = useAuth()
  const aktif = data?.periode?.find((p) => p.is_aktif)
  return (
    <AppShell
      storageKey="sirpl-pimpinan"
      nav={nav}
      brand={PERAN_TIM.includes(role) && role !== 'admin' ? BRAND_TIM : BRAND}
      sidebarTop={<PemilihModul role={role} modul={PERAN_TIM.includes(role) && role !== 'admin' ? 'tim' : 'pimpinan'} periode={aktif?.nama || null} />}
      sidebarFooter={<div className="pm-kaki"><div className="pm-kaki-nama">{profile?.nama_lengkap || profile?.email}</div><div className="pm-kaki-sub">STIKOM Yos Sudarso</div></div>}
      headerRight={<AksiHeader />}
    >
      <div className="pm-isi">
        <Outlet />
      </div>
    </AppShell>
  )
}

export default function PimpinanLayout() {
  return (
    <PimpinanDataProvider>
      <Shell />
    </PimpinanDataProvider>
  )
}
