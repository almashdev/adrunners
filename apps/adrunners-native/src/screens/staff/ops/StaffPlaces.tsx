import { useRef, useState } from 'react';
import { View } from 'react-native';
import { go } from '../../../nav';
import { Button, P, Sheet } from '../../../ui';
import { space } from '../../../theme';
import type { RouteProps } from '../../registry';
import { StaffForm } from '../StaffForm';
import { StaffGate } from '../StaffGate';
import { StaffList } from '../StaffList';
import { staffApi } from '../session';

interface Place { slug: string; name: string; kind: string; region: string; area_id: string | null; area: string | null; population: number | null; lat: number | null; lng: number | null; facts_source: string | null }
interface Places { scope: string; counts: { all: number; in_scope: number; served: number; with_facts: number }; areas: Array<{ id: string; name: string }>; places: Place[] }

/** /staff/places: the places behind the search pages. Every role reads; an Admin links a delivery area and records sourced figures. */
export function StaffPlaces({ path }: RouteProps) {
  void path;
  const meta = useRef<Omit<Places, 'places'> | null>(null);
  const [open, setOpen] = useState<Place | null>(null);
  const [bump, setBump] = useState(0);
  const load = async () => { const r = await staffApi.read<Places>('places'); if (r.ok) { meta.current = r.data; return { ok: true as const, data: r.data.places }; } return r; };
  return (
    <StaffGate path="/staff/places">{(me) => (
      <>
        <StaffList<Place> key={bump} title="Places" keepOrder topics={['seo']} load={load} rowKey={(p) => p.slug}
          sub="A page for a place without a delivery area asks visitors if they want a run there. A page with a delivery area shows that area's runs and prices. Neither is listed in search until the place has a population and coordinates with their source named."
          row={(p) => ({ title: p.name, detail: `${p.kind}, ${p.region}. ${p.area ?? 'No run here yet'}. ${p.facts_source ? `${p.population?.toLocaleString('en-CA') ?? ''} people (${p.facts_source})` : 'No figures yet'}` })}
          onOpen={setOpen} empty={{ title: 'No places yet' }} />
        <Sheet open={open !== null} onClose={() => setOpen(null)} title={open?.name ?? ''}>
          {open ? (
            <View style={{ gap: space.m }}>
              <P quiet>{`${open.kind}, ${open.region}. ${meta.current ? `${meta.current.counts.all} on the list, ${meta.current.counts.in_scope} in scope, ${meta.current.counts.served} with a delivery area, ${meta.current.counts.with_facts} with sourced figures.` : ''}`}</P>
              <Button kind="quiet" title="Open the place page" onPress={() => { setOpen(null); go(`/distribution/door-hangers/${open.slug}`); }} />
              {me.role === 'admin' ? (
                <>
                  <StaffForm action="place_set" send="Save the delivery area" extra={{ slug: open.slug }} initial={{ area_id: open.area_id ?? '' }} onDone={() => setBump((b) => b + 1)}
                    fields={[{ name: 'area_id', label: 'Delivery area (empty: no run here yet)', kind: 'select', options: (meta.current?.areas ?? []).map((a) => ({ value: a.id, label: a.name })) }]} />
                  <StaffForm action="place_set" send="Save the figures" extra={{ slug: open.slug }} onDone={() => setBump((b) => b + 1)}
                    initial={{ population: open.population === null ? '' : String(open.population), lat: open.lat === null ? '' : String(open.lat), lng: open.lng === null ? '' : String(open.lng), facts_source: open.facts_source ?? '' }}
                    fields={[{ name: 'population', label: 'Population', kind: 'number' }, { name: 'lat', label: 'Latitude', kind: 'number' }, { name: 'lng', label: 'Longitude', kind: 'number' }, { name: 'facts_source', label: 'Source, for example Statistics Canada, 2021 Census', max: 200 }]} />
                </>) : <P quiet>An Admin links delivery areas and records the figures.</P>}
            </View>) : null}
        </Sheet>
      </>)}
    </StaffGate>
  );
}
