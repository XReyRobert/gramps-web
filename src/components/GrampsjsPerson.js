import {html, css} from 'lit'
import '@material/web/button/filled-tonal-button.js'
import '@material/web/button/text-button.js'
import '@material/web/iconbutton/filled-tonal-icon-button.js'
import '@material/web/menu/menu.js'
import '@material/web/menu/menu-item.js'
import '@material/web/chips/chip-set'
import '@material/web/chips/filter-chip'
import {
  mdiAccountPlus,
  mdiFamilyTree,
  mdiDna,
  mdiSearchWeb,
  mdiTimelineOutline,
  mdiMap,
} from '@mdi/js'
import {GrampsjsObject} from './GrampsjsObject.js'
import {buttonColorStyles} from '../SharedStyles.js'
import {getSymbols} from '../symbols.js'
import {renderPersonAvatar, renderPersonDates} from './personListUtils.js'
import './GrampsjsImg.js'
import './GrampsjsEditGender.js'
import './GrampsjsPersonRelationship.js'
import './GrampsjsFormExternalSearch.js'
import {fireEvent, objectIconPath, menuSelectionHandler} from '../util.js'

const profileSections = [
  ['relationships', 'Relationships'],
  ['events', 'Events'],
  ['names', '_Names'],
  ['sourceCitations', 'Sources'],
  ['notes', 'Notes'],
  ['gallery', 'Media'],
]

export class GrampsjsPerson extends GrampsjsObject {
  static get styles() {
    return [
      super.styles,
      buttonColorStyles,
      css`
        .profile-summary {
          position: sticky;
          inset-block-start: 0;
          z-index: 1;
          padding: 14px 16px 8px;
          background: var(--md-sys-color-surface);
          border-block-end: 1px solid var(--md-sys-color-outline-variant);
        }

        .profile-identity {
          display: flex;
          align-items: flex-start;
          gap: 12px;
        }

        .profile-portrait {
          display: grid;
          flex: 0 0 48px;
          height: 48px;
          place-items: center;
        }

        .profile-portrait > grampsjs-icon {
          display: grid;
          width: 40px;
          height: 40px;
          place-items: center;
          border-radius: 50%;
          background: var(--md-sys-color-surface-container);
        }

        .profile-name {
          flex: 1;
          min-width: 0;
        }

        .profile-name h2 {
          margin: 0 0 4px;
          font-size: clamp(17px, 5cqi, 23px);
          line-height: 1.16;
          overflow-wrap: anywhere;
        }

        .profile-record {
          display: flex;
          flex-wrap: wrap;
          gap: 4px 10px;
          align-items: baseline;
          color: var(--md-sys-color-on-surface-variant);
          font-size: 13px;
        }

        .profile-record .date-col + .date-col {
          margin-inline-start: 6px;
        }

        .profile-summary .profile-picture-placeholder {
          width: 48px;
          height: 48px;
        }

        .profile-shortcuts {
          display: flex;
          flex-wrap: wrap;
          gap: 0 4px;
          margin-block-start: 8px;
        }

        .profile-shortcuts md-text-button {
          --md-text-button-container-height: 36px;
          --md-text-button-leading-space: 8px;
          --md-text-button-trailing-space: 8px;
        }

        .profile-sections {
          padding: 12px 16px;
        }

        .profile-sections .section {
          margin-inline-end: 0;
        }

        .profile-sections h3:focus {
          outline-offset: 3px;
        }

        .profile-picture-actions {
          position: relative;
        }

        .profile-picture-placeholder {
          width: 200px;
          height: 200px;
          border: 2px dashed var(--mdc-theme-secondary);
          border-radius: 50%;
          background: transparent;
          color: var(--mdc-theme-secondary);
          --md-text-button-container-shape: 50%;
          --grampsjs-button-color: var(--mdc-theme-secondary);
          box-sizing: border-box;
        }

        .profile-picture-content {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 8px;
          max-width: 150px;
          white-space: normal;
        }

        .profile-picture-placeholder:hover {
          background: var(--md-sys-color-secondary-container);
          --md-text-button-hover-label-text-color: var(
            --md-sys-color-on-secondary-container
          );
        }

        .profile-picture-placeholder:focus-visible {
          outline: 2px solid var(--mdc-theme-secondary);
          outline-offset: 4px;
        }

        span.event {
          display: inline-block;
        }

        .events-chips {
          margin-bottom: 16px;
        }

        .events-chips md-filter-chip {
          --md-sys-color-secondary-container: var(
            --md-sys-color-surface-variant
          );
          --md-sys-color-on-secondary-container: var(
            --md-sys-color-on-surface-variant
          );
        }

        p.button-list.labeled {
          display: none;
        }

        p.button-list.icon-only md-filled-tonal-icon-button {
          --md-filled-tonal-icon-button-container-width: 48px;
          --md-filled-tonal-icon-button-container-height: 48px;
        }

        @container (min-width: 600px) {
          p.button-list.labeled {
            display: flex;
          }

          p.button-list.icon-only {
            display: none;
          }
        }
      `,
    ]
  }

