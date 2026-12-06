import {fetchVector, vectorFormat} from './mapVector.js'
import {
  geographyFromLookup,
  geographyFromMedia,
  osmLookupUrl,
  placeOsmReference,
  placeParents,
  selectionLookupHandle,
} from './mapPlaceGeographies.js'

const MAX_IN_FLIGHT = 4

export class MapPlaceGeographiesController {
  constructor(host, onResolved, onIdle) {
    this.host = host
    this.onResolved = onResolved
    this.onIdle = onIdle
    this.records = new Map()
    this.geographies = new Map()
    this._wanted = []
    host.addController(this)
  }

  hostDisconnected() {
    this._state?.abort.abort()
    this._state = null
  }

  get pending() {
    return Boolean(this._state?.loading || this._state?.active)
  }

  async refresh() {
    this.hostDisconnected()
    const state = {
      abort: new AbortController(),
      media: new Map(),
      assets: new Map(),
      attempted: new Set(),
      active: 0,
      loading: true,
    }
    this._state = state
    this.records = new Map()
    this.geographies = new Map()
    this.host.requestUpdate()
    const [places, media] = await Promise.all([
      this.host.appState.apiGet(
        '/api/places/?keys=handle,urls,placeref_list,media_list'
      ),
      this.host.appState.apiGet('/api/media/?keys=handle,mime,path,checksum'),
    ])
    if (this._state !== state) return
    this.records = new Map(
      (places.data ?? []).map(place => [place.handle, place])
    )
    state.media = new Map(
      (media.data ?? [])
        .filter(obj => vectorFormat(obj) === 'geojson')
        .map(obj => [obj.handle, obj])
    )
    state.loading = false
    this._pump()
  }

  setPlaces(
    handles,
    selected,
    resolvePersonPlaces,
    allowSelectedParent = true
  ) {
    this._allowSelectedParent = allowSelectedParent
    this._selected = selected
    this._wanted = selected ? [selected, ...handles] : handles
    this._resolvePersonPlaces = resolvePersonPlaces
    this._pump()
  }

  _pump() {
    const state = this._state
    if (!state || state.loading || state.active >= MAX_IN_FLIGHT) return
    const handles = new Set(
      this._wanted.flatMap(handle => [
        handle,
        ...placeParents(handle, this.records),
      ])
    )
    const lookupHandle = this._allowSelectedParent
      ? selectionLookupHandle(this._selected, this.records)
      : this._selected
    for (const handle of handles) {
      if (state.active >= MAX_IN_FLIGHT) break
      const record = this.records.get(handle)
      if (!record) continue
      const ref = placeOsmReference(record.urls)
      const media = (record.media_list ?? [])
        .map(({ref}) => state.media.get(ref))
        .filter(Boolean)
      const config = window.grampsjsConfig
      const endpoint =
        !config?.mapOsmLookupOnSelection ||
        lookupHandle === handle ||
        (this._resolvePersonPlaces && config?.mapOsmLookupOnPersonSelection)
          ? config?.mapOsmLookupUrl
          : null
      const attempt = `${handle}/${endpoint ?? ''}`
      if (
        state.attempted.has(attempt) ||
        ((!ref || !endpoint) && !media.length)
      )
        continue
      state.attempted.add(attempt)
      state.active += 1
      this._resolve(state, ref, endpoint, media)
        .then(geometry => {
          if (
            geometry &&
            this._state === state &&
            (endpoint || !this.geographies.has(handle))
          ) {
            this.geographies.set(handle, geometry)
            this.onResolved?.(handle, geometry)
            this.host.requestUpdate()
          }
        })
        .finally(() => {
          state.active -= 1
          if (this._state === state) this._pump()
        })
    }
    if (!state.active) this.onIdle?.()
  }

  async _resolve(state, ref, endpoint, media) {
    if (ref && endpoint) {
      const geometry = await this._asset(state, ref.key, () =>
        lookup(endpoint, ref, state.abort.signal)
      )
      if (geometry) return geometry
    }
    for (const item of media) {
      if (state.abort.signal.aborted) break
      const data = await this._asset(state, item.handle, () =>
        fetchVector(item, {signal: state.abort.signal})
      )
      const geometry = geographyFromMedia(data?.data, item.handle, ref)
      if (geometry) return geometry
    }
    return null
  }

  _asset(state, key, read) {
    if (!state.assets.has(key)) state.assets.set(key, read())
    return state.assets.get(key)
  }
}

async function lookup(endpoint, ref, signal) {
  try {
    const url = osmLookupUrl(endpoint, ref, window.location.href)
    if (!url) return null
    const result = await fetch(url, {
      signal,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    })
    return result.ok ? geographyFromLookup(await result.json(), ref) : null
  } catch {
    return null
  }
}
