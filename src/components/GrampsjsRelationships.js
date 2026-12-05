import {LitElement, css, html} from 'lit'
import '@material/web/button/outlined-button'
import '@material/web/button/filled-tonal-button.js'
import '@material/web/iconbutton/icon-button.js'
import {
  mdiAccountMultiple,
  mdiAccountMultiplePlus,
  mdiArrowDown,
  mdiArrowUp,
  mdiLinkOff,
  mdiLinkVariantPlus,
  mdiPencil,
  mdiPlus,
} from '@mdi/js'

import {sharedStyles} from '../SharedStyles.js'
import {fireEvent} from '../util.js'
import {familyLinkContext} from '../util/familyLinks.js'
import './GrampsjsConnectedChildren.js'
import './GrampsjsConnectedParents.js'
import './GrampsjsFormAddPersonToFamily.js'
import './GrampsjsFormNewParentFamily.js'
import './GrampsjsFormNewPartnerFamily.js'
import './GrampsjsFormChildRef.js'
import './GrampsjsFormPersonRef.js'
import {saveEmbeddedObjectForm} from './GrampsjsObjectForm.js'
import './GrampsjsIcon.js'
import {GrampsjsAppStateMixin} from '../mixins/GrampsjsAppStateMixin.js'
import {renderPrivacyIcon, rowPrivacy} from '../objectRender.js'

export class GrampsjsRelationships extends GrampsjsAppStateMixin(LitElement) {
  static get styles() {
    return [
      sharedStyles,
      css`
        .familybtn {
          margin-left: 1.5em;
        }

        h4 {
          display: flex;
          align-items: center;
        }

        .number {
          color: var(--grampsjs-body-font-color-35);
          font-size: 22px;
          margin-left: 0.3em;
        }

        .reorder-buttons {
          display: flex;
          align-items: center;
        }

        .reorder-buttons md-icon-button {
          --md-icon-button-icon-size: 20px;
          width: 34px;
          height: 34px;
        }

        .edit-buttons {
          margin-left: 0.5em;
          display: flex;
          align-items: center;
        }

        .edit-buttons > md-icon-button {
          --md-icon-button-icon-size: 24px;
          --md-icon-button-icon-color: var(--mdc-theme-secondary);
          --md-icon-button-icon-opacity: 1;
          width: 40px;
          height: 40px;
        }

        p.button-list {
          display: flex;
          gap: 12px;
          flex-wrap: wrap;
          margin-top: 0.5em;
          margin-bottom: 3em;
        }

        /* long labels wrap on narrow screens */
        p.button-list md-outlined-button {
          max-width: 100%;
          text-wrap: wrap;
        }

        .family-links {
          padding: 12px;
          margin-block: 12px;
          border: 1px solid var(--md-sys-color-outline-variant);
          border-radius: 12px;
        }

        .family-links h4,
        .family-links .family-actions {
          margin-block: 0 8px;
        }

        .family-actions {
          display: flex;
          flex-wrap: wrap;
          gap: 6px;
          margin-block: 8px 12px;
        }

        .family-actions md-outlined-button {
          max-width: 100%;
        }
      `,
    ]
  }

  static get properties() {
    return {
      grampsId: {type: String},
      familyList: {type: Array},
      families: {type: Array},
      parentFamilyList: {type: Array},
      primaryParentFamily: {type: Object},
      otherParentFamilies: {type: Array},
      edit: {type: Boolean},
      embedded: {type: Boolean},
      personGender: {type: Number},
      personHandle: {type: String},
      dialogContent: {type: Object},
    }
  }

  constructor() {
    super()
    this.grampsId = ''
    this.familyList = []
    this.parentFamilyList = []
    this.families = []
    this.otherParentFamilies = []
    this.primaryParentFamily = {}
    this.edit = false
    this.embedded = false
    this.personGender = 2
    this.personHandle = ''
    this.dialogContent = ''
  }

  // male=1 → father, female=0 → mother, unknown=2 → father
  get _personRole() {
    return this.personGender === 0 ? 'mother' : 'father'
  }

  get _canEditLinks() {
    return this.embedded && this.appState?.permissions?.canEdit
  }

  get _canCreateFamily() {
    return this._canEditLinks && this.appState.permissions.canAdd
  }

