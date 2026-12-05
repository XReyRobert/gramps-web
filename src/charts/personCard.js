import {local, select} from 'd3-selection'
import {chartNameDisplayFormat, fireEvent} from '../util.js'
import {
  appendAddPersonButton,
  colorAddPersonButtons,
} from './addPersonButton.js'
import {chartPalette} from './palette.js'
import {isHoverDevice} from './util.js'
import {SYMBOL_SETS, SYMBOL_SET_DEFAULT} from '../symbols.js'

// Pattern ids must be unique in the document, and the same person can be
// shown in several cards
let imagePatternCount = 0

// Multiple appearances of the same record do not make a name ambiguous.
export function personIdsWithSharedName(people) {
  const firstByName = new Map()
  const sharedIds = new Set()
  for (const person of people) {
    const id = person?.gramps_id
    const {name_given: given, name_surname: surname} = person?.profile ?? {}
    const name = [given, surname]
      .filter(Boolean)
      .join(' ')
      .normalize('NFKC')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim()
    if (!name || !id) continue
    const first = firstByName.get(name)
    if (!first) {
      firstByName.set(name, id)
    } else if (first !== id) {
      sharedIds.add(first)
      sharedIds.add(id)
    }
  }
  return sharedIds
}

export function chartPersonLabel(person, {showId, focusLabel, openLabel} = {}) {
  const profile = person?.profile ?? {}
  const {name_given: given, name_surname: surname, birth, death} = profile
  const id = person?.gramps_id ?? profile.gramps_id
  const name = [given, surname].filter(Boolean).join(' ')
  const dates = showId
    ? [birth?.date, death?.date].filter(Boolean).join(' – ')
    : ''
  return [name || id, name && showId ? id : '', dates, focusLabel, openLabel]
    .filter(Boolean)
    .join(', ')
}

// Shortens `s` to fit `length` pixels, estimating the character width
function clipString(s, length) {
  if (!s) {
    return ''
  }
  const fontSize = 13
  const nChar = length / (fontSize * 0.6)
  if (s.length <= nChar) {
    return s
  }
  if (nChar < 2) {
    return ''
  }
  return `${s.slice(0, nChar - 2)}…`
}

// Appends the visible part of a person card, centred on each node of the
// selection. `profile(d)` returns the person's profile, and `imageUrl(d)`
// returns the URL of their image or an empty string. Colours come from
// `palette`.
export function appendPersonCard(
  nodes,
  {
    profile,
    imageUrl = () => '',
    boxWidth = 190,
    boxHeight = 90,
    imgPadding = 10,
    nameDisplayFormat = chartNameDisplayFormat.surnameThenGiven,
    birthSymbol = SYMBOL_SETS[SYMBOL_SET_DEFAULT].birthSymbol,
    deathSymbol = SYMBOL_SETS[SYMBOL_SET_DEFAULT].deathSymbol,
    palette = chartPalette,
  }
) {
  const left = -boxWidth / 2
  const top = -boxHeight / 2
  const imgRadius = (boxHeight - imgPadding * 2) / 2
  const textPadding = d =>
    imageUrl(d) ? 2 * imgRadius + 2 * imgPadding : 2 * imgPadding

  nodes
    .append('rect')
    .attr('fill', d => palette.sex[profile(d)?.sex] ?? palette.sex.U)
    .attr('x', left - 4)
    .attr('y', top + 0.5)
    .attr('width', 24)
    .attr('height', boxHeight - 1)
    .attr('rx', 12)
    .attr('ry', 12)

  nodes
    .append('rect')
    .attr('fill', palette.personBox)
    .attr('x', left)
    .attr('y', top)
    .attr('width', boxWidth)
    .attr('height', boxHeight)
    .attr('rx', 8)
    .attr('ry', 8)

  const surnameFirst =
    nameDisplayFormat === chartNameDisplayFormat.surnameThenGiven
  const hasName = p => p?.name_given || p?.name_surname
  const lines = [
    {
      show: hasName,
      text: p =>
        surnameFirst ? `${p.name_surname || '…'},` : p.name_given || '…',
      weight: 500,
    },
    {
      show: hasName,
      text: p => (surnameFirst ? p.name_given || '…' : p.name_surname || '…'),
      weight: 500,
    },
    {
      show: p => p?.birth?.date,
      text: p => `${birthSymbol} ${p.birth.date}`,
      weight: 350,
    },
    {
      show: p => p?.death?.date,
      text: p => `${deathSymbol} ${p.death.date}`,
      weight: 350,
    },
  ]
  lines.forEach((line, i) => {
    nodes
      .filter(d => line.show(profile(d)))
      .append('text')
      .attr('x', d => left + textPadding(d))
      .attr('y', top + 25 + 17 * i)
      .attr('text-anchor', 'start')
      .attr('font-weight', line.weight)
      .attr('fill', palette.text)
      .attr('paint-order', 'stroke')
      .text(d => clipString(line.text(profile(d)), boxWidth - textPadding(d)))
  })

  nodes
    .filter(d => imageUrl(d))
    .each(function (d) {
      imagePatternCount += 1
      const patternId = `person-card-image-${imagePatternCount}`
      const node = select(this)
      node
        .append('defs')
        .append('pattern')
        .attr('id', patternId)
        .attr('width', 1)
        .attr('height', 1)
        .append('image')
        .attr('width', 2 * imgRadius)
        .attr('height', 2 * imgRadius)
        .attr('xlink:href', imageUrl(d))
      node
        .append('circle')
        .attr('r', imgRadius)
        .attr('cx', left + imgPadding + imgRadius)
        .attr('cy', top + imgPadding + imgRadius)
        .attr('fill', `url(#${patternId})`)
    })
}