  static get properties() {
    return {
      homePersonDetails: {type: Object},
      timelineData: {type: Array},
      _showFamilyEvents: {type: Boolean},
      _showRelatedEvents: {type: Boolean},
    }
  }

  constructor() {
    super()
    this.homePersonDetails = {}
    this._objectsName = 'People'
    this._objectEndpoint = 'people'
    this._objectIcon = objectIconPath.person
    this._showReferences = false
    this.timelineData = []
    this._showFamilyEvents = false
    this._showRelatedEvents = false
  }

  renderPicture(size = 200) {
    const picture = super.renderPicture(size)
    if (picture) return picture
    if (!this.edit || this.preview) {
      return html``
    }
    return html`
      <div class="profile-picture-actions">
        <md-text-button
          id="add-profile-picture"
          type="button"
          class="profile-picture-placeholder"
          aria-label="${this._('Add profile picture')}"
          aria-haspopup="menu"
          @click=${this._openProfilePictureMenu}
        >
          <span class="profile-picture-content">
            <grampsjs-icon
              path=${mdiAccountPlus}
              height=${size < 100 ? 22 : 48}
              width=${size < 100 ? 22 : 48}
              color="currentColor"
            ></grampsjs-icon>
            ${size >= 100
              ? html`<span>${this._('Add profile picture')}</span>`
              : ''}
          </span>
        </md-text-button>
        <md-menu
          id="profile-picture-menu"
          anchor="add-profile-picture"
          positioning="fixed"
          @close-menu=${menuSelectionHandler(item =>
            this._addProfilePicture(item.dataset.action)
          )}
        >
          <md-menu-item data-action="upload">
            <div slot="headline">${this._('Add a new media object')}</div>
          </md-menu-item>
          <md-menu-item data-action="link">
            <div slot="headline">
              ${this._('Select an existing media object')}
            </div>
          </md-menu-item>
        </md-menu>
      </div>
    `
  }

  _openProfilePictureMenu() {
    const menu = this.renderRoot.querySelector('#profile-picture-menu')
    menu.open = true
  }

  _addProfilePicture(action) {
    if (!this.edit || this.preview) return
    const gallery = this.renderRoot.querySelector('grampsjs-gallery')
    if (action === 'upload') {
      gallery?.openNewMedia()
    } else if (action === 'link') {
      gallery?.openMediaRef()
    }
  }

  render() {
    if (!this.embedded) return super.render()
    if (!this.data?.handle) return ''
    const tabs = this._getTabs(this.edit)
    return html`
      <header class="profile-summary">
        <div class="profile-identity">
          <div class="profile-portrait">
            ${this.renderPicture(48) ||
            renderPersonAvatar(null, this.data.profile?.sex)}
          </div>
          <div class="profile-name">
            ${this._renderNameHeading()}
            <div class="profile-record">
              <span>${this.data.gramps_id}</span>
              ${renderPersonDates(this.data.profile, {
                ...getSymbols(this.appState.settings, s => this._(s)),
                showAge: false,
              })}
            </div>
          </div>
          ${this.actions}
        </div>
        <nav class="profile-shortcuts" aria-label=${this._('Profile sections')}>
          ${profileSections
            .filter(([key]) => tabs.includes(key))
            .map(
              ([key, title]) => html`
                <md-text-button @click=${() => this._jumpToProfileSection(key)}>
                  ${this._(title)}
                </md-text-button>
              `
            )}
        </nav>
      </header>
      <div class="profile-sections">
        ${this._renderRelation()} ${this._renderButtons()}
        <div class="tags">${this.renderTags()}</div>
        <div class="sections">
          ${this.renderSections({showToc: false, focusableHeadings: true})}
        </div>
      </div>
      ${this.dialogContent}
    `
  }