  render() {
    const parentFamilies = [
      this.primaryParentFamily,
      ...this.otherParentFamilies,
    ].filter(f => Object.keys(f).length > 0)
    const totalParent = parentFamilies.length
    const totalPartner = this.families.length
    return html`
      ${parentFamilies.map((familyProfile, i) =>
        this._renderFamily(
          familyProfile,
          totalParent < 2
            ? this._('Parents')
            : html`${this._('Parents')} <span class="number">${i + 1}</span>`,
          this._('Siblings'),
          this.edit
            ? html`
                <div class="edit-buttons">
                  ${totalParent > 1
                    ? this._renderReorderButtons(
                        i,
                        totalParent,
                        () => this._moveParentFamily(i, -1),
                        () => this._moveParentFamily(i, 1)
                      )
                    : ''}
                  ${this._renderRemoveButton(
                    () => this._removeParentFamily(familyProfile.handle),
                    this._('Remove person as child of these parents')
                  )}
                </div>
              `
            : '',
          'parent'
        )
      )}
      ${this.embedded
        ? this._renderParentActions(totalParent)
        : this.edit
        ? this._renderAddParentFamilyButtons()
        : ''}
      ${this.families.map((familyProfile, i) =>
        this._renderFamily(
          familyProfile,
          html`${this._('Partner')}
          ${totalPartner < 2 ? '' : html`<span class="number">${i + 1}</span>`}`,
          this._('Children'),
          this.edit
            ? html`
                <div class="edit-buttons">
                  ${totalPartner > 1
                    ? this._renderReorderButtons(
                        i,
                        totalPartner,
                        () => this._movePartnerFamily(i, -1),
                        () => this._movePartnerFamily(i, 1)
                      )
                    : ''}
                  ${this._renderRemoveButton(
                    () => this._removePartnerFamily(familyProfile.handle),
                    this._('Remove person as parent in this family')
                  )}
                </div>
              `
            : '',
          'partner'
        )
      )}
      ${this.embedded
        ? this._renderPartnerActions(totalPartner)
        : this.edit
        ? this._renderAddPartnerFamilyButton()
        : ''}
      ${this.dialogContent}
    `
  }

  _renderLinkAction(label, onClick, icon = mdiPlus) {
    return html`
      <md-outlined-button @click=${onClick}>
        <grampsjs-icon slot="icon" path=${icon}></grampsjs-icon>
        ${label}
      </md-outlined-button>
    `
  }

  _renderParentActions(total) {
    if (!this._canEditLinks) return ''
    return html`
      ${total === 0 ? html`<h4>${this._('Parents')}</h4>` : ''}
      <div class="family-actions">
        ${this._canCreateFamily
          ? this._renderLinkAction(
              this._(total ? 'Add parent family' : 'Add parent'),
              this._handleAddNewParents
            )
          : ''}
        ${this._renderLinkAction(
          this._('Link to an existing family'),
          this._handleAddPersonToFamily,
          mdiLinkVariantPlus
        )}
      </div>
    `
  }

  _renderPartnerActions(total) {
    if (!this._canCreateFamily) return ''
    return html`
      ${total === 0 ? html`<h4>${this._('Partner')}</h4>` : ''}
      <div class="family-actions">
        ${this._renderLinkAction(
          this._('Add partner'),
          this._handleAddPartnerFamily
        )}
        ${total === 0
          ? this._renderLinkAction(this._('Add child'), () =>
              this._openChildForm()
            )
          : ''}
      </div>
    `
  }

  _renderRemoveButton(onClick, title) {
    return html`
      <md-icon-button class="edit" @click="${onClick}" title="${title}">
        <grampsjs-icon
          path="${mdiLinkOff}"
          color="var(--mdc-theme-secondary)"
        ></grampsjs-icon>
      </md-icon-button>
    `
  }

  _removeParentFamily(handle) {
    const parentFamilies = [
      this.primaryParentFamily,
      ...this.otherParentFamilies,
    ].filter(f => Object.keys(f).length > 0)
    fireEvent(this, 'edit:action', {
      action: 'updateProp',
      data: {
        parent_family_list: parentFamilies
          .filter(f => f.handle !== handle)
          .map(f => f.handle),
      },
    })
  }

  _removePartnerFamily(handle) {
    fireEvent(this, 'edit:action', {
      action: 'updateProp',
      data: {
        family_list: this.families
          .filter(f => f.handle !== handle)
          .map(f => f.handle),
      },
    })
  }

  _renderAddParentFamilyButtons() {
    return html`
      <p class="button-list">
        <md-outlined-button
          class="edit"
          @click="${this._handleAddPersonToFamily}"
        >
          ${this._('Add person as child to an existing family')}
          <grampsjs-icon
            path="${mdiLinkVariantPlus}"
            color="var(--mdc-theme-secondary)"
            slot="icon"
          ></grampsjs-icon>
        </md-outlined-button>
        <md-outlined-button class="edit" @click="${this._handleAddNewParents}">
          ${this._('Add a new set of parents')}
          <grampsjs-icon
            path="${mdiAccountMultiplePlus}"
            color="var(--mdc-theme-secondary)"
            slot="icon"
          ></grampsjs-icon>
        </md-outlined-button>
      </p>
    `
  }

