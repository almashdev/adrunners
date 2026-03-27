'use client'

import { useState } from 'react'

type Zone = { id: string; name: string; description: string | null; city: string | null; active: boolean }
type ZoneMap = { id: string; zone_id: string; file_url: string; file_type: string; label: string | null; uploaded_at: string }

export default function ZoneManager({ zones: initial, maps: initialMaps }: { zones: Zone[]; maps: ZoneMap[] }) {
  const [zones, setZones] = useState<Zone[]>(initial)
  const [maps, setMaps] = useState<ZoneMap[]>(initialMaps)
  const [newZone, setNewZone] = useState({ name: '', description: '', city: '' })
  const [selectedZone, setSelectedZone] = useState<string>('')
  const [mapLabel, setMapLabel] = useState('')
  const [mapFile, setMapFile] = useState<File | null>(null)
  const [uploading, setUploading] = useState(false)

  const addZone = async () => {
    const res = await fetch('/api/admin/zones', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newZone),
    })
    if (res.ok) {
      const z = await res.json()
      setZones((prev) => [...prev, z])
      setNewZone({ name: '', description: '', city: '' })
    }
  }

  const toggleActive = async (zone: Zone) => {
    const res = await fetch(`/api/admin/zones/${zone.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ active: !zone.active }),
    })
    if (res.ok) {
      const updated = await res.json()
      setZones((prev) => prev.map((z) => (z.id === zone.id ? updated : z)))
    }
  }

  const uploadMap = async () => {
    if (!mapFile || !selectedZone) return
    setUploading(true)
    const fd = new FormData()
    fd.append('file', mapFile)
    fd.append('zone_id', selectedZone)
    if (mapLabel) fd.append('label', mapLabel)

    const res = await fetch('/api/admin/zone-maps', { method: 'POST', body: fd })
    if (res.ok) {
      const map = await res.json()
      setMaps((prev) => [map, ...prev])
      setMapFile(null)
      setMapLabel('')
    }
    setUploading(false)
  }

  const deleteMap = async (id: string) => {
    if (!confirm('Delete this map?')) return
    await fetch(`/api/admin/zone-maps?id=${id}`, { method: 'DELETE' })
    setMaps((prev) => prev.filter((m) => m.id !== id))
  }

  return (
    <div className="space-y-6">
      {/* Add Zone */}
      <div className="rounded-xl border border-border bg-white p-6">
        <h2 className="mb-4 font-display text-base font-bold text-black">Add Zone</h2>
        <div className="flex flex-wrap gap-3">
          {[
            { placeholder: 'Zone name*', key: 'name' },
            { placeholder: 'Description', key: 'description' },
            { placeholder: 'City', key: 'city' },
          ].map(({ placeholder, key }) => (
            <input key={key} placeholder={placeholder}
              value={newZone[key as keyof typeof newZone]}
              onChange={(e) => setNewZone({ ...newZone, [key]: e.target.value })}
              className="rounded-lg border border-border bg-cream px-3 py-2 text-sm focus:border-orange focus:outline-none" />
          ))}
          <button onClick={addZone} disabled={!newZone.name}
            className="rounded-lg bg-black px-4 py-2 text-sm font-semibold text-white transition hover:bg-orange disabled:opacity-50">
            Add Zone
          </button>
        </div>
      </div>

      {/* Zones list */}
      <div className="overflow-hidden rounded-xl border border-border bg-white">
        <table className="w-full text-sm">
          <thead className="border-b border-border bg-cream">
            <tr>
              {['Name', 'City', 'Description', 'Status', ''].map((h) => (
                <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-mid">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {zones.map((z) => (
              <tr key={z.id} className="border-b border-border last:border-0 hover:bg-cream/50">
                <td className="px-4 py-3 font-medium">{z.name}</td>
                <td className="px-4 py-3 text-mid">{z.city ?? '-'}</td>
                <td className="px-4 py-3 text-mid">{z.description ?? '-'}</td>
                <td className="px-4 py-3">
                  <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${z.active ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
                    {z.active ? 'Active' : 'Inactive'}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <button onClick={() => toggleActive(z)}
                    className="text-xs text-orange hover:underline">
                    {z.active ? 'Deactivate' : 'Activate'}
                  </button>
                </td>
              </tr>
            ))}
            {zones.length === 0 && (
              <tr><td colSpan={5} className="px-4 py-10 text-center text-mid">No zones yet.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Upload Map */}
      <div className="rounded-xl border border-border bg-white p-6">
        <h2 className="mb-4 font-display text-base font-bold text-black">Upload Zone Map</h2>
        <div className="flex flex-wrap gap-3">
          <select value={selectedZone} onChange={(e) => setSelectedZone(e.target.value)}
            className="rounded-lg border border-border bg-cream px-3 py-2 text-sm focus:border-orange focus:outline-none">
            <option value="">Select zone</option>
            {zones.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}
          </select>
          <input placeholder="Map label (e.g. Q1 2026)"
            value={mapLabel} onChange={(e) => setMapLabel(e.target.value)}
            className="rounded-lg border border-border bg-cream px-3 py-2 text-sm focus:border-orange focus:outline-none" />
          <input type="file" accept="image/*,.pdf"
            onChange={(e) => setMapFile(e.target.files?.[0] ?? null)}
            className="text-sm text-mid" />
          <button onClick={uploadMap} disabled={uploading || !mapFile || !selectedZone}
            className="rounded-lg bg-black px-4 py-2 text-sm font-semibold text-white transition hover:bg-orange disabled:opacity-50">
            {uploading ? 'Uploading...' : 'Upload'}
          </button>
        </div>
      </div>

      {/* Maps list */}
      <div className="overflow-hidden rounded-xl border border-border bg-white">
        <table className="w-full text-sm">
          <thead className="border-b border-border bg-cream">
            <tr>
              {['Zone ID', 'Label', 'Type', 'Uploaded', ''].map((h) => (
                <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-mid">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {maps.map((m) => (
              <tr key={m.id} className="border-b border-border last:border-0 hover:bg-cream/50">
                <td className="px-4 py-3 font-mono text-xs text-mid">{m.zone_id.slice(0, 8)}…</td>
                <td className="px-4 py-3">{m.label ?? '-'}</td>
                <td className="px-4 py-3 capitalize">{m.file_type}</td>
                <td className="px-4 py-3 text-mid">{new Date(m.uploaded_at).toLocaleDateString('en-CA')}</td>
                <td className="px-4 py-3">
                  <button onClick={() => deleteMap(m.id)} className="text-xs text-red-500 hover:underline">Delete</button>
                </td>
              </tr>
            ))}
            {maps.length === 0 && (
              <tr><td colSpan={5} className="px-4 py-10 text-center text-mid">No maps uploaded.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
