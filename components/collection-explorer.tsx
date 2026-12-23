'use client'

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent, type MouseEvent } from 'react'
import { createPortal } from 'react-dom'
import useSWR from 'swr'
import {
  COLLECTION_INDEX_URL,
  parseCollectionIndex,
  type CollectionData,
  type FrogyPixelToken,
} from '@/lib/frogy-collection'

async function fetchCollectionIndex(url: string): Promise<CollectionData> {
  const response = await fetch(url, { cache: 'no-cache' })
  if (!response.ok) throw new Error(`Collection index returned HTTP ${response.status}`)
  return parseCollectionIndex(await response.json())
}

function FrogyPixelCard({ token, onOpen }: { token: FrogyPixelToken; onOpen: (token: FrogyPixelToken, trigger: HTMLButtonElement) => void }) {
  const style = {
    '--rarity-color': `var(--rarity-${token.tier.toLowerCase()})`,
  } as CSSProperties
  const [loaded, setLoaded] = useState(false)
  const [retry, setRetry] = useState(0)

  return (
    <button
      className="nft-card"
      type="button"
      data-rarity={token.tier.toLowerCase()}
      data-category={token.category}
      data-token-id={token.token}
      data-image-url={token.imageUrl}
      style={style}
      onClick={(event) => onOpen(token, event.currentTarget)}
    >
      <span className="nft-plate">
        <span className="nft-plate-labels">
          <span className="nft-token-id">FROGY PIXEL #{token.token}</span>
        </span>
        <span className="nft-card-art-frame">
          {!loaded && <span className="nft-card-loading" role="status">LOADING #{token.token}</span>}
          <img
            className="nft-card-animation"
            src={retry ? `${token.imageUrl}?retry=${retry}` : token.imageUrl}
            alt=""
            loading="lazy"
            decoding="async"
            onLoad={() => setLoaded(true)}
            onError={() => { if (retry < 2) setRetry(retry + 1) }}
          />
        </span>
      </span>
      <span className="nft-meta">
        <strong className="nft-title">{token.name}</strong>
        <span className="nft-card-category">{token.category}</span>
        <span className="nft-rarity-label">{token.tier}</span>
      </span>
    </button>
  )
}

export function CollectionExplorer() {
  const { data: collection, error, mutate } = useSWR(COLLECTION_INDEX_URL, fetchCollectionIndex, {
    revalidateOnFocus: false,
    shouldRetryOnError: false,
  })
  const [activeCategory, setActiveCategory] = useState('All')
  const [activeRarity, setActiveRarity] = useState('All')
  const [currentSlide, setCurrentSlide] = useState(1)
  const [slideJump, setSlideJump] = useState('')
  const [tokenSearch, setTokenSearch] = useState('')
  const [searchError, setSearchError] = useState('')
  const [traits, setTraits] = useState<{ trait_type: string; value: string | number }[] | null>(null)
  const [traitsError, setTraitsError] = useState(false)
  const [selectedTokenId, setSelectedTokenId] = useState<number | null>(null)
  const [isClosing, setIsClosing] = useState(false)
  const dialogRef = useRef<HTMLDivElement>(null)
  const cardTriggerRef = useRef<HTMLButtonElement | null>(null)
  const closeTimerRef = useRef<number | null>(null)

  const matchingTokens = useMemo(() => collection?.tokens.filter((token) => (
    (activeCategory === 'All' || token.category === activeCategory)
    && (activeRarity === 'All' || token.tier === activeRarity)
  )) ?? [], [activeCategory, activeRarity, collection])
  const matchingCount = matchingTokens.length
  const itemsPerSlide = collection?.itemsPerSlide ?? 9
  const slideCount = Math.max(1, Math.ceil(matchingCount / itemsPerSlide))
  const currentSlideNumber = Math.min(currentSlide, slideCount)
  const slideStart = (currentSlideNumber - 1) * itemsPerSlide
  const visibleTokens = matchingTokens.slice(slideStart, slideStart + itemsPerSlide)
  const selectedIndex = matchingTokens.findIndex((token) => token.token === selectedTokenId)
  const selectedToken = selectedIndex >= 0 ? matchingTokens[selectedIndex] : undefined
  const selectedCategoryCount = selectedToken ? collection?.filterCounts[selectedToken.category].All ?? 0 : 0
  const detailStyle = selectedToken ? {
    '--rarity-color': `var(--rarity-${selectedToken.tier.toLowerCase()})`,
  } as CSSProperties : undefined
  const isModalOpen = selectedTokenId !== null
  const visibleTokenRange = visibleTokens.length
    ? `${visibleTokens[0].token}–${visibleTokens[visibleTokens.length - 1].token}`
    : ''

  const openDetails = useCallback((token: FrogyPixelToken, trigger: HTMLButtonElement) => {
    if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current)
    closeTimerRef.current = null
    cardTriggerRef.current = trigger
    setIsClosing(false)
    setSelectedTokenId(token.token)
  }, [])

  const closeDetails = useCallback(() => {
    if (isClosing || closeTimerRef.current !== null) return
    setIsClosing(true)
    closeTimerRef.current = window.setTimeout(() => {
      setSelectedTokenId(null)
      setIsClosing(false)
      closeTimerRef.current = null
    }, 220)
  }, [isClosing])

  const moveToken = useCallback((direction: -1 | 1) => {
    const nextToken = matchingTokens[selectedIndex + direction]
    if (nextToken) setSelectedTokenId(nextToken.token)
  }, [matchingTokens, selectedIndex])

  useEffect(() => {
    if (!isModalOpen) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const focusFrame = window.requestAnimationFrame(() => {
      dialogRef.current?.querySelector<HTMLButtonElement>('.nft-detail-close')?.focus()
    })

    return () => {
      document.body.style.overflow = previousOverflow
      window.cancelAnimationFrame(focusFrame)
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current)
        closeTimerRef.current = null
      }
      window.requestAnimationFrame(() => {
        if (cardTriggerRef.current?.isConnected) cardTriggerRef.current.focus()
      })
    }
  }, [isModalOpen])

  useEffect(() => {
    if (!isModalOpen) return
    const handleModalKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        closeDetails()
        return
      }
      if (event.key === 'ArrowLeft') {
        event.preventDefault()
        moveToken(-1)
        return
      }
      if (event.key === 'ArrowRight') {
        event.preventDefault()
        moveToken(1)
        return
      }
      if (event.key !== 'Tab' || !dialogRef.current) return
      const focusable = Array.from(dialogRef.current.querySelectorAll<HTMLElement>('button:not(:disabled), a[href]'))
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (!first || !last) return
      if (!dialogRef.current.contains(document.activeElement)) {
        event.preventDefault()
        ;(event.shiftKey ? last : first).focus()
      } else if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', handleModalKeyDown)
    return () => document.removeEventListener('keydown', handleModalKeyDown)
  }, [closeDetails, isModalOpen, moveToken])

  useEffect(() => {
    setCurrentSlide((slide) => Math.min(slide, slideCount))
  }, [slideCount])

  useEffect(() => {
    setTraits(null); setTraitsError(false)
    if (!selectedTokenId) return
    let live = true
    fetch(`https://cdn.jsdelivr.net/gh/Huaminyo/frogy-pixel-website@main/public/testnet-metadata/${selectedTokenId}.json`)
      .then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json() })
      .then((d) => { if (live && d?.attributes) setTraits(d.attributes) })
      .catch(() => { if (live) setTraitsError(true) })
    return () => { live = false }
  }, [selectedTokenId])

  function handleBackdropClick(event: MouseEvent<HTMLDivElement>) {
    if (event.target === event.currentTarget) closeDetails()
  }

  function updateCategory(category: string) {
    setActiveCategory(category)
    setCurrentSlide(1)
    setSlideJump('')
  }

  function updateRarity(rarity: string) {
    setActiveRarity(rarity)
    setCurrentSlide(1)
    setSlideJump('')
  }

  function searchToken(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const id = Number.parseInt(tokenSearch.replace('#', ''), 10)
    const token = collection?.tokens.find((t) => t.token === id)
    if (!token) { setSearchError('Enter a token number from 1 to 10,000.'); return }
    setSearchError('')
    setActiveCategory('All'); setActiveRarity('All')
    setCurrentSlide(Math.ceil(id / itemsPerSlide))
    setSelectedTokenId(id)
  }

  function jumpToSlide(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const requested = Number.parseInt(slideJump, 10)
    if (!Number.isFinite(requested)) return
    setCurrentSlide(Math.min(slideCount, Math.max(1, requested)))
  }

  return (
    <section id="collection" className="chapter collection-chapter" aria-labelledby="collection-title">
      <div className="chapter-rail"><span>04 / THE COLLECTION</span><span>{collection ? `${collection.total.toLocaleString('en-US')} INDEXED TOKENS` : 'OFFICIAL INDEX'}</span></div>
      <div className="chapter-inner">
        <div className="section-heading split-heading">
          <div>
            <p className="eyebrow">FROGY PIXEL / OFFICIAL 10,000-TOKEN INDEX</p>
            <h2 id="collection-title">Frogy Pixel <span>collection.</span></h2>
            <p className="section-intro">Official 10,000-token animated GIF index. Browsing is open to everyone without a wallet or gate.</p>
          </div>
          <span className="stamp-chip">OFFICIAL ANIMATED GIFS</span>
        </div>

        {error && !collection ? (
          <div className="collection-load-error" role="alert">
            <p>The official collection index could not be loaded.</p>
            <button type="button" className="collection-page-button" onClick={() => void mutate()}>Retry index</button>
          </div>
        ) : !collection ? (
          <p className="collection-loading" role="status">Loading the official 10,000-token index…</p>
        ) : (
          <>
            <div className="collection-explorer" aria-label="Filter the Frogy Pixel collection">
              <div className="collection-filter-section">
                <h3 className="collection-filter-label" id="collection-category-label">Category</h3>
                <div className="collection-filter-options" role="group" aria-labelledby="collection-category-label">
                  <button type="button" className={`collection-filter${activeCategory === 'All' ? ' is-active' : ''}`} aria-pressed={activeCategory === 'All'} onClick={() => updateCategory('All')}>
                    <span>All</span><span className="collection-filter-count">{collection.filterCounts.All[activeRarity].toLocaleString('en-US')}</span>
                  </button>
                  {collection.categories.map((category) => (
                    <button type="button" key={category} className={`collection-filter${activeCategory === category ? ' is-active' : ''}`} aria-pressed={activeCategory === category} onClick={() => updateCategory(category)}>
                      <span>{category}</span><span className="collection-filter-count">{collection.filterCounts[category][activeRarity].toLocaleString('en-US')}</span>
                    </button>
                  ))}
                </div>
              </div>
              <div className="collection-filter-section">
                <h3 className="collection-filter-label" id="collection-rarity-label">Rarity</h3>
                <div className="collection-filter-options collection-rarity-options" role="group" aria-labelledby="collection-rarity-label">
                  {['All', ...collection.rarities].map((rarity) => (
                    <button
                      type="button"
                      key={rarity}
                      className={`collection-filter${activeRarity === rarity ? ' is-active' : ''}`}
                      aria-pressed={activeRarity === rarity}
                      style={rarity === 'All' ? undefined : { '--rarity-color': `var(--rarity-${rarity.toLowerCase()})` } as CSSProperties}
                      onClick={() => updateRarity(rarity)}
                    >
                      <span>{rarity}</span><span className="collection-filter-count">{collection.filterCounts[activeCategory][rarity].toLocaleString('en-US')}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <form className="collection-search" onSubmit={searchToken} role="search">
              <label htmlFor="collection-token-search">Find token</label>
              <input id="collection-token-search" inputMode="numeric" placeholder="Token number, e.g. 9456"
                value={tokenSearch} onChange={(e) => setTokenSearch(e.target.value)} />
              <button type="submit" className="collection-page-button">SEARCH</button>
              {searchError && <span role="alert">{searchError}</span>}
            </form>

            <div className="collection-results-bar">
              <p className="collection-counter" aria-live="polite">
                {visibleTokens.length ? `Tokens #${visibleTokenRange}` : 'No matching tokens'}
                {' · '}{visibleTokens.length.toLocaleString('en-US')} shown of {matchingCount.toLocaleString('en-US')} matching
              </p>
              <form className="collection-jump" onSubmit={jumpToSlide}>
                <label className="sr-only" htmlFor="collection-jump-input">Jump to slide number</label>
                <input
                  id="collection-jump-input"
                  name="slide"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={slideCount}
                  value={slideJump}
                  onChange={(event) => setSlideJump(event.target.value)}
                />
                <button type="submit" className="collection-page-button">GO TO SLIDE</button>
              </form>
            </div>

            {visibleTokens.length > 0 ? (
              <div
                className="collection-grid"
                key={`${activeCategory}-${activeRarity}-${currentSlideNumber}`}
                data-slide-number={currentSlideNumber}
                data-token-range={visibleTokenRange}
                data-token-ids={visibleTokens.map((token) => token.token).join(',')}
              >
                {visibleTokens.map((token) => <FrogyPixelCard key={token.token} token={token} onOpen={openDetails} />)}
              </div>
            ) : (
              <p className="collection-empty">No Frogy Pixel editions match this category and rarity combination.</p>
            )}

            <nav className="collection-pagination" aria-label="Collection pagination">
              <button type="button" className="collection-page-button" aria-label="Previous slide" disabled={currentSlideNumber <= 1} onClick={() => setCurrentSlide((slide) => Math.max(1, slide - 1))}>← Previous</button>
              <p className="collection-slide-indicator" aria-live="polite">Slide <strong>{currentSlideNumber}</strong> of <strong>{slideCount}</strong></p>
              <button type="button" className="collection-page-button" aria-label="Next slide" disabled={currentSlideNumber >= slideCount} onClick={() => setCurrentSlide((slide) => Math.min(slideCount, slide + 1))}>Next →</button>
            </nav>

            {selectedToken ? createPortal(
              <div className={`nft-detail-backdrop${isClosing ? ' is-closing' : ''}`} onClick={handleBackdropClick}>
                <div
                  className="nft-detail-dialog"
                  ref={dialogRef}
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="nft-detail-title"
                  aria-describedby="nft-detail-description"
                  data-token-id={selectedToken.token}
                  data-image-url={selectedToken.imageUrl}
                  style={detailStyle}
                >
                  <div className="nft-detail-topline">
                    <span>FROGY PIXEL / EDITION DETAIL</span>
                    <button className="nft-detail-close" type="button" aria-label="Close artwork details" onClick={closeDetails}>×</button>
                  </div>
                  <div className="nft-detail-content">
                    <div className="nft-detail-art-frame" data-image-url={selectedToken.imageUrl}>
                      <img
                        key={selectedToken.token}
                        className="nft-detail-art"
                        src={selectedToken.imageUrl}
                        alt={`${selectedToken.name}, ${selectedToken.category}, ${selectedToken.tier} rarity`}
                        decoding="async"
                      />
                    </div>
                    <div className="nft-detail-info">
                      <p className="eyebrow">OFFICIAL COLLECTION ENTRY</p>
                      <h3 id="nft-detail-title">{selectedToken.name}</h3>
                      <p id="nft-detail-description" className="nft-detail-description">Animated GIF artwork served from the official token asset.</p>
                      <div className="nft-detail-rarity">
                        <span>RARITY</span>
                        <strong>{selectedToken.tier}</strong>
                      </div>
                      <dl className="nft-detail-facts">
                        <div><dt>TOKEN</dt><dd>#{selectedToken.token}</dd></div>
                        <div><dt>CATEGORY</dt><dd>{selectedToken.category}</dd></div>
                        <div><dt>CATEGORY SIZE</dt><dd>{selectedCategoryCount.toLocaleString('en-US')} tokens</dd></div>
                      </dl>
                      {traits ? (
                        <dl className="nft-detail-facts" aria-label="Token traits">
                          {['Background','Skin','Eyes','Mouth','Chain','Earring','Face','Body','Pose','Gaze','Outfit Tone','Rarity Score','Rarity Rank']
                            .map((name) => traits.find((t) => t.trait_type === name))
                            .filter((t): t is { trait_type: string; value: string | number } => Boolean(t))
                            .map((t) => (
                              <div key={t.trait_type}><dt>{t.trait_type.toUpperCase()}</dt>
                                <dd>{t.trait_type === 'Rarity Rank' && typeof t.value === 'number'
                                  ? `#${t.value.toLocaleString('en-US')} of 10,000` : String(t.value)}</dd></div>
                            ))}
                        </dl>
                      ) : <p className="nft-detail-description">{traitsError ? 'Traits could not be loaded. Open the metadata JSON below.' : 'Loading traits…'}</p>}
                      <div className="nft-detail-links">
                        <a href={`https://cdn.jsdelivr.net/gh/Huaminyo/frogy-pixel-website@main/public/testnet-metadata/${selectedToken.token}.json`} target="_blank" rel="noopener noreferrer">METADATA JSON ↗</a>
                        <a href="https://sepolia.etherscan.io/address/0x11fb19f6fA8602f9ADAffC3C6E50Bae626Aa6d0d" target="_blank" rel="noopener noreferrer">SEPOLIA CONTRACT ↗</a>
                      </div>
                      <p className="nft-detail-description">Owner shows on Etherscan after a testnet claim. Mainnet is not deployed.</p>
                    </div>
                  </div>
                  <nav className="nft-detail-navigation" aria-label="Token navigation">
                    <button type="button" onClick={() => moveToken(-1)} disabled={selectedIndex <= 0} aria-label={selectedIndex > 0 ? `Previous token ${matchingTokens[selectedIndex - 1]?.token}` : 'No previous token'}>← Previous</button>
                    <span aria-live="polite">{selectedIndex + 1} / {matchingCount}</span>
                    <button type="button" onClick={() => moveToken(1)} disabled={selectedIndex >= matchingTokens.length - 1} aria-label={selectedIndex < matchingTokens.length - 1 ? `Next token ${matchingTokens[selectedIndex + 1]?.token}` : 'No next token'}>Next →</button>
                  </nav>
                </div>
              </div>,
              document.body,
            ) : null}

            <section className="collection-rarity" aria-labelledby="collection-rarity-title">
              <div className="collection-rarity-heading">
                <div>
                  <p className="eyebrow">RARITY COUNTS / {collection.total.toLocaleString('en-US')} INDEXED TOKENS</p>
                  <h3 id="collection-rarity-title">Rarity allocation</h3>
                </div>
                <strong className="mono">{collection.total.toLocaleString('en-US')}<small>INDEX TOTAL</small></strong>
              </div>
              <div className="rarity-allocation-wrap">
                <table className="rarity-allocation-table">
                  <caption className="sr-only">Frogy Pixel rarity counts calculated from the official collection index.</caption>
                  <thead><tr><th scope="col">RARITY TIER</th><th scope="col" className="numeric">INDEX COUNT</th></tr></thead>
                  <tbody>{collection.rarities.map((rarity) => <tr key={rarity}><th scope="row">{rarity}</th><td className="numeric">{collection.filterCounts.All[rarity].toLocaleString('en-US')}</td></tr>)}</tbody>
                  <tfoot><tr><th scope="row">TOTAL INDEXED</th><td className="numeric">{collection.total.toLocaleString('en-US')}</td></tr></tfoot>
                </table>
              </div>
              <p className="collection-tier-note">Names, categories, and rarity tiers are read directly from the official index.</p>
            </section>
          </>
        )}
      </div>
    </section>
  )
}
