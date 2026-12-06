import {LitElement} from 'lit'
import {fireEvent} from '../util.js'
import * as maplibregl from 'maplibre-gl'

const MARKERS = 'places-layer'
const CLUSTERS = 'places-clusters'
const AREAS = 'place-areas-fill'
const OUTLINES = 'place-areas-line'
const LABELS = 'places-cluster-count'
const AREA_COLOR = '#1e88e5'
const CLUSTER = ['has', 'point_count']

class GrampsjsMapPlacesLayer extends LitElement {
  static get properties() {
    return {
      places: {type: Array},
      areas: {type: Array},
      highlightedHandles: {type: Array},
      attribution: {type: String},
    }
  }

  constructor() {
    super()
    this.places = []
    this.areas = []
    this.highlightedHandles = []
    this.attribution = 'OpenStreetMap'
    this._map = null
    this._handlersAdded = false
    this._popup = null
  }

  createRenderRoot() {
    return this
  }

  get _sources() {
    const attribution = document.createElement('a')
    attribution.href = 'https://www.openstreetmap.org/copyright'
    attribution.textContent = this.attribution
    return {
      'place-areas': {type: 'geojson', data: this._buildAreas()},
      places: {
        type: 'geojson',
        data: this._buildGeoJSON(),
        attribution: `© ${attribution.outerHTML}`,
        cluster: true,
        clusterMaxZoom: 8,
        clusterRadius: 40,
        clusterProperties: {eventCount: ['+', ['get', 'eventCount']]},
      },
    }
  }

  get _layers() {
    return [
      {
        id: AREAS,
        type: 'fill',
        source: 'place-areas',
        paint: {
          'fill-color': AREA_COLOR,
          'fill-opacity': ['case', ['get', 'highlighted'], 0.3, 0.17],
        },
      },
      {
        id: OUTLINES,
        type: 'line',
        source: 'place-areas',
        paint: {
          'line-color': AREA_COLOR,
          'line-width': ['case', ['get', 'highlighted'], 3, 1.5],
        },
      },
      {
        id: MARKERS,
        type: 'circle',
        source: 'places',
        filter: ['!', CLUSTER],
        paint: this._paint(),
      },
      {
        id: CLUSTERS,
        type: 'circle',
        source: 'places',
        filter: CLUSTER,
        paint: {
          'circle-color': AREA_COLOR,
          'circle-radius': 16,
          'circle-stroke-width': 1.5,
          'circle-stroke-color': '#ffffff',
        },
      },
      {
        id: LABELS,
        type: 'symbol',
        source: 'places',
        filter: CLUSTER,
        layout: {
          'text-field': [
            'to-string',
            [
              'case',
              ['>', ['get', 'eventCount'], 0],
              ['get', 'eventCount'],
              ['get', 'point_count'],
            ],
          ],
          'text-size': 12,
          'text-allow-overlap': true,
        },
        paint: {'text-color': '#ffffff'},
      },
    ]
  }

