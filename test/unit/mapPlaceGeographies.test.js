import {describe, expect, it, vi} from 'vitest'
import {
  areaAtZoom,
  geographyFromLookup,
  geographyFromMedia,
  osmLookupUrl,
  osmReference,
  placeGeographyGroups,
  selectionLookupHandle,
  resolvedPlaceGeography,
  placeOsmReference,
} from '../../src/mapPlaceGeographies.js'
import {MapPlaceGeographiesController} from '../../src/mapPlaceGeographiesController.js'
import {GrampsjsPlace} from '../../src/components/GrampsjsPlace.js'

const relation = osmReference('https://www.openstreetmap.org/relation/84754')
const node = osmReference('https://www.openstreetmap.org/node/26692008')
const ring = [
  [5, 44],
  [5.2, 44],
  [5.2, 44.2],
  [5, 44.2],
  [5, 44],
]
const hole = [
  [5.08, 44.04],
  [5.12, 44.04],
  [5.12, 44.16],
  [5.08, 44.16],
  [5.08, 44.04],
]
const polygon = {type: 'Polygon', coordinates: [ring, hole]}
const collection = (ref, geometry) => ({
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      properties: {osm_type: ref.type, osm_id: Number(ref.id)},
      geometry,
    },
  ],
})

const place = (handle, lat = 0, long = 0) => ({
  handle,
  profile: {name: handle, lat, long},
})

