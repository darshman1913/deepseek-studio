import { useMemo, useState } from 'react'
import { Cpu, Search, Star, Check, Circle } from 'lucide-react'
import { useStore } from '../lib/store'
import { prefs, MODEL_INFO } from '../lib/prefs'
import { IconButton, Button, EmptyState } from '../components/ui'
import './lists.css'

export function Models() {
  const { status, state, setState } = useStore()
  const [q, setQ] = useState('')
  const [favs, setFavs] = useState<string[]>(prefs.getFavModels())
  const models = status?.models ?? []
  const current = state?.model

  const enriched = useMemo(() => models.map((id) => ({ id, ...(MODEL_INFO[id] ?? { label: id, note: '' }) })), [models])
  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase()
    const list = s ? enriched.filter((m) => m.id.toLowerCase().includes(s) || m.label.toLowerCase().includes(s)) : enriched
    return [...list].sort((a, b) => {
      const fa = favs.includes(a.id) ? 0 : 1, fb = favs.includes(b.id) ? 0 : 1
      if (fa !== fb) return fa - fb
      return a.label.localeCompare(b.label)
    })
  }, [enriched, q, favs])

  const setDefault = (id: string) => setState({ model: id })

  return (
    <div className="page">
      <div className="page-inner">
        <div className="page-head">
          <div><div className="page-title">Models</div><div className="page-sub">Models reported by your Venice session. The default is used for new sessions.</div></div>
        </div>

        {models.length === 0 ? (
          <div className="rows-panel"><EmptyState icon={Cpu} title="No models available" hint="Start the services and sign in to Venice to load the model list." /></div>
        ) : (
          <>
            <div className="toolbar">
              <div className="search"><Search size={15} strokeWidth={2} /><input placeholder="Search models" value={q} onChange={(e) => setQ(e.target.value)} /></div>
              <div className="toolbar-spacer" />
              <span className="lrow-meta tnum">{models.length} available</span>
            </div>
            <div className="rows-panel">
              {filtered.map((m) => {
                const isDefault = m.id === current
                const isFav = favs.includes(m.id)
                return (
                  <div className={`lrow${isDefault ? ' is-sel' : ''}`} key={m.id}>
                    <div className="lrow-ico"><Cpu size={16} strokeWidth={2} /></div>
                    <div className="lrow-body">
                      <div className="lrow-title">
                        <span className="name">{m.label}</span>
                        {m.context && <span className="tag tag-ctx">{m.context}</span>}
                        {isDefault && <span className="tag tag-default">Default</span>}
                      </div>
                      <div className="lrow-sub">{m.note ? `${m.note} · ` : ''}{m.id}</div>
                    </div>
                    <div className="lrow-actions" style={{ opacity: isFav || isDefault ? 1 : undefined }}>
                      <IconButton icon={Star} label={isFav ? 'Unfavorite' : 'Favorite'} active={isFav} onClick={() => setFavs(prefs.toggleFavModel(m.id))} />
                      {isDefault
                        ? <Button variant="subtle" icon={Check}>Default</Button>
                        : <Button variant="subtle" icon={Circle} onClick={() => setDefault(m.id)}>Set default</Button>}
                    </div>
                  </div>
                )
              })}
            </div>
            <p className="page-sub" style={{ marginTop: 'var(--s4)' }}>Context sizes shown are approximate, from known model specs. Switch the model inside a session with <code className="mono" style={{ color: 'var(--mint,var(--accent))' }}>/model venice-web,&lt;name&gt;</code>.</p>
          </>
        )}
      </div>
    </div>
  )
}