  _renderAddPartnerFamilyButton() {
    return html`
      <p class="button-list">
        <md-outlined-button
          class="edit"
          @click="${this._handleAddPartnerFamily}"
        >
          ${this._('Add a new family with person as parent')}
          <grampsjs-icon
            path="${mdiAccountMultiplePlus}"
            color="var(--mdc-theme-secondary)"
            slot="icon"
          ></grampsjs-icon>
        </md-outlined-button>
      </p>
    `
  }

  _handleAddPersonToFamily() {
    this.dialogContent = html`
      <grampsjs-form-add-person-to-family
        @object:save="${this._handleAddToFamilySave}"
        @object:cancel="${this._handleDialogCancel}"
        .appState="${this.appState}"
        personHandle="${this.personHandle}"
        ?noReset=${this.embedded}
        dialogTitle="${this._(
          this.embedded
            ? 'Link to an existing family'
            : 'Add person as child to an existing family'
        )}"
      ></grampsjs-form-add-person-to-family>
    `
  }

  _handleAddNewParents() {
    this.dialogContent = html`
      <grampsjs-form-new-parent-family
        @object:save="${this._handleNewParentFamilySave}"
        @object:cancel="${this._handleDialogCancel}"
        .appState="${this.appState}"
        personHandle="${this.personHandle}"
        ?noReset=${this.embedded}
        ?requireParent=${this.embedded}
        dialogTitle="${this._(
          this.embedded ? 'Add parent' : 'Add a new set of parents'
        )}"
        dialogContext="${this.embedded ? this._('New family') : ''}"
      ></grampsjs-form-new-parent-family>
    `
  }

  _handleAddPartnerFamily() {
    this.dialogContent = html`
      <grampsjs-form-new-partner-family
        @object:save="${this._handleNewPartnerFamilySave}"
        @object:cancel="${this._handleDialogCancel}"
        .appState="${this.appState}"
        personRole="${this._personRole}"
        personHandle="${this.personHandle}"
        ?noReset=${this.embedded}
        ?requirePartner=${this.embedded}
        dialogTitle="${this._(
          this.embedded
            ? 'Add partner'
            : 'Add a new family with person as parent'
        )}"
        dialogContext="${this.embedded ? this._('New family') : ''}"
      ></grampsjs-form-new-partner-family>
    `
  }

  _handleAddToFamilySave(e) {
    this._submitFamilyAction(e, 'addPersonToExistingFamily')
  }

  _handleNewParentFamilySave(e) {
    this._submitFamilyAction(e, 'newParentFamily')
  }

  _handleNewPartnerFamilySave(e) {
    this._submitFamilyAction(e, 'newPartnerFamily')
  }

  async _submitFamilyAction(event, action, context = {}) {
    const detail = {action, data: {...event.detail.data, ...context}}
    if (this.embedded) {
      if (!(await saveEmbeddedObjectForm(this, event, detail))) return
    } else {
      event.preventDefault()
      event.stopPropagation()
      fireEvent(this, 'edit:action', detail)
    }
    this.dialogContent = ''
  }

  _familyLabel(profile) {
    return familyLinkContext(this._('Family'), profile.gramps_id, profile)
  }

  _openChildForm(profile) {
    this.dialogContent = html`
      <grampsjs-form-childref
        new
        noReset
        .appState=${this.appState}
        dialogTitle=${this._('Add child')}
        dialogContext=${profile
          ? this._familyLabel(profile)
          : this._('New family')}
        @object:save=${event =>
          this._submitFamilyAction(event, 'addFamilyChild', {
            familyHandle: profile?.handle,
          })}
        @object:cancel=${this._handleDialogCancel}
      ></grampsjs-form-childref>
    `
  }

  _openParentForm(profile, role, label) {
    this.dialogContent = html`
      <grampsjs-form-personref
        noReset
        .appState=${this.appState}
        dialogTitle=${label}
        dialogContext=${this._familyLabel(profile)}
        @object:save=${event =>
          this._submitFamilyAction(event, 'addFamilyParent', {
            familyHandle: profile.handle,
            role,
          })}
        @object:cancel=${this._handleDialogCancel}
      ></grampsjs-form-personref>
    `
  }

  _handleDialogCancel() {
    this.dialogContent = ''
  }

  _renderReorderButtons(index, total, onUp, onDown) {
    return html`
      <div class="reorder-buttons">
        <md-icon-button
          ?disabled="${index === 0}"
          @click="${onUp}"
          title="${this._('Move Up')}"
        >
          <grampsjs-icon
            path="${mdiArrowUp}"
            color="var(--mdc-theme-secondary)"
            height="20"
            width="20"
          ></grampsjs-icon>
        </md-icon-button>
        <md-icon-button
          ?disabled="${index === total - 1}"
          @click="${onDown}"
          title="${this._('Move Down')}"
        >
          <grampsjs-icon
            path="${mdiArrowDown}"
            color="var(--mdc-theme-secondary)"
            height="20"
            width="20"
          ></grampsjs-icon>
        </md-icon-button>
      </div>
    `
  }