  _getTabs(edit) {
    const tabs = super._getTabs(edit)
    if (!this.embedded) return tabs
    const visibleTabs = new Set(tabs)
    if (this.appState.permissions.canEdit && 'family_list' in this.data) {
      visibleTabs.add('relationships')
    }
    const priority = profileSections.map(([key]) => key)
    return [
      ...priority.filter(key => visibleTabs.has(key)),
      ...tabs.filter(key => !priority.includes(key)),
    ]
  }

  _jumpToProfileSection(key) {
    const section = this.renderRoot.getElementById(`section-${key}`)
    const summary = this.renderRoot.querySelector('.profile-summary')
    if (!section || !summary) return
    section.style.scrollMarginBlockStart = `${summary.offsetHeight + 12}px`
    section.scrollIntoView({block: 'start', inline: 'nearest'})
    section.querySelector('h3')?.focus({preventScroll: true})
  }

  renderProfile() {
    return html`
      ${this._renderNameHeading()} ${this._renderBirth()} ${this._renderDeath()}
      ${this._renderRelation()} ${this.preview ? '' : this._renderButtons()}
    `
  }

  _renderNameHeading() {
    return html`
      <h2>
        <grampsjs-edit-gender
          ?edit="${this.edit}"
          gender="${this.data.gender}"
        ></grampsjs-edit-gender>
        ${this._displayName()}
      </h2>
    `
  }

  _displayName() {
    if (!this.data.profile) {
      return ''
    }
    const surname = this.data.profile.name_surname || '…'
    const suffix = this.data.profile.name_suffix || ''
    const call = this.data?.primary_name?.call
    let given = this.data.profile.name_given || call || '…'
    const callIndex = call && call !== given ? given.search(call) : -1
    given =
      callIndex > -1
        ? html`
            ${given.substring(0, callIndex)}
            <span class="given-name"
              >${given.substring(callIndex, callIndex + call.length)}</span
            >
            ${given.substring(callIndex + call.length)}
          `
        : given
    return html`${given} ${surname} ${suffix}`
  }

  _renderBirth() {
    const obj = this.data?.profile?.birth
    if (obj === undefined || Object.keys(obj).length === 0) {
      return ''
    }
    const {birthSymbol} = getSymbols(this.appState.settings, s => this._(s))
    return html`
      <span class="event">
        <span class="sym">${birthSymbol}</span>
        ${obj.date || ''} ${obj.place ? this._('in') : ''}
        ${obj.place_name || obj.place || ''}
      </span>
    `
  }

  _renderDeath() {
    const obj = this.data?.profile?.death
    if (obj === undefined || Object.keys(obj).length === 0) {
      return ''
    }
    const {deathSymbol} = getSymbols(this.appState.settings, s => this._(s))
    return html`
      <span class="event">
        <span class="sym">${deathSymbol}</span>
        ${obj.date || ''} ${obj.place ? this._('in') : ''}
        ${obj.place_name || obj.place || ''}
      </span>
    `
  }

  _renderRelation() {
    if (!this.homePersonDetails.handle) {
      // no home person set
      return ''
    }
    return html`
      <dl>
        <dt>${this._('Relationship to home person')}</dt>
        <dd>
          <grampsjs-person-relationship
            person1="${this.homePersonDetails.handle}"
            person2="${this.data.handle}"
            .appState="${this.appState}"
          ></grampsjs-person-relationship>
        </dd>
      </dl>
    `
  }

