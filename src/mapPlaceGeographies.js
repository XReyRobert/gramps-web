import {vectorBounds} from './mapVector.js'

const OSM_TYPES = {node: 'N', way: 'W', relation: 'R'}

export function osmReference(path) {
  try {
    const url = new URL(path)
    if (
      !['https:', 'http:'].includes(url.protocol) ||
      !['www.openstreetmap.org', 'openstreetmap.org'].includes(url.host) ||
      url.username ||
      url.password
    )
      return null
    const match = url.pathname.match(/^\/(node|way|relation)\/([1-9]\d*)\/?$/)
    return match
      ? {type: match[1], id: match[2], key: `${match[1]}/${match[2]}`}
      : null
  } catch {
    return null
  }
}

export function placeOsmReference(urls = []) {
  const refs = (urls ?? []).map(url => osmReference(url.path)).filter(Boolean)
  return refs.length && refs.every(ref => ref.key === refs[0].key)
    ? refs[0]
    : null
}

export function osmLookupUrl(endpoint, ref, origin) {
  const url = new URL(endpoint, origin)
  if (
    !['https:', 'http:'].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.hostname === 'nominatim.openstreetmap.org'
  )
    return null
  url.searchParams.set('osm_ids', `${OSM_TYPES[ref.type]}${ref.id}`)
  url.searchParams.set('format', 'geojson')
  url.searchParams.set('polygon_geojson', '1')
  url.searchParams.set('addressdetails', '0')
  return url
}

const validPosition = coord =>
  Array.isArray(coord) &&
  coord.length >= 2 &&
  Number.isFinite(coord[0]) &&
  Number.isFinite(coord[1]) &&
  Math.abs(coord[0]) <= 180 &&
  Math.abs(coord[1]) <= 90

const isPolygon = feature =>
  ['Polygon', 'MultiPolygon'].includes(feature?.geometry?.type)

function horizontalSegments(rings, lat) {
  const crossings = []
  for (const ring of rings) {
    for (let i = 1; i < ring.length; i++) {
      const [x1, y1] = ring[i - 1]
      const [x2, y2] = ring[i]
      if (y1 > lat !== y2 > lat) {
        crossings.push(x1 + ((x2 - x1) * (lat - y1)) / (y2 - y1))
      }
    }
  }
  return crossings.sort((a, b) => a - b)
}

// A point on the area, including with holes or several disjoint polygons.
// This position represents the area and is never saved as a place coordinate.
function areaPosition(polygons) {
  let best = null
  let width = 0
  let fallback = null
  for (const rings of polygons) {
    const outer = rings[0]
    if (!outer?.length) continue
    fallback ??= outer[0]
    const [south, north] = outer.reduce(
      ([min, max], [, y]) => [Math.min(min, y), Math.max(max, y)],
      [Infinity, -Infinity]
    )
    for (const fraction of [0.5, 0.25, 0.75]) {
      const lat = south + fraction * (north - south)
      const crossings = horizontalSegments(rings, lat)
      for (let i = 1; i < crossings.length; i += 2) {
        const span = crossings[i] - crossings[i - 1]
        if (span > width) {
          width = span
          best = [crossings[i - 1] + span / 2, lat]
        }
      }
    }
  }
  return best ?? fallback
}

function areaFromFeatures(features, key, mediaHandle) {
  const shapes = features.filter(isPolygon)
  if (!shapes.length) return null
  const polygons = shapes.flatMap(({geometry}) =>
    geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates
  )
  if (
    !polygons.length ||
    !polygons.every(
      polygon =>
        Array.isArray(polygon) &&
        polygon.length &&
        polygon.every(
          ring =>
            Array.isArray(ring) &&
            ring.length >= 4 &&
            ring.every(validPosition) &&
            ring[0][0] === ring.at(-1)[0] &&
            ring[0][1] === ring.at(-1)[1]
        )
    )
  )
    return null
  return {
    key,
    mediaHandle,
    kind: 'area',
    shapes,
    bounds: vectorBounds([{features: shapes}]),
    position: areaPosition(polygons),
  }
}

