import {html} from 'lit'

import {GrampsjsChartBase} from './GrampsjsChartBase.js'
import {RelationshipChart} from '../charts/RelationshipChart.js'
import {FamilyGraph} from '../charts/model/FamilyGraph.js'
import {chartTransitionDuration, getImageUrl} from '../charts/util.js'
import {getSymbols} from '../symbols.js'

const branchDirections = ['ancestors', 'descendants']
const frontierBatchSize = 80

class GrampsjsRelationshipChart extends GrampsjsChartBase {
  static get properties() {
    return {
      grampsId: {type: String},
      nameDisplayFormat: {type: String},
      canEdit: {type: Boolean},
      closeFamily: {type: Boolean},
      returnView: {attribute: false},
    }
  }

  constructor() {
    super()
    this.grampsId = ''
    this.closeFamily = false
    this._chart = new RelationshipChart()
    this._branches = new Map()
    this._branchPeople = new Map()
    this._scopeRequest = 0
  }

  render() {
    return html`<div
      id="container"
      @pedigree:toggle-branch=${this._toggleBranch}
    ></div>`
  }

  firstUpdated() {
    super.firstUpdated()
    this.renderRoot.getElementById('container').append(this._chart.node)
  }

  willUpdate(changed) {
    super.willUpdate(changed)
    if (
      !changed.has('data') &&
      !changed.has('grampsId') &&
      !changed.has('closeFamily') &&
      !changed.has('returnView')
    ) {
      return
    }
    if (
      changed.has('grampsId') ||
      changed.has('closeFamily') ||
      changed.has('returnView')
    ) {
      const saved = changed.has('returnView') ? this.returnView : undefined
      this._branches = new Map(
        saved?.branches.map(([handle, directions]) => [
          handle,
          new Set(directions),
        ])
      )
      this._returnPosition = saved?.position
    }
    this._branchPeople.clear()
    this._scopeRequest += 1
    // A selected person who is not in the data yet is still being fetched, so
    // the current chart stays until new data arrives. If the new data does not
    // contain them either, the chart is cleared.
    const root = this._graph.personByGrampsId(this.grampsId)
    if (root) {
      if (this.closeFamily) {
        this._layoutCloseFamily(root.handle)
      } else {
        this._requestRelationshipLayout(this._graph, root.handle)
      }
    } else if (changed.has('data')) {
      this._clearRelationshipLayout()
    }
  }

  personByHandle(handle) {
    return this._graph?.person(handle) ?? this._branchPeople.get(handle)
  }

  captureView() {
    if (this._layout?.root?.person.gramps_id !== this.grampsId) return undefined
    const position = this.viewport.capturePosition()
    if (!position) return undefined
    const branches = []
    for (const [handle, controls] of this._layout.branchControls ?? []) {
      const open = controls.filter(control => control.expanded)
      if (open.length)
        branches.push([handle, open.map(control => control.direction)])
    }
    return {position, branches}
  }

  _toggleBranch(event) {
    event.stopPropagation()
    const {handle, direction} = event.detail
    const root = this._graph.personByGrampsId(this.grampsId)
    if (
      !this.closeFamily ||
      this.canEdit ||
      root?.handle !== this._layout?.root?.handle ||
      !this._layout?.branchControls
        ?.get(handle)
        ?.some(branch => branch.direction === direction)
    )
      return
    const directions = this._branches.get(handle) ?? new Set()
    const collapsed = directions.delete(direction)
    if (!collapsed) directions.add(direction)
    if (directions.size) {
      this._branches.set(handle, directions)
    } else {
      this._branches.delete(handle)
    }
    this._layoutCloseFamily(root.handle, {anchorHandle: handle, collapsed})
  }

