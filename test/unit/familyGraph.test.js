import {describe, it, expect} from 'vitest'
import {FamilyGraph} from '../../src/charts/model/FamilyGraph.js'

const childRef = (ref, frel = 'Birth', mrel = 'Birth') => ({ref, frel, mrel})

const family = (handle, father, mother, children = []) => ({
  handle,
  father_handle: father,
  mother_handle: mother,
  child_ref_list: children,
})

// R is the father in f1 and the mother in f2, and appears in f3 without
// being a parent there. S has no extended data.
const fParents = family('fP', 'F', '', [childRef('R')])
const f1 = family('f1', 'R', 'S', [
  childRef('A'),
  childRef('B', 'Adopted', 'Birth'),
])
const f2 = family('f2', 'T', 'R', [childRef('C', 'Birth', 'Foster')])
const f3 = family('f3', 'Q', 'Z', [childRef('Y')])
const R = {
  handle: 'R',
  gramps_id: 'I1',
  extended: {primary_parent_family: fParents, families: [f1, f2, f3]},
}
const S = {handle: 'S', gramps_id: 'I2'}
const graph = new FamilyGraph([R, S])

describe('FamilyGraph', () => {
  it('looks up people by handle and Gramps ID', () => {
    expect(graph.person('R')).toBe(R)
    expect(graph.personByGrampsId('I2')).toBe(S)
    expect(graph.person('X')).toBeUndefined()
    expect(graph.personByGrampsId('I9')).toBeUndefined()
  })

  it('keeps the first person for a duplicate Gramps ID', () => {
    const duplicates = new FamilyGraph([
      {handle: 'a', gramps_id: 'I1'},
      {handle: 'b', gramps_id: 'I1'},
    ])
    expect(duplicates.personByGrampsId('I1').handle).toBe('a')
  })

  it('returns parents with an empty string for unknown ones', () => {
    expect(graph.parents('R')).toEqual({father: 'F', mother: ''})
    expect(graph.parents('S')).toEqual({father: '', mother: ''})
    expect(graph.parents('X')).toEqual({father: '', mother: ''})
  })

  it('returns children across the families where the person is a parent', () => {
    expect(graph.children('R')).toEqual(['A', 'B', 'C'])
  })

  it('returns children with their relation to this parent', () => {
    expect(graph.childRelations('R')).toEqual([
      {handle: 'A', relation: 'Birth'},
      {handle: 'B', relation: 'Adopted'},
      {handle: 'C', relation: 'Foster'},
    ])
  })

  it('returns the relation to each parent, Birth when unknown', () => {
    expect(graph.parentRelations('R')).toEqual({
      father: 'Birth',
      mother: 'Birth',
    })
    const adopted = new FamilyGraph([
      {
        handle: 'B',
        extended: {primary_parent_family: f1, families: []},
      },
    ])
    expect(adopted.parentRelations('B')).toEqual({
      father: 'Adopted',
      mother: 'Birth',
    })
    expect(graph.parentRelations('S')).toEqual({
      father: 'Birth',
      mother: 'Birth',
    })
  })

  it('lists a child in several families of the parent once', () => {
    // M had G with an unknown father, then married S, who took G in
    const fFirst = family('fFirst', '', 'M', [childRef('G')])
    const fSecond = family('fSecond', 'S', 'M', [
      childRef('H'),
      childRef('G', 'Stepchild', 'Birth'),
    ])
    const people = (...families) => [
      {handle: 'M', extended: {families}},
      {handle: 'S', extended: {families: [fSecond]}},
      {handle: 'G', extended: {primary_parent_family: fFirst}},
    ]
    // From the primary parent family, wherever it is in the family list
    expect(
      new FamilyGraph(people(fSecond, fFirst)).childRelations('M')
    ).toEqual([
      {handle: 'H', relation: 'Birth'},
      {handle: 'G', relation: 'Birth'},
    ])
    expect(
      new FamilyGraph(people(fFirst, fSecond)).childRelations('S')
    ).toEqual([
      {handle: 'H', relation: 'Birth'},
      {handle: 'G', relation: 'Stepchild'},
    ])
    // From the first family for a child who was not fetched
    const unfetched = new FamilyGraph([
      {handle: 'M', extended: {families: [fSecond, fFirst]}},
    ])
    expect(unfetched.children('M')).toEqual(['H', 'G'])
  })

  it('returns no children for a person without families', () => {
    expect(graph.children('S')).toEqual([])
    expect(graph.children('X')).toEqual([])
  })

  it('returns all people in the order they were fetched', () => {
    expect(graph.people()).toEqual([R, S])
  })

  it('limits the close graph to returned people in the focus person’s families', () => {
    const birth = family('birth', 'F', 'M', [childRef('R'), childRef('J')])
    const adoptive = family('adoptive', 'D', 'E', [childRef('R', 'Adopted')])
    const root = {
      ...R,
      extended: {
        ...R.extended,
        primary_parent_family: birth,
        parent_families: [birth, adoptive],
      },
    }
    const related = ['J', 'S', 'T', 'A', 'B', 'C', 'F', 'M', 'D']
    const extended = new FamilyGraph([
      root,
      ...['G', 'Q', 'Y', ...related].map(handle => ({handle})),
    ])
    const close = extended.closeFamily('R')
    expect(close.people().map(person => person.handle)).toEqual([
      'R',
      ...related,
    ])
    expect(close.person('E')).toBeUndefined()
    expect(close.parentFamilies('R')).toEqual([birth, adoptive])
    expect(extended.person('G')).toBeDefined()
  })

  it('keeps relatives reachable through another branch when a branch is collapsed', () => {
    const parents = family('parents', 'A', 'B', [childRef('R')])
    const familyA = family('familyA', 'G', 'M', [childRef('A')])
    const familyB = family('familyB', 'G', 'N', [childRef('B', 'Adopted')])
    const familyM = family('familyM', 'H', '', [childRef('M')])
    const people = [parents, familyA, familyB, familyM].map(parentFamily => ({
      handle: parentFamily.child_ref_list[0].ref,
      extended: {primary_parent_family: parentFamily},
    }))
    const related = new FamilyGraph([
      ...people,
      ...['G', 'N', 'H'].map(handle => ({handle})),
    ])
    const branches = new Map(
      ['A', 'B', 'M'].map(handle => [handle, new Map([['ancestors', 'one']])])
    )
    expect(
      related
        .closeFamily('R', branches)
        .people()
        .map(p => p.handle)
    ).toEqual(['R', 'A', 'B', 'M', 'G', 'N', 'H'])
    branches.delete('A')
    expect(
      related
        .closeFamily('R', branches)
        .people()
        .map(p => p.handle)
    ).toEqual(['R', 'A', 'B', 'G', 'N'])
  })

  it('finds full expansion choices even when the first generation is visible', () => {
    const parents = family('parents', 'A', 'B', [childRef('R')])
    const earlier = family('earlier', 'G', 'private', [childRef('A')])
    const related = new FamilyGraph([
      {handle: 'R', extended: {primary_parent_family: parents}},
      {handle: 'A', extended: {primary_parent_family: earlier}},
      {
        handle: 'B',
        extended: {
          primary_parent_family: family('hidden', 'private', '', [
            childRef('B'),
          ]),
        },
      },
      {handle: 'G'},
    ])
    const visible = related.closeFamily('R')
    const options = related.branchExpansion(visible, 'ancestors')
    expect(options.direct).toEqual(new Set(['A']))
    expect(options.full).toEqual(new Set(['A', 'R']))
    const branches = new Map([['R', new Map([['ancestors', 'full']])]])
    expect(
      related
        .closeFamily('R', branches)
        .people()
        .map(person => person.handle)
    ).toEqual(['R', 'A', 'B', 'G'])
  })

  it('fully expands one direction across shared relatives and cycles', () => {
    const relationships = [
      family('parents', 'A', 'B', [childRef('R')]),
      family('parentsA', 'G', 'M', [childRef('A')]),
      family('parentsB', 'G', '', [childRef('B')]),
      family('parentsG', 'H', '', [childRef('G')]),
      family('parentsM', 'H', 'D', [childRef('M')]),
      family('cycle', 'A', '', [childRef('H')]),
    ]
    const related = new FamilyGraph(
      relationships
        .map(parentFamily => ({
          handle: parentFamily.child_ref_list[0].ref,
          extended: {primary_parent_family: parentFamily},
        }))
        .concat({handle: 'D'})
    )
    expect([...related.branchLine('A', 'ancestors')]).toEqual([
      'G',
      'M',
      'H',
      'D',
    ])
    const branches = new Map([
      ['A', new Map([['ancestors', 'full']])],
      ['B', new Map([['ancestors', 'one']])],
    ])
    expect(
      related
        .closeFamily('R', branches)
        .people()
        .map(person => person.handle)
    ).toEqual(['R', 'A', 'B', 'G', 'M', 'H', 'D'])
    branches.delete('A')
    expect(
      related
        .closeFamily('R', branches)
        .people()
        .map(person => person.handle)
    ).toEqual(['R', 'A', 'B', 'G'])
  })

  it('adds children across a relative’s unions in both expansion modes', () => {
    const family1 = family('family1', 'A', 'B', [childRef('R'), childRef('S')])
    const family2 = family('family2', 'S', 'T', [childRef('C')])
    const family3 = family('family3', 'S', 'U', [childRef('D')])
    const family4 = family('family4', 'C', '', [childRef('E')])
    const graph = new FamilyGraph([
      {handle: 'R', extended: {primary_parent_family: family1}},
      {handle: 'S', extended: {families: [family2, family3]}},
      {handle: 'C', extended: {families: [family4]}},
      {handle: 'D'},
      {handle: 'E'},
    ])
    const branches = new Map([['S', new Map([['descendants', 'one']])]])
    expect(
      graph
        .closeFamily('R', branches)
        .people()
        .map(p => p.handle)
    ).toEqual(['R', 'S', 'C', 'D'])
    branches.set('C', new Map([['descendants', 'one']]))
    expect(graph.closeFamily('R', branches).person('E')).toBeDefined()
    branches.delete('C')
    branches.set('S', new Map([['descendants', 'full']]))
    expect(graph.closeFamily('R', branches).person('E')).toBeDefined()
  })

  it('indexes the families people refer to', () => {
    expect(graph.family('f2')).toBe(f2)
    expect(graph.family('fP')).toBe(fParents)
    expect(graph.family('nope')).toBeUndefined()
  })

  it('returns the families in which a person is a partner', () => {
    expect(graph.partnerFamilies('R')).toEqual([f1, f2, f3])
    expect(graph.partnerFamilies('S')).toEqual([])
  })

  it('returns the primary parent family first, then the other ones', () => {
    const adoptive = family('fA', 'A', 'B', [childRef('K', 'Adopted')])
    const birth = family('fB', 'F', 'M', [childRef('K')])
    const withParents = new FamilyGraph([
      {
        handle: 'K',
        gramps_id: 'I3',
        extended: {
          primary_parent_family: birth,
          parent_families: [adoptive, birth],
        },
      },
    ])
    expect(withParents.parentFamilies('K')).toEqual([birth, adoptive])
    expect(withParents.family('fA')).toBe(adoptive)
    expect(graph.parentFamilies('R')).toEqual([fParents])
    expect(graph.parentFamilies('S')).toEqual([])
  })
})
