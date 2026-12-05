import {describe, expect, it, vi} from 'vitest'
import {render} from 'lit'

import {GrampsjsViewFamily} from '../../src/views/GrampsjsViewFamily.js'
import {GrampsjsViewPerson} from '../../src/views/GrampsjsViewPerson.js'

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
})