  async _layoutCloseFamily(rootHandle, {anchorHandle, collapsed} = {}) {
    const request = ++this._scopeRequest
    // Discard any older Graphviz computation while the authorised neighbours
    // of the new set of visible cards are being checked.
    this._layoutRequest += 1
    let graph = this._closeFamilyPeople()
    let visible = graph.closeFamily(rootHandle, this._branches)
    while (true) {
      const handles = new Set(
        visible
          .people()
          .flatMap(person =>
            branchDirections.flatMap(direction =>
              graph.branchRelatives(person.handle, direction)
            )
          )
      )
      const missing = [...handles].filter(
        handle => !graph.person(handle) && !this._branchPeople.has(handle)
      )
      if (!missing.length) break
      const received = await this._fetchBranchPeople(missing, request)
      if (request !== this._scopeRequest) return
      if (!received) break
      for (const handle of missing) {
        // An omitted record is unavailable. It never produces a button.
        this._branchPeople.set(handle, received.get(handle) ?? null)
      }
      graph = this._closeFamilyPeople()
      visible = graph.closeFamily(rootHandle, this._branches)
    }

    if (collapsed) {
      for (const handle of this._branches.keys()) {
        if (!visible.person(handle)) this._branches.delete(handle)
      }
    }
    const branchControls = new Map()
    for (const {handle} of visible.people()) {
      const controls = []
      for (const direction of branchDirections) {
        const relatives = graph
          .branchRelatives(handle, direction)
          .filter(relative => graph.person(relative))
        const expanded =
          relatives.length > 0 && !!this._branches.get(handle)?.has(direction)
        const hasMore = relatives.some(relative => !visible.person(relative))
        if (expanded || hasMore) controls.push({direction, expanded})
      }
      if (controls.length) branchControls.set(handle, controls)
    }
    this._requestRelationshipLayout(visible, rootHandle, {
      anchorHandle,
      branchControls,
    })
  }

  _closeFamilyPeople() {
    // A view replay can find the same relatives in different request batches.
    // Feed them to the layout in a stable order.
    const relatives = [...this._branchPeople.values()]
      .filter(Boolean)
      .sort((a, b) => a.handle.localeCompare(b.handle))
    return new FamilyGraph([...this._graph.people(), ...relatives])
  }

  async _fetchBranchPeople(handles, request) {
    const received = new Map()
    const locale = encodeURIComponent(this.appState.i18n?.lang || 'en')
    for (let start = 0; start < handles.length; start += frontierBatchSize) {
      const batch = handles.slice(start, start + frontierBatchSize)
      const result = await this.appState.apiGet(
        `/api/people/?handles=${batch
          .map(encodeURIComponent)
          .join(
            ','
          )}&locale=${locale}&profile=self&extend=event_ref_list,primary_parent_family,family_list,parent_family_list`
      )
      if (request !== this._scopeRequest || !Array.isArray(result.data))
        return null
      for (const person of result.data) received.set(person.handle, person)
    }
    return received
  }

  updated() {
    if (!this._layout) {
      this._chart.clear()
      return
    }
    const position =
      this._layout.root?.person.gramps_id === this.grampsId
        ? this._returnPosition
        : undefined
    if (position) this.handleResize()
    const options = this.chartOptions()
    const returning =
      position && options.bboxWidth > 0 && options.bboxHeight > 0
    this._chart.update(
      this._layout,
      returning ? {...options, duration: 0} : options
    )
    if (returning) {
      this.viewport.restorePosition(position)
      this._returnPosition = undefined
    }
  }

  chartOptions() {
    return {
      getImageUrl: node => getImageUrl(node.person, 100),
      nameDisplayFormat: this.nameDisplayFormat,
      ...getSymbols(this.appState.settings, s => this._(s)),
      canEdit: this.canEdit,
      showBranchControls: this.closeFamily,
      branchLabels: {
        ancestors: name => this._('Show parents of %s', name),
        descendants: name => this._('Show children of %s', name),
        hideAncestors: name => this._('Hide parents of %s', name),
        hideDescendants: name => this._('Hide children of %s', name),
      },
      personContext: this.personContext,
      duration: chartTransitionDuration(),
      bboxWidth: this.containerWidth,
      bboxHeight: this.containerHeight,
    }
  }
}

window.customElements.define(
  'grampsjs-relationship-chart',
  GrampsjsRelationshipChart
)
