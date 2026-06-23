'use client'
import { useEffect, useState, useCallback, useRef } from 'react'
import { supabase } from '@/lib/supabase'

// ─── Types ────────────────────────────────────────────────────────────────────
interface Company {
  id: string; telecontact_id: string; name: string; city: string
  address_raw: string; phone_1: string; phone_2: string; phones: string
  email: string; website: string; facebook: string; instagram: string
  youtube: string; linkedin: string; ice: string; director: string
  forme_juridique: string; capital: string; annee_creation: string; rc: string
  description: string; activities: string; rating: number; review_count: number
  is_recommended: boolean; logo_url: string; source_url: string
  latitude: string; longitude: string; scraped_at: string
  rubs?: { rub: string; sector: string; domaine: string }[]
}
interface ScrapeJob {
  id: string; status: string; started_at: string; finished_at: string
  companies_upserted: number; companies_found: number; pages_crawled: number
  errors: number; rub_filter: string
}
interface Stats { total: number; phone: number; ice: number; cities: number; rubs: number }

// ─── Helpers ──────────────────────────────────────────────────────────────────
const fmt = (n: number) => (n ?? 0).toLocaleString('fr-MA')
const parseArr = (s: string) => { try { return JSON.parse(s || '[]') } catch { return [] } }
const SECTOR_COLORS: Record<string, string> = {
  'Agriculture & Agroalimentaire': 'bg-green-50 text-green-700',
  'Commerce et distribution': 'bg-blue-50 text-blue-700',
  'Santé et bien-être': 'bg-red-50 text-red-700',
  'BTP et immobilier': 'bg-orange-50 text-orange-700',
  'Services aux entreprises': 'bg-purple-50 text-purple-700',
  'Industrie': 'bg-gray-100 text-gray-700',
  'Transport et logistique': 'bg-sky-50 text-sky-700',
}
const sectorColor = (s: string) => SECTOR_COLORS[s] || 'bg-amber-50 text-amber-700'

// ─── Avatar ───────────────────────────────────────────────────────────────────
function Avatar({ name, logo }: { name: string; logo: string }) {
  const [err, setErr] = useState(false)
  const initials = name?.split(' ').slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?'
  const palette = ['#E8B84B','#3B82F6','#10B981','#8B5CF6','#F43F5E','#F97316','#06B6D4']
  const bg = palette[(name?.charCodeAt(0) ?? 0) % palette.length]
  if (logo && !err)
    return <img src={logo} alt={name} onError={() => setErr(true)}
      className="w-10 h-10 rounded-xl object-contain bg-gray-50 border border-gray-100 p-0.5 flex-shrink-0" />
  return (
    <div className="w-10 h-10 rounded-xl flex items-center justify-center text-white font-bold text-sm flex-shrink-0"
      style={{ backgroundColor: bg }}>{initials}</div>
  )
}