export function geographyFromLookup(data, ref) {
  if (data?.type !== 'FeatureCollection' || !Array.isArray(data.features))
    return null
  const features = data.features.filter(
    feature =>
      feature?.properties?.osm_type === ref.type &&
      String(feature.properties.osm_id) === ref.id
  )
  if (features.length !== 1) return null
  const [feature] = features
  const {geometry} = feature
  if (ref.type === 'node') {
    return geometry?.type === 'Point' && validPosition(geometry.coordinates)
      ? {key: ref.key, kind: 'point', position: geometry.coordinates}
      : null
  }
  return areaFromFeatures(features, ref.key)
}

export function geographyFromMedia(data, handle, ref) {
  const features = data?.features ?? []
  // An attached map may document a route or an unrelated overlay. Recognize
  // the public OSM source carried by communal files before using it as a place.
  const sourced = features.filter(feature => {
    const source = osmReference(feature?.properties?.source_url)
    return source && source.type !== 'node' && (!ref || source.key === ref.key)
  })
  const source = osmReference(sourced[0]?.properties?.source_url)
  if (
    !source ||
    sourced.some(f => osmReference(f.properties.source_url).key !== source.key)
  )
    return null
  return areaFromFeatures(sourced, source.key, handle)
}

export function exactPlacePosition(place) {
  const lat = parseFloat(place?.profile?.lat)
  const lng = parseFloat(place?.profile?.long)
  return validPosition([lng, lat]) && (lat !== 0 || lng !== 0)
    ? [lng, lat]
    : null
}

export function solePlaceParent(place) {
  const handles = new Set(
    (place?.placeref_list ?? []).map(ref => ref.ref).filter(Boolean)
  )
  return handles.size === 1 ? [...handles][0] : null
}

export function* placeParents(handle, places) {
  const seen = new Set([handle])
  let current = handle
  while (true) {
    const parent = solePlaceParent(places.get(current))
    if (!parent || seen.has(parent)) return
    seen.add(parent)
    yield parent
    current = parent
  }
}

// A parent point does not locate a child. Only an enclosing area is usable.
export function selectionLookupHandle(handle, records) {
  if (!handle) return null
  if (placeOsmReference(records.get(handle)?.urls)) return handle
  for (const parent of placeParents(handle, records)) {
    const ref = placeOsmReference(records.get(parent)?.urls)
    if (ref && ref.type !== 'node') return parent
  }
  return null
}

export function resolvedPlaceGeography(handle, records, geographies) {
  const own = geographies.get(handle)
  if (own) return own
  for (const parent of placeParents(handle, records)) {
    const area = geographies.get(parent)
    if (area?.kind === 'area') return area
  }
  return null
}

export function placeGeographyGroups({
  places,
  filtered,
  records,
  geographies,
  eventsByPlace,
  filteredEvents,
  filtersActive,
  selection,
}) {
  const byHandle = new Map(places.map(place => [place.handle, place]))
  const groups = new Map()
  for (const place of filtered) {
    let representative = place
    const point = exactPlacePosition(place)
    let geometry = geographies.get(place.handle)
    if (!point && !geometry) {
      for (const parent of placeParents(place.handle, records)) {
        if (byHandle.has(parent) && geographies.get(parent)?.kind === 'area') {
          representative = byHandle.get(parent)
          geometry = geographies.get(parent)
          break
        }
      }
    }
    if (!point && !geometry) continue
    const key = point ? place.handle : geometry.key
    const group = groups.get(key) ?? {
      place: representative,
      point,
      geometry,
      eventHandles: new Set(),
      places: new Set(),
    }
    if (representative.handle === selection) group.place = representative
    group.places.add(place.handle)
    const events =
      filteredEvents.get(place.handle) ??
      (filtersActive
        ? []
        : (eventsByPlace.get(place.handle) ?? []).map(event => event.handle))
    for (const event of events) group.eventHandles.add(event)
    groups.set(key, group)
  }
  return [...groups.values()]
}

export function areaAtZoom(bounds, zoom, viewport) {
  if (!bounds || zoom < 9) return false
  const [[west, south], [east, north]] = bounds
  if (
    viewport &&
    (north < viewport.south ||
      south > viewport.north ||
      (viewport.west <= viewport.east &&
        (west > viewport.east || east < viewport.west)))
  )
    return false
  // Convert the longest side to approximately the map's CSS pixel size.
  const lat = (((south + north) / 2) * Math.PI) / 180
  const degrees = Math.max(
    east - west,
    (north - south) / Math.max(0.1, Math.cos(lat))
  )
  return (degrees / 360) * 512 * 2 ** zoom >= 48
}
