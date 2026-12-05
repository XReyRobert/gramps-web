import {html} from 'lit'

import {GrampsjsViewObject} from './GrampsjsViewObject.js'
import {fireEvent, toWritableObject} from '../util.js'
import '../components/GrampsjsFamily.js'

export class GrampsjsViewFamily extends GrampsjsViewObject {
  constructor() {
    super()
    this._className = 'family'
  }

  getUrl() {
    return `/api/families/?gramps_id=${this.grampsId}&locale=${
      this.appState.i18n.lang || 'en'
    }&profile=all&backlinks=true&extend=all&precision=1`
  }

  _updateObject(obj, type, update, draftPrefix) {
    if (!this.embedded || type !== 'family') {
      return super._updateObject(obj, type, update, draftPrefix)
    }
    const family = update({_class: 'Family', ...toWritableObject(obj)})
    const handles = [
      family.father_handle,
      family.mother_handle,
      ...(family.child_ref_list ?? []).map(child => child.ref),
    ].filter(Boolean)
    if (new Set(handles).size !== handles.length) {
      fireEvent(this, 'grampsjs:error', {
        message: this._('This person is already linked to this family.'),
      })
      return Promise.resolve(false)
    }
    return super._updateObject(obj, type, () => family, draftPrefix)
  }

  renderElement() {
    return html`
      <grampsjs-family
        .data=${this._data}
        .appState="${this.appState}"
        .actions="${this.renderActions()}"
        ?embedded=${this.embedded}
        ?edit="${this.edit && this.canEdit}"
        ?canEdit="${this.canEdit}"
      ></grampsjs-family>
    `
  }
}

window.customElements.define('grampsjs-view-family', GrampsjsViewFamily)