  _getButtons() {
    const hasDna = this.data?.person_ref_list?.some(ref => ref.rel === 'DNA')
    return [
      {
        label: 'Show in tree',
        path: mdiFamilyTree,
        handler: this._handleTreeButtonClick,
      },
      {
        label: 'Show on timeline',
        path: mdiTimelineOutline,
        handler: this._handleTimelineButtonClick,
      },
      {label: 'Open in map', path: mdiMap, handler: this._handleMapButtonClick},
      ...(hasDna
        ? [
            {
              label: 'DNA matches',
              path: mdiDna,
              handler: this._handleDnaButtonClick,
            },
          ]
        : []),
      {
        label: 'External Search',
        path: mdiSearchWeb,
        handler: this._handleExternalSearchClick,
      },
    ]
  }

  _renderButtons() {
    const buttons = this._getButtons()
    return html`
      <p class="button-list labeled">
        ${buttons.map(
          btn => html`
            <md-filled-tonal-button @click="${btn.handler}">
              ${this._(btn.label)}
              <grampsjs-icon
                path="${btn.path}"
                color="currentColor"
                slot="icon"
              ></grampsjs-icon>
            </md-filled-tonal-button>
          `
        )}
      </p>
      <p class="button-list icon-only">
        ${buttons.map(
          btn => html`
            <md-filled-tonal-icon-button
              @click="${btn.handler}"
              aria-label="${this._(btn.label)}"
              title="${this._(btn.label)}"
            >
              <grampsjs-icon
                path="${btn.path}"
                color="var(--mdc-theme-primary)"
              ></grampsjs-icon>
            </md-filled-tonal-icon-button>
          `
        )}
      </p>
    `
  }

  // The tree view opens the person in its chart
  _handleTreeButtonClick() {
    fireEvent(this, 'pedigree:person-selected', {grampsId: this.data.gramps_id})
  }

  _handleTimelineButtonClick() {
    window.dispatchEvent(
      new CustomEvent('timeline:person-selected', {
        detail: {object: this.data},
      })
    )
    fireEvent(this, 'nav', {path: 'timeline'})
  }

  _handleMapButtonClick() {
    window.dispatchEvent(
      new CustomEvent('map:person-selected', {
        detail: {person: this.data},
      })
    )
    fireEvent(this, 'nav', {path: 'map'})
  }

  _handleExternalSearchClick() {
    // Helper to extract year from date string (format: "YYYY-MM-DD" or "YYYY")
    const extractYear = dateStr => {
      if (!dateStr) return ''
      const match = dateStr.match(/^\d{4}/)
      return match ? match[0] : ''
    }
    const data = {
      name_given: this.data?.profile?.name_given,
      name_surname: this.data?.profile?.name_surname,
      name_middle: this.data?.profile?.name_given?.split(' ')[1] || '',
      place_name:
        this.data?.profile?.birth?.place_name ||
        this.data?.profile?.birth?.place ||
        this.data?.profile?.death?.place_name ||
        this.data?.profile?.death?.place ||
        '',
      birth_year: extractYear(this.data?.profile?.birth?.date),
      death_year: extractYear(this.data?.profile?.death?.date),
    }
    this.dialogContent = html`
      <div>
        <grampsjs-form-external-search
          @object:cancel=${this._handleCancelDialog}
          .appState="${this.appState}"
          .data=${data}
          .dialogTitle=${this._('External Search')}
          .hideSaveButton=${true}
        >
        </grampsjs-form-external-search>
      </div>
    `
  }

  _handleCancelDialog() {
    this.dialogContent = ''
  }

  _handleDnaButtonClick() {
    fireEvent(this, 'nav', {path: `dna-matches/${this.data.gramps_id}`})
  }

  _handleFamilyEventsToggle(e) {
    this._showFamilyEvents = e.target.selected
    if (this._showFamilyEvents || this._showRelatedEvents) {
      fireEvent(this, 'person:timeline-needed')
    }
  }

  _handleRelatedEventsToggle(e) {
    this._showRelatedEvents = e.target.selected
    if (this._showFamilyEvents || this._showRelatedEvents) {
      fireEvent(this, 'person:timeline-needed')
    }
  }

