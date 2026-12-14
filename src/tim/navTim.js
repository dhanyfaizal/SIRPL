// Menu Tim Pengelola (Ketua Tim, Sekretariat, BAAK, Admin di modul Tim).
// Dipakai TimLayout dan PimpinanLayout, sehingga halaman Komite, SK, dan NIM
// tetap memakai sidebar yang sama bagi peran tim.
import { useEffect, useMemo, useState } from 'react'
import { useLocation } from 'react-router-dom'
import {
  CalendarDays, CreditCard, FileBadge, FileCog, FileStack, FolderOpen, FolderTree, Gavel, House, IdCard,
  ListChecks, MessageCircle, PenLine, Scale, Send,
} from 'lucide-react'
import { KELOMPOK } from './aturan'
import { jumlahWaMenunggu } from '../notifikasi/jenis'
import { angka, useTugas } from '../alur/tugas'

export const PERAN_TIM = ['admin', 'ketua_tim', 'sekretaris', 'baak']

export function useNavTim(role) {
  const { pathname } = useLocation()
  const t = useTugas()
  // Badge pesan WhatsApp yang menunggu dikirim manual; dihitung ulang saat pindah halaman.
  const [wa, setWa] = useState(null)
  const aktif = PERAN_TIM.includes(role)
  useEffect(() => {
    if (!aktif) return undefined
    let batal = false
    jumlahWaMenunggu().then((n) => { if (!batal) setWa(n || null) })
    return () => { batal = true }
  }, [pathname, aktif])

  return useMemo(() => {
    if (!aktif) return []
    // Angka hanya menghitung pekerjaan yang menunggu tindakan peran ini (fungsi hitung_tugas).
    const badgeKelompok = { verifikasi: angka(t.verifikasi), siap: angka(t.tanpa_asesor), hasil: angka(t.kembali_komite, t.dokumen_hasil) }
    const pengajuan = { id: 'pengajuan', label: 'Pengajuan', icon: FolderOpen, children: [
      { section: 'Kelompok status' },
      ...KELOMPOK.map((k) => ({ to: `/tim/antrean/${k.id}`, label: k.label, icon: ListChecks, badge: badgeKelompok[k.id] || null })),
      { to: '/tim/antrean/semua', label: 'Semua pengajuan', icon: FolderOpen },
    ] }
    const beranda = { id: 'beranda', label: 'Beranda', icon: House, to: '/tim' }
    const pembayaran = { id: 'pembayaran', label: 'Pembayaran', icon: CreditCard, to: '/tim/pembayaran', badge: angka(t.bayar) }
    const ttd = { to: '/tim/tanda-tangan', label: 'Tanda tangan', icon: PenLine, badge: angka(t.ttd) }
    const waKeluar = { to: '/tim/wa', label: 'WA keluar', icon: MessageCircle, badge: wa }
    const repo = { to: '/repositori', label: 'Repositori pelaporan', icon: FolderTree }

    if (role === 'baak') {
      // BAAK: verifikasi kelengkapan berkas, NIM, dan pelaporan.
      return [
        beranda,
        pengajuan,
        pembayaran,
        { id: 'nim', label: 'Penetapan NIM', icon: IdCard, to: '/pimpinan/nim', badge: angka(t.nim) },
        { id: 'pelaporan', label: 'Pelaporan', icon: Send, to: '/tim/pelaporan', badge: angka(t.pelaporan) },
        { id: 'dokumen', label: 'Dokumen', icon: FileStack, children: [ttd, waKeluar, repo] },
      ]
    }

    const badgePleno = role === 'sekretaris' ? angka(t.siap_pleno) : role === 'ketua_tim' ? angka(t.pleno_draf) : angka(t.siap_pleno, t.pleno_draf)
    return [
      beranda,
      pengajuan,
      { id: 'asesmen', label: 'Asesmen dan pleno', icon: CalendarDays, children: [
        { to: '/tim/jadwal', label: 'Jadwal asesmen', icon: CalendarDays, badge: angka(t.jadwal_belum) },
        { to: '/tim/pleno', label: 'Pleno', icon: Gavel, badge: badgePleno },
      ] },
      { id: 'keputusan', label: 'Keputusan', icon: Scale, children: [
        { to: '/pimpinan/komite', label: 'Persetujuan Komite', icon: Gavel, badge: role === 'admin' ? angka(t.komite) : null },
        { to: '/pimpinan/sk', label: 'SK Rekognisi', icon: FileBadge, badge: angka(t.menunggu_sk) },
        { to: '/pimpinan/nim', label: 'Penetapan NIM', icon: IdCard, badge: role === 'admin' ? angka(t.nim) : null },
      ] },
      pembayaran,
      { id: 'dokumen', label: 'Dokumen', icon: FileStack, children: [
        ttd, waKeluar, repo,
        { to: '/pengaturan-dokumen', label: 'Pengaturan dokumen', icon: FileCog },
      ] },
    ]
  }, [aktif, role, wa, t])
}
