// Pembuat ZIP sederhana (metode STORE, tanpa kompresi) untuk mengunduh banyak berkas sekaligus.
// PDF dan JPG/PNG sudah terkompresi, jadi STORE hampir tidak menambah ukuran dan tidak perlu pustaka tambahan.

const TABEL_CRC = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c >>> 0
  }
  return t
})()

function crc32(buf) {
  let c = 0xffffffff
  for (let i = 0; i < buf.length; i++) c = TABEL_CRC[(c ^ buf[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function waktuDos(d) {
  const waktu = (d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2)
  const tanggal = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()
  return { waktu, tanggal }
}

// berkas: [{ nama: 'folder/berkas.pdf', data: Uint8Array }]
export function buatZip(berkas) {
  const enc = new TextEncoder()
  const { waktu, tanggal } = waktuDos(new Date())
  const bagian = []
  const pusat = []
  let offset = 0

  for (const b of berkas) {
    const nama = enc.encode(b.nama)
    const data = b.data
    const crc = crc32(data)

    const lokal = new DataView(new ArrayBuffer(30))
    lokal.setUint32(0, 0x04034b50, true)
    lokal.setUint16(4, 20, true)
    lokal.setUint16(6, 0x0800, true) // nama berkas UTF-8
    lokal.setUint16(8, 0, true)
    lokal.setUint16(10, waktu, true)
    lokal.setUint16(12, tanggal, true)
    lokal.setUint32(14, crc, true)
    lokal.setUint32(18, data.length, true)
    lokal.setUint32(22, data.length, true)
    lokal.setUint16(26, nama.length, true)
    lokal.setUint16(28, 0, true)
    bagian.push(new Uint8Array(lokal.buffer), nama, data)

    const sentral = new DataView(new ArrayBuffer(46))
    sentral.setUint32(0, 0x02014b50, true)
    sentral.setUint16(4, 20, true)
    sentral.setUint16(6, 20, true)
    sentral.setUint16(8, 0x0800, true)
    sentral.setUint16(10, 0, true)
    sentral.setUint16(12, waktu, true)
    sentral.setUint16(14, tanggal, true)
    sentral.setUint32(16, crc, true)
    sentral.setUint32(20, data.length, true)
    sentral.setUint32(24, data.length, true)
    sentral.setUint16(28, nama.length, true)
    sentral.setUint32(42, offset, true)
    pusat.push(new Uint8Array(sentral.buffer), nama)

    offset += 30 + nama.length + data.length
  }

  const ukuranPusat = pusat.reduce((a, x) => a + x.length, 0)
  const akhir = new DataView(new ArrayBuffer(22))
  akhir.setUint32(0, 0x06054b50, true)
  akhir.setUint16(8, berkas.length, true)
  akhir.setUint16(10, berkas.length, true)
  akhir.setUint32(12, ukuranPusat, true)
  akhir.setUint32(16, offset, true)

  return new Blob([...bagian, ...pusat, new Uint8Array(akhir.buffer)], { type: 'application/zip' })
}

export function simpanBlob(blob, namaBerkas) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = namaBerkas
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
}
