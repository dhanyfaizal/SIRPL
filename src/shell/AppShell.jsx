/**
 * AppShell — kerangka aplikasi bersama BAAKSYS & SIRENA.
 *
 * - Desktop  (>= 768px): sidebar penuh, bisa dilipat menjadi rail ikon.
 * - Ponsel   (< 768px) : sidebar menjadi drawer dengan tombol menu & overlay.
 * - Sidebar akordeon   : kelompok menu dilipat di tempat; kelompok yang berisi
 *                        halaman aktif (dari URL) selalu terbuka.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { ChevronRight, Menu, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { findActive } from './navUtils';
import './shell.css';
import { AksesCepat } from './AksesCepat';

const MOBILE_QUERY = '(max-width: 767px)';

function useMediaQuery(query) {
  const get = () => typeof window !== 'undefined' && window.matchMedia(query).matches;
  const [matches, setMatches] = useState(get);
  useEffect(() => {
    const mql = window.matchMedia(query);
    const onChange = () => setMatches(mql.matches);
    onChange();
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, [query]);
  return matches;
}

function readPref(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}
function writePref(key, value) {
  try { localStorage.setItem(key, value); } catch { /* storage tidak tersedia */ }
}

// ── Item menu ────────────────────────────────────────────────
function LeafLink({ item, onNavigate, iconSize = 16 }) {
  const Icon = item.icon;
  return (
    <NavLink
      to={item.to}
      end={item.end !== false}
      title={item.label}
      onClick={onNavigate}
      onMouseEnter={item.onPrefetch}
      onFocus={item.onPrefetch}
      className={({ isActive }) => `shell-item${isActive ? ' active' : ''}`}
    >
      {Icon ? <Icon size={iconSize} className="shell-item-icon" aria-hidden="true" /> : null}
      <span className="shell-item-label">{item.label}</span>
      {item.badge ? <span className="shell-item-badge">{item.badge}</span> : null}
    </NavLink>
  );
}

// Badge modul = badge miliknya, atau jumlah badge angka sub-menunya.
function badgeModul(item) {
  if (item.badge) return item.badge;
  let n = 0, lebih = false;
  for (const c of item.children || []) {
    if (c.badge === '99+') lebih = true;
    else if (Number(c.badge) > 0) n += Number(c.badge);
  }
  if (lebih || n > 99) return '99+';
  return n > 0 ? n : null;
}

// ── Sidebar ──────────────────────────────────────────────────
// Kelompok menu dilipat di tempat (akordeon). Kelompok yang berisi halaman aktif selalu terbuka.
function Grup({ item, buka, aktif, rail, onAlih, onNavigate }) {
  const Icon = item.icon;
  const badge = buka && !rail ? null : badgeModul(item);
  const idIsi = `shell-grup-${item.id}`;
  return (
    <div className={`shell-grup${buka && !rail ? ' is-buka' : ''}`}>
      <button type="button" title={item.label} onClick={() => onAlih(item)}
        className={`shell-item shell-grup-btn${aktif ? ' is-aktif-grup' : ''}`}
        aria-expanded={buka && !rail} aria-controls={idIsi}>
        {Icon ? <Icon size={16} className="shell-item-icon" aria-hidden="true" /> : null}
        <span className="shell-item-label">{item.label}</span>
        {badge ? <span className="shell-item-badge">{badge}</span> : null}
        <ChevronRight size={14} className="shell-item-chev" aria-hidden="true" />
      </button>
      {buka && !rail ? (
        <div className="shell-grup-isi" id={idIsi} role="group" aria-label={item.label}>
          {item.children.map((child, i) =>
            child.section
              ? <div key={`s-${i}`} className="shell-grup-sub">{child.section}</div>
              : <LeafLink key={child.to} item={child} onNavigate={onNavigate} iconSize={15} />
          )}
        </div>
      ) : null}
    </div>
  );
}

