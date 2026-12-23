export const COLLECTION_INDEX_URL = 'https://cdn.jsdelivr.net/gh/Huaminyo/frogy-pixel-assets@main/collection-index.json'
const COLLECTION_IMAGE_BASE_URL = 'https://cdn.jsdelivr.net/gh/Huaminyo/frogy-pixel-assets@main/images'

export const COLLECTION_INDEX_TOTAL = 10_000
const expectedTotal = COLLECTION_INDEX_TOTAL
const expectedRowsPerSlide = 3
const sourceColumnsPerRow = 10
const sourceItemsPerSlide = expectedRowsPerSlide * sourceColumnsPerRow
const displayColumnsPerRow = 3
const displayItemsPerSlide = expectedRowsPerSlide * displayColumnsPerRow

type SourceToken = {
  token: number
  name: string
  image: string
  category: string
  tier: string
}

export type FrogyPixelToken = SourceToken & {
  imageUrl: string
}

export type CollectionFilterCounts = Record<string, Record<string, number>>

export type CollectionData = {
  total: number
  rowsPerSlide: number
  columnsPerRow: number
  itemsPerSlide: number
  totalSlides: number
  categories: string[]
  rarities: string[]
  tokens: FrogyPixelToken[]
  filterCounts: CollectionFilterCounts
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}

function invalidIndex(reason: string): never {
  throw new Error(`Official collection index is invalid: ${reason}`)
}

export function parseCollectionIndex(value: unknown): CollectionData {
  if (!isRecord(value)) return invalidIndex('expected an object')

  const { total, rowsPerSlide, columnsPerRow, itemsPerSlide, totalSlides, imageBase, slides } = value
  if (total !== expectedTotal) return invalidIndex(`expected ${expectedTotal} tokens`)
  if (rowsPerSlide !== expectedRowsPerSlide || columnsPerRow !== sourceColumnsPerRow) {
    return invalidIndex('source slide structure is not 3 rows by 10 columns')
  }
  if (itemsPerSlide !== sourceItemsPerSlide) return invalidIndex('source slide item count does not match its rows and columns')
  if (totalSlides !== Math.ceil(expectedTotal / sourceItemsPerSlide)) return invalidIndex('source slide count does not match the index structure')
  if (imageBase !== 'images/') return invalidIndex('unexpected image base path')
  if (!Array.isArray(slides) || slides.length !== totalSlides) return invalidIndex('slide data is incomplete')

  const tokens: FrogyPixelToken[] = []

  slides.forEach((slide, slideIndex) => {
    if (!isRecord(slide) || slide.slide !== slideIndex + 1 || !Array.isArray(slide.rows)) {
      invalidIndex(`slide ${slideIndex + 1} has an invalid structure`)
    }
    if (slide.rows.length > expectedRowsPerSlide) invalidIndex(`slide ${slideIndex + 1} has too many rows`)

    const rowTokens: unknown[] = []
    for (const row of slide.rows) {
      if (!Array.isArray(row) || row.length > sourceColumnsPerRow) {
        invalidIndex(`slide ${slideIndex + 1} has an invalid row`)
      }
      rowTokens.push(...row)
    }
    if (slide.itemCount !== rowTokens.length) invalidIndex(`slide ${slideIndex + 1} item count does not match its rows`)

    for (const item of rowTokens) {
      if (!isRecord(item)) invalidIndex(`slide ${slideIndex + 1} contains an invalid token`)
      const { token, name, image, category, tier } = item
      if (!Number.isInteger(token) || (token as number) < 1 || (token as number) > expectedTotal) {
        invalidIndex(`slide ${slideIndex + 1} contains an invalid token number`)
      }
      if (!isNonEmptyString(name) || !isNonEmptyString(category) || !isNonEmptyString(tier)) {
        invalidIndex(`token ${String(token)} is missing its name, category, or tier`)
      }
      if (image !== `images/${String(token)}.gif`) {
        invalidIndex(`token ${String(token)} does not use its canonical GIF path`)
      }

      tokens.push({
        token: token as number,
        name,
        image,
        category,
        tier,
        imageUrl: `${COLLECTION_IMAGE_BASE_URL}/${String(token)}.gif`,
      })
    }
  })

  tokens.sort((a, b) => a.token - b.token)
  let closedCategoryIndex = 0
  for (const item of tokens) {
    if (item.category !== 'AI Agents Only') continue
    item.category = closedCategoryIndex < 200 ? 'Trading Sim' : closedCategoryIndex < 400 ? 'Aim Trainer' : 'Kart Arena'
    closedCategoryIndex += 1
  }
  if (tokens.length !== expectedTotal) return invalidIndex(`found ${tokens.length} tokens instead of ${expectedTotal}`)
  if (tokens.some((item, index) => item.token !== index + 1)) {
    return invalidIndex('token numbers contain duplicates or gaps')
  }

  const categories = [...new Set(tokens.map(({ category }) => category))]
  const rarityOrder = ['Mythic', 'Legendary', 'Epic', 'Rare', 'Common']
  const rarities = rarityOrder.filter((r) => tokens.some(({ tier }) => tier === r))
  const filterCounts: CollectionFilterCounts = {}

  for (const category of ['All', ...categories]) {
    filterCounts[category] = {
      All: 0,
      ...Object.fromEntries(rarities.map((rarity) => [rarity, 0])),
    }
  }

  for (const item of tokens) {
    filterCounts.All.All += 1
    filterCounts.All[item.tier] += 1
    filterCounts[item.category].All += 1
    filterCounts[item.category][item.tier] += 1
  }

  return {
    total: expectedTotal,
    rowsPerSlide: expectedRowsPerSlide,
    columnsPerRow: displayColumnsPerRow,
    itemsPerSlide: displayItemsPerSlide,
    totalSlides: Math.ceil(expectedTotal / displayItemsPerSlide),
    categories,
    rarities,
    tokens,
    filterCounts,
  }
}