// ─── Rub Badge ────────────────────────────────────────────────────────────────
function RubTag({ rub, sector }: { rub: string; sector: string }) {
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${sectorColor(sector)} whitespace-nowrap`}>
      {rub}
    </span>
  )
}

// ─── Company Modal ────────────────────────────────────────────────────────────
function CompanyModal({ company, onClose }: { company: Company; onClose: () => void }) {
  const activities = parseArr(company.activities)
  const phones     = parseArr(company.phones)
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', h)
    document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', h); document.body.style.overflow = '' }
  }, [onClose])

  const Row = ({ icon, label, value, href }: { icon: string; label: string; value?: string | null; href?: string }) => {
    if (!value) return null
    return (
      <div className="flex gap-3 py-2.5 border-b border-gray-50 last:border-0 items-start">
        <span className="text-base w-5 flex-shrink-0">{icon}</span>
        <div className="min-w-0 flex-1">
          <p className="text-xs text-gray-400 mb-0.5">{label}</p>
          {href ? <a href={href} target="_blank" rel="noopener noreferrer" className="text-sm text-blue-600 hover:underline break-all">{value}</a>
               : <p className="text-sm text-gray-800 break-words">{value}</p>}
        </div>
      </div>
    )
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center" onClick={onClose}>
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" />
      <div className="relative bg-white w-full sm:max-w-lg sm:rounded-2xl rounded-t-2xl shadow-2xl max-h-[92vh] flex flex-col"
        onClick={e => e.stopPropagation()}>
        {/* Header */}
        <div className="flex items-center gap-3 px-5 py-4 border-b border-gray-100 flex-shrink-0">
          <Avatar name={company.name} logo={company.logo_url} />
          <div className="flex-1 min-w-0">
            <h2 className="font-semibold text-gray-900 text-base truncate">{company.name}</h2>
            <p className="text-sm text-gray-500">📍 {company.city || '—'}</p>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            {company.is_recommended && <span className="text-xs px-2 py-1 bg-green-50 text-green-700 rounded-full font-medium">✓ Certifié</span>}
            <button onClick={onClose} className="w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 flex items-center justify-center text-gray-500 text-sm transition">✕</button>
          </div>
        </div>

        {/* Scrollable body */}
        <div className="overflow-y-auto flex-1 px-5 py-4 space-y-4">
          {/* Rubs */}
          {company.rubs && company.rubs.length > 0 && (
            <div>
              <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">Activités / Rubriques</p>
              <div className="flex flex-wrap gap-1.5">
                {company.rubs.map((r, i) => <RubTag key={i} rub={r.rub} sector={r.sector} />)}
              </div>
            </div>
          )}

          {/* Activities from scrape */}
          {activities.length > 0 && !company.rubs?.length && (
            <div className="flex flex-wrap gap-1.5">
              {activities.map((a: string, i: number) => (
                <span key={i} className="px-2 py-0.5 bg-amber-50 text-amber-700 rounded-full text-xs font-medium">{a}</span>
              ))}
            </div>
          )}

          {/* Rating */}
          {company.rating ? (
            <div className="flex items-center gap-2">
              <div className="flex">{[1,2,3,4,5].map(i => <span key={i} className={`text-lg ${i <= company.rating ? 'text-amber-400' : 'text-gray-200'}`}>★</span>)}</div>
              <span className="text-sm text-gray-500">{company.rating}/5 · {company.review_count} avis</span>
            </div>
          ) : null}

          {/* Description */}
          {company.description && (
            <div className="bg-gray-50 rounded-xl p-3">
              <p className="text-sm text-gray-600 leading-relaxed line-clamp-3">{company.description}</p>
            </div>
          )}

          {/* Contact */}
          <div className="bg-white border border-gray-100 rounded-xl px-4 py-1">
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider pt-2 pb-1">Contact</p>
            {phones.map((p: string, i: number) => <Row key={i} icon="📞" label={`Téléphone ${phones.length > 1 ? i+1 : ''}`} value={p} href={`tel:${p}`} />)}
            <Row icon="✉️" label="Email" value={company.email} href={`mailto:${company.email}`} />
            <Row icon="🌐" label="Site web" value={company.website} href={company.website} />
            <Row icon="📍" label="Adresse" value={company.address_raw} />
          </div>

          {/* Legal */}
          <div className="bg-white border border-gray-100 rounded-xl px-4 py-1">
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider pt-2 pb-1">Informations légales</p>
            <Row icon="🏢" label="Forme juridique" value={company.forme_juridique} />
            <Row icon="💰" label="Capital" value={company.capital ? `${company.capital} MAD` : null} />
            <Row icon="📅" label="Année de création" value={company.annee_creation} />
            <Row icon="📋" label="Registre de commerce" value={company.rc} />
            <Row icon="🔢" label="ICE" value={company.ice} />
            <Row icon="👤" label="Dirigeant" value={company.director} />
          </div>

          {/* Social */}
          {(company.facebook || company.instagram || company.linkedin || company.youtube) && (
            <div className="flex flex-wrap gap-2">
              {[
                { label: 'Facebook', href: company.facebook, color: 'bg-blue-50 text-blue-700' },
                { label: 'Instagram', href: company.instagram, color: 'bg-pink-50 text-pink-700' },
                { label: 'LinkedIn', href: company.linkedin, color: 'bg-sky-50 text-sky-700' },
                { label: 'YouTube', href: company.youtube, color: 'bg-red-50 text-red-700' },
              ].filter(s => s.href).map(s => (
                <a key={s.label} href={s.href} target="_blank" rel="noopener noreferrer"
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium hover:opacity-80 transition ${s.color}`}>{s.label}</a>
              ))}
            </div>
          )}

          {/* Map link */}
          {company.latitude && company.longitude && (
            <a href={`https://www.google.com/maps?q=${company.latitude},${company.longitude}`}
              target="_blank" rel="noopener noreferrer"
              className="flex items-center gap-2 px-4 py-3 bg-gray-50 hover:bg-gray-100 rounded-xl text-sm text-gray-700 font-medium transition">
              📍 Voir sur Google Maps <span className="ml-auto text-gray-400">→</span>
            </a>
          )}

          <div className="flex items-center justify-between pb-2">
            <a href={company.source_url} target="_blank" rel="noopener noreferrer"
              className="text-xs text-gray-400 hover:text-amber-600 transition">Voir sur telecontact.ma →</a>
            <span className="text-xs text-gray-300">{company.scraped_at ? new Date(company.scraped_at).toLocaleString('fr-MA') : ''}</span>
          </div>
        </div>
      </div>
    </div>
  )
}