describe('map place geographies', () => {
  it('opens the map from a child using the enclosing place embedded in its record', async () => {
    const child = {
      handle: 'child',
      placeref_list: [{ref: 'town'}],
      extended: {
        places: [
          {
            handle: 'town',
            urls: [{path: 'https://www.openstreetmap.org/relation/84754'}],
          },
        ],
      },
    }
    const view = new GrampsjsPlace()
    view.data = child
    view.appState = {apiGet: vi.fn()}
    await view._checkTerritorialMap(child)
    expect(view._territorialMap).toBe(true)
    expect(view.appState.apiGet).not.toHaveBeenCalled()
  })

  it('builds the Lookup request from the native reference and checks the returned identity', () => {
    const url = osmLookupUrl('/lookup', relation, 'https://gramps.test/map')
    expect(url.toString()).toBe(
      'https://gramps.test/lookup?osm_ids=R84754&format=geojson&polygon_geojson=1&addressdetails=0'
    )
    expect(
      osmLookupUrl(
        'https://nominatim.openstreetmap.org/lookup',
        relation,
        'https://gramps.test/map'
      )
    ).toBeNull()
    expect(
      osmReference('https://www.openstreetmap.org.other.test/relation/84754')
    ).toBeNull()
    expect(
      placeOsmReference([
        {path: 'https://openstreetmap.org/relation/84754'},
        {path: 'https://openstreetmap.org/relation/12'},
      ])
    ).toBeNull()
    expect(geographyFromLookup(collection(node, polygon), relation)).toBeNull()
    expect(
      geographyFromLookup(
        collection(node, {type: 'Point', coordinates: [5, 44]}),
        node
      )
    ).toMatchObject({kind: 'point', position: [5, 44]})
  })

  it('uses a representative position outside the hole and switches to the outline on zoom', () => {
    const area = geographyFromLookup(collection(relation, polygon), relation)
    expect(area.kind).toBe('area')
    const [lon, lat] = area.position
    expect(lon).toBeGreaterThan(5)
    expect(lon).toBeLessThan(5.2)
    expect(lat).toBeGreaterThan(44)
    expect(lat).toBeLessThan(44.2)
    expect(lon < 5.08 || lon > 5.12 || lat < 44.04 || lat > 44.16).toBe(true)
    expect(areaAtZoom(area.bounds, 6)).toBe(false)
    expect(areaAtZoom(area.bounds, 12)).toBe(true)
    expect(
      areaAtZoom(area.bounds, 12, {west: 1, east: 2, south: 30, north: 36})
    ).toBe(false)
  })

  it('accepts a sourced polygon attachment and keeps unrelated map files independent', () => {
    const attached = collection(relation, polygon)
    expect(geographyFromMedia(attached, 'M1', relation)).toBeNull()
    attached.features[0].properties.source_url =
      'https://www.openstreetmap.org/relation/84754'
    expect(geographyFromMedia(attached, 'M1', null)).toMatchObject({
      key: 'relation/84754',
      mediaHandle: 'M1',
    })
    expect(geographyFromMedia(attached, 'M1', node)).toBeNull()
  })

  it('groups aliases and filtered events of an unlocated child under the area without creating a point', () => {
    const parent = place('P1')
    const alias = place('P2')
    const child = place('P3')
    const ambiguous = place('P4')
    const precise = place('P5', 44.1, 5.1)
    const area = geographyFromLookup(collection(relation, polygon), relation)
    const groups = placeGeographyGroups({
      places: [parent, alias, child, ambiguous, precise],
      filtered: [alias, child, ambiguous, precise],
      records: new Map([
        ['P3', {placeref_list: [{ref: 'P1'}]}],
        ['P4', {placeref_list: [{ref: 'P1'}, {ref: 'P2'}]}],
      ]),
      geographies: new Map([
        ['P1', area],
        ['P2', area],
      ]),
      eventsByPlace: new Map([['P3', [{handle: 'not-matching'}]]]),
      filteredEvents: new Map([
        ['P2', ['E2']],
        ['P3', ['E3']],
        ['P4', ['E4']],
        ['P5', ['E5']],
      ]),
      filtersActive: true,
      selection: 'P1',
    })
    expect(groups).toHaveLength(2)
    expect(groups[0]).toMatchObject({
      place: parent,
      geometry: area,
      point: null,
      places: new Set(['P2', 'P3']),
      eventHandles: new Set(['E2', 'E3']),
    })
    expect(groups[1]).toMatchObject({
      place: precise,
      point: [5.1, 44.1],
      eventHandles: new Set(['E5']),
    })
  })

  it('resolves and fits the nearest area without borrowing a parent point', () => {
    const records = new Map([
      ['site', {placeref_list: [{ref: 'point'}]}],
      [
        'point',
        {
          urls: [{path: 'https://openstreetmap.org/node/1'}],
          placeref_list: [{ref: 'city'}],
        },
      ],
      ['city', {urls: [{path: 'https://openstreetmap.org/relation/2'}]}],
    ])
    const areas = new Map([
      ['point', {kind: 'point'}],
      ['city', {kind: 'area'}],
    ])
    expect(selectionLookupHandle('site', records)).toBe('city')
    expect(resolvedPlaceGeography('site', records, areas)).toBe(
      areas.get('city')
    )
    records.get('site').placeref_list.push({ref: 'other'})
    expect(selectionLookupHandle('site', records)).toBe(null)
    expect(resolvedPlaceGeography('site', records, areas)).toBe(null)
  })

  it('only queries a selection with the public-proxy mode and reuses the geometry across aliases', async () => {
    const config = window.grampsjsConfig
    window.grampsjsConfig = {
      mapOsmLookupUrl: '/lookup',
      mapOsmLookupOnSelection: true,
    }
    const path = 'https://www.openstreetmap.org/relation/84754'
    const records = [
      ...['P1', 'P2'].map(handle => ({handle, urls: [{path}]})),
      {handle: 'child', placeref_list: [{ref: 'P1'}]},
    ]
    const fetchGeometry = vi.fn(async () => ({
      ok: true,
      json: async () => collection(relation, polygon),
    }))
    vi.stubGlobal('fetch', fetchGeometry)
    const controller = new MapPlaceGeographiesController({
      addController() {},
      requestUpdate() {},
      appState: {
        apiGet: async url => ({
          data: url.startsWith('/api/places/') ? records : [],
        }),
      },
    })
    try {
      controller.setPlaces(['P1', 'P2'])
      await controller.refresh()
      expect(fetchGeometry).not.toHaveBeenCalled()
      controller.setPlaces(['P1', 'P2'], null, true)
      expect(fetchGeometry).not.toHaveBeenCalled()
      controller.setPlaces(['P1', 'P2', 'child'], 'child')
      await vi.waitFor(() =>
        expect(controller.geographies.get('P1')?.kind).toBe('area')
      )
      controller.setPlaces(['P1', 'P2'], 'P2')
      await vi.waitFor(() =>
        expect(controller.geographies.get('P2')?.kind).toBe('area')
      )
      expect(fetchGeometry).toHaveBeenCalledTimes(1)
    } finally {
      controller.hostDisconnected()
      window.grampsjsConfig = config
      vi.unstubAllGlobals()
    }
  })
})