  addToMap(map) {
    if (this._map !== map) this._handlersAdded = false
    this._map = map
    for (const id of [LABELS, CLUSTERS, MARKERS, OUTLINES, AREAS]) {
      if (map.getLayer(id)) map.removeLayer(id)
    }
    for (const [id, source] of Object.entries(this._sources)) {
      if (map.getSource(id)) map.removeSource(id)
      map.addSource(id, source)
    }
    this._layers
      .filter(layer => layer.id !== LABELS || map.getStyle().glyphs)
      .forEach(layer => map.addLayer(layer))
    if (this._handlersAdded) return
    this._handlersAdded = true
    this._popup = new maplibregl.Popup({
      closeButton: false,
      closeOnClick: false,
      offset: 15,
      className: 'grampsjs-place-tooltip',
    })
    const select = e => {
      const handle = e.features?.[0]?.properties?.handle
      if (!handle) return
      e.originalEvent.stopPropagation()
      fireEvent(this, 'map:marker-clicked', {handle})
    }
    map.on('click', MARKERS, select)
    map.on('click', AREAS, e => {
      if (
        !map.queryRenderedFeatures(e.point, {layers: [MARKERS, CLUSTERS]})
          .length
      )
        select(e)
    })
    map.on('click', CLUSTERS, async e => {
      const feature = e.features?.[0]
      if (!feature) return
      e.originalEvent.stopPropagation()
      const source = map.getSource('places')
      try {
        const zoom = await source.getClusterExpansionZoom(
          feature.properties.cluster_id
        )
        if (map.getSource('places') === source)
          map.easeTo({center: feature.geometry.coordinates, zoom})
      } catch {
        // A style or filter change can replace the source during the click.
      }
    })
    map.on('mouseenter', MARKERS, e => {
      const feature = e.features?.[0]
      if (!feature || feature.properties.highlighted) return
      this._popup
        .setLngLat(feature.geometry.coordinates)
        .setText(feature.properties.name)
        .addTo(map)
    })
    for (const id of [MARKERS, AREAS, CLUSTERS]) {
      map.on('mouseenter', id, () => {
        map.getCanvas().style.cursor = 'pointer'
      })
      map.on('mouseleave', id, () => {
        map.getCanvas().style.cursor = ''
        this._popup.remove()
      })
    }
  }

  getTransformStyleContribution(_prev, next) {
    return {
      ...next,
      sources: {...next.sources, ...this._sources},
      layers: [
        ...next.layers,
        ...this._layers.filter(layer => layer.id !== LABELS || next.glyphs),
      ],
    }
  }

  updated(changed) {
    if (changed.has('attribution') && this._map?.isStyleLoaded()) {
      this.addToMap(this._map)
      return
    }
    if (
      !this._map ||
      !['places', 'areas', 'highlightedHandles'].some(key => changed.has(key))
    )
      return
    const points = this._map.getSource('places')
    const areas = this._map.getSource('place-areas')
    if (points && areas) {
      points.setData(this._buildGeoJSON())
      areas.setData(this._buildAreas())
    } else if (this._map.isStyleLoaded()) {
      this.addToMap(this._map)
    }
  }

  _buildGeoJSON() {
    return {
      type: 'FeatureCollection',
      features: this.places.map(place => ({
        type: 'Feature',
        geometry: {
          type: 'Point',
          coordinates: [parseFloat(place.long), parseFloat(place.lat)],
        },
        properties: {
          handle: place.handle,
          name: place.name,
          approximate: place.approximate ?? false,
          eventCount: place.eventCount ?? 0,
          highlighted: this.highlightedHandles.includes(place.handle),
          anyHighlighted: this.highlightedHandles.length > 0,
        },
      })),
    }
  }

  _buildAreas() {
    return {
      type: 'FeatureCollection',
      features: this.areas.flatMap(({handle, shapes}) =>
        shapes.map(({geometry}) => ({
          type: 'Feature',
          geometry,
          properties: {
            handle,
            highlighted: this.highlightedHandles.includes(handle),
          },
        }))
      ),
    }
  }

  _paint() {
    const markerColor =
      getComputedStyle(document.documentElement)
        .getPropertyValue('--grampsjs-map-marker-color')
        .trim() || '#ea4335'
    return {
      'circle-radius': [
        'case',
        ['get', 'highlighted'],
        14,
        ['get', 'approximate'],
        7,
        9,
      ],
      'circle-color': ['case', ['get', 'approximate'], '#f1f8ff', markerColor],
      'circle-opacity': [
        'case',
        ['get', 'highlighted'],
        1,
        ['get', 'anyHighlighted'],
        0.55,
        0.9,
      ],
      'circle-stroke-width': ['case', ['get', 'highlighted'], 3, 1.5],
      'circle-stroke-color': [
        'case',
        ['get', 'approximate'],
        AREA_COLOR,
        '#ffffff',
      ],
    }
  }
}

window.customElements.define(
  'grampsjs-map-places-layer',
  GrampsjsMapPlacesLayer
)
