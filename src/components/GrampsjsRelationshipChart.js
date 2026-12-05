import {css, html} from 'lit'

import {GrampsjsChartBase} from './GrampsjsChartBase.js'
import {RelationshipChart} from '../charts/RelationshipChart.js'
import {FamilyGraph} from '../charts/model/FamilyGraph.js'
import {chartTransitionDuration, getImageUrl} from '../charts/util.js'
import {getSymbols} from '../symbols.js'
import {fireEvent} from '../util.js'

const branchDirections = ['ancestors', 'descendants']
const frontierBatchSize = 80

class GrampsjsRelationshipChart extends GrampsjsChartBase {
  static get styles() {
    return [
      super.styles,
      css`
        #container {
          position: relative;
        }

        #branch-status {
          position: absolute;
          inset-block-end: 12px;
          inset-inline-start: 12px;
          z-index: 1;
          border-radius: 12px;
          background: var(--md-sys-color-surface-container);
          pointer-events: none;
        }

        #branch-status:not(:empty) {
          padding: 8px 12px;
        }
      `,
    ]
  }

  static get properties() {
    return {
      grampsId: {type: String},
      nameDisplayFormat: {type: String},
      canEdit: {type: Boolean},
      closeFamily: {type: Boolean},
      fullBranchMode: {attribute: false},
      returnView: {attribute: false},
      _loadingFullBranch: {state: true},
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
    this._loadingFullBranch = false
    this._branchShortcutChanged = event => {
      if (event.key === 'Shift' || event.type === 'blur') {
        this._chart.previewFullBranches(Boolean(event.shiftKey))
      }
    }
  }

  render() {
    return html`
      <div id="container" @pedigree:toggle-branch=${this._toggleBranch}>
        <div id="branch-status" role="status">
          ${this._loadingFullBranch ? this._('Expanding branch…') : ''}
        </div>
      </div>
    `
  }

  firstUpdated() {
    super.firstUpdated()
    this.renderRoot.getElementById('container').append(this._chart.node)
  }

  connectedCallback() {
    super.connectedCallback()
    window.addEventListener('keydown', this._branchShortcutChanged, true)
    window.addEventListener('keyup', this._branchShortcutChanged, true)
    window.addEventListener('blur', this._branchShortcutChanged)
  }

  disconnectedCallback() {
    super.disconnectedCallback()
    window.removeEventListener('keydown', this._branchShortcutChanged, true)
    window.removeEventListener('keyup', this._branchShortcutChanged, true)
    window.removeEventListener('blur', this._branchShortcutChanged)
    this._chart.previewFullBranches(false)
    if (this._loadingFullBranch) {
      this._scopeRequest += 1
      this._layoutRequest += 1
      this._loadingFullBranch = false
    }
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
          new Map(directions),
        ])
      )
      this._returnPosition = saved?.position
    }
    this._branchPeople.clear()
    this._scopeRequest += 1
    this._loadingFullBranch = false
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
      const open = controls.filter(control => control.mode)
      if (open.length)
        branches.push([
          handle,
          open.map(({direction, mode}) => [direction, mode]),
        ])
    }
    return {position, branches}
  }

  _toggleBranch(event) {
    event.stopPropagation()
    const {handle, direction, full} = event.detail
    const root = this._graph.personByGrampsId(this.grampsId)
    const control = this._layout?.branchControls
      ?.get(handle)
      ?.find(branch => branch.direction === direction)
    if (
      !this.closeFamily ||
      this.canEdit ||
      root?.handle !== this._layout?.root?.handle ||
      !(full ? control?.canExpandFully : control?.mode || control?.canExpand)
    )
      return
    const branches = new Map(this._branches)
    const directions = new Map(branches.get(handle))
    const collapsed = !full && directions.delete(direction)
    if (!collapsed) directions.set(direction, full ? 'full' : 'one')
    if (directions.size) {
      branches.set(handle, directions)
    } else {
      branches.delete(handle)
    }
    // A complete branch replaces the current layout only once it has loaded.
    if (!full) this._branches = branches
    this._layoutCloseFamily(root.handle, {
      anchorHandle: handle,
      branches,
      collapsed,
      full,
    })
  }

  async _layoutCloseFamily(
    rootHandle,
    {anchorHandle, branches = this._branches, collapsed, full = false} = {}
  ) {
    const request = ++this._scopeRequest
    // Discard any older Graphviz computation while the authorised neighbours
    // of the new set of visible cards are being checked.
    this._layoutRequest += 1
    this._loadingFullBranch = full
    try {
      let graph = this._closeFamilyPeople()
      let visible = graph.closeFamily(rootHandle, branches)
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
        if (!received) {
          if (full) {
            fireEvent(this, 'grampsjs:error', {
              message: this._('Could not expand the entire branch.'),
            })
            return
          }
          break
        }
        for (const handle of missing) {
          // An omitted record is unavailable. It never produces a button.
          this._branchPeople.set(handle, received.get(handle) ?? null)
        }
        graph = this._closeFamilyPeople()
        visible = graph.closeFamily(rootHandle, branches)
      }

      if (collapsed) {
        for (const handle of branches.keys()) {
          if (!visible.person(handle)) branches.delete(handle)
        }
      }
      const branchControls = this._branchControls(graph, visible, branches)
      const drawn = await this._requestRelationshipLayout(
        visible,
        rootHandle,
        {anchorHandle, branchControls},
        {keepOnError: full}
      )
      if (full && drawn && request === this._scopeRequest) {
        this._branches = branches
        fireEvent(this, 'pedigree:full-branch-expanded')
      }
    } finally {
      if (request === this._scopeRequest) this._loadingFullBranch = false
    }
  }

  _branchControls(graph, visible, branches) {
    const branchControls = new Map()
    const expansion = new Map(
      branchDirections.map(direction => [
        direction,
        graph.branchExpansion(visible, direction),
      ])
    )
    for (const {handle} of visible.people()) {
      const controls = []
      for (const direction of branchDirections) {
        const {direct, full} = expansion.get(direction)
        const canExpand = direct.has(handle)
        const canExpandFully = full.has(handle)
        const mode = graph
          .branchRelatives(handle, direction)
          .some(relative => graph.person(relative))
          ? branches.get(handle)?.get(direction)
          : undefined
        if (mode || canExpandFully) {
          controls.push({direction, mode, canExpand, canExpandFully})
        }
      }
      if (controls.length) branchControls.set(handle, controls)
    }
    return branchControls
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
      fullBranchMode: this.fullBranchMode,
      branchLabels: {
        ancestors: name => this._('Show parents of %s', name),
        descendants: name => this._('Show children of %s', name),
        hideAncestors: name => this._('Hide parents of %s', name),
        hideDescendants: name => this._('Hide children of %s', name),
        allAncestors: name => this._('Show all ancestors of %s', name),
        allDescendants: name => this._('Show all descendants of %s', name),
        shiftHint: label =>
          this._('%s (Shift+click to expand the entire branch)', label),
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