function ShellSidebar({ nav, brand, top, footer, rail, onExpand, onNavigate }) {
  const location = useLocation();
  const active = useMemo(() => findActive(nav, location.pathname), [nav, location.pathname]);
  const aktifId = active.module?.id ?? null;
  // Pilihan buka/tutup dari pengguna; tanpa pilihan, kelompok aktif terbuka dan lainnya tertutup.
  const [pilihan, setPilihan] = useState({});
  const terbuka = (id) => (id in pilihan ? pilihan[id] : id === aktifId);

  const alih = (grup) => {
    if (rail) {
      onExpand?.();
      setPilihan((p) => ({ ...p, [grup.id]: true }));
      return;
    }
    setPilihan((p) => ({ ...p, [grup.id]: !(grup.id in p ? p[grup.id] : grup.id === aktifId) }));
  };

  return (
    <aside className="shell-sidebar" aria-label="Navigasi utama">
      <div className="shell-brand">
        {brand.logo ? <img src={brand.logo} alt="" onError={(e) => { e.currentTarget.style.display = 'none'; }} /> : null}
        <div className="shell-brand-text">
          <div className="shell-brand-name">{brand.name}</div>
          {brand.sub ? <div className="shell-brand-sub">{brand.sub}</div> : null}
        </div>
      </div>

      {top ? <div className="shell-sidebar-top">{top}</div> : null}

      <nav className="shell-nav">
        <div className="shell-panel">
          {nav.map((item, i) => {
            if (item.section) return <div key={`s-${i}`} className="shell-section">{item.section}</div>;
            if (item.children) {
              return (
                <Grup key={item.id} item={item} rail={rail} buka={terbuka(item.id)}
                  aktif={aktifId === item.id} onAlih={alih} onNavigate={onNavigate} />
              );
            }
            return <LeafLink key={item.id || item.to} item={item} onNavigate={onNavigate} />;
          })}
        </div>
      </nav>

      {footer ? <div className="shell-sidebar-footer">{footer}</div> : null}
    </aside>
  );
}

// ── Shell ────────────────────────────────────────────────────
export function AppShell({ nav, brand, sidebarTop, sidebarFooter, headerRight, storageKey = 'shell', pengajuanKe, children }) {
  const isMobile = useMediaQuery(MOBILE_QUERY);
  const location = useLocation();
  const prefKey = `${storageKey}:rail`;

  const [rail, setRail] = useState(() => {
    const saved = readPref(prefKey);
    if (saved !== null) return saved === '1';
    return typeof window !== 'undefined' && window.innerWidth < 1100;
  });
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Tutup drawer setiap pindah halaman
  useEffect(() => { setDrawerOpen(false); }, [location.pathname]);

  useEffect(() => {
    if (!drawerOpen) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setDrawerOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawerOpen]);

  const setRailPersist = useCallback((value) => {
    setRail(value);
    writePref(prefKey, value ? '1' : '0');
  }, [prefKey]);

  const toggle = () => {
    if (isMobile) setDrawerOpen((v) => !v);
    else setRailPersist(!rail);
  };

  const active = useMemo(() => findActive(nav, location.pathname), [nav, location.pathname]);
  const title = active.module
    ? { parent: active.module.label, current: active.item?.label }
    : { parent: null, current: active.item?.label };

  const cls = ['shell'];
  if (rail && !isMobile) cls.push('is-rail');
  if (drawerOpen && isMobile) cls.push('is-drawer-open');

  const ToggleIcon = isMobile ? Menu : rail ? PanelLeftOpen : PanelLeftClose;

  return (
    <div className={cls.join(' ')}>
      <ShellSidebar
        nav={nav}
        brand={brand}
        top={sidebarTop}
        footer={sidebarFooter}
        rail={rail && !isMobile}
        onExpand={() => setRailPersist(false)}
        onNavigate={() => { if (isMobile) setDrawerOpen(false); }}
      />
      {drawerOpen && isMobile ? <div className="shell-overlay" onClick={() => setDrawerOpen(false)} aria-hidden="true" /> : null}

      <div className="shell-main">
        <header className="shell-header">
          <button
            type="button"
            className="shell-icon-btn"
            onClick={toggle}
            aria-label={isMobile ? 'Buka menu' : rail ? 'Lebarkan sidebar' : 'Lipat sidebar'}
            aria-expanded={isMobile ? drawerOpen : !rail}
          >
            <ToggleIcon size={18} />
          </button>
          {title.current || title.parent ? (
            <div className="shell-header-title">
              {title.parent && title.current ? <span>{title.parent} / </span> : null}
              {title.current || title.parent}
            </div>
          ) : (
            <div className="shell-header-title">{brand.name}</div>
          )}
          <div className="shell-header-slot"><AksesCepat nav={nav} kunci={storageKey} pengajuanKe={pengajuanKe} />{headerRight}</div>
        </header>
        <main className="shell-content" id="main-content">
          {children}
        </main>
      </div>
    </div>
  );
}
