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
      !changed.has('closeFamily')
    ) {
      return
    }
    if (changed.has('grampsId') || changed.has('closeFamily'))
      this._branches.clear()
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
        const expanded = !!this._branches.get(handle)?.has(direction)
        const hasMore = graph
          .branchRelatives(handle, direction)
          .some(relative => graph.person(relative) && !visible.person(relative))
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
    return new FamilyGraph([
      ...this._graph.people(),
      ...[...this._branchPeople.values()].filter(Boolean),
    ])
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
    this._chart.update(this._layout, this.chartOptions())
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
