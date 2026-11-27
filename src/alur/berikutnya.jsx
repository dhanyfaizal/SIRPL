// Siapa yang mengerjakan tahap berikutnya untuk setiap status pengajuan,
// agar setiap peran tahu kepada siapa pekerjaan diteruskan.
import { useEffect, useRef } from 'react'
import toast from 'react-hot-toast'
import { ArrowRight } from 'lucide-react'

// peran: kunci role di profiles yang bertanggung jawab (admin selalu boleh membantu).
const ASESOR = ['asessor', 'kaprodi_si', 'kaprodi_ti', 'kaprodi_dkv', 'kaprodi_ka']

export const BERIKUTNYA = {
  draft: { siapa: 'Pemohon', peran: ['calon_rpl'], tugas: 'melengkapi data dan berkas, lalu mengirim pengajuan' },
  dikembalikan_sekretariat: { siapa: 'Pemohon', peran: ['calon_rpl'], tugas: 'memperbaiki berkas sesuai catatan, lalu mengirim ulang' },
  diajukan: { siapa: 'BAAK', peran: ['baak'], tugas: 'memverifikasi kelengkapan berkas' },
  terverifikasi: { siapa: 'Ketua Tim', peran: ['ketua_tim'], tugas: 'menugaskan asesor (tab Asesor), lalu memulai asesmen' },
  asesmen: { siapa: 'Asesor', peran: ASESOR, tugas: 'menilai setiap mata kuliah, lalu mengajukan ke pleno' },
  menunggu_bukti_tambahan: { siapa: 'Pemohon', peran: ['calon_rpl'], tugas: 'mengunggah bukti tambahan yang diminta asesor' },
  pleno_awal: { siapa: 'Sekretaris, lalu Ketua Tim', peran: ['sekretaris', 'ketua_tim'], tugas: 'Sekretaris membuat pleno awal; Ketua Tim menetapkan hasil dan menerbitkan berita acara (F11)' },
  penilaian_lanjutan: { siapa: 'Sekretaris, lalu Asesor', peran: ['sekretaris', ...ASESOR], tugas: 'Sekretaris menjadwalkan wawancara; asesor mengisi penilaian lanjutan (F10) lalu mengajukan ke pleno hasil' },
  pleno: { siapa: 'Sekretaris, lalu Ketua Tim', peran: ['sekretaris', 'ketua_tim'], tugas: 'Sekretaris membuat pleno hasil rekognisi; Ketua Tim menetapkan hasil dan menerbitkan berita acara (F11)' },
  hasil_disampaikan: { siapa: 'Ketua Tim, lalu Pemohon', peran: ['ketua_tim', 'calon_rpl'], tugas: 'Ketua Tim menerbitkan Surat Hasil (dan F09 untuk transfer); pemohon menyetujui hasil atau mengajukan sanggahan' },
  klarifikasi: { siapa: 'Asesor', peran: ASESOR, tugas: 'meninjau sanggahan atau catatan Komite, memperbaiki penilaian, lalu mengajukan kembali ke pleno' },
  menunggu_komite: { siapa: 'Komite RPL', peran: ['komite'], tugas: 'memeriksa hasil, lalu menyetujui atau mengembalikan' },
  dikembalikan_komite: { siapa: 'Ketua Tim', peran: ['ketua_tim'], tugas: 'menindaklanjuti catatan Komite: minta asesor menilai ulang atau kirim ulang ke Komite' },
  menunggu_sk: { siapa: 'Sekretaris, lalu Ketua STIKOM', peran: ['sekretaris', 'eksekutif'], tugas: 'Sekretaris mencatat SK dan menerbitkan lampiran F08; Ketua STIKOM menandatangani F08' },
  sk_terbit: { siapa: 'PMB, lalu BAAK', peran: ['pmb', 'baak'], tugas: 'PMB memastikan seluruh biaya lunas; BAAK menetapkan NIM' },
  selesai: { siapa: 'BAAK', peran: ['baak'], tugas: 'melaporkan ke Sistem RPL, verifikasi LLDIKTI, lalu PDDikti (menu Pelaporan)' },
}

const SELESAI_LAPOR = 'diinput_pddikti'

export function infoBerikutnya(p) {
  if (!p) return null
  if (p.status === 'selesai' && p.status_pelaporan === SELESAI_LAPOR) return null
  return BERIKUTNYA[p.status] || null
}

export function teksBerikutnya(p) {
  const b = infoBerikutnya(p)
  return b ? `Berikutnya dikerjakan oleh ${b.siapa}: ${b.tugas}.` : ''
}

// Kotak keterangan "Berikutnya". Bila status berubah selama halaman terbuka (setelah suatu aksi),
// tampilkan juga notifikasi agar pengguna tahu pekerjaan diteruskan ke siapa.
export function InfoBerikutnya({ pengajuan, role, sapaPemohon = false }) {
  const b = infoBerikutnya(pengajuan)
  const sebelum = useRef(pengajuan?.status)
  useEffect(() => {
    const kini = pengajuan?.status
    if (sebelum.current && kini && sebelum.current !== kini) {
      const t = teksBerikutnya(pengajuan)
      if (t) toast(t, { duration: 8000 })
    }
    sebelum.current = kini
  }, [pengajuan])
  if (!b) return null
  const giliran = role && (b.peran.includes(role) || (role === 'admin' && !b.peran.includes('calon_rpl')))
  const siapa = sapaPemohon && b.peran.length === 1 && b.peran[0] === 'calon_rpl' ? 'Anda' : b.siapa
  return (
    <div className={`alur-berikut${giliran ? ' alur-giliran' : ''}`} role="status">
      <ArrowRight size={15} aria-hidden="true" />
      <span><b>Berikutnya: {siapa}</b>{giliran && !sapaPemohon ? ' (giliran Anda)' : ''} · {b.tugas}</span>
    </div>
  )
}

// Untuk halaman yang memuat ulang daftar setelah aksi (komponen detail tidak bertahan):
// tampilkan notifikasi tahap berikutnya untuk status tujuan.
export function toastBerikutnya(status, tambahan) {
  const t = teksBerikutnya({ status, ...(tambahan || {}) })
  if (t) toast(t, { duration: 8000 })
}