// ─── Main Dashboard ───────────────────────────────────────────────────────────
export default function Dashboard() {
  const [companies,  setCompanies]  = useState<Company[]>([])
  const [selected,   setSelected]   = useState<Company | null>(null)
  const [stats,      setStats]      = useState<Stats>({ total: 0, phone: 0, ice: 0, cities: 0, rubs: 0 })
  const [job,        setJob]        = useState<ScrapeJob | null>(null)
  const [search,     setSearch]     = useState('')
  const [cityFilter, setCityFilter] = useState('')
  const [page,       setPage]       = useState(0)
  const [loading,    setLoading]    = useState(false)
  const [autoRefresh,setAutoRefresh]= useState(true)
  const [lastSync,   setLastSync]   = useState<Date | null>(null)
  const [newCount,   setNewCount]   = useState(0)  // new companies since last load
  const PAGE_SIZE = 30

  // ── Fetch functions ──────────────────────────────────────────────────────
  const fetchStats = useCallback(async () => {
    const [{ count: t }, { count: p }, { count: ic }, { data: cd }, { data: rd }] = await Promise.all([
      supabase.from('companies').select('*', { count: 'exact', head: true }),
      supabase.from('companies').select('*', { count: 'exact', head: true }).not('phone_1','is',null),
      supabase.from('companies').select('*', { count: 'exact', head: true }).not('ice','is',null),
      supabase.from('companies').select('city'),
      supabase.from('company_rubs').select('nomenclature_id'),
    ])
    const uniqueRubs = new Set(rd?.map(r => r.nomenclature_id).filter(Boolean)).size
    setStats({ total: t||0, phone: p||0, ice: ic||0, cities: new Set(cd?.map(r=>r.city).filter(Boolean)).size, rubs: uniqueRubs })
  }, [])

  const fetchJob = useCallback(async () => {
    const { data } = await supabase.from('scrape_jobs').select('*').order('created_at',{ascending:false}).limit(1)
    if (data?.[0]) setJob(data[0])
  }, [])

  const fetchRubsForCompanies = useCallback(async (comps: Company[]) => {
    if (!comps.length) return comps
    const ids = comps.map(c => c.id)
    const { data } = await supabase
      .from('company_rubs')
      .select('company_id, nomenclature(rub, sector, domaine)')
      .in('company_id', ids)
    if (!data) return comps
    const rubMap: Record<string, { rub: string; sector: string; domaine: string }[]> = {}
    data.forEach((row: any) => {
      if (!rubMap[row.company_id]) rubMap[row.company_id] = []
      if (row.nomenclature) rubMap[row.company_id].push(row.nomenclature)
    })
    return comps.map(c => ({ ...c, rubs: rubMap[c.id] || [] }))
  }, [])

  const fetchCompanies = useCallback(async (silent = false) => {
    if (!silent) setLoading(true)
    let q = supabase.from('companies')
      .select('id,telecontact_id,name,city,address_raw,phone_1,phone_2,phones,email,website,facebook,instagram,youtube,linkedin,ice,director,forme_juridique,capital,annee_creation,rc,description,activities,rating,review_count,is_recommended,logo_url,source_url,latitude,longitude,scraped_at')
      .order('scraped_at',{ascending:false})
      .range(page*PAGE_SIZE,(page+1)*PAGE_SIZE-1)
    if (search)     q = q.ilike('name',`%${search}%`)
    if (cityFilter) q = q.ilike('city',`%${cityFilter}%`)
    const { data } = await q
    const withRubs = await fetchRubsForCompanies(data || [])
    setCompanies(withRubs)
    setLastSync(new Date())
    setNewCount(0)
    if (!silent) setLoading(false)
  }, [page, search, cityFilter, fetchRubsForCompanies])

  // ── Initial load ─────────────────────────────────────────────────────────
  useEffect(() => { fetchStats(); fetchJob() }, [fetchStats, fetchJob])
  useEffect(() => { fetchCompanies() }, [fetchCompanies])

  // ── Realtime ──────────────────────────────────────────────────────────────
  useEffect(() => {
    const ch = supabase.channel('live')
      .on('postgres_changes',{event:'INSERT',schema:'public',table:'companies'}, () => {
        setStats(s => ({...s, total: s.total + 1}))
        setNewCount(n => n + 1)
      }).subscribe()
    return () => { supabase.removeChannel(ch) }
  }, [])

  // ── Auto-refresh polling ──────────────────────────────────────────────────
  useEffect(() => {
    if (!autoRefresh) return
    const t1 = setInterval(fetchStats, 15000)
    const t2 = setInterval(fetchJob, 30000)
    const t3 = setInterval(() => {
      if (!search && !cityFilter) fetchCompanies(true)
    }, 20000)
    return () => { clearInterval(t1); clearInterval(t2); clearInterval(t3) }
  }, [autoRefresh, fetchStats, fetchJob, fetchCompanies, search, cityFilter])

  // ── Derived ───────────────────────────────────────────────────────────────
  const pct = job && (job.companies_found||0) > 0
    ? Math.min(100, Math.round(((job.companies_upserted||0)/(job.companies_found||1))*100)) : 0

  const timeSince = lastSync
    ? Math.floor((Date.now() - lastSync.getTime()) / 1000)
    : null

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen bg-gray-50/80">
      {/* Top bar */}
      <header className="bg-white border-b border-gray-100 sticky top-0 z-40 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 flex-shrink-0">
            <div className="w-7 h-7 rounded-lg bg-amber-400 flex items-center justify-center">
              <span className="text-white font-bold text-xs">T</span>
            </div>
            <span className="font-semibold text-gray-900 text-sm">Telecontact</span>
            <span className="text-gray-300 hidden sm:block">·</span>
            <span className="text-gray-400 text-sm hidden sm:block">Dashboard</span>
          </div>

          <div className="flex items-center gap-2">
            {/* Sync status */}
            {lastSync && (
              <span className="text-xs text-gray-400 hidden sm:block">
                Sync: {timeSince}s
              </span>
            )}

            {/* New companies pill */}
            {newCount > 0 && (
              <button onClick={() => fetchCompanies()}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-green-50 border border-green-200 rounded-full text-xs font-medium text-green-700 hover:bg-green-100 transition animate-pulse">
                +{newCount} nouvelles
              </button>
            )}

            {/* Auto-refresh toggle */}
            <button onClick={() => setAutoRefresh(r => !r)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition border ${
                autoRefresh
                  ? 'bg-green-50 text-green-700 border-green-200 hover:bg-green-100'
                  : 'bg-gray-100 text-gray-500 border-gray-200 hover:bg-gray-200'
              }`}>
              <div className={`w-1.5 h-1.5 rounded-full ${autoRefresh ? 'bg-green-500 animate-pulse' : 'bg-gray-400'}`} />
              {autoRefresh ? 'Live' : 'Manuel'}
            </button>

            {/* Manual refresh */}
            {!autoRefresh && (
              <button onClick={() => { fetchStats(); fetchJob(); fetchCompanies() }}
                className="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 rounded-lg text-xs font-medium text-gray-600 transition">
                Actualiser
              </button>
            )}

            {/* Scraping status */}
            {job?.status === 'running' && (
              <div className="hidden sm:flex items-center gap-1.5">
                <div className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse" />
                <span className="text-xs text-green-600 font-medium">Scraping</span>
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-5 space-y-4">
        {/* Stats */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { label: 'Entreprises', value: fmt(stats.total), sub: 'en base de données', color: 'text-amber-500', dot: 'bg-amber-400' },
            { label: 'Avec téléphone', value: fmt(stats.phone), sub: `${stats.total ? Math.round(stats.phone/stats.total*100) : 0}% de couverture`, color: 'text-blue-500', dot: 'bg-blue-400' },
            { label: 'Rubriques scrapées', value: `${fmt(stats.rubs)} / 1 240`, sub: `${Math.round(stats.rubs/1240*100)}% des rubriques`, color: 'text-emerald-500', dot: 'bg-emerald-400' },
            { label: 'Villes couvertes', value: fmt(stats.cities), sub: 'au Maroc', color: 'text-purple-500', dot: 'bg-purple-400' },
          ].map(({ label, value, sub, color, dot }) => (
            <div key={label} className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100 hover:shadow-md transition">
              <div className="flex items-center gap-1.5 mb-2">
                <div className={`w-1.5 h-1.5 rounded-full ${dot}`} />
                <p className="text-xs text-gray-400 font-medium">{label}</p>
              </div>
              <p className={`text-2xl font-bold ${color} leading-none`}>{value}</p>
              <p className="text-xs text-gray-400 mt-1">{sub}</p>
            </div>
          ))}
        </div>

        {/* Scrape job */}
        {job && (
          <div className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <div className={`w-2 h-2 rounded-full ${
                  job.status==='running' ? 'bg-green-500 animate-pulse' :
                  job.status==='completed' ? 'bg-green-400' : 'bg-red-400'}`} />
                <span className="text-sm font-medium text-gray-700">
                  Job de scraping — <span className={job.status==='running'?'text-green-600':job.status==='completed'?'text-green-500':'text-red-500'}>{job.status}</span>
                </span>
              </div>
              <span className="text-xs text-gray-400 bg-gray-50 px-2 py-1 rounded-lg">{job.rub_filter}</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-3">
              {[
                { l: 'Sauvegardés', v: fmt(job.companies_upserted||0), accent: true },
                { l: 'Trouvés', v: fmt(job.companies_found||0) },
                { l: 'Pages', v: fmt(job.pages_crawled||0) },
                { l: 'Erreurs', v: fmt(job.errors||0), warn: (job.errors||0) > 0 },
              ].map(({ l, v, accent, warn }) => (
                <div key={l} className={`rounded-xl p-2.5 ${accent ? 'bg-amber-50 border border-amber-100' : 'bg-gray-50'}`}>
                  <p className="text-xs text-gray-400">{l}</p>
                  <p className={`text-sm font-semibold ${accent ? 'text-amber-700' : warn ? 'text-red-500' : 'text-gray-800'}`}>{v}</p>
                </div>
              ))}
            </div>
            {job.status==='running' && (job.companies_found||0) > 0 && (
              <div>
                <div className="flex justify-between text-xs text-gray-400 mb-1.5">
                  <span>Progression</span><span className="font-medium">{pct}%</span>
                </div>
                <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                  <div className="h-full bg-gradient-to-r from-amber-400 to-amber-300 rounded-full transition-all duration-1000" style={{width:`${pct}%`}} />
                </div>
              </div>
            )}
          </div>
        )}

        {/* Search */}
        <div className="flex gap-2.5">
          <div className="relative flex-1">
            <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400">🔍</span>
            <input value={search} onChange={e=>{setSearch(e.target.value);setPage(0)}}
              placeholder="Rechercher une entreprise..."
              className="w-full bg-white border border-gray-200 rounded-xl pl-10 pr-4 py-2.5 text-sm text-gray-800 placeholder-gray-400 focus:outline-none focus:border-amber-300 focus:ring-2 focus:ring-amber-50 shadow-sm transition" />
          </div>
          <div className="relative w-40 sm:w-48">
            <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400">📍</span>
            <input value={cityFilter} onChange={e=>{setCityFilter(e.target.value);setPage(0)}}
              placeholder="Ville..."
              className="w-full bg-white border border-gray-200 rounded-xl pl-10 pr-3 py-2.5 text-sm text-gray-800 placeholder-gray-400 focus:outline-none focus:border-amber-300 focus:ring-2 focus:ring-amber-50 shadow-sm transition" />
          </div>
        </div>

        <p className="text-xs text-gray-400 font-medium">
          {loading ? '...' : `Affichage ${page*PAGE_SIZE+1}–${page*PAGE_SIZE+companies.length} entreprises`}
        </p>

        {/* Cards */}
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {Array.from({length:6}).map((_,i) => (
              <div key={i} className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100 animate-pulse">
                <div className="flex gap-3 mb-3"><div className="w-10 h-10 rounded-xl bg-gray-100 flex-shrink-0"/><div className="flex-1"><div className="h-3.5 bg-gray-100 rounded mb-2 w-3/4"/><div className="h-3 bg-gray-100 rounded w-1/2"/></div></div>
                <div className="space-y-2"><div className="h-3 bg-gray-100 rounded"/><div className="h-3 bg-gray-100 rounded w-2/3"/><div className="h-5 bg-gray-50 rounded-full w-1/2 mt-3"/></div>
              </div>
            ))}
          </div>
        ) : companies.length === 0 ? (
          <div className="bg-white rounded-2xl p-16 text-center shadow-sm border border-gray-100">
            <p className="text-5xl mb-3">🏢</p>
            <p className="text-gray-600 font-medium text-lg">Aucune entreprise trouvée</p>
            <p className="text-gray-400 text-sm mt-2">Le scraper est en cours d'exécution...</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {companies.map((c, i) => {
              const topRub = c.rubs?.[0]
              const extraRubs = (c.rubs?.length || 0) - 1
              return (
                <button key={c.id} onClick={() => setSelected(c)}
                  className={`bg-white rounded-2xl p-4 shadow-sm border text-left hover:shadow-md hover:border-amber-200 active:scale-[0.99] transition-all group ${i===0&&page===0?'border-amber-200':'border-gray-100'}`}>
                  {/* Card header */}
                  <div className="flex items-start gap-3 mb-3">
                    <Avatar name={c.name} logo={c.logo_url} />
                    <div className="flex-1 min-w-0">
                      <h3 className="font-semibold text-gray-900 text-sm leading-tight truncate group-hover:text-amber-700 transition">{c.name}</h3>
                      <p className="text-xs text-gray-400 mt-0.5 truncate">📍 {c.city||'—'}</p>
                    </div>
                    {c.is_recommended && <span className="text-green-500 text-xs flex-shrink-0">✓</span>}
                  </div>

                  {/* Info rows */}
                  <div className="space-y-1.5 mb-3">
                    {c.phone_1 && <p className="text-xs text-gray-600 flex items-center gap-1.5"><span>📞</span><span className="font-mono">{c.phone_1}</span></p>}
                    {c.ice     && <p className="text-xs text-gray-400 flex items-center gap-1.5"><span>🔢</span><span className="font-mono truncate">{c.ice}</span></p>}
                    {c.director && <p className="text-xs text-gray-400 flex items-center gap-1.5"><span>👤</span><span className="truncate">{c.director}</span></p>}
                    {c.forme_juridique && <p className="text-xs text-gray-400 flex items-center gap-1.5"><span>🏢</span><span>{c.forme_juridique}{c.annee_creation?` · ${c.annee_creation}`:''}</span></p>}
                  </div>

                  {/* Rub tags */}
                  {topRub && (
                    <div className="pt-2.5 border-t border-gray-50 flex items-center gap-1.5 flex-wrap">
                      <RubTag rub={topRub.rub} sector={topRub.sector} />
                      {extraRubs > 0 && (
                        <span className="text-xs text-gray-400 bg-gray-50 px-2 py-0.5 rounded-full">+{extraRubs}</span>
                      )}
                    </div>
                  )}
                </button>
              )
            })}
          </div>
        )}

        {/* Pagination */}
        <div className="flex items-center justify-center gap-3 pb-8">
          <button onClick={()=>setPage(p=>Math.max(0,p-1))} disabled={page===0}
            className="px-4 py-2 bg-white border border-gray-200 rounded-xl text-sm text-gray-600 font-medium disabled:opacity-30 hover:bg-gray-50 shadow-sm transition">
            ← Précédent
          </button>
          <span className="text-sm text-gray-400 font-medium">Page {page+1}</span>
          <button onClick={()=>setPage(p=>p+1)} disabled={companies.length<PAGE_SIZE}
            className="px-4 py-2 bg-white border border-gray-200 rounded-xl text-sm text-gray-600 font-medium disabled:opacity-30 hover:bg-gray-50 shadow-sm transition">
            Suivant →
          </button>
        </div>
      </main>

      {selected && <CompanyModal company={selected} onClose={()=>setSelected(null)} />}
    </div>
  )
}