  // Build a single combined ordered list from the timeline. Personal events
  // are always included; family/related are gated by their toggle. The
  // timeline API returns events in chronological order, so we preserve that
  // ordering.
  _getCombinedTimelineEvents() {
    const personalHandles = new Set(
      (this.data?.extended?.events || []).map(e => e.handle)
    )
    const familyEventHandles = new Set(
      (this.data?.extended?.families || [])
        .flatMap(f => f.event_ref_list || [])
        .map(er => er.ref)
    )

    // The timeline API returns events in chronological order. Use each
    // event's position in that array as a sort key so we can interleave
    // personal and family/related events correctly.
    const timelineOrder = new Map(
      this.timelineData.map((te, i) => [te.handle, i])
    )
    const timelineAge = new Map(
      this.timelineData.map(te => [te.handle, te.age || ''])
    )

    const entries = []

    // Personal events: always from main data (timeline may omit undated ones).
    for (const [i, event] of (this.data?.extended?.events || []).entries()) {
      const sortKey = timelineOrder.has(event.handle)
        ? timelineOrder.get(event.handle)
        : event.date?.sortval ?? Infinity
      const baseProfile = (this.data?.profile?.events || [])[i] || {}
      entries.push({
        sortKey,
        data: event,
        profile: {...baseProfile, age: timelineAge.get(event.handle) || ''},
      })
    }

    // Family/related events: only from timeline.
    for (const te of this.timelineData) {
      if (personalHandles.has(te.handle)) continue
      if (familyEventHandles.has(te.handle)) {
        if (!this._showFamilyEvents) continue
      } else {
        if (!this._showRelatedEvents) continue
      }
      const isRelated = !familyEventHandles.has(te.handle)
      const personName = isRelated
        ? [te.person?.name_given, te.person?.name_surname]
            .filter(Boolean)
            .join(' ')
        : ''
      entries.push({
        sortKey: timelineOrder.get(te.handle),
        data: {
          gramps_id: te.gramps_id,
          handle: te.handle,
          type: te.type,
          description: te.description || '',
          media_list: (te.media || []).map(h => ({ref: h})),
        },
        profile: {
          type: this._(te.type),
          date: te.date || '',
          place: te.place?.name || '',
          place_name: te.place?.name || '',
          role: isRelated ? te.person?.relationship || '' : '',
          summary: te.label || te.type || '',
          context: isRelated ? personName : this._('Family'),
          age: te.age || '',
        },
      })
    }

    entries.sort((a, b) => a.sortKey - b.sortKey)

    return {
      data: entries.map(e => e.data),
      profile: entries.map(e => e.profile),
    }
  }

  renderSectionContent(sectionKey) {
    if (sectionKey !== 'events' || this.edit) {
      return super.renderSectionContent(sectionKey)
    }

    const hasFamilies =
      (this.data?.family_list?.length || 0) +
        (this.data?.parent_family_list?.length || 0) >
      0

    const chips = hasFamilies
      ? html`
          <div class="events-chips">
            <md-chip-set>
              <md-filter-chip
                label="${this._('Personal')}"
                selected
                @click="${e => {
                  e.target.selected = true
                }}"
              ></md-filter-chip>
              <md-filter-chip
                label="${this._('Family')}"
                ?selected="${this._showFamilyEvents}"
                @click="${this._handleFamilyEventsToggle}"
              ></md-filter-chip>
              <md-filter-chip
                label="${this._('Relatives')}"
                ?selected="${this._showRelatedEvents}"
                @click="${this._handleRelatedEventsToggle}"
              ></md-filter-chip>
            </md-chip-set>
          </div>
        `
      : ''

    // While neither toggle is active (or timeline not yet loaded), show
    // the normal personal events list with full edit capability.
    if (
      (!this._showFamilyEvents && !this._showRelatedEvents) ||
      !this.timelineData.length
    ) {
      return html`
        ${chips}
        <grampsjs-events
          hasShare
          hasAdd
          hasEdit
          defaultRole="Primary"
          .appState="${this.appState}"
          .data=${this.data?.extended?.events}
          .profile=${this.data?.profile?.events}
          .eventRef=${this.data?.event_ref_list}
          ownerHandle="${this.data?.handle || ''}"
        ></grampsjs-events>
      `
    }

    // Combined chronological view using the timeline endpoint.
    const {data, profile} = this._getCombinedTimelineEvents()
    return html`
      ${chips}
      <grampsjs-events
        .appState="${this.appState}"
        .data=${data}
        .profile=${profile}
      ></grampsjs-events>
    `
  }
}

window.customElements.define('grampsjs-person', GrampsjsPerson)
