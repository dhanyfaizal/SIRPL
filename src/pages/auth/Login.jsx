import { useState, useEffect, useRef } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useAuth } from '../../contexts/AuthContext'
import { isMock } from '../../lib/supabase'
import { Eye, EyeOff } from 'lucide-react'
import { PanelGambar, useTampilanLogin } from './PanelLogin'
import './login.css'

const ERROR_MESSAGES = {
  domain_not_allowed: 'Email Anda tidak terdaftar dalam domain institusi yang diizinkan.',
  callback_failed: 'Gagal menyelesaikan proses login. Silakan coba lagi.',
  unexpected: 'Terjadi kesalahan tak terduga. Silakan coba lagi.',
}

function GoogleIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
      <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
      <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
      <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
    </svg>
  )
}

export default function Login() {
  const { signInWithGoogle, signInMock, signInWithEmail } = useAuth()
  const [searchParams] = useSearchParams()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  // Real Email & Password state
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [lihatSandi, setLihatSandi] = useState(false)

  // Turnstile state & refs
  const [turnstileToken, setTurnstileToken] = useState(null)
  const turnstileRef = useRef(null)
  const widgetIdRef = useRef(null)
  const siteKey = import.meta.env.VITE_CLOUDFLARE_TURNSTILE_SITE_KEY

  useEffect(() => {
    if (isMock || !siteKey) return

    let widgetId = null

    const renderWidget = () => {
      if (window.turnstile && turnstileRef.current) {
        try {
          widgetId = window.turnstile.render(turnstileRef.current, {
            sitekey: siteKey,
            callback: (token) => {
              setTurnstileToken(token)
            },
            'expired-callback': () => {
              setTurnstileToken(null)
            },
            'error-callback': () => {
              setTurnstileToken(null)
            },
          })
          widgetIdRef.current = widgetId
        } catch (e) {
          console.error('Failed to render Turnstile widget:', e)
        }
      }
    }

    if (window.turnstile) {
      renderWidget()
    } else {
      const interval = setInterval(() => {
        if (window.turnstile) {
          renderWidget()
          clearInterval(interval)
        }
      }, 500)
      return () => clearInterval(interval)
    }

    return () => {
      if (widgetId !== null && window.turnstile) {
        try {
          window.turnstile.remove(widgetId)
        } catch (e) {
          console.error('Failed to remove Turnstile widget:', e)
        }
      }
    }
  }, [isMock, siteKey])

  // Mock states
  const [mockRole, setMockRole] = useState('calon_rpl')
  const [mockName, setMockName] = useState('Calon Mahasiswa')

  const urlError = searchParams.get('error')
  const urlEmail = searchParams.get('email')
  const displayError = error ?? (urlError ? (ERROR_MESSAGES[urlError] ?? 'Terjadi kesalahan.') : null)
  const errorDetail = urlError === 'domain_not_allowed' && urlEmail
    ? `Email yang digunakan: ${decodeURIComponent(urlEmail)}`
    : null

  async function handleLogin() {
    setError(null)
    setLoading(true)
    try {
      await signInWithGoogle()
    } catch (err) {
      setError(err.message || 'Terjadi kesalahan. Silakan coba lagi.')
      setLoading(false)
    }
  }

  async function handleEmailLogin(e) {
    if (e) e.preventDefault()
    if (!email.trim() || !password.trim()) {
      setError('Email dan password wajib diisi.')
      return
    }

    if (!isMock && siteKey && !turnstileToken) {
      setError('Silakan selesaikan verifikasi keamanan (Cloudflare Turnstile).')
      return
    }

    setError(null)
    setLoading(true)
    try {
      const { error: signInError } = await signInWithEmail(email.trim(), password, turnstileToken)
      if (signInError) throw signInError
    } catch (err) {
      setError(err.message || 'Gagal login. Periksa kembali email dan password Anda.')
      setLoading(false)
      if (window.turnstile && widgetIdRef.current !== null) {
        try {
          window.turnstile.reset(widgetIdRef.current)
          setTurnstileToken(null)
        } catch (e) {
          console.error('Failed to reset Turnstile widget:', e)
        }
      }
    }
  }

  const handleMockRoleChange = (roleVal) => {
    setMockRole(roleVal)
    if (roleVal === 'calon_rpl') setMockName('Calon Mahasiswa')
    else if (roleVal === 'pmb') setMockName('PMB Officer')
    else if (roleVal === 'baak') setMockName('BAAK Officer')
    else if (roleVal === 'kaprodi_si') setMockName('Ka. Prodi SI')
    else if (roleVal === 'kaprodi_ti') setMockName('Ka. Prodi TI')
    else if (roleVal === 'kaprodi_dkv') setMockName('Ka. Prodi DKV')
    else if (roleVal === 'kaprodi_ka') setMockName('Ka. Prodi KA')
    else if (roleVal === 'asessor') setMockName('Asessor RPL')
    else if (roleVal === 'admin') setMockName('Admin SIRPL')
    else if (roleVal === 'eksekutif') setMockName('Rektor STIKOM')
  }

  async function handleMockLogin() {
    setError(null)
    setLoading(true)
    try {
      await signInMock(mockRole, mockName)
    } catch (err) {
      setError(err.message || 'Gagal simulasi login')
      setLoading(false)
    }
  }

  const tampilan = useTampilanLogin()
  const putar = <span className="lg-putar" aria-hidden="true" />

  return (
    <div className="lg-root">
      <PanelGambar atur={tampilan} />

      <main className="lg-kanan">
        <div className="lg-form">
          <div className="lg-kepala">
            <span className="lg-merek">SIRPL</span>
            <h1>Masuk ke akun Anda</h1>
            <p>{isMock ? 'Mode simulasi: pilih peran untuk masuk.' : 'Calon mahasiswa RPL mendaftar dan masuk dengan akun Google.'}</p>
          </div>

          {displayError ? (
            <div className="lg-galat" role="alert">
              <svg style={{ marginTop: 1, flexShrink: 0 }} width="14" height="14" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
              </svg>
              <div>
                <span>{displayError}</span>
                {errorDetail ? <p>{errorDetail}</p> : null}
              </div>
            </div>
          ) : null}

          {isMock ? (
            <div className="lg-isian">
              <div className="lg-mock">
                <strong>Mode simulasi aktif</strong>
                Aplikasi berjalan tanpa koneksi basis data. Pilih peran simulasi di bawah untuk masuk.
              </div>
              <label className="lg-bidang">Peran simulasi
                <select value={mockRole} onChange={(e) => handleMockRoleChange(e.target.value)} className="lg-input">
                  <option value="calon_rpl">Calon Pendaftar RPL</option>
                  <option value="pmb">PMB Officer</option>
                  <option value="baak">BAAK Officer</option>
                  <option value="kaprodi_ti">Ka. Prodi TI</option>
                  <option value="kaprodi_si">Ka. Prodi SI</option>
                  <option value="kaprodi_dkv">Ka. Prodi DKV</option>
                  <option value="kaprodi_ka">Ka. Prodi KA</option>
                  <option value="asessor">Asessor RPL</option>
                  <option value="admin">Admin SIRPL</option>
                  <option value="eksekutif">Pimpinan (Rektor/Dekan)</option>
                </select>
              </label>
              <label className="lg-bidang">Nama lengkap simulasi
                <input type="text" value={mockName} onChange={(e) => setMockName(e.target.value)} className="lg-input" placeholder="Nama lengkap" required />
              </label>
              <button id="btn-login-mock" type="button" className="lg-tombol lg-utama" onClick={handleMockLogin} disabled={loading}>
                {loading ? putar : null}<span>{loading ? 'Masuk...' : 'Masuk ke sistem'}</span>
              </button>
            </div>
          ) : (
            <>
              <button type="button" id="btn-login-google" className="lg-tombol lg-google" onClick={handleLogin} disabled={loading}>
                {loading ? putar : <GoogleIcon />}<span>{loading ? 'Mengalihkan...' : 'Masuk dengan Google'}</span>
              </button>

              <div className="lg-pemisah">atau masuk sebagai staf</div>

              <form onSubmit={handleEmailLogin} className="lg-isian">
                <label className="lg-bidang">Email
                  <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nama@email.com"
                    className="lg-input" autoComplete="username" required />
                </label>
                <div className="lg-bidang">
                  <label htmlFor="lg-sandi">Kata sandi</label>
                  <div className="lg-sandi">
                    <input id="lg-sandi" type={lihatSandi ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)}
                      placeholder="Kata sandi" className="lg-input" autoComplete="current-password" required />
                    <button type="button" className="lg-lihat" onClick={() => setLihatSandi((v) => !v)}
                      aria-label={lihatSandi ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}>
                      {lihatSandi ? <EyeOff size={17} /> : <Eye size={17} />}
                    </button>
                  </div>
                </div>

                {siteKey ? <div ref={turnstileRef} className="lg-turnstile" /> : null}

                <button type="submit" className="lg-tombol lg-utama" disabled={loading}>
                  {loading ? putar : null}<span>{loading ? 'Masuk...' : 'Masuk'}</span>
                </button>
              </form>
            </>
          )}

          <p className="lg-catatan">Akun staf dibuat oleh Admin. Hubungi Admin bila Anda tidak dapat masuk.</p>
          <p className="lg-hak">© {new Date().getFullYear()} STIKOM Yos Sudarso · SIRPL</p>
        </div>
      </main>
    </div>
  )
}