// Sets click and hover handling on each node of the selection, and adds the
// add person button in edit mode. Calling it again updates the nodes in place.
export function setPersonCardInteraction(
  nodes,
  {
    profile,
    handle,
    boxWidth = 190,
    boxHeight = 90,
    canEdit = false,
    palette = chartPalette,
    personLabel,
  }
) {
  const grampsIdOf = d => profile(d)?.gramps_id
  const canSelect = d => !canEdit && Boolean(grampsIdOf(d))
  const selectPerson = function (event, d) {
    if (canSelect(d)) {
      fireEvent(this, 'pedigree:person-selected', {grampsId: grampsIdOf(d)})
    }
  }
  nodes
    .style('cursor', d => (canSelect(d) ? 'pointer' : 'default'))
    .attr('tabindex', d => (canSelect(d) ? 0 : null))
    .attr('role', d => (canSelect(d) ? 'button' : null))
    .attr('aria-label', d => {
      if (!canSelect(d)) return null
      if (personLabel) return personLabel(d)
      const {name_given: given, name_surname: surname} = profile(d)
      return [given, surname].filter(Boolean).join(' ') || grampsIdOf(d)
    })
    .on('click', selectPerson)
    .on('keydown', function (event, d) {
      if (canSelect(d) && (event.key === 'Enter' || event.key === ' ')) {
        event.preventDefault()
        selectPerson.call(this, event, d)
      }
    })
  // The preview shows while the pointer is on the card itself, so buttons
  // next to the card in the node do not show it
  nodes
    .select('.person-card')
    .on('mouseenter', function (event, d) {
      const grampsId = profile(d)?.gramps_id
      if (canEdit || !grampsId || !isHoverDevice()) {
        return
      }
      fireEvent(window, 'object:preview-show', {
        objectType: 'person',
        grampsId,
        anchorRect: this.getBoundingClientRect(),
        chart: true,
      })
    })
    .on('mouseleave', () => {
      if (isHoverDevice()) {
        fireEvent(window, 'object:preview-hide')
      }
    })

  if (!canEdit) {
    nodes.selectAll('.add-person-btn').remove()
    return
  }
  // Selecting existing buttons passes them the current data of their node
  colorAddPersonButtons(nodes.select('.add-person-btn'), palette)
  appendAddPersonButton(
    nodes.filter(function () {
      return !this.querySelector('.add-person-btn')
    }),
    boxWidth / 2 - 14,
    -boxHeight / 2 + 14,
    handle,
    palette
  )
}

// The inputs each card was last drawn with
const cardInputs = local()

// Draws the card of each node whose person, image, name format or palette
// changed since its card was last drawn. The data of each node has a
// `person`, and each node has a `.person-card` group for the card.
export function drawChangedCards(
  nodes,
  {
    getImageUrl = () => '',
    nameDisplayFormat,
    birthSymbol,
    deathSymbol,
    palette = chartPalette,
    boxWidth,
    boxHeight,
  }
) {
  const changed = new Set()
  nodes.each(function (d) {
    const inputs = {
      person: d.person,
      imageUrl: getImageUrl(d),
      nameDisplayFormat,
      birthSymbol,
      deathSymbol,
      palette,
    }
    const previous = cardInputs.get(this)
    cardInputs.set(this, inputs)
    if (
      !previous ||
      Object.keys(inputs).some(key => inputs[key] !== previous[key])
    ) {
      changed.add(this)
    }
  })
  const cards = nodes
    .filter(function () {
      return changed.has(this)
    })
    .select('.person-card')
  cards.selectChildren().remove()
  appendPersonCard(cards, {
    profile: d => d.person?.profile,
    imageUrl: getImageUrl,
    boxWidth,
    boxHeight,
    nameDisplayFormat,
    birthSymbol,
    deathSymbol,
    palette,
  })
}

// Sets click and hover handling and add person buttons on nodes whose data
// have a `person` and a `handle`, or removes them without `interactive`
export function updatePersonCardInteraction(
  nodes,
  {
    interactive,
    canEdit,
    palette = chartPalette,
    boxWidth,
    boxHeight,
    personLabel,
  }
) {
  if (!interactive) {
    clearPersonCardInteraction(nodes)
    return
  }
  setPersonCardInteraction(nodes, {
    profile: d => d.person?.profile,
    handle: d => d.handle,
    boxWidth,
    boxHeight,
    canEdit,
    palette,
    personLabel,
  })
}

// Removes what `setPersonCardInteraction` added: click and hover handling,
// cursors and add person buttons
export function clearPersonCardInteraction(nodes) {
  nodes.style('cursor', null).on('click', null)
  nodes.select('.person-card').on('mouseenter mouseleave', null)
  nodes.selectAll('.add-person-btn').remove()
}
