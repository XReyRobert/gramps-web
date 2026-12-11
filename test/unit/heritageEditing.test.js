import {describe, expect, it, vi} from 'vitest'
import {render} from 'lit'

import {GrampsjsViewFamily} from '../../src/views/GrampsjsViewFamily.js'
import {GrampsjsViewPerson} from '../../src/views/GrampsjsViewPerson.js'
import {GrampsjsRelationships} from '../../src/components/GrampsjsRelationships.js'

function embed(view) {
  view.embedded = true
  view.appState = {
    permissions: {canEdit: true},
    i18n: {lang: 'en', strings: {}},
    apiPut: vi.fn().mockResolvedValue({data: []}),
  }
  return view
}

describe('Heritage editing', () => {
  it('offers family actions for an isolated person to editors only', () => {
    const person = embed(document.createElement('grampsjs-person'))
    person.data = {
      handle: 'person',
      family_list: [],
      parent_family_list: [],
      primary_name: {},
      event_ref_list: [{}],
      backlinks: {},
    }

    expect(person._getTabs(false).slice(0, 3)).toEqual([
      'relationships',
      'events',
      'names',
    ])
    person.appState = {...person.appState, permissions: {canEdit: false}}
    expect(person._getTabs(false)).toEqual(['events', 'names'])
  })

  it('activates editing on the view from the toolbar hosted by the displayed person', () => {
    const view = embed(new GrampsjsViewPerson())
    const container = document.createElement('div')
    const person = document.createElement('grampsjs-person')
    render(view.renderActions(), container, {host: person})
    container.querySelector('md-filled-tonal-button').click()
    expect(view.edit).toBe(true)
    expect(person.edit).toBe(false)
  })

  it('preserves the other members of the selected family and rejects a duplicate child', async () => {
    const view = embed(new GrampsjsViewFamily())
    vi.spyOn(view, '_updateData').mockResolvedValue()
    const family = {
      handle: 'chosen-family',
      father_handle: 'parent-1',
      mother_handle: 'parent-2',
      child_ref_list: [{ref: 'child-1', frel: 'Birth', mrel: 'Birth'}],
    }

    await expect(
      view.addObject({ref: 'child-1'}, family, 'family', 'child_ref_list')
    ).resolves.toBe(false)
    expect(view.appState.apiPut).not.toHaveBeenCalled()

    const newChild = {ref: 'child-2', frel: 'Adopted', mrel: 'Birth'}
    await expect(
      view.addObject(newChild, family, 'family', 'child_ref_list')
    ).resolves.toBe(true)
    expect(view.appState.apiPut).toHaveBeenCalledWith(
      '/api/families/chosen-family',
      {
        ...family,
        _class: 'Family',
        child_ref_list: [...family.child_ref_list, newChild],
      }
    )
  })

  it('keeps reference citations and notes available when replacing a child in Heritage', () => {
    const form = embed(document.createElement('grampsjs-form-childref'))
    form.data = {
      ref: 'child-1',
      citation_list: ['citation'],
      note_list: ['note'],
    }
    form.replaceable = true
    form.willUpdate()
    const container = document.createElement('div')
    render(form.renderForm(), container)
    expect(container.querySelector('#child-select').objectsInitial).toEqual([
      {handle: 'child-1', object_type: 'person'},
    ])
    expect(container.querySelector('#ref-citation-select')).not.toBeNull()
    expect(container.querySelector('#ref-note-select')).not.toBeNull()
  })

  it('only adds a child to the chosen family and sends the chosen relationship types', async () => {
    const view = embed(new GrampsjsViewPerson())
    view._data = {handle: 'person', gender: 0}
    vi.spyOn(view, '_updateData').mockResolvedValue()
    view.appState.apiGet = vi.fn().mockResolvedValue({
      data: {
        father_handle: 'partner',
        mother_handle: 'person',
        child_ref_list: [{ref: 'sibling'}],
        profile: {gramps_id: 'F2'},
      },
    })
    const detail = {
      action: 'addFamilyChild',
      data: {familyHandle: 'second-family', ref: 'child', mrel: 'Adopted'},
    }

    view.handleEditAction({detail})
    await expect(detail.result).resolves.toBe(true)
    expect(view.appState.apiGet).toHaveBeenCalledExactlyOnceWith(
      '/api/families/second-family'
    )
    expect(view.appState.apiPut).toHaveBeenCalledExactlyOnceWith(
      '/api/families/second-family',
      {
        _class: 'Family',
        father_handle: 'partner',
        mother_handle: 'person',
        child_ref_list: [
          {ref: 'sibling'},
          {_class: 'ChildRef', ref: 'child', frel: 'Birth', mrel: 'Adopted'},
        ],
      }
    )
  })

  it('refuses to fill a parent slot that was filled after the panel loaded', async () => {
    const view = embed(new GrampsjsViewPerson())
    view._data = {handle: 'person'}
    view.appState.apiGet = vi.fn().mockResolvedValue({
      data: {
        father_handle: 'parent',
        child_ref_list: [{ref: view._data.handle}],
      },
    })
    const detail = {
      action: 'addFamilyParent',
      data: {familyHandle: 'family', role: 'father', ref: 'another-parent'},
    }

    view.handleEditAction({detail})
    await expect(detail.result).resolves.toBe(false)
    expect(view.appState.apiPut).not.toHaveBeenCalled()
  })

  it('keeps the family dialog open and saves exactly once after a successful retry', async () => {
    const links = embed(new GrampsjsRelationships())
    const form = {saving: false, saveError: ''}
    const action = {
      currentTarget: form,
      detail: {data: {ref: 'child', mrel: 'Adopted'}},
      preventDefault: vi.fn(),
      stopPropagation: vi.fn(),
    }
    links.dialogContent = 'child form'
    let failed = true
    const save = vi.fn(e => {
      if (failed) e.detail.error = 'The server refused the link.'
      e.detail.result = Promise.resolve(!failed)
    })
    links.addEventListener('edit:action', save)

    await links._submitFamilyAction(action, 'addFamilyChild', {
      familyHandle: 'family',
    })
    expect(form.saveError).toBe('The server refused the link.')
    expect(links.dialogContent).toBe('child form')

    failed = false
    await links._submitFamilyAction(action, 'addFamilyChild', {
      familyHandle: 'family',
    })
    expect(form.saveError).toBe('')
    expect(links.dialogContent).toBe('')
    expect(save).toHaveBeenCalledTimes(2)
    expect(save.mock.calls[1][0].detail.data).toEqual({
      familyHandle: 'family',
      ref: 'child',
      mrel: 'Adopted',
    })
  })
})