  _movePartnerFamily(index, direction) {
    const newIndex = index + direction
    if (newIndex < 0 || newIndex >= this.families.length) return
    const newOrder = [...this.families]
    ;[newOrder[index], newOrder[newIndex]] = [
      newOrder[newIndex],
      newOrder[index],
    ]
    fireEvent(this, 'edit:action', {
      action: 'updateProp',
      data: {family_list: newOrder.map(f => f.handle)},
    })
  }

  _moveParentFamily(index, direction) {
    const parentFamilies = [
      this.primaryParentFamily,
      ...this.otherParentFamilies,
    ].filter(f => Object.keys(f).length > 0)
    const newIndex = index + direction
    if (newIndex < 0 || newIndex >= parentFamilies.length) return
    const newOrder = [...parentFamilies]
    ;[newOrder[index], newOrder[newIndex]] = [
      newOrder[newIndex],
      newOrder[index],
    ]
    fireEvent(this, 'edit:action', {
      action: 'updateProp',
      data: {parent_family_list: newOrder.map(f => f.handle)},
    })
  }

  _renderFamily(
    familyProfile,
    parentTitle,
    childrenTitle,
    reorderButtons,
    kind
  ) {
    if (Object.keys(familyProfile).length === 0) {
      return html``
    }
    const family = this._familyFor(familyProfile)
    const details = html`
      <h4>
        ${parentTitle}
        ${this._renderFamilyBtn(
          familyProfile.gramps_id,
          family
        )}${reorderButtons}
      </h4>
      <grampsjs-connected-parents
        familyGrampsId="${familyProfile.gramps_id}"
        .profile="${familyProfile}"
        highlightId="${this.grampsId}"
        .appState="${this.appState}"
      ></grampsjs-connected-parents>
      ${this._canEditLinks && family?.handle
        ? this._renderFamilyLinkActions(familyProfile, family, kind)
        : ''}
      ${this._renderChildren(familyProfile, childrenTitle)}
    `
    return this.embedded
      ? html`<section
          class="family-links"
          aria-label=${this._familyLabel(familyProfile)}
        >
          ${details}
        </section>`
      : details
  }

  _renderFamilyLinkActions(profile, family, kind) {
    const addFather = this._(kind === 'partner' ? 'Add partner' : 'Add father')
    const addMother = this._(kind === 'partner' ? 'Add partner' : 'Add mother')
    return html`
      <div class="family-actions">
        ${this._renderLinkAction(
          this._('Edit family links'),
          () =>
            fireEvent(this, 'relationship:open-family', {
              grampsId: profile.gramps_id,
              edit: true,
            }),
          mdiPencil
        )}
        ${family.father_handle
          ? ''
          : this._renderLinkAction(addFather, () =>
              this._openParentForm(profile, 'father', addFather)
            )}
        ${family.mother_handle
          ? ''
          : this._renderLinkAction(addMother, () =>
              this._openParentForm(profile, 'mother', addMother)
            )}
        ${kind === 'partner'
          ? this._renderLinkAction(this._('Add child'), () =>
              this._openChildForm(profile)
            )
          : ''}
      </div>
    `
  }

  _renderFamilyBtn(grampsId, family) {
    return html` <md-filled-tonal-button
      class="familybtn"
      href="${this.embedded ? '' : `/family/${grampsId}`}"
      @click=${() => {
        if (this.embedded)
          fireEvent(this, 'relationship:open-family', {grampsId})
      }}
    >
      <grampsjs-icon
        path="${mdiAccountMultiple}"
        color="currentColor"
        slot="icon"
      ></grampsjs-icon>
      ${this._('Family')}${this.embedded ? ` ${grampsId}` : ''}
      ${renderPrivacyIcon(rowPrivacy(family), this.appState)}
    </md-filled-tonal-button>`
  }

  // the family object of a family profile
  _familyFor(profile) {
    return [...this.familyList, ...this.parentFamilyList].find(
      obj => obj?.handle === profile.handle
    )
  }

  _renderChildren(profile, childrenTitle) {
    const family = this._familyFor(profile)
    return html`
      ${profile?.children?.length
        ? html`
            <h4>${childrenTitle}</h4>
            <grampsjs-connected-children
              familyGrampsId="${profile.gramps_id}"
              .profile=${profile?.children || []}
              .data=${family?.child_ref_list ?? []}
              .appState="${this.appState}"
              highlightId="${this.grampsId}"
            ></grampsjs-connected-children>
          `
        : ''}
    `
  }
}

window.customElements.define('grampsjs-relationships', GrampsjsRelationships)
