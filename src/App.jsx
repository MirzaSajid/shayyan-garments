import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  Search, UserRound, Heart, ShoppingBag, Menu, X, ArrowRight,
  Minus, Plus, ChevronDown, Gem, ShieldCheck, Shirt, Zap,
  Truck, Headset, MapPin, Phone, Mail, MessageCircle, Send, Star, ZoomIn, ZoomOut
} from 'lucide-react'
import { createClient } from '@supabase/supabase-js'
import { getLegacyCrmRedirect, isCrmHost, storeOrigin } from './crmRouting.js'
import './App.css'

const crmSubdomainEnabled = import.meta.env.VITE_CRM_SUBDOMAIN_ENABLED === 'true'
const storeHomeHref = isCrmHost(window.location.hostname) ? `${storeOrigin}/#home` : '#home'

const getAppHashParams = () => {
  const hash = window.location.hash.slice(1)
  const queryIndex = hash.indexOf('?')
  return new URLSearchParams(queryIndex === -1 ? hash : hash.slice(queryIndex + 1))
}

const shopReturnCategoryKey = 'shopReturnCategory'
const shopReturnScrollKey = 'shopReturnScrollY'

function rememberShopContext(category) {
  sessionStorage.setItem(shopReturnCategoryKey, category || 'All')
  sessionStorage.setItem(shopReturnScrollKey, String(window.scrollY))
}

function getShopReturnHref() {
  const category = sessionStorage.getItem(shopReturnCategoryKey)
  return category && category !== 'All'
    ? `#shop?category=${encodeURIComponent(category)}`
    : '#shop'
}

const getAppRouteFromHash = () => {
  const hash = window.location.hash.slice(1)
  const route = hash.split(/[?&]/, 1)[0]
  if (/^admin-reset$/.test(route)) return 'admin-reset'
  const hashParams = getAppHashParams()
  if (hashParams.has('access_token')) {
    return hashParams.get('type') === 'recovery' ? 'admin-reset' : 'auth'
  }
  return route || (isCrmHost(window.location.hostname) ? 'admin' : 'home')
}

const isPasswordRecoveryRedirect = typeof window !== 'undefined'
  && (
    getAppRouteFromHash() === 'admin-reset'
    || getAppHashParams().get('type') === 'recovery'
    || new URLSearchParams(window.location.search).get('type') === 'recovery'
  )

const isEmailVerificationRedirect = typeof window !== 'undefined'
  && (
    getAppHashParams().get('type') === 'signup'
    || ((getAppHashParams().has('code') || new URLSearchParams(window.location.search).has('code')) && getAppRouteFromHash() === 'auth')
  )

const customerAuth = import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_ANON_KEY
  ? createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY)
  : null

const shopAddress = 'Kareem Block Market, Top Man Centre, 1st Floor, Shop No. 14, Shayyan Garments'
const shopLocationUrl = 'https://maps.app.goo.gl/cf1Cb2wL4fjTgVss8'
const contactPhone = '+92 307 667 1174'
const contactPhoneLink = '+923076671174'
const contactEmail = 'kamranmughal178@gmail.com'
const instagramUrl = 'https://www.instagram.com/shayyan_shop?gwpx=MXQyNWF2d3U4eTBpMA=='
const facebookUrl = 'https://www.facebook.com/share/1CdXKvXtkg/'
const outOfStockImage = '/out-of-stock.svg'
const pantsWaistSizes = ['28', '30', '32', '34', '36', '38', '40']
const otherProductSizes = ['S', 'M', 'L', 'XL', 'XXL', 'XXXL']
const freeDeliveryThreshold = 5000
const deliveryCharge = 399
const advancePaymentAccounts = {
  JazzCash: { accountTitle: 'Hafiz Muhammad Kamran Fiaz', accountNumber: '03076671174' },
  'Meezan Bank': { accountTitle: 'Hafiz Muhammad Kamran Fiaz', accountNumber: '02840113105711', iban: 'PK03MEZN0002840113105711' },
}

function InstagramLogo({ size = 16 }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r=".75" fill="currentColor" stroke="none" />
    </svg>
  )
}

function FacebookLogo({ size = 16 }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
      <path d="M13.45 22v-8.2h2.76l.41-3.2h-3.17V8.56c0-.93.26-1.56 1.59-1.56h1.7V4.14c-.29-.04-1.3-.14-2.48-.14-2.45 0-4.13 1.5-4.13 4.26v2.38H7.35v3.2h2.78V22h3.32z" />
    </svg>
  )
}

const categoryImageFallbacks = {
  Shirts: '/shayyan-edit.jpg',
  'Hoodies & Sweatshirts': '/footer-hoodie.jpg',
  Hoodies: '/footer-hoodie.jpg',
  Sweatshirts: '/footer-hoodie.jpg',
  Pants: '/footer-joggers.jpg',
  Trousers: '/footer-joggers.jpg',
  Jeans: '/footer-joggers.jpg',
  Jackets: '/footer-varsity-jacket.jpg',
  'T-Shirts': '/footer-journal.jpg',
  Shorts: '/footer-joggers.jpg',
  'Tracksuits & Co-ords': '/footer-joggers.jpg',
  'Sweaters & Knitwear': '/footer-hoodie.jpg',
  Accessories: '/shayyan-edit.jpg',
}

function formatPrice(value) {
  return `Rs. ${value.toLocaleString('en-PK')}`
}

function getDeliveryCharge(subtotal, hasItems) {
  if (!hasItems || subtotal >= freeDeliveryThreshold) return 0
  return deliveryCharge
}

function getProductPrice(product) {
  const regularPrice = Number(product.price)
  const salePrice = product.sale_price == null ? null : Number(product.sale_price)
  const serverDiscountedPrice = product.discounted_price == null ? null : Number(product.discounted_price)
  const candidates = [salePrice, serverDiscountedPrice].filter((price) =>
    Number.isFinite(price) && price >= 0 && price < regularPrice)
  return candidates.length ? Math.min(...candidates) : regularPrice
}

function normalizeProductType(value) {
  return String(value || '').trim().toLowerCase()
}

function findProductParentCategory(categories, productType) {
  const normalizedType = normalizeProductType(productType)
  return categories.find((category) =>
    (category.items || []).some((item) => normalizeProductType(item) === normalizedType))
}

function hasProductDiscount(product) {
  return getProductPrice(product) < Number(product.price)
}

function getCartUnitPrice(item, extraDiscountPercent = 0) {
  const regularPrice = Number(item.original_price ?? item.price)
  const discountPercent = Math.max(Number(item.discount_percent) || 0, extraDiscountPercent)
  const markdownPrice = Math.round((regularPrice * (100 - discountPercent)) / 100 * 100) / 100
  const salePrice = item.sale_price == null ? regularPrice : Number(item.sale_price)
  return Math.min(markdownPrice, salePrice)
}

function optimizedImageUrl(url, width) {
  if (typeof url !== 'string' || !/^https:\/\/[^/]+\.supabase\.co\/storage\/v1\/object\/public\//.test(url)) return url
  return `/api/img?w=${width}&src=${encodeURIComponent(url)}`
}

function getColorImages(product, color) {
  const images = (product.images || []).filter((image) => image?.url)
  if (Number(product.stock) < 1) return [{ url: outOfStockImage, color: null, unavailable: true }]
  if (!images.length && product.image_url) return [{ url: product.image_url, color: null }]
  const exactColorImages = images.filter((image) => image.color?.toLowerCase() === color?.toLowerCase())
  if (exactColorImages.length) return exactColorImages
  const genericImages = images.filter((image) => !image.color)
  if (genericImages.length) return genericImages
  if (color && images.some((image) => image.color)) {
    return [{ url: outOfStockImage, color: null, unavailable: true }]
  }
  const primaryImage = product.image || product.image_url || images[0]?.url
  if (primaryImage) return [{ url: primaryImage, color: null }]
  return [{ url: categoryImageFallbacks[product.main_category] || categoryImageFallbacks.Shirts, color: null }]
}

function handleProductImageError(event, product) {
  if (event.currentTarget.src === new URL(outOfStockImage, window.location.href).href) return
  const fallback = categoryImageFallbacks[product.main_category] || categoryImageFallbacks.Shirts
  const primaryUrl = new URL(product.image || product.image_url || fallback, window.location.href).href
  if (event.currentTarget.src !== primaryUrl) event.currentTarget.src = primaryUrl
  else if (event.currentTarget.src !== new URL(fallback, window.location.href).href) event.currentTarget.src = fallback
}

function readSavedWishlist() {
  try {
    const savedWishlist = JSON.parse(window.localStorage.getItem('shayyan-wishlist') || '[]')
    return Array.isArray(savedWishlist) ? savedWishlist.filter((id) => typeof id === 'string') : []
  } catch (error) {
    console.error('Could not read the saved wishlist:', error)
    return []
  }
}

function useDraggableLauncher(storageKey, elementRef) {
  const [position, setPosition] = useState(null)
  const dragRef = useRef(null)
  const suppressClickRef = useRef(false)
  const clampPosition = useCallback((candidate, element = elementRef.current) => {
    if (!element) return candidate
    const bounds = element.getBoundingClientRect()
    const margin = 8
    return {
      left: Math.min(Math.max(margin, candidate.left), Math.max(margin, window.innerWidth - bounds.width - margin)),
      top: Math.min(Math.max(margin, candidate.top), Math.max(margin, window.innerHeight - bounds.height - margin)),
    }
  }, [elementRef])

  useEffect(() => {
    const element = elementRef.current
    if (!element) return
    const bounds = element.getBoundingClientRect()
    let initialPosition = { left: bounds.left, top: bounds.top }
    try {
      const savedPosition = JSON.parse(window.localStorage.getItem(storageKey) || 'null')
      if (Number.isFinite(savedPosition?.left) && Number.isFinite(savedPosition?.top)) {
        initialPosition = savedPosition
      }
    } catch (error) {
      console.error(`Could not read the saved ${storageKey} position:`, error)
    }
    setPosition(clampPosition(initialPosition, element))
  }, [clampPosition, elementRef, storageKey])

  useEffect(() => {
    if (!position) return
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(position))
    } catch (error) {
      console.error(`Could not save the ${storageKey} position:`, error)
    }
  }, [position, storageKey])

  useEffect(() => {
    const keepOnScreen = () => {
      setPosition((current) => current ? clampPosition(current) : current)
    }
    window.addEventListener('resize', keepOnScreen)
    return () => window.removeEventListener('resize', keepOnScreen)
  }, [clampPosition])

  const onPointerDown = (event) => {
    if (event.button !== 0 || !elementRef.current) return
    const bounds = elementRef.current.getBoundingClientRect()
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      left: bounds.left,
      top: bounds.top,
      moved: false,
    }
    event.currentTarget.setPointerCapture?.(event.pointerId)
  }

  const onPointerMove = (event) => {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== event.pointerId) return
    const deltaX = event.clientX - drag.startX
    const deltaY = event.clientY - drag.startY
    if (!drag.moved && Math.abs(deltaX) + Math.abs(deltaY) < 5) return
    drag.moved = true
    suppressClickRef.current = true
    setPosition(clampPosition({ left: drag.left + deltaX, top: drag.top + deltaY }))
  }

  const finishDrag = (event) => {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== event.pointerId) return
    dragRef.current = null
    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    if (drag.moved) window.setTimeout(() => { suppressClickRef.current = false }, 250)
  }

  const handleClick = (event, activate) => {
    if (suppressClickRef.current) {
      event.preventDefault()
      event.stopPropagation()
      suppressClickRef.current = false
      return
    }
    activate()
  }

  return {
    position,
    style: position ? { left: position.left, top: position.top, right: 'auto', bottom: 'auto' } : undefined,
    onPointerDown,
    onPointerMove,
    onPointerUp: finishDrag,
    onPointerCancel: finishDrag,
    handleClick,
  }
}

function colorSwatch(color) {
  const swatches = {
    black: '#171717',
    white: '#fff',
    navy: '#23324d',
    grey: '#929292',
    gray: '#929292',
    red: '#a63232',
    green: '#3e6b50',
    olive: '#777342',
    beige: '#c9b99c',
    brown: '#79543f',
    blue: '#4d79a5',
    pink: '#d88c9a',
    yellow: '#d5b64a',
  }
  return swatches[color.toLowerCase()] || '#d7d4ce'
}

function ProductDiscountTicker({ products }) {
  const discountedProducts = (products || []).filter(hasProductDiscount)
  if (!discountedProducts.length) return null

  return (
    <div className="discount-ticker" role="note" aria-label="Current discounted products">
      <div className="discount-ticker-track">
        {[0, 1].map((group) => (
          <span className="discount-ticker-group" key={group}>
            {discountedProducts.map((product) => (
              <button
                type="button"
                className="discount-ticker-item"
                key={`${group}-${product.id}`}
                onClick={() => {
                  window.location.hash = `product/${encodeURIComponent(product.id)}`
                }}
                aria-label={`Open ${product.name}, ${product.discount_percent}% off`}
              >
                <span>{product.discount_percent}% OFF</span>
                <strong>{product.name}</strong>
              </button>
            ))}
          </span>
        ))}
      </div>
    </div>
  )
}

function AllProductsRunningBar({ products, renderProductCard, title, eyebrow }) {
  const [canScrollLeft, setCanScrollLeft] = useState(false)
  const [canScrollRight, setCanScrollRight] = useState(true)
  const [isMobile, setIsMobile] = useState(() => window.matchMedia('(max-width: 600px)').matches)
  const [visibleCount, setVisibleCount] = useState(8)
  const viewportRef = useRef(null)

  useEffect(() => {
    const query = window.matchMedia('(max-width: 600px)')
    const update = () => setIsMobile(query.matches)
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])

  useEffect(() => {
    const viewport = viewportRef.current
    if (!viewport) return
    setCanScrollLeft(viewport.scrollLeft > 1)
    setCanScrollRight(viewport.scrollLeft + viewport.clientWidth < viewport.scrollWidth - 1)
  }, [products.length])

  if (!products.length) return null

  if (isMobile) {
    const shown = products.slice(0, visibleCount)
    return (
      <section className="all-products-running-section all-products-mobile" aria-label={title}>
        <div className="all-products-running-heading">
          <p className="eyebrow">{eyebrow}</p>
          <h2>{title}</h2>
          <span className="all-products-count">{products.length} styles</span>
        </div>
        <div className="all-products-mobile-grid">
          {shown.map((product) => (
            <div className="all-products-mobile-card" key={product.id}>{renderProductCard(product)}</div>
          ))}
        </div>
        {visibleCount < products.length && (
          <button type="button" className="all-products-more" onClick={() => setVisibleCount((count) => count + 8)}>
            Show more <span>({products.length - visibleCount} left)</span>
          </button>
        )}
      </section>
    )
  }
  const scrollProducts = (direction) => {
    viewportRef.current?.scrollBy({
      left: direction * (viewportRef.current.clientWidth * 0.8),
      behavior: 'smooth',
    })
  }

  return (
    <section className="all-products-running-section" aria-label={title}>
      <div className="all-products-running-heading">
        <p className="eyebrow">{eyebrow}</p>
        <h2>{title}</h2>
      </div>
      <div className="all-products-running-carousel">
        <button
          className="all-products-scroll-button all-products-scroll-previous"
          type="button"
          aria-label="Scroll all products left"
          aria-controls="all-products-running-window"
          disabled={!canScrollLeft}
          onClick={() => scrollProducts(-1)}
        >
          <ArrowRight size={18} />
        </button>
        <div
          className="all-products-running-window is-manual"
          id="all-products-running-window"
          ref={viewportRef}
          onScroll={(event) => {
            const viewport = event.currentTarget
            setCanScrollLeft(viewport.scrollLeft > 1)
            setCanScrollRight(viewport.scrollLeft + viewport.clientWidth < viewport.scrollWidth - 1)
          }}
        >
          <div className="all-products-running-track">
            <div className="all-products-running-group">
              {products.map((product) => (
                <div className="all-products-running-card" key={product.id}>
                  {renderProductCard(product)}
                </div>
              ))}
            </div>
          </div>
        </div>
        <button
          className="all-products-scroll-button all-products-scroll-next"
          type="button"
          aria-label="Scroll all products right"
          aria-controls="all-products-running-window"
          disabled={!canScrollRight}
          onClick={() => scrollProducts(1)}
        >
          <ArrowRight size={18} />
        </button>
      </div>
    </section>
  )
}

function ProductOptionsDialog({ product, stockAvailable, onClose, onConfirm }) {
  const sizes = product.sizes || []
  const colors = product.colors || []
  const [size, setSize] = useState(sizes[0] || '')
  const [color, setColor] = useState(colors[0] || '')
  const [quantity, setQuantity] = useState(1)
  const [selectedImage, setSelectedImage] = useState(0)
  const [zoomOpen, setZoomOpen] = useState(false)
  const [zoomLevel, setZoomLevel] = useState(1)
  const colorImages = getColorImages(product, color)
  const selectedColorUnavailable = stockAvailable < 1 || colorImages[selectedImage]?.unavailable

  useEffect(() => {
    if (!zoomOpen) return undefined
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setZoomOpen(false)
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [zoomOpen])

  return (
    <>
      <button className="product-options-backdrop" onClick={onClose} aria-label="Close product options" />
      <section className="product-options-modal" role="dialog" aria-modal="true" aria-labelledby="product-options-title">
        <button className="product-options-close" onClick={onClose} aria-label="Close"><X size={20} /></button>
        <div className="product-options-gallery">
          <div className="product-options-image">
            <button
              type="button"
              className="product-options-image-open"
              aria-label={`Zoom ${product.name} image`}
              onClick={() => { setZoomLevel(1); setZoomOpen(true) }}
            >
              <img
                src={colorImages[selectedImage]?.url || product.image}
                alt={`${product.name}${color ? ` in ${color}` : ''}`}
                onError={(event) => handleProductImageError(event, product)}
              />
              <span className="product-image-zoom-hint"><ZoomIn size={17} /> Tap to zoom</span>
            </button>
          </div>
          {colorImages.length > 1 && (
            <div className="product-options-thumbnails" aria-label="Product image gallery">
              {colorImages.map((image, index) => (
                <button
                  type="button"
                  className={selectedImage === index ? 'active' : ''}
                  key={`${image.url}-${index}`}
                  aria-label={`View product image ${index + 1}`}
                  onClick={() => setSelectedImage(index)}
                >
                  <img src={image.url} alt="" />
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="product-options-content">
          <p className="eyebrow">{product.main_category || product.category}</p>
          <h2 id="product-options-title">{product.name}</h2>
          <p className="product-options-price">
            <span>{formatPrice(getProductPrice(product))}</span>
            {hasProductDiscount(product) && <del>{formatPrice(product.price)}</del>}
          </p>
          {product.description && <p className="product-options-description">{product.description}</p>}
          <fieldset>
            <legend>Choose size <span>{size}</span></legend>
            <div className="option-chips">
              {sizes.map((option) => (
                <button className={size === option ? 'option-chip active' : 'option-chip'} type="button" aria-pressed={size === option} key={option} onClick={() => setSize(option)}>{option}</button>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend>Choose color <span>{color}</span></legend>
            <div className="option-chips color-options">
              {colors.map((option) => (
                <button className={color === option ? 'color-chip active' : 'color-chip'} type="button" aria-pressed={color === option} key={option} onClick={() => { setColor(option); setSelectedImage(0) }}>
                  <i style={{ backgroundColor: colorSwatch(option) }} />
                  {option}
                </button>
              ))}
            </div>
          </fieldset>
          {(product.fabric_type || product.fit_type || product.season) && (
            <dl className="product-detail-facts">
              {product.fabric_type && <div><dt>Fabric</dt><dd>{product.fabric_type}</dd></div>}
              {product.fit_type && <div><dt>Fit</dt><dd>{product.fit_type}</dd></div>}
              {product.season && product.season !== 'All-season' && <div><dt>Season</dt><dd>{product.season}</dd></div>}
            </dl>
          )}
          <div className="product-option-bottom">
            <div>
              <span>Quantity</span>
              <div className="quantity">
                <button type="button" onClick={() => setQuantity((value) => Math.max(1, value - 1))} aria-label="Decrease quantity"><Minus size={13} /></button>
                <span>{quantity}</span>
                <button type="button" onClick={() => setQuantity((value) => Math.min(stockAvailable, value + 1))} disabled={quantity >= stockAvailable} aria-label="Increase quantity"><Plus size={13} /></button>
              </div>
            </div>
            <small>{stockAvailable} in stock</small>
          </div>
          <button className="product-options-submit" type="button" disabled={!size || !color || selectedColorUnavailable} onClick={() => onConfirm({ size, color, quantity })}>
            {selectedColorUnavailable ? 'Out of stock' : 'Add to bag'} <ArrowRight size={17} />
          </button>
        </div>
      </section>
      {zoomOpen && (
        <section className="product-image-zoom" role="dialog" aria-modal="true" aria-label={`${product.name} image viewer`}>
          <button className="product-image-zoom-backdrop" type="button" onClick={() => setZoomOpen(false)} aria-label="Close image viewer" />
          <button className="product-image-zoom-close" type="button" onClick={() => setZoomOpen(false)} aria-label="Close image viewer"><X size={22} /></button>
          <div className="product-image-zoom-stage">
            <div className="product-image-zoom-frame" style={{ width: `${zoomLevel * 100}%`, height: `${zoomLevel * 100}%` }}>
              <img
                src={colorImages[selectedImage]?.url || product.image}
                alt={`${product.name}${color ? ` in ${color}` : ''}`}
                onError={(event) => handleProductImageError(event, product)}
              />
            </div>
          </div>
          <div className="product-image-zoom-controls" aria-label="Image zoom controls">
            <button type="button" onClick={() => setZoomLevel((level) => Math.max(1, Number((level - 0.5).toFixed(1))))} disabled={zoomLevel <= 1} aria-label="Zoom out"><ZoomOut size={18} /></button>
            <button type="button" className="product-image-zoom-reset" onClick={() => setZoomLevel(1)} aria-label="Reset zoom">{Math.round(zoomLevel * 100)}%</button>
            <button type="button" onClick={() => setZoomLevel((level) => Math.min(3, Number((level + 0.5).toFixed(1))))} disabled={zoomLevel >= 3} aria-label="Zoom in"><ZoomIn size={18} /></button>
          </div>
        </section>
      )}
    </>
  )
}

function ProductImagesField({ entries, colors, onChange }) {
  const [error, setError] = useState('')
  const previews = useRef(new Set())

  useEffect(() => () => previews.current.forEach((url) => URL.revokeObjectURL(url)), [])

  const addImages = (event) => {
    const files = Array.from(event.currentTarget.files || [])
    event.currentTarget.value = ''
    if (entries.length + files.length > 5) {
      setError('A product can have up to five images.')
      return
    }
    const invalidFile = files.find((file) => !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024)
    if (invalidFile) {
      setError('Choose JPG, PNG, or WebP images, each 5 MB or smaller.')
      return
    }
    const nextEntries = files.map((file) => {
      const preview = URL.createObjectURL(file)
      previews.current.add(preview)
      return { file, preview, url: '', color: null }
    })
    onChange([...entries, ...nextEntries])
    setError('')
  }

  const updateEntry = (index, changes) => onChange(entries.map((entry, entryIndex) =>
    entryIndex === index ? { ...entry, ...changes } : entry))
  const removeEntry = (index) => {
    const removed = entries[index]
    if (removed?.preview) {
      URL.revokeObjectURL(removed.preview)
      previews.current.delete(removed.preview)
    }
    onChange(entries.filter((_, entryIndex) => entryIndex !== index))
  }

  return (
    <div className="product-images-field">
      <input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={addImages} />
      <small>JPG, PNG, or WebP · Up to 5 MB each · Maximum 5 images</small>
      {error && <span className="product-image-upload-error" role="alert">{error}</span>}
      <div className="product-images-list">
        {entries.map((entry, index) => (
          <div className="product-image-entry" key={entry.preview || entry.url || index}>
            <img src={entry.preview || entry.url} alt={`Product image ${index + 1}`} />
            <label>Shown for color
              <select value={entry.color || ''} onChange={(event) => updateEntry(index, { color: event.target.value || null })}>
                <option value="">All colors / general</option>
                {colors.map((color) => <option value={color} key={color}>{color}</option>)}
              </select>
            </label>
            <button type="button" onClick={() => removeEntry(index)} aria-label={`Remove product image ${index + 1}`}><X size={15} /></button>
          </div>
        ))}
      </div>
    </div>
  )
}

function ProductMultiSelect({ label, options, values, onChange, placeholder }) {
  const [customValue, setCustomValue] = useState('')
  const toggleOption = (option) => onChange(values.includes(option)
    ? values.filter((value) => value !== option)
    : [...values, option])
  const addCustomOption = (event) => {
    event.preventDefault()
    const option = customValue.trim()
    if (option && !values.some((value) => value.toLowerCase() === option.toLowerCase())) onChange([...values, option])
    setCustomValue('')
  }

  return (
    <fieldset className="admin-option-field">
      <legend>{label}</legend>
      <div className="admin-option-chips">
        {options.map((option) => (
          <button type="button" className={values.includes(option) ? 'selected' : ''} aria-pressed={values.includes(option)} key={option} onClick={() => toggleOption(option)}>
            {option}
          </button>
        ))}
        {values.filter((value) => !options.includes(value)).map((value) => (
          <button type="button" className="selected" aria-pressed="true" key={value} onClick={() => toggleOption(value)}>{value} ×</button>
        ))}
      </div>
      <div className="admin-custom-option">
        <input value={customValue} onChange={(event) => setCustomValue(event.target.value)} placeholder={placeholder} maxLength={40} />
        <button type="button" onClick={addCustomOption} disabled={!customValue.trim()}>Add</button>
      </div>
    </fieldset>
  )
}

function ProductImageField({ initialUrl = '', onFileChange }) {
  const [preview, setPreview] = useState(initialUrl)
  const [error, setError] = useState('')

  useEffect(() => () => {
    if (preview.startsWith('blob:')) URL.revokeObjectURL(preview)
  }, [preview])

  const selectImage = (event) => {
    const file = event.currentTarget.files?.[0]
    if (!file) return
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp']
    if (!allowedTypes.includes(file.type)) {
      event.currentTarget.value = ''
      onFileChange?.(null)
      setError('Choose a JPG, PNG, or WebP image.')
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      event.currentTarget.value = ''
      onFileChange?.(null)
      setError('Image must be 5 MB or smaller.')
      return
    }
    onFileChange?.(file)
    setError('')
    setPreview(URL.createObjectURL(file))
  }

  return (
    <div className="product-image-upload">
      <input name="image_file" type="file" accept="image/jpeg,image/png,image/webp" onChange={selectImage} />
      <small>JPG, PNG, or WebP · Up to 5 MB</small>
      {error && <span className="product-image-upload-error" role="alert">{error}</span>}
      {preview && <img src={preview} alt="Product image preview" />}
    </div>
  )
}

function AuthPage() {
  const [mode, setMode] = useState('login')
  const [showPassword, setShowPassword] = useState(false)
  const [user, setUser] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(() => customerAuth ? '' : 'Customer authentication is not configured. Check the VITE_SUPABASE settings in .env.')
  const [notice, setNotice] = useState(() => isEmailVerificationRedirect ? 'Your email has been verified successfully.' : '')

  useEffect(() => {
    if (!customerAuth) return undefined

    customerAuth.auth.getSession().then(({ data, error: sessionError }) => {
      if (sessionError) setError(sessionError.message)
      setUser(data.session?.user || null)
    })
    const { data: { subscription } } = customerAuth.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user || null)
    })
    return () => subscription.unsubscribe()
  }, [])

  const continueAfterAuth = () => {
    const checkoutPending = sessionStorage.getItem('checkout_after_auth') === 'true'
    const accountPending = sessionStorage.getItem('account_after_auth') === 'true'
    sessionStorage.removeItem('checkout_after_auth')
    sessionStorage.removeItem('account_after_auth')
    window.location.hash = checkoutPending ? 'checkout' : accountPending ? 'account' : 'home'
  }

  const submitAuth = async (event) => {
    event.preventDefault()
    if (!customerAuth) return
    setBusy(true)
    setError('')
    setNotice('')
    const form = new FormData(event.currentTarget)
    const email = String(form.get('email')).trim()
    const password = String(form.get('password'))

    try {
      if (mode === 'signup') {
        const { data, error: signUpError } = await customerAuth.auth.signUp({
          email,
          password,
          options: {
            data: { full_name: String(form.get('name')).trim() },
            emailRedirectTo: `${window.location.origin}/#auth`,
          },
        })
        if (signUpError) throw signUpError
        sessionStorage.removeItem('account_after_auth')
        sessionStorage.removeItem('checkout_after_auth')
        if (data.session) {
          setNotice('Your account is ready.')
          continueAfterAuth()
        } else {
          setNotice('Check your email to confirm your account, then sign in.')
        }
      } else {
        const { error: signInError } = await customerAuth.auth.signInWithPassword({ email, password })
        if (signInError) throw signInError
        continueAfterAuth()
      }
    } catch (authError) {
      setError(authError.message || 'Authentication failed. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  const signOutCustomer = async () => {
    if (!customerAuth) return
    const { error: signOutError } = await customerAuth.auth.signOut()
    if (signOutError) setError(signOutError.message)
    else setNotice('You have signed out.')
  }

  return (
    <div className="auth-page">
      <a className="auth-brand" href="#home">
        <span>SHAYYAN</span><small>GARMENTS</small>
      </a>
      <a className="auth-back" href="#home">← Back to store</a>
      <div className="auth-shell">
        <div className="auth-image">
          <img src="/auth-brand.png" alt="Shayyan Garments: wear the difference, with links to our website and social media" />
        </div>
        <div className="auth-panel">
          {user ? (
            <div className="customer-account">
              <p className="eyebrow">YOUR ACCOUNT</p>
              {notice && <div className="auth-feedback success" role="status">{notice}</div>}
              <h2>You’re signed in.</h2>
              <p>{user.email}</p>
              <button className="auth-submit" onClick={() => { window.location.hash = 'account' }}>View my orders <ArrowRight size={17} /></button>
              <button className="auth-submit" onClick={continueAfterAuth}>Continue shopping <ArrowRight size={17} /></button>
              <button className="customer-signout" onClick={signOutCustomer}>Sign out</button>
            </div>
          ) : (
            <>
              <div className="auth-tabs">
                <button className={mode === 'login' ? 'active' : ''} onClick={() => { setMode('login'); setError(''); setNotice('') }}>Sign in</button>
                <button className={mode === 'signup' ? 'active' : ''} onClick={() => { setMode('signup'); setError(''); setNotice('') }}>Create account</button>
              </div>
              {error && <div className="auth-feedback error" role="alert">{error}</div>}
              {notice && <div className="auth-feedback success" role="status">{notice}</div>}
              <form className="auth-form" onSubmit={submitAuth}>
                {mode === 'signup' && (
                  <label>Full name<input name="name" type="text" autoComplete="name" placeholder="Your name" required /></label>
                )}
                <label>Email address<input name="email" type="email" autoComplete="email" placeholder="name@example.com" required /></label>
                <label>
                  Password
                  <div className="password-field">
                    <input name="password" type={showPassword ? 'text' : 'password'} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} placeholder="At least 8 characters" minLength={8} required />
                    <button type="button" onClick={() => setShowPassword((value) => !value)}>{showPassword ? 'Hide' : 'Show'}</button>
                  </div>
                </label>
                <button className="auth-submit" type="submit" disabled={busy}>{busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'} <ArrowRight size={17} /></button>
              </form>
              <div className="auth-divider"><span>SECURE CUSTOMER ACCOUNT</span></div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

const supportChatLinks = new Set([
  shopLocationUrl,
  instagramUrl,
  facebookUrl,
  `tel:${contactPhoneLink}`,
  `mailto:${contactEmail}`,
  '#shop',
  '#account',
])

function renderSupportMessage(content, closeChat) {
  const linkPattern = /https?:\/\/[^\s<>"']+|mailto:[^\s<>"']+|tel:\+?[0-9-]+|#(?:shop|account)/g
  const parts = []
  let cursor = 0
  let match = linkPattern.exec(content)
  while (match) {
    if (match.index > cursor) parts.push(content.slice(cursor, match.index))
    const matchedLink = match[0]
    const href = matchedLink.replace(/[.,!?;:]+$/, '')
    const punctuation = matchedLink.slice(href.length)
    if (supportChatLinks.has(href)) {
      const internal = href.startsWith('#')
      parts.push(
        <a
          href={href}
          key={`${href}-${match.index}`}
          onClick={internal ? closeChat : undefined}
          rel={internal ? undefined : 'noreferrer'}
          target={href.startsWith('https://') ? '_blank' : undefined}
        >
          {href}
        </a>,
      )
    } else {
      parts.push(href)
    }
    if (punctuation) parts.push(punctuation)
    cursor = match.index + matchedLink.length
    match = linkPattern.exec(content)
  }
  if (cursor < content.length) parts.push(content.slice(cursor))
  return parts
}

function CustomerSupportAgent() {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      content: 'Assalam-o-alaikum! I’m Shayyan’s AI assistant. Ask me about products, placing an order, delivery, payments, or contacting the team.',
    },
  ])
  const messagesEndRef = useRef(null)
  const launcherRef = useRef(null)
  const launcherDrag = useDraggableLauncher('shayyan-support-launcher-position-v2', launcherRef)
  const supportPanelWidth = window.innerWidth <= 900
    ? window.innerWidth - 24
    : Math.min(370, window.innerWidth - 32)
  const supportPanelMaxHeight = window.innerWidth <= 900
    ? window.innerHeight - 150
    : Math.min(600, window.innerHeight - 190)
  const launcherPosition = launcherDrag.position || { left: 24, top: 108 }
  const supportPanelLeft = Math.min(
    Math.max(8, launcherPosition.left),
    Math.max(8, window.innerWidth - supportPanelWidth - 8),
  )
  const launcherHeight = window.innerWidth <= 900 ? 48 : 50
  const panelAboveLauncher = launcherPosition.top - supportPanelMaxHeight - 12 >= 8
  const supportPanelTop = panelAboveLauncher
    ? launcherPosition.top - supportPanelMaxHeight - 12
    : Math.min(
      window.innerHeight - supportPanelMaxHeight - 8,
      launcherPosition.top + launcherHeight + 12,
    )

  useEffect(() => {
    if (open) messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, open, sending])

  const sendMessage = async (value) => {
    const content = value.trim()
    if (!content || sending) return
    const nextMessages = [...messages, { role: 'user', content }]
    setMessages(nextMessages.slice(-30))
    setDraft('')
    setError('')
    setSending(true)
    try {
      const response = await fetch('/api/customer-assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: nextMessages.slice(-10).map(({ role, content: messageContent }) => ({ role, content: messageContent })),
        }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result?.error || 'The assistant could not reply. Please try again.')
      if (typeof result?.answer !== 'string' || !result.answer.trim()) {
        throw new Error('The assistant returned an empty reply. Please try again.')
      }
      setMessages((current) => [...current, { role: 'assistant', content: result.answer.trim() }].slice(-30))
    } catch (requestError) {
      setError(requestError.message || 'The assistant is temporarily unavailable. Please contact the shop.')
    } finally {
      setSending(false)
    }
  }

  const submitMessage = (event) => {
    event.preventDefault()
    void sendMessage(draft)
  }

  return (
    <div className="customer-support-agent" ref={launcherRef} style={launcherDrag.style}>
      {open && (
        <section
          className="customer-support-panel"
          style={{ left: supportPanelLeft, top: Math.max(8, supportPanelTop) }}
          role="dialog"
          aria-label="Shayyan customer support"
        >
          <header className="customer-support-header">
            <div className="customer-support-avatar"><MessageCircle size={18} /></div>
            <div><strong>Shayyan Support</strong><span>AI assistant · Urdu &amp; English</span></div>
            <button type="button" onClick={() => setOpen(false)} aria-label="Close support chat"><X size={19} /></button>
          </header>
          <nav className="customer-support-shortcuts" aria-label="Support shortcuts">
            <a href="#shop" onClick={() => setOpen(false)}>Shop</a>
            <a href="#account" onClick={() => setOpen(false)}>My orders</a>
            <a href={`mailto:${contactEmail}?subject=${encodeURIComponent('Shayyan customer support')}`} onClick={() => setOpen(false)}>Contact</a>
          </nav>
          <div className="customer-support-messages" aria-live="polite" aria-relevant="additions text">
            {messages.map((message, index) => (
              <div className={`customer-support-message ${message.role}`} key={`${message.role}-${index}`}>
                {renderSupportMessage(message.content, () => setOpen(false))}
              </div>
            ))}
            {sending && <div className="customer-support-message assistant typing">Thinking…</div>}
            <div ref={messagesEndRef} />
          </div>
          <div className="customer-support-quick-questions">
            {['How do I place an order?', 'How can I track my order?'].map((question) => (
              <button type="button" key={question} onClick={() => { void sendMessage(question) }} disabled={sending}>
                {question}
              </button>
            ))}
          </div>
          {error && <p className="customer-support-error" role="alert">{error}</p>}
          <form className="customer-support-form" onSubmit={submitMessage}>
            <textarea
              aria-label="Write a message to Shayyan Support"
              maxLength={1000}
              onChange={(event) => setDraft(event.target.value)}
              placeholder="Type your question…"
              rows={1}
              value={draft}
            />
            <button type="submit" aria-label="Send message" disabled={sending || !draft.trim()}>
              <Send size={17} />
            </button>
          </form>
        </section>
      )}
      <button
        type="button"
        className={`customer-support-launcher${open ? ' open' : ''}`}
        onPointerDown={launcherDrag.onPointerDown}
        onPointerMove={launcherDrag.onPointerMove}
        onPointerUp={launcherDrag.onPointerUp}
        onPointerCancel={launcherDrag.onPointerCancel}
        onClick={(event) => launcherDrag.handleClick(event, () => setOpen((value) => !value))}
        aria-expanded={open}
        aria-label={open ? 'Close Shayyan AI support' : 'Open Shayyan AI support'}
        title="Drag to move support"
      >
        {open ? <X size={21} /> : <MessageCircle size={21} />}
        <span>{open ? 'Close chat' : 'Ask us'}</span>
      </button>
    </div>
  )
}

function CustomerOrderCard({ order }) {
  const isCancelled = order.status === 'Cancelled'
  const stageRank = { New: 0, Processing: 1, Dispatched: 2, 'Out for delivery': 3, Delivered: 4 }
  const currentRank = stageRank[order.status] ?? 0
  const paymentComplete = ['Verified', 'Not required'].includes(order.payment_status)
  const paymentLabel = order.payment_status === 'Verified'
    ? 'Payment verified'
    : order.payment_status === 'Not required'
      ? 'Advance not required'
      : 'Payment verification'
  const stages = [
    { label: 'Placed', complete: true, current: false },
    { label: paymentLabel, complete: paymentComplete, current: order.payment_status === 'Pending verification' },
    ...['Processing', 'Dispatched', 'Out for delivery', 'Delivered'].map((label, index) => ({
      label,
      complete: !isCancelled && currentRank >= index + 1,
      current: !isCancelled && order.status === label,
    })),
  ]
  const items = order.order_items || []
  const itemsSubtotal = items.reduce((sum, item) => sum + Number(item.unit_price) * item.quantity, 0)
  const deliveryFee = Math.max(0, Number(order.total) - itemsSubtotal)
  const remainingBalance = Number(order.total) - Number(order.advance_amount || 0)

  return (
    <article className="customer-order-card">
      <header className="customer-order-header">
        <div>
          <p>ORDER · {order.order_number}</p>
          <span>{new Date(order.created_at).toLocaleString('en-PK', { dateStyle: 'medium', timeStyle: 'short' })}</span>
        </div>
        <strong className={`customer-order-status${isCancelled ? ' cancelled' : ''}`}>{order.status === 'New' ? 'Placed' : order.status}</strong>
      </header>
      <ol className={`customer-order-timeline${isCancelled ? ' is-cancelled' : ''}`}>
        {stages.map((stage) => (
          <li className={`${stage.complete ? 'complete' : ''}${stage.current ? ' current' : ''}`} key={stage.label}>
            <span className="timeline-dot" />
            <span>{stage.label}</span>
            {stage.label === 'Placed' && <small>{new Date(order.created_at).toLocaleDateString('en-PK')}</small>}
            {stage.label === 'Payment verified' && order.payment_verified_at && <small>{new Date(order.payment_verified_at).toLocaleDateString('en-PK')}</small>}
          </li>
        ))}
        {isCancelled && <li className="cancelled current"><span className="timeline-dot" /><span>Cancelled</span></li>}
      </ol>
      <div className="customer-order-content">
        <div className="customer-order-items">
          {items.map((item, index) => (
            <div className="customer-order-item" key={`${item.product_name}-${item.selected_size}-${item.selected_color}-${index}`}>
              <div>
                <strong>{item.product_name}</strong>
                <span>{item.selected_size || '—'} · {item.selected_color || '—'} · Qty {item.quantity}</span>
              </div>
              <b>{formatPrice(Number(item.unit_price) * item.quantity)}</b>
            </div>
          ))}
        </div>
        <div className="customer-order-summary">
          <div><span>Items subtotal</span><strong>{formatPrice(itemsSubtotal)}</strong></div>
          <div><span>Delivery</span><strong>{deliveryFee ? formatPrice(deliveryFee) : 'Free'}</strong></div>
          {order.advance_payment_method && (
            <>
              <div><span>50% advance · {order.advance_payment_method}</span><strong>{formatPrice(Number(order.advance_amount))}</strong></div>
              <div><span>Remaining on delivery</span><strong>{formatPrice(remainingBalance)}</strong></div>
            </>
          )}
          <div className="customer-order-grand-total"><span>Order total</span><strong>{formatPrice(Number(order.total))}</strong></div>
        </div>
      </div>
      <footer className="customer-order-footer">
        <span>Payment: {order.payment_status === 'Verified' ? 'Advance verified' : order.payment_status === 'Pending verification' ? 'Waiting for payment verification' : 'Cash on delivery'}</span>
        <span>Deliver to: {[order.address, order.area, order.city, order.province, order.postal_code].filter(Boolean).join(', ')}</span>
      </footer>
    </article>
  )
}

const discountWheelSegments = [5, 0, 10, 0, 15, 0, 20, 5]

function useCustomerDiscountRewards(session, refreshKey = 0) {
  const [status, setStatus] = useState(null)
  const [loading, setLoading] = useState(Boolean(session))
  const [error, setError] = useState('')
  const [spinning, setSpinning] = useState(false)
  const [rotation, setRotation] = useState(0)
  const [spinResult, setSpinResult] = useState(null)

  const refresh = useCallback(async () => {
    if (!session) return
    setLoading(true)
    try {
      const response = await fetch('/api/customer/discount-rewards', {
        headers: { Authorization: `Bearer ${session.access_token}` },
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Could not load your discount rewards.')
      setStatus(result)
      setError('')
      if (result.can_spin) setSpinResult(null)
    } catch (requestError) {
      setError(requestError.message || 'Could not load your discount rewards.')
    } finally {
      setLoading(false)
    }
  }, [session])

  useEffect(() => {
    if (!session) return undefined
    const timeoutId = window.setTimeout(refresh, 0)
    return () => window.clearTimeout(timeoutId)
  }, [session, refreshKey, refresh])

  const spin = async () => {
    if (!session || !status?.can_spin || spinning) return
    setSpinning(true)
    setError('')
    try {
      const response = await fetch('/api/customer/discount-spins', {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.access_token}` },
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Could not spin the wheel.')

      const outcomeIndex = Number(result.outcome_index)
      setRotation((current) => {
        const currentAngle = ((current % 360) + 360) % 360
        // Each CSS segment is 45deg. Land its exact center at the top pointer.
        const targetAngle = (360 - (outcomeIndex * 45 + 22.5)) % 360
        const angleToTarget = (targetAngle - currentAngle + 360) % 360
        return current + 360 * 7 + angleToTarget
      })
      setSpinResult(result)
      setStatus((current) => ({
        ...current,
        can_spin: false,
        active_voucher: result.voucher_code ? {
          voucher_code: result.voucher_code,
          discount_percent: Number(result.discount_percent),
          expires_at: result.expires_at,
        } : null,
        last_spin: { discount_percent: Number(result.discount_percent) },
      }))
      const animationDelay = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 5800
      await new Promise((resolve) => window.setTimeout(resolve, animationDelay))
    } catch (requestError) {
      setError(requestError.message || 'Could not spin the wheel.')
    } finally {
      setSpinning(false)
    }
  }

  return { status, loading, error, spinning, rotation, spinResult, spin, refresh }
}

function CustomerDiscountSpinPanel({ rewards }) {
  const { status, loading, error, spinning, rotation, spinResult, spin } = rewards
  const segments = discountWheelSegments.map((discountPercent, index) => (
    <span
      className="discount-wheel-label"
      key={`${discountPercent}-${index}`}
      style={{ transform: `translate(-50%,-50%) rotate(${index * 45 + 22.5}deg) translateY(-68px) rotate(${-index * 45 - 22.5}deg)` }}
    >{discountPercent ? `${discountPercent}%` : 'No win'}</span>
  ))
  const activeVoucher = status?.active_voucher

  return (
    <section className="discount-reward-panel" aria-labelledby="discount-reward-title">
      <div className="discount-reward-copy">
        <p className="eyebrow">A LITTLE THANK-YOU</p>
        <h2 id="discount-reward-title">Spin for a discount</h2>
        <p>Win a one-time voucher for 5%, 10%, 15%, or 20% off. Another spin unlocks after your order’s advance payment is verified.</p>
        {loading && !status && <p role="status">Checking your spin…</p>}
        {error && <p className="auth-feedback error" role="alert">{error}</p>}
        {status?.can_spin && !spinResult && <p className="discount-reward-message" role="status">Your spin is ready.</p>}
        {spinResult?.discount_percent > 0 && (
          <p className="discount-reward-message" role="status">
            You won {spinResult.discount_percent}%! Use voucher <code>{spinResult.voucher_code}</code> at checkout.
            <span>Valid until {new Date(spinResult.expires_at).toLocaleDateString()} · one use</span>
          </p>
        )}
        {spinResult && !spinResult.discount_percent && (
          <p className="discount-reward-message" role="status">No discount this time. Place an order and wait for payment verification to unlock another spin.</p>
        )}
        {activeVoucher && !spinResult && (
          <p className="discount-reward-message">
            Your {activeVoucher.discount_percent}% voucher: <code>{activeVoucher.voucher_code}</code>
            <span>Valid until {new Date(activeVoucher.expires_at).toLocaleDateString()} · one use</span>
          </p>
        )}
        {!status?.can_spin && !activeVoucher && !spinResult && status?.last_spin?.discount_percent > 0 && (
          <p className="discount-reward-message">Your previous voucher was used or expired. Place an order and wait for payment verification to unlock another spin.</p>
        )}
        {!status?.can_spin && !activeVoucher && !spinResult && status?.last_spin && !status.last_spin.discount_percent && (
          <p className="discount-reward-message">No discount on your last spin. Place an order and wait for payment verification to unlock another spin.</p>
        )}
        <button className="discount-spin-button" type="button" onClick={spin} disabled={!status?.can_spin || loading || spinning}>
          {spinning ? 'Your wheel is spinning…' : status?.can_spin ? 'Spin the wheel' : activeVoucher ? 'Voucher ready for checkout' : 'Spin unlocks after payment verification'}
        </button>
      </div>
      <div className="discount-wheel-shell" role="img" aria-label="Discount prize wheel">
        <span className="discount-wheel-pointer" aria-hidden="true" />
        <div className="discount-wheel" style={{ transform: `rotate(${rotation}deg)` }}>
          {segments}
          <span className="discount-wheel-center">SG</span>
        </div>
      </div>
    </section>
  )
}

function StorefrontSpinLauncher({ inHeader = false, onActivate }) {
  const [session, setSession] = useState(null)
  const [sessionLoading, setSessionLoading] = useState(Boolean(customerAuth))
  const [sessionError, setSessionError] = useState('')
  const [open, setOpen] = useState(false)
  const launcherRef = useRef(null)
  const launcherDrag = useDraggableLauncher('shayyan-spin-launcher-position', launcherRef)
  const rewards = useCustomerDiscountRewards(session)

  useEffect(() => {
    if (!customerAuth) return undefined
    let active = true
    customerAuth.auth.getSession().then(({ data, error }) => {
      if (!active) return
      if (error) setSessionError(error.message)
      setSession(data.session)
      setSessionLoading(false)
    }).catch((error) => {
      if (!active) return
      setSessionError(error.message || 'Could not check your account.')
      setSessionLoading(false)
    })
    const { data: { subscription } } = customerAuth.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return
      setSession(nextSession)
      setSessionError('')
      setSessionLoading(false)
    })
    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [])

  useEffect(() => {
    if (!open) return undefined
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setOpen(false)
    }
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', closeOnEscape)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', closeOnEscape)
    }
  }, [open])

  return (
    <>
      <button
        ref={launcherRef}
        className={`discount-spin-launcher${inHeader ? ' header-spin-launcher' : ''}`}
        type="button"
        style={inHeader ? undefined : launcherDrag.style}
        onPointerDown={inHeader ? undefined : launcherDrag.onPointerDown}
        onPointerMove={inHeader ? undefined : launcherDrag.onPointerMove}
        onPointerUp={inHeader ? undefined : launcherDrag.onPointerUp}
        onPointerCancel={inHeader ? undefined : launcherDrag.onPointerCancel}
        onClick={inHeader
          ? () => {
            setOpen(true)
            onActivate?.()
          }
          : (event) => launcherDrag.handleClick(event, () => setOpen(true))}
        aria-label="Open Spin and Win rewards"
        title="Drag to move Spin & Win"
      >
        <span className="discount-spin-launcher-logo" aria-hidden="true"><span>SG</span></span>
        <span>Spin &amp; Win</span>
      </button>
      {open && createPortal(
        <>
          <button className="discount-spin-modal-backdrop" type="button" onClick={() => setOpen(false)} aria-label="Close Spin and Win" />
          <section className="discount-spin-modal" role="dialog" aria-modal="true" aria-labelledby="storefront-spin-modal-title">
            <header className="discount-spin-modal-header">
              <div><p className="eyebrow">CUSTOMER REWARDS</p><h2 id="storefront-spin-modal-title">Spin &amp; Win</h2></div>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close"><X size={20} /></button>
            </header>
            {sessionLoading ? (
              <p className="discount-spin-login" role="status">Checking your account…</p>
            ) : sessionError ? (
              <p className="discount-spin-login auth-feedback error" role="alert">{sessionError}</p>
            ) : session ? (
              <CustomerDiscountSpinPanel rewards={rewards} />
            ) : (
              <div className="discount-spin-login">
                <p>{customerAuth ? 'Sign in or create an account to spin the wheel and receive your reward.' : 'Customer sign-in is not configured yet.'}</p>
                {customerAuth && <a className="primary-button" href="#auth" onClick={() => setOpen(false)}>Sign in or create account <ArrowRight size={16} /></a>}
              </div>
            )}
          </section>
        </>,
        document.body
      )}
    </>
  )
}

function CustomerOrdersPage() {
  const [session, setSession] = useState(null)
  const [checkingSession, setCheckingSession] = useState(Boolean(customerAuth))
  const [orders, setOrders] = useState([])
  const [error, setError] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)
  const [loadedRequestKey, setLoadedRequestKey] = useState('')
  useEffect(() => {
    let active = true
    if (!customerAuth) return undefined

    customerAuth.auth.getSession().then(({ data, error: sessionError }) => {
      if (!active) return
      if (sessionError) setError(sessionError.message)
      if (!data.session) {
        sessionStorage.setItem('account_after_auth', 'true')
        window.location.hash = 'auth'
      } else {
        setSession(data.session)
      }
      setCheckingSession(false)
    })

    const { data: { subscription } } = customerAuth.auth.onAuthStateChange((_event, nextSession) => {
      if (active && nextSession) setSession(nextSession)
    })
    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [])

  useEffect(() => {
    if (!session) return undefined
    let active = true
    const requestKey = `${session.access_token}:${refreshKey}`
    fetch('/api/customer/orders', {
      headers: { Authorization: `Bearer ${session.access_token}` },
    }).then(async (response) => {
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Could not load your orders.')
      if (active) {
        setOrders(result)
        setError('')
      }
    }).catch((requestError) => {
      if (active) setError(requestError.message || 'Could not load your orders.')
    }).finally(() => {
      if (active) setLoadedRequestKey(requestKey)
    })
    return () => { active = false }
  }, [session, refreshKey])

  useEffect(() => {
    if (!session) return undefined
    const intervalId = window.setInterval(() => setRefreshKey((value) => value + 1), 30000)
    return () => window.clearInterval(intervalId)
  }, [session])

  const signOut = async () => {
    if (!customerAuth) return
    const { error: signOutError } = await customerAuth.auth.signOut()
    if (signOutError) setError(signOutError.message)
    else window.location.hash = 'home'
  }

  if (checkingSession) return <div className="checkout-state">Checking your account…</div>
  const requestKey = session ? `${session.access_token}:${refreshKey}` : ''
  const loadingOrders = Boolean(session && loadedRequestKey !== requestKey)
  const visibleError = customerAuth ? error : 'Customer authentication is not configured.'

  return (
    <main className="customer-orders-page">
      <header className="checkout-header">
        <a className="logo" href="#home"><span>SHAYYAN</span><small>GARMENTS</small></a>
        <div className="customer-orders-actions">
          <a href="#wishlist">Wishlist</a>
          <a href="#home">Continue shopping</a>
          <button type="button" onClick={signOut}>Sign out</button>
        </div>
      </header>
      <section className="customer-orders-content">
        <p className="eyebrow">YOUR ACCOUNT · {session?.user?.email}</p>
        <div className="customer-orders-heading">
          <div><h1>My orders</h1><p>Track payment verification and delivery progress.</p></div>
          <button type="button" onClick={() => { setError(''); setRefreshKey((value) => value + 1) }} disabled={loadingOrders}>{loadingOrders ? 'Refreshing…' : 'Refresh orders'}</button>
        </div>
        {visibleError && <div className="auth-feedback error" role="alert">{visibleError}</div>}
        {loadingOrders && !orders.length && <div className="checkout-state">Loading your orders…</div>}
        {!loadingOrders && !visibleError && !orders.length && (
          <div className="customer-orders-empty">
            <ShoppingBag size={28} />
            <h2>No orders yet</h2>
            <p>Your placed orders and status updates will appear here.</p>
            <a className="primary-button" href="#shop">Start shopping <ArrowRight size={17} /></a>
          </div>
        )}
        {orders.map((order) => <CustomerOrderCard key={order.id} order={order} />)}
      </section>
    </main>
  )
}

function WishlistPage({ products, loading, error, liked, renderProductCard, configuringProduct, onCloseProduct, onConfirmProduct }) {
  const savedProducts = products.filter((product) => liked.includes(product.id))

  return (
    <div className="shop-page wishlist-page">
      <header className="shop-page-header">
        <a className="logo" href="#home"><span>SHAYYAN</span><small>GARMENTS</small></a>
        <nav><a href="#account">My orders</a><a href="#shop">Continue shopping</a></nav>
      </header>
      <main className="shop-page-main">
        <div className="shop-page-heading">
          <div><p className="eyebrow">YOUR ACCOUNT · SAVED FOR LATER</p><h1>My wishlist</h1></div>
          <span>{savedProducts.length} {savedProducts.length === 1 ? 'product' : 'products'}</span>
        </div>
        {loading && <p className="catalog-state">Loading available products…</p>}
        {error && <p className="catalog-state error" role="alert">{error}</p>}
        {!loading && !error && !savedProducts.length && (
          <div className="wishlist-empty">
            <Heart size={28} />
            <h2>Your wishlist is waiting</h2>
            <p>Tap the heart on any product to save it here.</p>
            <a className="primary-button" href="#shop">Explore the collection <ArrowRight size={17} /></a>
          </div>
        )}
        {!!savedProducts.length && <div className="product-grid shop-page-products">{savedProducts.map(renderProductCard)}</div>}
      </main>
      {configuringProduct && (
        <ProductOptionsDialog
          key={configuringProduct.id}
          product={configuringProduct}
          stockAvailable={configuringProduct.stock}
          onClose={onCloseProduct}
          onConfirm={onConfirmProduct}
        />
      )}
    </div>
  )
}

function CheckoutPage({ cart, onOrderComplete, onQuantityChange }) {
  const [session, setSession] = useState(null)
  const [checkingSession, setCheckingSession] = useState(Boolean(customerAuth))
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState(() => customerAuth ? '' : 'Customer authentication is not configured.')
  const [order, setOrder] = useState(null)
  const [advancePaymentMethod, setAdvancePaymentMethod] = useState('JazzCash')
  const [proofError, setProofError] = useState('')
  const [proofUploading, setProofUploading] = useState(false)
  const [applyVoucher, setApplyVoucher] = useState(false)
  const rewards = useCustomerDiscountRewards(session)

  useEffect(() => {
    let active = true
    if (!customerAuth) return undefined

    customerAuth.auth.getSession().then(({ data, error: sessionError }) => {
      if (!active) return
      if (sessionError) setError(sessionError.message)
      if (data.session) {
        setSession(data.session)
      } else {
        sessionStorage.setItem('checkout_after_auth', 'true')
        window.location.hash = 'auth'
      }
      setCheckingSession(false)
    })
    return () => { active = false }
  }, [])

  const uploadPaymentProof = async (orderId, file) => {
    if (!session) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setProofError('Upload a JPG, PNG, or WebP transaction screenshot.')
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      setProofError('The transaction screenshot must be 5 MB or smaller.')
      return
    }

    setProofUploading(true)
    setProofError('')
    try {
      const response = await fetch(`/api/orders/${orderId}/payment-proof`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          'Content-Type': 'application/octet-stream',
          'X-Image-Content-Type': file.type,
        },
        body: file,
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Could not upload payment proof.')
      setOrder((current) => current ? { ...current, payment_proof_uploaded: true } : current)
    } catch (uploadError) {
      setProofError(uploadError.message || 'Could not upload payment proof. Please try again.')
    } finally {
      setProofUploading(false)
    }
  }

  const submitOrder = async (event) => {
    event.preventDefault()
    if (!session) return
    const form = new FormData(event.currentTarget)
    const proofFile = form.get('payment_proof')
    if (!(proofFile instanceof File) || proofFile.size === 0) {
      setError('Upload your transaction screenshot to place the order.')
      return
    }

    setSubmitting(true)
    setError('')

    try {
      const response = await fetch('/api/orders', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          name: form.get('name'),
          phone: form.get('phone'),
          alternate_phone: form.get('alternate_phone'),
          address: form.get('address'),
          area: form.get('area'),
          city: form.get('city'),
          province: form.get('province'),
          postal_code: form.get('postal_code'),
          landmark: form.get('landmark'),
          notes: form.get('notes'),
          advance_payment_method: form.get('advance_payment_method'),
          discount_code: voucherDiscountPercent ? activeVoucher.voucher_code : null,
          items: cart.map((item) => ({
            product_id: item.id,
            quantity: item.qty,
            size: item.size,
            color: item.color,
          })),
        }),
      })
      const result = await response.json()
      if (!response.ok) {
        const diagnostic = result.diagnostic
        const databaseCode = diagnostic?.code || result.database_code
        const databaseError = diagnostic?.message
          ? `${result.error || 'Could not place your order.'} ${databaseCode ? `(${databaseCode}) ` : ''}${diagnostic.message}`
          : `${result.error || 'Could not place your order.'}${databaseCode ? ` (database error ${databaseCode})` : ''}`
        throw new Error(databaseError)
      }
      setOrder(result)
      await rewards.refresh()
      await onOrderComplete()
      await uploadPaymentProof(result.id, proofFile)
    } catch (orderError) {
      setError(orderError.message || 'Could not place your order.')
    } finally {
      setSubmitting(false)
    }
  }

  const activeVoucher = rewards.status?.active_voucher
  const voucherCanImproveCart = Boolean(activeVoucher && cart.some((item) =>
    getCartUnitPrice(item, Number(activeVoucher.discount_percent)) < getCartUnitPrice(item)))
  const voucherDiscountPercent = applyVoucher && voucherCanImproveCart ? Number(activeVoucher.discount_percent) : 0
  const subtotal = cart.reduce((total, item) => total + getCartUnitPrice(item, voucherDiscountPercent) * item.qty, 0)
  const regularSubtotal = cart.reduce((total, item) => total + Number(item.original_price ?? item.price) * item.qty, 0)
  const discountTotal = Math.max(0, regularSubtotal - subtotal)
  const shipping = getDeliveryCharge(subtotal, cart.length > 0)
  const orderTotal = subtotal + shipping
  const advanceAmount = Number((orderTotal / 2).toFixed(2))
  const remainingBalance = orderTotal - advanceAmount
  const selectedPaymentAccount = advancePaymentAccounts[advancePaymentMethod]

  if (checkingSession) return <div className="checkout-state">Checking your account…</div>

  return (
    <main className="checkout-page">
      <header className="checkout-header">
        <a className="logo" href="#home"><span>SHAYYAN</span><small>GARMENTS</small></a>
        <a href="#home">← Continue shopping</a>
      </header>
      {order ? (
        <section className="order-confirmation">
          <div className="confirmation-mark">✓</div>
          <p className="eyebrow">ORDER RECEIVED</p>
          <h1>Thank you for your order.</h1>
          <p>Order <strong>{order.order_number}</strong> is awaiting payment verification.</p>
          {Number(order.discount_amount) > 0 && (
            <p className="order-discount-confirmation">
              You saved {formatPrice(Number(order.discount_amount))}
              {order.discount_code ? ` with voucher ${order.discount_code}` : ' with product discounts'}.
            </p>
          )}
          <p>50% advance via {order.advance_payment_method}: {formatPrice(Number(order.advance_amount))}</p>
          <p>Remaining balance on delivery: {formatPrice(Number(order.total) - Number(order.advance_amount))}</p>
          <p className="confirmation-total">Total: {formatPrice(Number(order.total))}</p>
          {order.payment_proof_uploaded ? (
            <p className="payment-proof-status">Transaction screenshot uploaded. We’ll verify it before processing your order.</p>
          ) : (
            <div className="payment-proof-retry">
              {proofUploading
                ? <p className="payment-proof-status" role="status">Uploading your transaction screenshot…</p>
                : <p className="auth-feedback error" role="alert">{proofError || 'Your order is saved, but payment proof still needs to be uploaded.'}</p>}
              <label>Upload transaction screenshot
                <input type="file" accept="image/jpeg,image/png,image/webp" disabled={proofUploading} onChange={(event) => {
                  const file = event.currentTarget.files?.[0]
                  if (file) uploadPaymentProof(order.id, file)
                }} />
              </label>
              <small>JPG, PNG, or WebP up to 5 MB.</small>
            </div>
          )}
          <a className="primary-button" href="#home">Back to store <ArrowRight size={17} /></a>
        </section>
      ) : (
        <div className="checkout-layout">
          <section>
            <p className="eyebrow checkout-eyebrow"><ShieldCheck size={14} /> SECURE CHECKOUT</p>
            <h1>Let’s get your order to you.</h1>
            <p className="checkout-caption">Add your details below. Pay 50% in advance and the rest when your order arrives.</p>
            <CustomerDiscountSpinPanel rewards={rewards} />
            {error && <div className="auth-feedback error" role="alert">{error}</div>}
            <form className="checkout-form" onSubmit={submitOrder}>
              <section className="checkout-section checkout-wide">
                <div className="checkout-section-heading">
                  <span className="checkout-step-number">01</span>
                  <div><h2>Your contact details</h2><p>So our team can confirm your order.</p></div>
                </div>
                <label className="checkout-wide">Full name<input name="name" autoComplete="name" defaultValue={session?.user?.user_metadata?.full_name || ''} placeholder="Name for delivery" required /></label>
                <label>Email address<input value={session?.user?.email || ''} autoComplete="email" readOnly /></label>
                <label>Phone / WhatsApp<input name="phone" type="tel" autoComplete="tel" placeholder="03XX XXXXXXX" pattern="[0-9+() -]{7,20}" required /></label>
                <label><span className="checkout-label-row">Alternate phone <small>Optional</small></span><input name="alternate_phone" type="tel" autoComplete="tel-national" placeholder="03XX XXXXXXX" pattern="[0-9+() -]{7,20}" /></label>
              </section>
              <section className="checkout-section checkout-wide">
                <div className="checkout-section-heading">
                  <span className="checkout-step-number">02</span>
                  <div><h2>Delivery address</h2><p>Where should we bring your order?</p></div>
                </div>
                <label>Province / region<select name="province" autoComplete="address-level1" defaultValue="" required>
                  <option value="" disabled>Select province / region</option>
                  {['Punjab', 'Sindh', 'Khyber Pakhtunkhwa', 'Balochistan', 'Islamabad Capital Territory', 'Azad Jammu and Kashmir', 'Gilgit-Baltistan'].map((province) => <option key={province}>{province}</option>)}
                </select></label>
                <label>City<input name="city" autoComplete="address-level2" placeholder="Your city" required /></label>
                <label><span className="checkout-label-row">Area / neighborhood <small>Optional</small></span><input name="area" autoComplete="address-level3" placeholder="Area or neighborhood" /></label>
                <label><span className="checkout-label-row">Postal code <small>Optional</small></span><input name="postal_code" inputMode="numeric" autoComplete="postal-code" placeholder="5-digit code" pattern="[0-9]{5}" /></label>
                <label className="checkout-wide">Street address<input name="address" autoComplete="street-address" placeholder="House / flat, street, block" required /></label>
                <label className="checkout-wide"><span className="checkout-label-row">Nearby landmark <small>Optional</small></span><input name="landmark" placeholder="A nearby shop, masjid, or landmark" /></label>
                <label className="checkout-wide"><span className="checkout-label-row">Delivery instructions <small>Optional</small></span><textarea name="notes" rows="3" placeholder="Any helpful details for the rider?" /></label>
              </section>
              <section className="checkout-section checkout-wide">
                <div className="checkout-section-heading">
                  <span className="checkout-step-number">03</span>
                  <div><h2>Pay your advance</h2><p>Choose a secure payment method for your 50% deposit.</p></div>
                </div>
                <fieldset className="checkout-payment-method checkout-wide">
                  <legend>Choose payment method</legend>
                  <div className="checkout-payment-options">
                    {Object.keys(advancePaymentAccounts).map((method) => (
                      <label className={`checkout-payment-option${advancePaymentMethod === method ? ' selected' : ''}`} key={method}>
                        <input
                          type="radio"
                          name="advance_payment_method"
                          value={method}
                          checked={advancePaymentMethod === method}
                          onChange={(event) => setAdvancePaymentMethod(event.target.value)}
                          required
                        />
                        <img src={method === 'JazzCash' ? '/jazzcash.png' : '/meezan-bank.png'} alt="" />
                        <span>{method}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
                <div className="payment-instructions checkout-wide">
                  <ShoppingBag size={18} />
                  <div>
                    <strong>{advancePaymentMethod} payment details</strong>
                    <span>Account title: {selectedPaymentAccount.accountTitle}</span>
                    <span>Account number: {selectedPaymentAccount.accountNumber}</span>
                    {selectedPaymentAccount.iban && <span>IBAN: {selectedPaymentAccount.iban}</span>}
                    <span>Send {formatPrice(advanceAmount)} now. Pay the remaining {formatPrice(remainingBalance)} in cash on delivery.</span>
                  </div>
                </div>
                <label className="checkout-wide payment-proof-input">Transaction screenshot
                  <input name="payment_proof" type="file" accept="image/jpeg,image/png,image/webp" required />
                  <small>Upload your transfer receipt. JPG, PNG, or WebP, max 5 MB.</small>
                </label>
              </section>
              <button className="checkout-submit checkout-wide" type="submit" disabled={submitting || !cart.length}>
                {submitting ? 'Placing your order…' : `Place order · ${formatPrice(orderTotal)}`}
              </button>
              <p className="checkout-safe-note checkout-wide"><ShieldCheck size={14} /> Your details are only used to deliver and confirm this order.</p>
            </form>
          </section>
          <aside className="checkout-summary">
            <h2>Order summary</h2>
            {activeVoucher && (
              <div className={`checkout-voucher${voucherDiscountPercent ? ' applied' : ''}`}>
                <div className="checkout-voucher-details">
                  <strong>{activeVoucher.discount_percent}% Spin &amp; Win voucher</strong>
                  <code>{activeVoucher.voucher_code}</code>
                  <small>{voucherDiscountPercent
                    ? 'Voucher applied to eligible items.'
                    : voucherCanImproveCart
                      ? 'Apply this voucher to eligible items.'
                      : applyVoucher
                        ? 'This voucher does not lower your current total, so it will not be used or redeemed.'
                        : 'Your current sale or product discounts are better. You can still select the voucher, but it will not change your total.'}</small>
                </div>
                <div className="checkout-voucher-actions">
                  <button
                    className="checkout-voucher-toggle checkout-voucher-apply"
                    type="button"
                    disabled={applyVoucher}
                    onClick={() => setApplyVoucher(true)}
                  >Apply</button>
                  <button
                    className="checkout-voucher-toggle checkout-voucher-remove"
                    type="button"
                    disabled={!applyVoucher}
                    onClick={() => setApplyVoucher(false)}
                  >Remove</button>
                </div>
              </div>
            )}
            {cart.map((item) => (
              <div className="checkout-item" key={item.lineId}>
                <img src={item.image} alt="" />
                <div className="checkout-item-details">
                  <strong>{item.name}</strong>
                  <span>Size: {item.size} · Color: {item.color}</span>
                  <div className="checkout-item-quantity">
                    <button type="button" onClick={() => onQuantityChange(item.lineId, -1)} aria-label={`Decrease ${item.name} quantity`}><Minus size={12} /></button>
                    <span>Qty {item.qty}</span>
                    <button type="button" disabled={cart.filter((cartItem) => cartItem.id === item.id).reduce((sum, cartItem) => sum + cartItem.qty, 0) >= item.stock} onClick={() => onQuantityChange(item.lineId, 1)} aria-label={`Increase ${item.name} quantity`}><Plus size={12} /></button>
                  </div>
                </div>
                <div className="checkout-item-prices">
                  <b>{formatPrice(getCartUnitPrice(item, voucherDiscountPercent) * item.qty)}</b>
                  {Number(item.original_price ?? item.price) > getCartUnitPrice(item, voucherDiscountPercent)
                    && <del>{formatPrice(Number(item.original_price ?? item.price) * item.qty)}</del>}
                </div>
              </div>
            ))}
            {!cart.length && <p>Your cart is empty. Add products before checking out.</p>}
            <div className="checkout-total"><span>Items subtotal</span><strong>{formatPrice(subtotal)}</strong></div>
            {discountTotal > 0 && <div className="checkout-total"><span>Your savings</span><strong>{formatPrice(discountTotal)}</strong></div>}
            <div className="checkout-total"><span>Delivery</span><strong>{shipping ? formatPrice(shipping) : 'Free'}</strong></div>
            <div className="checkout-total checkout-grand-total"><span>Total</span><strong>{formatPrice(orderTotal)}</strong></div>
            <div className="checkout-total"><span>Payment</span><strong>Cash on Delivery</strong></div>
          </aside>
        </div>
      )}
    </main>
  )
}

function CategoryManagerCard({ category, categories, saving, onSave, onCoverUpload, onAssignItems, onDelete }) {
  const [name, setName] = useState(category.name)
  const [discountPercent, setDiscountPercent] = useState(String(category.discount_percent ?? 0))
  const [featured, setFeatured] = useState(Boolean(category.featured))
  const [coverFile, setCoverFile] = useState(null)
  const [itemsToMove, setItemsToMove] = useState('')
  const [typeToMove, setTypeToMove] = useState('')
  const [moveToId, setMoveToId] = useState(categories.find((item) => item.id !== category.id)?.id || '')
  const availableTargets = categories.filter((item) => item.id !== category.id)
  const availableTypes = [...new Set(availableTargets.flatMap((item) => item.items || []))]
  return (
    <article className="store-category-card">
      <form className="store-category-name-form" onSubmit={(event) => { event.preventDefault(); onSave(category.id, name, Number(discountPercent), featured) }}>
        <label>Category name<input value={name} onChange={(event) => setName(event.target.value)} maxLength={60} required /></label>
        <label>Discount (%)<input type="number" min="0" max="100" step="1" value={discountPercent} onChange={(event) => setDiscountPercent(event.target.value)} required /></label>
        <label>Featured on homepage<input type="checkbox" checked={featured} onChange={(event) => setFeatured(event.target.checked)} /></label>
        <button className="admin-primary" type="submit" disabled={saving || (name.trim() === category.name && Number(discountPercent) === Number(category.discount_percent || 0) && featured === Boolean(category.featured))}>{saving ? 'Saving…' : 'Save category'}</button>
      </form>
      <label className="store-category-cover-label">Cover image
        <ProductImageField key={`${category.id}-${category.image_url || ''}`} initialUrl={category.image_url || category.image} onFileChange={setCoverFile} />
      </label>
      <button className="admin-primary" type="button" disabled={!coverFile || saving} onClick={() => onCoverUpload(category, coverFile)}>
        {saving ? 'Saving…' : 'Upload cover'}
      </button>
      <div className="store-category-types">
        <strong>Subcategories</strong>
        {category.items.length
          ? <div>{category.items.map((item) => <span key={item}>{item}</span>)}</div>
          : <p>No product types assigned yet.</p>}
      </div>
      <form className="store-category-assign-form" onSubmit={(event) => {
        event.preventDefault()
        const items = itemsToMove.split(',').map((item) => item.trim()).filter(Boolean)
        if (items.length) onAssignItems(category.id, items)
      }}>
        {availableTypes.length > 0 && (
          <>
            <label>Move an existing subcategory here
              <select value={typeToMove} onChange={(event) => setTypeToMove(event.target.value)}>
                <option value="">Choose a subcategory</option>
                {availableTypes.map((item) => <option value={item} key={item}>{item}</option>)}
              </select>
            </label>
            <button type="button" disabled={!typeToMove || saving} onClick={() => onAssignItems(category.id, [typeToMove])}>Move selected subcategory</button>
          </>
        )}
        <label>Add or move subcategories here<input value={itemsToMove} onChange={(event) => setItemsToMove(event.target.value)} placeholder="e.g. Socks, Tracksuits" /></label>
        <small>Separate multiple subcategories with commas. Existing entries move from their current main category.</small>
        <button type="submit" disabled={!itemsToMove.trim() || saving}>Add / move subcategories</button>
      </form>
      <form className="store-category-delete-form" onSubmit={(event) => {
        event.preventDefault()
        if (availableTargets.length) onDelete(category, moveToId)
        else onDelete(category, null)
      }}>
        {availableTargets.length ? (
          <>
            <small>Choose where to move this category's subcategories. You will confirm before it is removed.</small>
            <label>Move these product types to
              <select value={moveToId} onChange={(event) => setMoveToId(event.target.value)}>
                {availableTargets.map((target) => <option value={target.id} key={target.id}>{target.name}</option>)}
              </select>
            </label>
          </>
        ) : (
          <small>No other categories exist. Products remain in the catalog without a main-category assignment.</small>
        )}
        <button type="submit" disabled={saving || (availableTargets.length > 0 && !moveToId)}>
          {availableTargets.length ? 'Move subcategories & remove category' : 'Remove category'}
        </button>
      </form>
    </article>
  )
}

function AdminPasswordRecoveryPage({ onReturnToLogin }) {
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [complete, setComplete] = useState(false)

  const updatePassword = async (event) => {
    event.preventDefault()
    if (!customerAuth) {
      setError('Authentication is not configured. Check the VITE_SUPABASE settings in .env.')
      return
    }

    const form = new FormData(event.currentTarget)
    const password = String(form.get('password'))
    const confirmPassword = String(form.get('confirm_password'))
    if (password.length < 8) {
      setError('Use a password with at least 8 characters.')
      return
    }
    if (password !== confirmPassword) {
      setError('The passwords do not match.')
      return
    }

    setSaving(true)
    setError('')
    try {
      const { data, error: sessionError } = await customerAuth.auth.getSession()
      if (sessionError) throw sessionError
      if (!data.session) throw new Error('This reset link is invalid or expired. Request a new one.')

      const { error: updateError } = await customerAuth.auth.updateUser({ password })
      if (updateError) throw updateError
      setComplete(true)
    } catch (requestError) {
      setError(requestError.message || 'Could not update the password. Request a new reset link.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="crm-login-page">
      <form className="crm-login-card" onSubmit={updatePassword}>
        <a className="admin-logo crm-login-logo" href={storeHomeHref}><span>SHAYYAN</span><small>GARMENTS</small></a>
        <p>ADMINISTRATOR ACCESS</p>
        <h1>Set a new password</h1>
        {error && <div className="crm-error" role="alert">{error}</div>}
        {complete ? (
          <>
            <p>Your password has been updated. Sign in to the CRM with the new password.</p>
            <button className="admin-primary" type="button" onClick={onReturnToLogin}>Return to CRM sign in</button>
          </>
        ) : (
          <>
            <label>New password<input name="password" type="password" autoComplete="new-password" minLength={8} required /></label>
            <label>Confirm password<input name="confirm_password" type="password" autoComplete="new-password" minLength={8} required /></label>
            <button className="admin-primary" disabled={saving}>{saving ? 'Updating…' : 'Update password'}</button>
          </>
        )}
      </form>
    </div>
  )
}

function AdminDashboard({ categories, onCategoriesUpdated }) {
  const sections = ['Overview', 'Orders', 'Products', 'Categories', 'Customers', 'Feedback', 'Inventory', 'Analytics', 'Settings']
  const [section, setSection] = useState('Overview')
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [modalOpen, setModalOpen] = useState(false)
  const [editingProduct, setEditingProduct] = useState(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [seasonFilter, setSeasonFilter] = useState('All')
  const [accessToken, setAccessToken] = useState(() => sessionStorage.getItem('adminAccessToken') || '')
  const [adminEmail, setAdminEmail] = useState(() => sessionStorage.getItem('adminEmail') || '')
  const [loginError, setLoginError] = useState('')
  const [loginMode, setLoginMode] = useState('login')
  const [resetNotice, setResetNotice] = useState('')
  const [resetBusy, setResetBusy] = useState(false)
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(Boolean(accessToken))
  const [saving, setSaving] = useState(false)
  const [stockEdits, setStockEdits] = useState({})
  const [newCategoryName, setNewCategoryName] = useState('')
  const [newCategoryDiscount, setNewCategoryDiscount] = useState('0')
  const [newCategoryFeatured, setNewCategoryFeatured] = useState(false)
  const [selectedProductCategory, setSelectedProductCategory] = useState('')
  const [selectedProductMainCategory, setSelectedProductMainCategory] = useState('')
  const [productImageEntries, setProductImageEntries] = useState([])
  const [productSizes, setProductSizes] = useState(otherProductSizes)
  const [productColors, setProductColors] = useState(['Black', 'White', 'Navy', 'Grey'])
  const [showNewCategoryForm, setShowNewCategoryForm] = useState(false)
  const [paymentProofPreview, setPaymentProofPreview] = useState(null)
  const [printOrder, setPrintOrder] = useState(null)

  const api = useCallback(async (path, options = {}) => {
    const response = await fetch(path, {
      ...options,
      headers: {
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        ...options.headers,
      },
    })
    if (response.status === 204) return null
    if (!response.headers.get('content-type')?.includes('application/json')) {
      throw new Error(`The CRM API returned a web page instead of JSON (HTTP ${response.status}). Restart npm run dev so the latest API routes are loaded.`)
    }
    const result = await response.json()
    if (!response.ok) throw new Error(result.error || 'The request failed.')
    return result
  }, [accessToken])

  const loadData = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const path = section === 'Orders'
        ? '/api/admin/orders'
        : section === 'Categories'
          ? '/api/admin/categories'
          : section === 'Products' || section === 'Inventory'
            ? '/api/admin/products'
            : section === 'Customers'
              ? `/api/admin/customers?season=${encodeURIComponent(seasonFilter)}`
              : section === 'Feedback'
                ? '/api/admin/feedback'
                : `/api/admin/overview?season=${encodeURIComponent(seasonFilter)}`
      setData(await api(path))
    } catch (requestError) {
      setError(requestError.message)
      if (requestError.message.includes('session is invalid') || requestError.message.includes('Sign in')) {
        sessionStorage.removeItem('adminAccessToken')
        setAccessToken('')
      }
    } finally {
      setLoading(false)
    }
  }, [api, section, seasonFilter])

  useEffect(() => {
    if (!accessToken) return undefined
    const timeoutId = window.setTimeout(loadData, 0)
    const intervalId = window.setInterval(loadData, 30000)
    return () => {
      window.clearTimeout(timeoutId)
      window.clearInterval(intervalId)
    }
  }, [accessToken, loadData])

  useEffect(() => {
    if (!printOrder) return undefined
    const clearPrintOrder = () => setPrintOrder(null)
    const timeoutId = window.setTimeout(() => window.print(), 100)
    window.addEventListener('afterprint', clearPrintOrder)
    return () => {
      window.clearTimeout(timeoutId)
      window.removeEventListener('afterprint', clearPrintOrder)
    }
  }, [printOrder])

  const signIn = async (event) => {
    event.preventDefault()
    setSaving(true)
    setLoginError('')
    const form = new FormData(event.currentTarget)
    try {
      const result = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: form.get('email'), password: form.get('password') }),
      })
      const response = await result.json()
      if (!result.ok) throw new Error(response.error || 'Unable to sign in.')
      sessionStorage.setItem('adminAccessToken', response.accessToken)
      sessionStorage.setItem('adminEmail', response.email)
      setAdminEmail(response.email)
      setAccessToken(response.accessToken)
    } catch (requestError) {
      setLoginError(requestError.message)
    } finally {
      setSaving(false)
    }
  }

  const requestPasswordReset = async (event) => {
    event.preventDefault()
    if (!customerAuth) {
      setLoginError('Authentication is not configured. Check the VITE_SUPABASE settings in .env.')
      return
    }

    setResetBusy(true)
    setLoginError('')
    setResetNotice('')
    const email = String(new FormData(event.currentTarget).get('email')).trim()
    try {
      const { error: resetError } = await customerAuth.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/#admin-reset`,
      })
      if (resetError) throw resetError
      setResetNotice('If that email has an account, password reset instructions have been sent.')
    } catch (requestError) {
      setLoginError(requestError.message || 'Could not request a password reset.')
    } finally {
      setResetBusy(false)
    }
  }

  const signOut = async () => {
    sessionStorage.removeItem('adminAccessToken')
    sessionStorage.removeItem('adminEmail')
    setAccessToken('')
    setData(null)
    setAdminEmail('')
  }

  const openProductEditor = (product = null) => {
    setEditingProduct(product)
    const subcategory = product?.subcategory || product?.category || ''
    const parentCategory = product?.main_category || findProductParentCategory(categories, subcategory)?.name || ''
    setSelectedProductCategory(subcategory)
    setSelectedProductMainCategory(parentCategory)
    setProductImageEntries(product
      ? (product.images?.length ? product.images.map((image) => ({ ...image })) : product.image_url ? [{ url: product.image_url, color: null }] : [])
      : [])
    setProductSizes(product?.sizes || otherProductSizes)
    setProductColors(product?.colors || ['Black', 'White', 'Navy', 'Grey'])
    setModalOpen(true)
  }

  const updateProductMainCategory = (event) => {
    setSelectedProductMainCategory(event.target.value)
    setSelectedProductCategory('')
  }

  const updateProductCategory = (event) => {
    setSelectedProductCategory(event.target.value)
    const parent = categories.find((category) => category.name === selectedProductMainCategory)
    const usesWaistSizes = /pants|trousers|jeans/i.test(`${parent?.name || ''} ${event.target.value}`)
    if (productSizes.some((size) => /^\d{2}$/.test(size)) !== usesWaistSizes) {
      setProductSizes(usesWaistSizes ? pantsWaistSizes : otherProductSizes)
    }
  }

  const saveProduct = async (event) => {
    event.preventDefault()
    setSaving(true)
    setError('')
    const form = new FormData(event.currentTarget)
    try {
      const images = []
      for (const entry of productImageEntries) {
        let imageUrl = entry.url
        if (entry.file) {
          const uploadedImage = await api('/api/admin/product-images', {
            method: 'POST',
            body: entry.file,
            headers: {
              'Content-Type': 'application/octet-stream',
              'X-Image-Content-Type': entry.file.type,
            },
          })
          imageUrl = uploadedImage.image_url
        }
        if (imageUrl) images.push({ url: imageUrl, color: entry.color || null })
      }

      const options = {
        name: form.get('name'),
        main_category: selectedProductMainCategory,
        subcategory: selectedProductCategory,
        product_type: form.get('product_type'),
        description: form.get('description'),
        sku: form.get('sku'),
        price: form.get('price'),
        sale_price: form.get('sale_price'),
        stock: form.get('stock'),
        season: form.get('season'),
        discount_percent: Number(form.get('discount_percent')),
        sizes: productSizes.join(', '),
        colors: productColors.join(', '),
        images,
        fabric_type: form.get('fabric_type'),
        fit_type: form.get('fit_type'),
        active: form.get('status') === 'Active',
        featured: form.get('featured') === 'on',
        new_arrival: form.get('new_arrival') === 'on',
        best_seller: form.get('best_seller') === 'on',
      }
      if (editingProduct) {
        await api(`/api/admin/products/${editingProduct.id}`, {
          method: 'PATCH',
          body: JSON.stringify(options),
        })
      } else {
        await api('/api/admin/products', {
          method: 'POST',
          body: JSON.stringify(options),
        })
      }
      setModalOpen(false)
      setEditingProduct(null)
      setProductImageEntries([])
      await loadData()
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setSaving(false)
    }
  }

  const updateOrder = async (orderId, status) => {
    setError('')
    try {
      await api(`/api/admin/orders/${orderId}`, { method: 'PATCH', body: JSON.stringify({ status }) })
      await loadData()
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  const viewPaymentProof = async (order) => {
    setError('')
    try {
      const result = await api(`/api/admin/orders/${order.id}/payment-proof`)
      setPaymentProofPreview({ url: result.signed_url, orderNumber: order.order_number })
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  const verifyOrderPayment = async (orderId) => {
    setError('')
    try {
      await api(`/api/admin/orders/${orderId}/verify-payment`, { method: 'POST' })
      await loadData()
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  const saveStock = async (product) => {
    const stock = stockEdits[product.id] ?? product.stock
    setError('')
    try {
      await api(`/api/admin/products/${product.id}`, { method: 'PATCH', body: JSON.stringify({ stock }) })
      await loadData()
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  const updateFeedbackStatus = async (feedbackItem) => {
    setSaving(true)
    setError('')
    try {
      const updatedFeedback = await api(`/api/admin/feedback/${feedbackItem.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: feedbackItem.status === 'New' ? 'Reviewed' : 'New' }),
      })
      setData((current) => Array.isArray(current)
        ? current.map((item) => item.id === updatedFeedback.id ? updatedFeedback : item)
        : current)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setSaving(false)
    }
  }

  const setProductActive = async (product, active) => {
    if (!active && !window.confirm(`Move "${product.name}" to Draft and hide it from the storefront? Existing order history will be kept.`)) return
    setError('')
    try {
      await api(`/api/admin/products/${product.id}`, { method: 'PATCH', body: JSON.stringify({ active }) })
      await loadData()
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  const refreshCategoryData = async () => {
    await loadData()
    await onCategoriesUpdated()
  }

  const saveCategoryDetails = async (categoryId, name, discountPercent, featured) => {
    setSaving(true)
    setError('')
    try {
      await api(`/api/admin/categories/${categoryId}`, {
        method: 'PATCH',
        body: JSON.stringify({ name: name.trim(), discount_percent: discountPercent, featured }),
      })
      await refreshCategoryData()
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setSaving(false)
    }
  }

  const createCategory = async (event) => {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      await api('/api/admin/categories', {
        method: 'POST',
        body: JSON.stringify({
          name: newCategoryName.trim(),
          discount_percent: Number(newCategoryDiscount),
          featured: newCategoryFeatured,
        }),
      })
      setNewCategoryName('')
      setNewCategoryDiscount('0')
      setNewCategoryFeatured(false)
      setShowNewCategoryForm(false)
      await refreshCategoryData()
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setSaving(false)
    }
  }

  const saveCategoryCover = async (category, file) => {
    setSaving(true)
    setError('')
    try {
      const uploadedImage = await api('/api/admin/product-images', {
        method: 'POST',
        body: file,
        headers: {
          'Content-Type': 'application/octet-stream',
          'X-Image-Content-Type': file.type,
        },
      })
      await api(`/api/admin/categories/${category.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ image_url: uploadedImage.image_url }),
      })
      await refreshCategoryData()
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setSaving(false)
    }
  }

  const assignCategoryItems = async (categoryId, items) => {
    setSaving(true)
    setError('')
    try {
      await api(`/api/admin/categories/${categoryId}/items`, {
        method: 'PUT',
        body: JSON.stringify({ items }),
      })
      await refreshCategoryData()
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setSaving(false)
    }
  }

  const deleteCategory = async (category, targetId) => {
    const target = categories.find((item) => item.id === targetId)
    if (targetId && !target) return
    const confirmation = target
      ? `Remove "${category.name}" and move its product types to "${target.name}"?`
      : `Remove "${category.name}"? Products will stay in the catalog with their current type and season.`
    if (!window.confirm(confirmation)) return
    setSaving(true)
    setError('')
    try {
      await api(`/api/admin/categories/${category.id}`, {
        method: 'DELETE',
        body: JSON.stringify(target ? { move_to_id: targetId } : { keep_products: true }),
      })
      await refreshCategoryData()
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setSaving(false)
    }
  }

  const matchesSeason = (record) => {
    if (seasonFilter === 'All') return true
    if (section === 'Categories') return true
    if (section === 'Products' || section === 'Inventory') return record.season === seasonFilter
    if (section === 'Orders' || section === 'Overview') {
      return (record.order_items || []).some((item) => item.season === seasonFilter)
    }
    return true
  }
  const filtered = (records) => (records || []).filter((record) =>
    matchesSeason(record) && JSON.stringify(record).toLowerCase().includes(searchQuery.toLowerCase()))
  const switchSection = (nextSection) => {
    setData(null)
    setError('')
    setSection(nextSection)
  }

  if (!accessToken) {
    return (
      <div className="crm-login-page">
        <form className="crm-login-card" onSubmit={loginMode === 'login' ? signIn : requestPasswordReset}>
          <a className="admin-logo crm-login-logo" href={storeHomeHref}><span>SHAYYAN</span><small>GARMENTS</small></a>
          <p>ADMINISTRATOR ACCESS</p><h1>{loginMode === 'login' ? 'Sign in to CRM' : 'Reset your password'}</h1>
          {loginError && <div className="crm-error">{loginError}</div>}
          {resetNotice && <div className="auth-feedback success" role="status">{resetNotice}</div>}
          <label>Email<input name="email" type="email" autoComplete="username" required /></label>
          {loginMode === 'login' && <label>Password<input name="password" type="password" autoComplete="current-password" required /></label>}
          <button className="admin-primary" disabled={loginMode === 'login' ? saving : resetBusy}>
            {loginMode === 'login' ? (saving ? 'Signing in…' : 'Sign in securely') : (resetBusy ? 'Sending…' : 'Send reset link')}
          </button>
          <button
            type="button"
            className="crm-login-mode-toggle"
            onClick={() => {
              setLoginMode((mode) => mode === 'login' ? 'reset' : 'login')
              setLoginError('')
              setResetNotice('')
            }}
          >
            {loginMode === 'login' ? 'Forgot password?' : 'Back to sign in'}
          </button>
          <a href={storeHomeHref}>← Back to store</a>
        </form>
      </div>
    )
  }

  const overview = data && !Array.isArray(data) ? data : null
  const orders = section === 'Overview' ? overview?.recentOrders || [] : section === 'Orders' ? data || [] : []
  const products = section === 'Products' || section === 'Inventory' ? data || [] : []
  const customers = section === 'Customers' ? data || [] : []
  const productTypeGroups = categories.map((category) => ({ category, items: category.items || [] }))
  const selectedProductSubcategories = categories.find((category) => category.name === selectedProductMainCategory)?.items || []

  return (
    <div className="admin-page">
      <aside className={sidebarOpen ? 'admin-sidebar open' : 'admin-sidebar'}>
        <a className="admin-logo" href={storeHomeHref}><span>SHAYYAN</span><small>GARMENTS</small></a>
        <nav>{sections.map((item, index) => (
          <button key={item} className={section === item ? 'active' : ''} onClick={() => { switchSection(item); setSidebarOpen(false) }}>
          <span className="nav-symbol">{['▦', '◇', '□', '▣', '○', '✉', '▤', '⌁', '⚙'][index]}</span>{item}
          </button>
        ))}</nav>
        <a className="admin-store" href={storeHomeHref}>← View store</a>
        <button className="admin-store sign-out" onClick={signOut}>Sign out</button>
      </aside>
      {sidebarOpen && <button className="admin-backdrop" onClick={() => setSidebarOpen(false)} aria-label="Close sidebar" />}
      <main className="admin-main">
        <header className="admin-header">
          <button className="admin-menu" onClick={() => setSidebarOpen(true)} aria-label="Open menu"><Menu size={20} /></button>
          <div className="admin-search"><Search size={17} /><input value={searchQuery} onChange={(event) => setSearchQuery(event.target.value)} placeholder={`Search ${section.toLowerCase()}...`} /></div>
          <div className="admin-profile"><div className="avatar">SA</div><div><strong>Shayyan Admin</strong><small>{adminEmail || 'Authorized administrator'}</small></div></div>
        </header>
        <div className="admin-content">
          <div className="admin-title">
            <div><p>CRM / {section}</p><h1>{section}</h1></div>
            <div className="admin-title-actions">
              <label>Season
                <select aria-label="Filter CRM by season" value={seasonFilter} onChange={(event) => {
                  setData(null)
                  setLoading(true)
                  setError('')
                  setSeasonFilter(event.target.value)
                }}>
                  <option value="All">All seasons</option>
                  <option value="Winter">Winter</option>
                  <option value="Summer">Summer</option>
                </select>
              </label>
              <button className="admin-primary" onClick={loadData} disabled={loading}>{loading ? 'Refreshing…' : 'Refresh data'}</button>
            </div>
          </div>
          {error && <div className="crm-error" role="alert">{error}</div>}
          {loading && !data ? <div className="crm-state">Loading live database records…</div> : null}
          {!loading && !error && !data && <div className="crm-state">No records returned from the database.</div>}
          {seasonFilter !== 'All' && ['Feedback', 'Settings'].includes(section) && (
            <div className="crm-season-note">Feedback and connection settings are not linked to products, so they remain unchanged by the season filter.</div>
          )}

          {(section === 'Overview' || section === 'Analytics') && overview && (
            <>
              <div className="stat-grid">
                <article><p>{seasonFilter === 'All' ? 'Revenue' : 'Item revenue'} · last 30 days</p><h3>{formatPrice(overview.revenue)}</h3></article>
                <article><p>Total orders</p><h3>{overview.ordersCount}</h3></article>
                <article><p>Customers</p><h3>{overview.customersCount}</h3></article>
                <article><p>Products sold</p><h3>{overview.productsSold}</h3></article>
              </div>
              <section className="orders-card">
                <div className="card-heading"><div><p>Latest database activity</p><h3>Recent orders</h3></div><button onClick={() => switchSection('Orders')}>View all →</button></div>
                <OrderTable orders={filtered(orders)} onStatusChange={updateOrder} />
              </section>
            </>
          )}

          {section === 'Orders' && Array.isArray(data) && (
            <section className="orders-card">
              <div className="card-heading"><div><p>Supabase records</p><h3>{filtered(data).length} orders shown</h3></div></div>
              <OrderTable
                orders={filtered(data)}
                onStatusChange={updateOrder}
                onViewPaymentProof={viewPaymentProof}
                onVerifyPayment={verifyOrderPayment}
                onPrintOrder={setPrintOrder}
              />
            </section>
          )}

          {section === 'Products' && Array.isArray(data) && (
            <section className="orders-card management-card">
              <div className="card-heading"><div><p>Supabase records</p><h3>{filtered(products).length} products shown</h3></div><button onClick={() => openProductEditor()}>+ Add product</button></div>
              <ProductTable
                products={filtered(products)}
                onEdit={openProductEditor}
                onToggleActive={setProductActive}
              />
            </section>
          )}

          {section === 'Categories' && Array.isArray(data) && (
            <section className="collection-cover-manager">
              <div className="collection-cover-heading">
                <p>STOREFRONT</p>
                <h2>Manage product categories</h2>
                <span>Categories contain subcategories; each product keeps its own season. Add custom categories or subcategories here, and feature categories on the homepage.</span>
                <button className="admin-primary" type="button" onClick={() => setShowNewCategoryForm((visible) => !visible)}>
                  {showNewCategoryForm ? 'Cancel' : '+ Add category'}
                </button>
              </div>
              {showNewCategoryForm && (
                <form className="store-category-create-form" onSubmit={createCategory}>
                  <label>New category name<input value={newCategoryName} onChange={(event) => setNewCategoryName(event.target.value)} maxLength={60} required /></label>
                  <label>Discount (%)<input type="number" min="0" max="100" step="1" value={newCategoryDiscount} onChange={(event) => setNewCategoryDiscount(event.target.value)} required /></label>
                  <label className="store-category-create-featured">Feature on homepage<input type="checkbox" checked={newCategoryFeatured} onChange={(event) => setNewCategoryFeatured(event.target.checked)} /></label>
                  <button className="admin-primary" type="submit" disabled={saving || !newCategoryName.trim()}>{saving ? 'Saving…' : 'Create category'}</button>
                </form>
              )}
              <div className="collection-cover-grid">
                {!filtered(data).length && (
                  <div className="crm-state">{data.length
                    ? 'No categories are available.'
                    : 'No categories yet. Add a category and its subcategories to get started.'}</div>
                )}
                {filtered(data).map((category) => (
                  <CategoryManagerCard
                    key={`${category.id}-${category.updated_at}-${data.map((item) => item.id).join('-')}`}
                    category={{
                      ...category,
                      image: category.image_url || categoryImageFallbacks[category.name] || categoryImageFallbacks.Shirts,
                    }}
                    categories={data}
                    saving={saving}
                    onSave={saveCategoryDetails}
                    onCoverUpload={saveCategoryCover}
                    onAssignItems={assignCategoryItems}
                    onDelete={deleteCategory}
                  />
                ))}
              </div>
            </section>
          )}

          {section === 'Inventory' && Array.isArray(data) && (
            <section className="orders-card management-card">
              <div className="card-heading"><div><p>Live stock records</p><h3>{filtered(products).length} products shown</h3></div></div>
              <div className="live-table">
                <div className="live-row live-head"><span>Product</span><span>Category</span><span>Stock</span><span>Save</span></div>
                {filtered(products).map((product) => <div className="live-row" key={product.id}>
                  <strong>{product.name}</strong><span>{product.main_category || 'Unassigned'} · {product.subcategory || product.category}</span>
                  <input aria-label={`${product.name} stock`} type="number" min="0" value={stockEdits[product.id] ?? product.stock} onChange={(event) => setStockEdits({ ...stockEdits, [product.id]: event.target.value })} />
                  <button onClick={() => saveStock(product)}>Save stock</button>
                </div>)}
                {!filtered(products).length && <div className="crm-state">No matching products.</div>}
              </div>
            </section>
          )}

          {section === 'Customers' && Array.isArray(data) && (
            <section className="orders-card management-card">
              <div className="card-heading"><div><p>Supabase records</p><h3>{filtered(customers).length} customers shown</h3></div></div>
              <div className="live-table">
                <div className="live-row live-head"><span>Name</span><span>Email</span><span>Phone</span><span>Created</span></div>
                {filtered(customers).map((customer) => <div className="live-row" key={customer.id}><strong>{customer.name}</strong><span>{customer.email || '—'}</span><span>{customer.phone}</span><span>{new Date(customer.created_at).toLocaleDateString()}</span></div>)}
                {!filtered(customers).length && <div className="crm-state">No customer records yet.</div>}
              </div>
            </section>
          )}

          {section === 'Feedback' && Array.isArray(data) && (
            <section className="orders-card management-card feedback-admin-card">
              <div className="card-heading"><div><p>Customer messages</p><h3>{data.length} feedback submissions</h3></div></div>
              <div className="feedback-admin-list">
                {filtered(data).map((feedbackItem) => (
                  <article className="feedback-admin-item" key={feedbackItem.id}>
                    <header>
                      <span className="feedback-admin-rating" aria-label={`${feedbackItem.rating} out of 5 stars`}>
                        {'★'.repeat(feedbackItem.rating)}{'☆'.repeat(5 - feedbackItem.rating)}
                      </span>
                      <span className={`feedback-admin-status ${feedbackItem.status === 'Reviewed' ? 'reviewed' : ''}`}>{feedbackItem.status}</span>
                    </header>
                    <p className="feedback-admin-message">{feedbackItem.message}</p>
                    <footer>
                      <time dateTime={feedbackItem.created_at}>{new Date(feedbackItem.created_at).toLocaleString()}</time>
                      <button type="button" onClick={() => updateFeedbackStatus(feedbackItem)} disabled={saving}>
                        {feedbackItem.status === 'New' ? 'Mark reviewed' : 'Mark new'}
                      </button>
                    </footer>
                  </article>
                ))}
                {!filtered(data).length && <div className="crm-state">No feedback submissions yet.</div>}
              </div>
            </section>
          )}

          {section === 'Settings' && (
            <section className="orders-card management-card">
              <div className="card-heading"><div><p>Connection</p><h3>Database status</h3></div></div>
              <div className="connection-status"><span className="connection-dot" /> Connected to Supabase as {adminEmail}</div>
            </section>
          )}
        </div>
      </main>
      {printOrder && <OrderSlip order={printOrder} />}
      {modalOpen && (
        <>
          <button className="admin-modal-backdrop" onClick={() => setModalOpen(false)} aria-label="Close dialog" />
          <div className="admin-modal" role="dialog" aria-modal="true" aria-labelledby="admin-modal-title">
            <div className="admin-modal-header"><div><p>Supabase product record</p><h2 id="admin-modal-title">{editingProduct ? `Edit · ${editingProduct.name}` : 'Add product'}</h2></div><button onClick={() => { setModalOpen(false); setEditingProduct(null) }} aria-label="Close"><X size={19} /></button></div>
            <form onSubmit={saveProduct}>
              <label>Name<input name="name" defaultValue={editingProduct?.name || ''} maxLength={160} required /></label>
              <label>SKU / product code<input name="sku" defaultValue={editingProduct?.sku || ''} maxLength={80} /></label>
              <label className="wide-field">Product description<textarea name="description" defaultValue={editingProduct?.description || ''} maxLength={5000} rows="4" /></label>
              <label>Main category
                <select value={selectedProductMainCategory} onChange={updateProductMainCategory} required>
                  <option value="">Select a main category</option>
                  {productTypeGroups.map(({ category }) => <option value={category.name} key={category.id}>{category.name}</option>)}
                </select>
              </label>
              <label>Subcategory
                <select name="subcategory" value={selectedProductCategory} onChange={updateProductCategory} disabled={!selectedProductMainCategory} required>
                  <option value="">Select a subcategory</option>
                  {selectedProductSubcategories.map((item) => <option value={item} key={item}>{item}</option>)}
                </select>
              </label>
              <label>Product type<input name="product_type" defaultValue={editingProduct?.product_type || ''} maxLength={100} placeholder="e.g. Oversized graphic tee" /></label>
              <label>Season
                <select name="season" defaultValue={editingProduct?.season || 'All-season'}>
                  <option value="All-season">All-season</option>
                  <option value="Summer">Summer</option>
                  <option value="Winter">Winter</option>
                </select>
              </label>
              <label>Regular price (PKR)<input name="price" type="number" min="0" step="0.01" defaultValue={editingProduct?.price ?? ''} required /></label>
              <label>Sale price (PKR)<input name="sale_price" type="number" min="0" step="0.01" defaultValue={editingProduct?.sale_price ?? ''} /><small>Leave blank for no fixed sale price.</small></label>
              <label>Product discount (%)<input name="discount_percent" type="number" min="0" max="100" step="1" defaultValue={editingProduct?.product_discount_percent ?? 0} required /><small>Best single price wins; discounts never stack.</small></label>
              <label>Stock quantity<input name="stock" type="number" min="0" step="1" defaultValue={editingProduct?.stock ?? ''} required /></label>
              <label>Fabric type<input name="fabric_type" defaultValue={editingProduct?.fabric_type || ''} maxLength={100} /></label>
              <label>Fit type<input name="fit_type" defaultValue={editingProduct?.fit_type || ''} maxLength={100} placeholder="e.g. Relaxed fit" /></label>
              <div className="wide-field">
                <ProductMultiSelect
                  label="Available sizes"
                  options={['XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL', '28', '30', '32', '34', '36', '38', '40']}
                  values={productSizes}
                  onChange={setProductSizes}
                  placeholder="Add a size"
                />
              </div>
              <div className="wide-field">
                <ProductMultiSelect
                  label="Available colors"
                  options={['Black', 'White', 'Navy', 'Grey', 'Blue', 'Red', 'Green', 'Olive', 'Beige', 'Brown']}
                  values={productColors}
                  onChange={setProductColors}
                  placeholder="Add a color"
                />
              </div>
              <div className="wide-field admin-product-images-field"><span>Product images</span><ProductImagesField key={editingProduct?.id || 'new-product'} entries={productImageEntries} colors={productColors} onChange={setProductImageEntries} /></div>
              <label>Status
                <select name="status" defaultValue={editingProduct?.active === false ? 'Draft' : 'Active'}>
                  <option value="Active">Active</option>
                  <option value="Draft">Draft</option>
                </select>
              </label>
              <div className="admin-product-flags">
                <label><input name="featured" type="checkbox" defaultChecked={editingProduct?.featured || false} /> Featured</label>
                <label><input name="new_arrival" type="checkbox" defaultChecked={editingProduct?.new_arrival || false} /> New arrival</label>
                <label><input name="best_seller" type="checkbox" defaultChecked={editingProduct?.best_seller || false} /> Best seller</label>
              </div>
              <div className="admin-modal-actions"><button type="button" onClick={() => { setModalOpen(false); setEditingProduct(null) }}>Cancel</button><button type="submit" disabled={saving || (!productTypeGroups.length && !editingProduct)}>{saving ? 'Saving…' : editingProduct ? 'Save product' : 'Save to database'}</button></div>
            </form>
          </div>
        </>
      )}
      {paymentProofPreview && (
        <>
          <button className="admin-modal-backdrop" onClick={() => setPaymentProofPreview(null)} aria-label="Close payment proof" />
          <div className="payment-proof-modal" role="dialog" aria-modal="true" aria-labelledby="payment-proof-title">
            <div className="admin-modal-header">
              <div><p>Customer transaction</p><h2 id="payment-proof-title">{paymentProofPreview.orderNumber}</h2></div>
              <button onClick={() => setPaymentProofPreview(null)} aria-label="Close"><X size={19} /></button>
            </div>
            <img src={paymentProofPreview.url} alt={`Payment transaction proof for ${paymentProofPreview.orderNumber}`} />
            <a href={paymentProofPreview.url} target="_blank" rel="noreferrer">Open image in new tab</a>
          </div>
        </>
      )}
    </div>
  )
}

function OrderSlip({ order }) {
  const items = order.order_items || []
  const subtotal = items.reduce((sum, item) => sum + Number(item.unit_price || 0) * Number(item.quantity || 0), 0)
  const total = Number(order.total || 0)
  const advance = Number(order.advance_amount || 0)
  const hasAdvance = Boolean(order.advance_payment_method && advance > 0)
  const codAmount = Math.max(total - (hasAdvance ? advance : 0), 0)
  const shippingAddress = [order.address, order.area, order.city, order.province, order.postal_code]
    .filter(Boolean)
    .join(', ')

  return (
    <section className="order-slip-print" aria-label={`Courier slip for order ${order.order_number}`}>
      <header className="order-slip-header">
        <div className="order-slip-logo"><span>SHAYYAN</span><small>GARMENTS</small></div>
        <div className="order-slip-title">
          <strong>COURIER / PACKING SLIP</strong>
          <span>Order {order.order_number}</span>
        </div>
      </header>

      <div className="order-slip-parties">
        <section>
          <h2>SHIP TO</h2>
          <strong>{order.customers?.name || 'Customer'}</strong>
          <span>{order.customers?.phone || 'No phone provided'}</span>
          {order.alternate_phone && <span>Alt: {order.alternate_phone}</span>}
          <p>{shippingAddress || 'No delivery address provided'}</p>
          {order.landmark && <span>Landmark: {order.landmark}</span>}
        </section>
        <section>
          <h2>SHIP FROM</h2>
          <strong>Shayyan Garments</strong>
          <span>{contactPhone}</span>
          <p>{shopAddress}</p>
        </section>
      </div>

      <div className="order-slip-meta">
        <span>Order date: {new Date(order.created_at).toLocaleDateString('en-PK', { dateStyle: 'medium' })}</span>
        <span>Courier tracking / CN: ____________________</span>
      </div>

      <table className="order-slip-items">
        <thead><tr><th>Qty</th><th>Item</th><th>Size / color</th><th>Amount</th></tr></thead>
        <tbody>
          {items.map((item, index) => (
            <tr key={`${item.product_name}-${index}`}>
              <td>{item.quantity}</td>
              <td>{item.product_name}</td>
              <td>{[item.selected_size, item.selected_color].filter(Boolean).join(' / ') || '—'}</td>
              <td>{formatPrice(Number(item.unit_price || 0) * Number(item.quantity || 0))}</td>
            </tr>
          ))}
          {!items.length && <tr><td colSpan="4">No items listed</td></tr>}
        </tbody>
      </table>

      <div className="order-slip-summary">
        {total > subtotal && <div><span>Delivery</span><span>{formatPrice(total - subtotal)}</span></div>}
        <div className="order-slip-total"><strong>Order total</strong><strong>{formatPrice(total)}</strong></div>
        {hasAdvance && (
          <>
            <div><span>Advance via {order.advance_payment_method}</span><span>{formatPrice(advance)}</span></div>
            <div className="order-slip-cod"><strong>COD to collect</strong><strong>{formatPrice(codAmount)}</strong></div>
            <small>{order.payment_status === 'Verified' ? 'Advance payment verified' : 'Advance payment pending verification'}</small>
          </>
        )}
        {!hasAdvance && <div className="order-slip-cod"><strong>COD to collect</strong><strong>{formatPrice(codAmount)}</strong></div>}
      </div>

      {order.payment_status === 'Pending verification' && (
        <p className="order-slip-warning">Hold dispatch until the advance payment is verified.</p>
      )}
      {order.notes && <p className="order-slip-notes"><strong>Delivery note:</strong> {order.notes}</p>}
      <footer className="order-slip-footer">Thank you for choosing Shayyan Garments.</footer>
    </section>
  )
}

function OrderTable({ orders, onStatusChange, onViewPaymentProof, onVerifyPayment, onPrintOrder }) {
  return (
    <div className="live-table">
      <div className="live-row order-live-head"><span>Order</span><span>Customer</span><span>Items</span><span>Total</span><span>Payment</span><span>Status</span></div>
      {orders.map((order) => <div className="live-row order-live-row" key={order.id}>
        <span className="order-reference">
          <strong>{order.order_number}</strong>
          {onPrintOrder && <button type="button" className="order-print-button" onClick={() => onPrintOrder(order)}>Print slip</button>}
        </span>
        <span className="order-customer-details">
          <strong>{order.customers?.name || 'Unknown customer'} · {order.customers?.phone || 'No phone'}</strong>
          {order.alternate_phone && <span>Alt: {order.alternate_phone}</span>}
          <span>{[order.address, order.area, order.city, order.province, order.postal_code, order.landmark].filter(Boolean).join(', ')}</span>
          {order.notes && <span>Note: {order.notes}</span>}
        </span>
        <span>{(order.order_items || []).map((item) => `${item.product_name} · ${item.selected_size || '—'} / ${item.selected_color || '—'} × ${item.quantity}`).join(', ') || 'No line items'}</span>
        <span>{formatPrice(Number(order.total))}</span>
        <span className="order-payment-details">
          {order.advance_payment_method ? (
            <>
              <strong>50% via {order.advance_payment_method}</strong>
              <span>{formatPrice(Number(order.advance_amount))} · {order.payment_status}</span>
              {order.payment_proof_path && onViewPaymentProof
                ? <button type="button" onClick={() => onViewPaymentProof(order)}>View transaction</button>
                : <span>Proof not uploaded</span>}
              {order.payment_status === 'Pending verification' && order.payment_proof_path && onVerifyPayment && (
                <button type="button" onClick={() => onVerifyPayment(order.id)}>Verify &amp; move to Processing</button>
              )}
            </>
          ) : order.payment_method || '—'}
        </span>
        <select value={order.status} onChange={(event) => onStatusChange(order.id, event.target.value)} aria-label={`Update status for ${order.order_number}`}>
          {['New', 'Processing', 'Dispatched', 'Out for delivery', 'Delivered', 'Cancelled'].map((status) => (
            <option key={status} disabled={order.payment_status === 'Pending verification' && !['New', 'Cancelled'].includes(status)}>{status}</option>
          ))}
        </select>
      </div>)}
      {!orders.length && <div className="crm-state">No order records yet.</div>}
    </div>
  )
}

function ProductTable({ products, onEdit, onToggleActive }) {
  return (
    <div className="live-table">
      <div className="live-row product-live-head"><span>Product</span><span>Category / subcategory</span><span>Season</span><span>Price</span><span>Stock</span><span>Sizes / colors</span><span>Status</span><span>Actions</span></div>
      {products.map((product) => {
        const season = ['Winter', 'Summer', 'All-season'].includes(product.season) ? product.season : 'Unassigned'
        return (
          <div className="live-row product-live-row" key={product.id}>
            <strong>{product.name}{product.sku && <small>{product.sku}</small>}</strong><span>{product.main_category || 'Unassigned'}<br />{product.subcategory || product.category}</span><span>{season}</span>
            <span>{formatPrice(Number(product.sale_price ?? product.price))}{product.sale_price != null && <small><del>{formatPrice(Number(product.price))}</del></small>}</span><span>{product.stock}</span>
            <span>{(product.sizes || []).join(', ')}<br />{(product.colors || []).join(', ')}</span>
            <span className={product.active ? 'product-status-active' : 'product-status-archived'}>{product.active ? 'Active' : 'Draft'}</span>
            <div className="product-row-actions">
              <button onClick={() => onEdit(product)}>Edit</button>
              <button className={product.active ? 'product-delete-button' : 'product-restore-button'} onClick={() => onToggleActive(product, !product.active)}>{product.active ? 'Set draft' : 'Activate'}</button>
            </div>
          </div>
        )
      })}
      {!products.length && <div className="crm-state">No product records yet. Add the first product to your database.</div>}
    </div>
  )
}

function ShopPage({
  products,
  categories,
  loading,
  error,
  selectedCategory,
  searchFocusKey,
  onCategoryChange,
  renderProductCard,
  configuringProduct,
  onCloseProduct,
  onConfirmProduct,
  onOpenBag,
}) {
  const [query, setQuery] = useState('')
  const [mainCategory, setMainCategory] = useState('')
  const [subcategory, setSubcategory] = useState('')
  const [size, setSize] = useState('')
  const [color, setColor] = useState('')
  const [fit, setFit] = useState('')
  const [minimumPrice, setMinimumPrice] = useState('')
  const [maximumPrice, setMaximumPrice] = useState('')
  const [sort, setSort] = useState('newest')
  useLayoutEffect(() => {
    const savedScroll = Number(sessionStorage.getItem(shopReturnScrollKey))
    if (!savedScroll) return undefined
    const timeoutId = window.setTimeout(() => {
      window.scrollTo(0, savedScroll)
      sessionStorage.removeItem(shopReturnScrollKey)
    }, 0)
    return () => window.clearTimeout(timeoutId)
  }, [])
  useEffect(() => {
    if (!searchFocusKey) return undefined
    const timeoutId = window.setTimeout(() => {
      const searchInput = document.getElementById('product-search-input')
      searchInput?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      searchInput?.focus({ preventScroll: true })
    }, 120)
    return () => window.clearTimeout(timeoutId)
  }, [searchFocusKey])
  const selectedParentCategory = ['Discounted', 'New arrivals'].includes(selectedCategory) ? null : categories.find((category) => category.name === selectedCategory
    || (category.items || []).some((item) => normalizeProductType(item) === normalizeProductType(selectedCategory)))
  const resolvedMainCategory = mainCategory || selectedParentCategory?.name || ''
  const resolvedSubcategory = subcategory || (selectedParentCategory && selectedParentCategory.name !== selectedCategory ? selectedCategory : '')
  const availableSubcategories = categories.find((category) => category.name === resolvedMainCategory)?.items || []
  const sizes = [...new Set(products.flatMap((product) => product.sizes || []))].sort()
  const colors = [...new Set(products.flatMap((product) => product.colors || []))].sort()
  const fits = [...new Set(products.map((product) => product.fit_type).filter(Boolean))].sort()
  const filteredProducts = products.filter((product) => {
    const productSubcategory = product.subcategory || product.category
    const matchesText = `${product.name} ${product.main_category || ''} ${productSubcategory || ''} ${product.product_type || ''}`
      .toLowerCase().includes(query.trim().toLowerCase())
    return matchesText
      && (selectedCategory === 'New arrivals'
        ? product.new_arrival
        : selectedCategory !== 'Discounted' || hasProductDiscount(product))
      && (!resolvedMainCategory || product.main_category === resolvedMainCategory)
      && (!resolvedSubcategory || normalizeProductType(productSubcategory) === normalizeProductType(resolvedSubcategory))
      && (!size || (product.sizes || []).includes(size))
      && (!color || (product.colors || []).includes(color))
      && (!fit || product.fit_type === fit)
      && (!minimumPrice || getProductPrice(product) >= Number(minimumPrice))
      && (!maximumPrice || getProductPrice(product) <= Number(maximumPrice))
  }).sort((left, right) => {
    if (sort === 'price-low') return getProductPrice(left) - getProductPrice(right)
    if (sort === 'price-high') return getProductPrice(right) - getProductPrice(left)
    if (sort === 'best-selling') {
      return Number(right.delivered_sold_quantity || 0) - Number(left.delivered_sold_quantity || 0)
        || new Date(right.created_at || 0) - new Date(left.created_at || 0)
    }
    return new Date(right.created_at || 0) - new Date(left.created_at || 0)
  })

  const updateMainCategory = (value) => {
    setMainCategory(value)
    setSubcategory('')
    onCategoryChange(value || 'All')
  }
  const updateSubcategory = (value) => {
    setSubcategory(value)
    onCategoryChange(value || mainCategory || 'All')
  }
  const clearFilters = () => {
    setQuery('')
    setMainCategory('')
    setSubcategory('')
    setSize('')
    setColor('')
    setFit('')
    setMinimumPrice('')
    setMaximumPrice('')
    setSort('newest')
    onCategoryChange('All')
  }

  return (
    <div className="shop-page">
      <header className="shop-page-header">
        <a className="logo" href="#home"><span>SHAYYAN</span><small>GARMENTS</small></a>
        <nav><a href="#home">Store home</a><a href="#account">My account</a><button type="button" onClick={onOpenBag}>Bag</button></nav>
      </header>
      <main className="shop-page-main">
        <div className="shop-page-heading">
          <div>
            <p className="eyebrow">SHAYYAN GARMENTS · SHOP</p>
            <h1>
              {selectedCategory === 'New arrivals'
                ? 'New arrivals'
                : selectedCategory === 'Discounted'
                  ? 'Sale picks'
                  : selectedCategory === 'All' ? 'Explore the collection' : selectedCategory}
            </h1>
          </div>
          <span>{filteredProducts.length} {filteredProducts.length === 1 ? 'product' : 'products'}</span>
        </div>
        <div className="shop-filter-grid">
          <label>Search<input id="product-search-input" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Product name or type" /></label>
          <label>Main category<select value={resolvedMainCategory} onChange={(event) => updateMainCategory(event.target.value)}>
            <option value="">All categories</option>
            {categories.map((category) => <option value={category.name} key={category.id}>{category.name}</option>)}
          </select></label>
          <label>Subcategory<select value={resolvedSubcategory} onChange={(event) => updateSubcategory(event.target.value)} disabled={!resolvedMainCategory}>
            <option value="">All subcategories</option>
            {availableSubcategories.map((item) => <option value={item} key={item}>{item}</option>)}
          </select></label>
          <label>Size<select value={size} onChange={(event) => setSize(event.target.value)}>
            <option value="">All sizes</option>{sizes.map((item) => <option value={item} key={item}>{item}</option>)}
          </select></label>
          <label>Color<select value={color} onChange={(event) => setColor(event.target.value)}>
            <option value="">All colors</option>{colors.map((item) => <option value={item} key={item}>{item}</option>)}
          </select></label>
          <label>Fit<select value={fit} onChange={(event) => setFit(event.target.value)}>
            <option value="">All fits</option>{fits.map((item) => <option value={item} key={item}>{item}</option>)}
          </select></label>
          <label>Min price<input type="number" min="0" value={minimumPrice} onChange={(event) => setMinimumPrice(event.target.value)} placeholder="Rs." /></label>
          <label>Max price<input type="number" min="0" value={maximumPrice} onChange={(event) => setMaximumPrice(event.target.value)} placeholder="Rs." /></label>
          <label>Sort by<select value={sort} onChange={(event) => setSort(event.target.value)}>
            <option value="newest">Newest</option>
            <option value="price-low">Price: Low to High</option>
            <option value="price-high">Price: High to Low</option>
            <option value="best-selling">Best Selling</option>
          </select></label>
          <button type="button" className="shop-filter-reset" onClick={clearFilters}>Clear filters</button>
        </div>
        {selectedCategory === 'Discounted' && <p className="shop-discount-note">Showing discounted products at their best available single price.</p>}
        <div className="product-grid shop-page-products">
          {filteredProducts.map((product) => {
            const colorImage = color ? getColorImages(product, color)[0] : null
            return colorImage
              ? renderProductCard({ ...product, image: colorImage.url, colorUnavailable: colorImage.unavailable })
              : renderProductCard(product)
          })}
        </div>
        {loading && <p className="catalog-state">Loading available products…</p>}
        {error && <p className="catalog-state error" role="alert">{error}</p>}
        {!loading && !error && !filteredProducts.length && <p className="catalog-state">No products match these filters.</p>}
      </main>
      {configuringProduct && (
        <ProductOptionsDialog
          key={configuringProduct.id}
          product={configuringProduct}
          stockAvailable={configuringProduct.stock}
          onClose={onCloseProduct}
          onConfirm={onConfirmProduct}
        />
      )}
    </div>
  )
}

function ProductReviews({ productId }) {
  const [reviews, setReviews] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [session, setSession] = useState(null)
  const [sessionLoading, setSessionLoading] = useState(Boolean(customerAuth))
  const [rating, setRating] = useState(5)
  const [reviewText, setReviewText] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    let active = true
    const controller = new AbortController()
    fetch(`/api/products/${encodeURIComponent(productId)}/reviews`, { signal: controller.signal })
      .then(async (response) => {
        const result = await response.json()
        if (!response.ok) throw new Error(result?.error || 'Could not load product reviews.')
        if (!Array.isArray(result?.reviews)) throw new Error('The review list could not be read.')
        return result.reviews
      })
      .then((loadedReviews) => {
        if (active) setReviews(loadedReviews)
      })
      .catch((error) => {
        if (active && error.name !== 'AbortError') setLoadError(error.message || 'Could not load product reviews.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
      controller.abort()
    }
  }, [productId])

  useEffect(() => {
    let active = true
    if (!customerAuth) return undefined
    customerAuth.auth.getSession().then(({ data, error }) => {
      if (!active) return
      if (error) setSubmitError(error.message)
      setSession(data.session)
      setSessionLoading(false)
    }).catch((error) => {
      if (!active) return
      setSubmitError(error.message || 'Could not check your sign-in status.')
      setSessionLoading(false)
    })
    const { data: { subscription } } = customerAuth.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return
      setSession(nextSession)
      setSubmitError('')
    })
    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [])

  const averageRating = reviews.length
    ? reviews.reduce((total, item) => total + item.rating, 0) / reviews.length
    : 0

  const submitReview = async (event) => {
    event.preventDefault()
    if (!customerAuth || !session) {
      setSubmitError('Sign in before submitting a review.')
      return
    }
    setSubmitting(true)
    setSubmitError('')
    setNotice('')
    try {
      const response = await fetch(`/api/products/${encodeURIComponent(productId)}/reviews`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ rating, review: reviewText.trim() }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result?.error || 'Could not submit your review.')
      if (!result?.review?.id) throw new Error('The review was submitted but could not be displayed.')
      setReviews((current) => [result.review, ...current])
      setReviewText('')
      setRating(5)
      setNotice('Thank you — your verified review is now public.')
    } catch (error) {
      setSubmitError(error.message || 'Could not submit your review.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section className="product-reviews" aria-labelledby="product-reviews-title">
      <header className="product-reviews-heading">
        <div>
          <p className="eyebrow">CUSTOMER FEEDBACK</p>
          <h2 id="product-reviews-title">Ratings &amp; reviews</h2>
        </div>
        <div className="product-reviews-average">
          <strong>{reviews.length ? averageRating.toFixed(1) : '—'}</strong>
          <span>{reviews.length ? `${reviews.length} ${reviews.length === 1 ? 'review' : 'reviews'}` : 'No ratings yet'}</span>
        </div>
      </header>
      <p className="product-review-eligibility">
        Only signed-in customers with a delivered order for this product can post. Reviews appear publicly as soon as they are submitted.
      </p>
      {sessionLoading ? (
        <p className="catalog-state">Checking your account…</p>
      ) : session ? (
        <form className="product-review-form" onSubmit={submitReview}>
          <fieldset>
            <legend>Your rating</legend>
            <div className="product-review-rating-input">
              {[1, 2, 3, 4, 5].map((value) => (
                <button
                  type="button"
                  key={value}
                  aria-label={`Rate ${value} out of 5`}
                  aria-pressed={rating === value}
                  onClick={() => setRating(value)}
                >
                  <Star size={20} fill={value <= rating ? 'currentColor' : 'none'} />
                </button>
              ))}
            </div>
          </fieldset>
          <label>
            Your review
            <textarea
              value={reviewText}
              onChange={(event) => setReviewText(event.target.value)}
              minLength={5}
              maxLength={2000}
              required
              placeholder="Share what you liked about this product…"
              rows={4}
            />
          </label>
          {submitError && <p className="auth-feedback error" role="alert">{submitError}</p>}
          {notice && <p className="auth-feedback success" role="status">{notice}</p>}
          <button className="primary-button" type="submit" disabled={submitting || reviewText.trim().length < 5}>
            {submitting ? 'Submitting…' : 'Submit review'} <ArrowRight size={16} />
          </button>
        </form>
      ) : (
        <div className="product-review-signin">
          {!customerAuth && <p className="auth-feedback error" role="alert">Customer sign-in is not configured.</p>}
          {customerAuth && <a className="primary-button" href="#auth">Sign in to write a review <ArrowRight size={16} /></a>}
        </div>
      )}
      <div className="product-review-list" aria-live="polite">
        {loading && <p className="catalog-state">Loading reviews…</p>}
        {loadError && <p className="catalog-state error" role="alert">{loadError}</p>}
        {!loading && !loadError && reviews.length === 0 && <p className="catalog-state">Be the first to review this product.</p>}
        {!loadError && reviews.map((item) => (
          <article className="product-review-card" key={item.id}>
            <div className="product-review-card-heading">
              <span className="product-review-verified"><ShieldCheck size={14} /> Verified buyer</span>
              <time dateTime={item.created_at}>{new Date(item.created_at).toLocaleDateString('en-PK', { year: 'numeric', month: 'short', day: 'numeric' })}</time>
            </div>
            <div className="product-review-stars" aria-label={`${item.rating} out of 5 stars`}>
              {Array.from({ length: 5 }, (_, index) => (
                <Star key={index} size={15} fill={index < item.rating ? 'currentColor' : 'none'} />
              ))}
            </div>
            <p>{item.review}</p>
          </article>
        ))}
      </div>
    </section>
  )
}

function ProductDetailPage({ product, loading, error, onAdd, onOpenBag }) {
  const [size, setSize] = useState(product?.sizes?.[0] || '')
  const [color, setColor] = useState(product?.colors?.[0] || '')
  const [quantity, setQuantity] = useState(1)
  const [selectedImage, setSelectedImage] = useState(() => {
    const index = (product?.images || []).filter((image) => image?.url)
      .findIndex((image) => image.color?.toLowerCase() === product?.colors?.[0]?.toLowerCase())
    return Math.max(0, index)
  })
  const touchStart = useRef(null)
  const colorImages = product ? getColorImages(product, color) : []
  const productImages = (product?.images || []).filter((image) => image?.url)
  const selectedColorUnavailable = product && (Number(product.stock) < 1 || colorImages[0]?.unavailable)
  const images = !product ? [] : Number(product.stock) < 1 || !productImages.length
    ? colorImages
    : selectedColorUnavailable ? [...productImages, colorImages[0]] : productImages

  useLayoutEffect(() => {
    const root = document.documentElement
    const previousScrollBehavior = root.style.scrollBehavior
    root.style.scrollBehavior = 'auto'
    window.scrollTo(0, 0)
    root.style.scrollBehavior = previousScrollBehavior
  }, [product?.id])

  const selectImage = (index) => {
    const nextIndex = (index + images.length) % images.length
    const imageColor = images[nextIndex]?.color
    const matchingColor = product?.colors?.find((option) => option.toLowerCase() === imageColor?.toLowerCase())
    if (matchingColor) setColor(matchingColor)
    setSelectedImage(nextIndex)
  }

  if (!product) {
    return <main className="product-detail-page"><a href={getShopReturnHref()}>Back to shop</a><p>{loading ? 'Loading product details…' : error || 'Product not found or no longer available.'}</p></main>
  }

  return (
    <div className="shop-page">
      <header className="shop-page-header">
        <a className="logo" href="#home"><span>SHAYYAN</span><small>GARMENTS</small></a>
        <nav><a href={getShopReturnHref()}>Back to shop</a><a href="#account">My account</a><button type="button" onClick={onOpenBag}>Bag</button></nav>
      </header>
      <main className="product-detail-page">
        <div className="product-detail-gallery">
          <div
            className="product-detail-main-image"
            onTouchStart={(event) => {
              const touch = event.touches[0]
              touchStart.current = touch ? { x: touch.clientX, y: touch.clientY } : null
            }}
            onTouchEnd={(event) => {
              const touch = event.changedTouches[0]
              if (!touchStart.current || !touch || images.length < 2) return
              const dx = touch.clientX - touchStart.current.x
              const dy = touch.clientY - touchStart.current.y
              touchStart.current = null
              if (Math.abs(dx) >= 50 && Math.abs(dx) > Math.abs(dy)) selectImage(selectedImage + (dx < 0 ? 1 : -1))
            }}
            onTouchCancel={() => { touchStart.current = null }}
          >
            <img
              src={images[selectedImage]?.url || product.image}
              alt={`${product.name}${images[selectedImage]?.color ? ` in ${images[selectedImage].color}` : ''}`}
              onError={(event) => handleProductImageError(event, product)}
            />
            {images.length > 1 && <>
              <button type="button" className="product-gallery-arrow previous" aria-label="Previous product image" onClick={() => selectImage(selectedImage - 1)}>‹</button>
              <button type="button" className="product-gallery-arrow next" aria-label="Next product image" onClick={() => selectImage(selectedImage + 1)}>›</button>
            </>}
          </div>
          {images.length > 1 && <div className="product-detail-thumbnails">
            {images.map((image, index) => (
              <button type="button" className={index === selectedImage ? 'active' : ''} key={`${image.url}-${index}`} aria-label={`View ${product.name} image ${index + 1}${image.color ? ` in ${image.color}` : ''}`} aria-pressed={index === selectedImage} onClick={() => selectImage(index)}>
                <img src={image.url} alt="" />
              </button>
            ))}
          </div>}
          {images.length > 1 && <p className="product-detail-gallery-hint">Swipe or use the arrows to explore all images.</p>}
        </div>
        <section className="product-detail-copy">
          <p className="eyebrow">{product.main_category || product.category}{product.subcategory ? ` · ${product.subcategory}` : ''}</p>
          <h1>{product.name}</h1>
          {product.sku && <p className="product-detail-sku">SKU: {product.sku}</p>}
          <div className="product-detail-price">
            <strong>{formatPrice(getProductPrice(product))}</strong>
            {hasProductDiscount(product) && <del>{formatPrice(product.price)}</del>}
          </div>
          {product.description && <p className="product-detail-description">{product.description}</p>}
          <fieldset>
            <legend>Size <span>{size}</span></legend>
            <div className="option-chips">{(product.sizes || []).map((option) => (
              <button type="button" className={size === option ? 'option-chip active' : 'option-chip'} aria-pressed={size === option} key={option} onClick={() => setSize(option)}>{option}</button>
            ))}</div>
          </fieldset>
          {selectedColorUnavailable && <p className="product-detail-out-of-stock">This color is out of stock.</p>}
          <fieldset>
            <legend>Color <span>{color}</span></legend>
            <div className="option-chips color-options">{(product.colors || []).map((option) => (
              <button type="button" className={color === option ? 'color-chip active' : 'color-chip'} aria-pressed={color === option} key={option} onClick={() => {
                const nextColorImages = getColorImages(product, option)
                const index = productImages.findIndex((image) => image.url === nextColorImages[0]?.url)
                setColor(option)
                setSelectedImage(index >= 0 ? index : nextColorImages[0]?.unavailable && productImages.length && Number(product.stock) > 0 ? productImages.length : 0)
              }}>
                <i style={{ backgroundColor: colorSwatch(option) }} />{option}
              </button>
            ))}</div>
          </fieldset>
          <div className="product-detail-attributes">
            {product.fabric_type && <span><small>Fabric</small>{product.fabric_type}</span>}
            {product.fit_type && <span><small>Fit</small>{product.fit_type}</span>}
            {product.season && <span><small>Season</small>{product.season}</span>}
            <span><small>Availability</small>{product.stock} in stock</span>
          </div>
          <div className="product-detail-actions">
            <div className="quantity">
              <button type="button" onClick={() => setQuantity((value) => Math.max(1, value - 1))} aria-label="Decrease quantity"><Minus size={13} /></button>
              <span>{quantity}</span>
              <button type="button" onClick={() => setQuantity((value) => Math.min(product.stock, value + 1))} disabled={quantity >= product.stock} aria-label="Increase quantity"><Plus size={13} /></button>
            </div>
            <button type="button" className="product-options-submit" disabled={!size || !color || selectedColorUnavailable} onClick={() => onAdd({ size, color, quantity })}>
              {selectedColorUnavailable ? 'Out of stock' : 'Add to bag'} <ArrowRight size={17} />
            </button>
          </div>
        </section>
      </main>
      <ProductReviews productId={product.id} />
    </div>
  )
}

export default function App() {
  const [cart, setCart] = useState([])
  const [cartOpen, setCartOpen] = useState(false)
  const [configuringProduct, setConfiguringProduct] = useState(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [activeCategoryMenu, setActiveCategoryMenu] = useState(null)
  const [liked, setLiked] = useState(readSavedWishlist)
  const [products, setProducts] = useState([])
  const [categories, setCategories] = useState([])
  const [selectedCategory, setSelectedCategory] = useState(() =>
    getAppRouteFromHash() === 'shop' ? (getAppHashParams().get('category') || 'All') : 'All')
  const [selectedSeason, setSelectedSeason] = useState('All')
  const [catalogLoading, setCatalogLoading] = useState(true)
  const [catalogError, setCatalogError] = useState('')
  const [checkoutError, setCheckoutError] = useState('')
  const [feedbackRating, setFeedbackRating] = useState(5)
  const [feedbackMessage, setFeedbackMessage] = useState('')
  const [feedbackSending, setFeedbackSending] = useState(false)
  const [feedbackNotice, setFeedbackNotice] = useState('')
  const [feedbackError, setFeedbackError] = useState('')
  const [route, setRoute] = useState(getAppRouteFromHash)
  const [adminPasswordRecovery, setAdminPasswordRecovery] = useState(isPasswordRecoveryRedirect)

  useEffect(() => {
    if (!menuOpen) return undefined
    const previousOverflow = document.body.style.overflow
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setMenuOpen(false)
    }
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', closeOnEscape)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', closeOnEscape)
    }
  }, [menuOpen])

  useEffect(() => {
    try {
      window.localStorage.setItem('shayyan-wishlist', JSON.stringify(liked))
    } catch (error) {
      console.error('Could not save the wishlist:', error)
    }
  }, [liked])

  const submitFeedback = async (event) => {
    event.preventDefault()
    setFeedbackSending(true)
    setFeedbackNotice('')
    setFeedbackError('')
    try {
      const response = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rating: feedbackRating, message: feedbackMessage }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Could not send your feedback. Please try again.')
      setFeedbackMessage('')
      setFeedbackNotice('Thank you — your feedback has been sent.')
    } catch (requestError) {
      setFeedbackError(requestError.message)
    } finally {
      setFeedbackSending(false)
    }
  }

  const loadCatalog = useCallback(async () => {
    setCatalogLoading(true)
    setCatalogError('')
    try {
      const response = await fetch('/api/products')
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Could not load products.')
      setProducts(result.map((product) => ({
        ...product,
        price: Number(product.price),
        sale_price: product.sale_price == null ? null : Number(product.sale_price),
        discount_percent: Number(product.discount_percent) || 0,
        discounted_price: Number(product.discounted_price ?? product.price),
        image: Number(product.stock) < 1
          ? outOfStockImage
          : product.images?.[0]?.url
          || product.image_url
          || categories.find((category) => category.name === product.main_category)?.image_url
          || categoryImageFallbacks[product.main_category]
          || categoryImageFallbacks.Shirts,
      })))
    } catch (error) {
      setCatalogError(error.message)
    } finally {
      setCatalogLoading(false)
    }
  }, [categories])

  const loadCategories = useCallback(async () => {
    try {
      const response = await fetch('/api/categories')
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Could not load categories.')
      const loadedCategories = result.map((category) => ({
        ...category,
        image: category.image_url || categoryImageFallbacks[category.name] || categoryImageFallbacks.Shirts,
      }))
      setCategories(loadedCategories)
      setSelectedCategory((current) => current === 'All' || loadedCategories.some((category) => category.name === current || category.items.includes(current)) ? current : 'All')
    } catch (error) {
      console.error('Could not load categories:', error)
    }
  }, [])

  const resetHomeView = useCallback(() => {
    setSelectedCategory('All')
    setSelectedSeason('All')
    setActiveCategoryMenu(null)
    setMenuOpen(false)
  }, [])

  useEffect(() => {
    const onHashChange = () => {
      const redirect = getLegacyCrmRedirect(window.location, crmSubdomainEnabled)
      if (redirect) {
        window.location.replace(redirect)
        return
      }
      const nextRoute = getAppRouteFromHash()
      setRoute(nextRoute)
      if (nextRoute === 'shop') {
        const category = getAppHashParams().get('category')
        if (category) setSelectedCategory(category)
      }
      if (nextRoute === 'home') resetHomeView()
    }
    window.addEventListener('hashchange', onHashChange)
    onHashChange()
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [resetHomeView])

  useEffect(() => {
    if (!customerAuth) return undefined
    const showPasswordRecovery = () => {
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#admin-reset`)
      setAdminPasswordRecovery(true)
      setRoute('admin-reset')
    }

    if (isPasswordRecoveryRedirect) showPasswordRecovery()
    const { data: { subscription } } = customerAuth.auth.onAuthStateChange((event, session) => {
      if (event !== 'PASSWORD_RECOVERY' || !session) return
      showPasswordRecovery()
    })
    return () => subscription.unsubscribe()
  }, [])

  useEffect(() => {
    const timeoutId = window.setTimeout(loadCatalog, 0)
    return () => window.clearTimeout(timeoutId)
  }, [loadCatalog])

  useEffect(() => {
    const timeoutId = window.setTimeout(loadCategories, 0)
    window.addEventListener('categories-updated', loadCategories)
    return () => {
      window.clearTimeout(timeoutId)
      window.removeEventListener('categories-updated', loadCategories)
    }
  }, [loadCategories])

  const addToCart = (product, selection) => {
    const quantityInCart = cart.filter((item) => item.id === product.id).reduce((sum, item) => sum + item.qty, 0)
    if (selection.quantity + quantityInCart > product.stock) {
      setCheckoutError(`Only ${Math.max(0, product.stock - quantityInCart)} more available for ${product.name}.`)
      setConfiguringProduct(null)
      setCartOpen(true)
      return
    }

    const lineId = `${product.id}|${selection.size}|${selection.color}`
    const colorImage = getColorImages(product, selection.color).find((image) => !image.unavailable)?.url
    const onHomePage = getAppRouteFromHash() === 'home'
    setCheckoutError('')
    setCart((current) => {
      const found = current.find((item) => item.lineId === lineId)
      return found
        ? current.map((item) => item.lineId === lineId
          ? {
            ...item,
            image: colorImage || item.image,
            price: getProductPrice(product),
            original_price: Number(product.price),
            sale_price: product.sale_price,
            discount_percent: Number(product.discount_percent) || 0,
            qty: item.qty + selection.quantity,
          }
          : item)
        : [...current, {
          ...product,
          ...selection,
          image: colorImage || product.image,
          lineId,
          price: getProductPrice(product),
          original_price: Number(product.price),
          sale_price: product.sale_price,
          discount_percent: Number(product.discount_percent) || 0,
          qty: selection.quantity,
        }]
    })
    setConfiguringProduct(null)
    if (onHomePage) setCartOpen(true)
    else {
      window.dispatchEvent(new CustomEvent('bag-item-added', {
        detail: { name: product.name, image: colorImage || product.image, size: selection.size, color: selection.color, quantity: selection.quantity },
      }))
    }
  }

  useEffect(() => {
    const openBag = () => setCartOpen(true)
    window.addEventListener('open-bag-request', openBag)
    return () => window.removeEventListener('open-bag-request', openBag)
  }, [])

  const updateQty = (lineId, change) => setCart((current) => {
    const selectedLine = current.find((item) => item.lineId === lineId)
    if (!selectedLine) return current
    if (change > 0) {
      const productQuantity = current.filter((item) => item.id === selectedLine.id).reduce((sum, item) => sum + item.qty, 0)
      if (productQuantity + change > selectedLine.stock) return current
    }
    return current
      .map((item) => item.lineId === lineId ? { ...item, qty: item.qty + change } : item)
      .filter((item) => item.qty > 0)
  })

  const beginCheckout = async () => {
    setCheckoutError('')
    if (!customerAuth) {
      setCheckoutError('Customer sign in is unavailable until Supabase is configured.')
      return
    }
    const { data, error } = await customerAuth.auth.getSession()
    if (error) {
      setCheckoutError(error.message)
      return
    }
    setCartOpen(false)
    if (!data.session) {
      sessionStorage.setItem('checkout_after_auth', 'true')
      window.location.hash = 'auth'
      return
    }
    window.location.hash = 'checkout'
  }

  const finishOrder = async () => {
    setCart([])
    await loadCatalog()
  }

  const savedWishlistCount = products.filter((product) => liked.includes(product.id)).length
  const cartCount = cart.reduce((sum, item) => sum + item.qty, 0)
  const subtotal = cart.reduce((sum, item) => sum + item.price * item.qty, 0)
  const shipping = getDeliveryCharge(subtotal, cart.length > 0)
  const cartTotal = subtotal + shipping
  const selectFooterCategory = (categoryName) => {
    setSelectedSeason('All')
    if (categoryName === 'New arrivals') {
      setSelectedCategory(categoryName)
      return
    }
    const categoryExists = products.some((product) =>
      [product.main_category, product.subcategory || product.category]
        .some((value) => normalizeProductType(value) === normalizeProductType(categoryName)))
      || categories.some((category) => normalizeProductType(category.name) === normalizeProductType(categoryName)
        || (category.items || []).some((item) => normalizeProductType(item) === normalizeProductType(categoryName)))
    setSelectedCategory(categoryExists ? categoryName : 'All')
  }
  const selectSeason = (season, event) => {
    event.preventDefault()
    setSelectedSeason(season)
    setSelectedCategory('All')
    setActiveCategoryMenu(null)
    setMenuOpen(false)
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        document.getElementById('season-category-nav')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      })
    })
  }
  const effectiveProductSeason = (product) => {
    if (['Winter', 'Summer', 'All-season'].includes(product.season)) return product.season
    const parentCategory = categories.find((category) => category.name === product.main_category)
      || findProductParentCategory(categories, product.subcategory || product.category)
    return parentCategory && ['Winter', 'Summer'].includes(parentCategory.season) ? parentCategory.season : null
  }
  const seasonProducts = products.filter((product) => {
    const season = effectiveProductSeason(product)
    return selectedSeason === 'All' || season === selectedSeason
  })
  const discountedProducts = seasonProducts.filter(hasProductDiscount)
  const visibleDiscountedProducts = discountedProducts
  const discountedProductsBySeason = ['Winter', 'Summer', 'All-season'].map((season) => ({
    season,
    products: discountedProducts.filter((product) => effectiveProductSeason(product) === season),
  })).filter((group) => group.products.length > 0)
  const visibleProducts = seasonProducts.filter((product) =>
    selectedCategory === 'New arrivals'
      ? product.new_arrival
      : selectedCategory === 'Discounted'
      ? hasProductDiscount(product)
      : selectedCategory === 'All'
      || normalizeProductType(product.main_category) === normalizeProductType(selectedCategory)
      || normalizeProductType(product.subcategory || product.category) === normalizeProductType(selectedCategory)
      || (categories.find((category) => normalizeProductType(category.name) === normalizeProductType(selectedCategory))
        ?.items || []).some((item) => normalizeProductType(item) === normalizeProductType(product.subcategory || product.category)))
  const visibleCategories = categories.filter((category) =>
    seasonProducts.some((product) => product.main_category === category.name))
  const seasonalCategoryOptions = selectedSeason === 'All'
    ? []
    : [...new Set([
      ...visibleCategories.flatMap((category) => [
        category.name,
        ...(category.items || []).filter((item) => seasonProducts.some((product) => product.category === item)),
      ]),
      ...seasonProducts.map((product) => product.category).filter(Boolean),
    ])]
  const navCategoryOptions = [...new Set([
    ...categories.map((category) => category.name),
    ...products.map((product) => product.main_category),
  ].filter(Boolean))]
  const renderProductCard = (product) => (
    <article className="product-card" key={product.id}>
      <div className="product-image">
        <button
          className="product-card-image-open"
          type="button"
          aria-label={`View details for ${product.name}`}
          onClick={() => {
            rememberShopContext(selectedCategory)
            window.location.hash = `product/${encodeURIComponent(product.id)}`
          }}
        >
          <img
            src={optimizedImageUrl(product.image, 640)}
            alt={product.name}
            loading="lazy"
            decoding="async"
            onError={(event) => handleProductImageError(event, product)}
          />
        </button>
        {hasProductDiscount(product) && <span className="sale-badge">{product.discount_percent}% OFF</span>}
        {(product.featured || product.new_arrival || product.best_seller) && (
          <div className="product-status-badges">
            {product.featured && <span>Featured</span>}
            {product.new_arrival && <span>New</span>}
            {product.best_seller && <span>Best seller</span>}
          </div>
        )}
        <button
          className={liked.includes(product.id) ? 'heart active' : 'heart'}
          type="button"
          onClick={() => setLiked((current) => current.includes(product.id)
            ? current.filter((id) => id !== product.id)
            : [...current, product.id])}
          aria-label={liked.includes(product.id) ? 'Remove from wishlist' : 'Add to wishlist'}
          aria-pressed={liked.includes(product.id)}
        >
          <Heart size={19} fill={liked.includes(product.id) ? 'currentColor' : 'none'} />
        </button>
      </div>
      <button
        className="quick-add"
        type="button"
        disabled={Number(product.stock) < 1 || product.colorUnavailable}
        onClick={() => setConfiguringProduct(product)}
      >
        {Number(product.stock) < 1 || product.colorUnavailable ? 'Out of stock' : 'Add to cart'}
      </button>
      <div className="product-info">
        <p>{product.main_category || product.category}{product.subcategory ? ` · ${product.subcategory}` : ''}</p>
        <h3><a href={`#product/${encodeURIComponent(product.id)}`} onClick={() => rememberShopContext(selectedCategory)}>{product.name}</a></h3>
        <div className={hasProductDiscount(product) ? 'price price-discounted' : 'price'}>
          {hasProductDiscount(product) && <del>{formatPrice(product.price)}</del>}
          <span>{formatPrice(getProductPrice(product))}</span>
        </div>
      </div>
    </article>
  )

  if (route === 'wishlist') {
    return (
      <>
        <WishlistPage
          products={products}
          loading={catalogLoading}
          error={catalogError}
          liked={liked}
          renderProductCard={renderProductCard}
          configuringProduct={configuringProduct}
          onCloseProduct={() => setConfiguringProduct(null)}
          onConfirmProduct={(selection) => {
            if (!configuringProduct) return
            addToCart(configuringProduct, selection)
          }}
        />
        <CustomerSupportAgent />
      </>
    )
  }

  if (route === 'shop') {
    return (
      <ShopPage
        products={products}
        categories={categories}
        loading={catalogLoading}
        error={catalogError}
        selectedCategory={selectedCategory}
        searchFocusKey={getAppHashParams().get('search') || ''}
        onCategoryChange={setSelectedCategory}
        renderProductCard={renderProductCard}
        configuringProduct={configuringProduct}
        onCloseProduct={() => setConfiguringProduct(null)}
        onOpenBag={() => {
          window.location.hash = 'home'
          setCartOpen(true)
        }}
        onConfirmProduct={(selection) => {
          if (!configuringProduct) return
          addToCart(configuringProduct, selection)
        }}
      />
    )
  }
  if (route.startsWith('product/')) {
    const productId = decodeURIComponent(route.slice('product/'.length))
    const product = products.find((item) => item.id === productId)
    return (
      <ProductDetailPage
      key={product?.id || route}
        product={product}
        loading={catalogLoading}
        error={catalogError}
        onOpenBag={() => {
          window.location.hash = 'home'
          setCartOpen(true)
        }}
        onAdd={(selection) => {
          if (!product) return
          addToCart(product, selection)
        }}
      />
    )
  }

  if (route === 'auth') return <><AuthPage /><CustomerSupportAgent /></>
  if (route === 'account') return <><CustomerOrdersPage /><CustomerSupportAgent /></>
  if (route === 'admin-reset' || adminPasswordRecovery) {
    return <AdminPasswordRecoveryPage onReturnToLogin={() => {
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#admin`)
      const redirect = getLegacyCrmRedirect(window.location, crmSubdomainEnabled)
      if (redirect) {
        window.location.replace(redirect)
        return
      }
      setAdminPasswordRecovery(false)
      setRoute('admin')
    }} />
  }
  if (route === 'admin') return <AdminDashboard categories={categories} onCategoriesUpdated={loadCategories} />
  if (route === 'checkout') return <><CheckoutPage cart={cart} onOrderComplete={finishOrder} onQuantityChange={updateQty} /><CustomerSupportAgent /></>

  return (
    <div className={selectedSeason === 'Winter' ? 'app season-winter' : selectedSeason === 'Summer' ? 'app season-summer' : 'app'}>
      <div className="announcement">
        <span>Rs. 399 delivery below Rs. 5,000 · Free delivery on orders of Rs. 5,000 or more</span>
        <button aria-label="Close announcement"><X size={14} /></button>
      </div>

      <header className={`header${menuOpen ? ' menu-open' : ''}`}>
        <button className="icon-button mobile-menu" onClick={() => setMenuOpen(true)} aria-label="Open menu" aria-expanded={menuOpen}>
          <Menu size={22} />
        </button>
        <a className="logo" href="#home" onClick={resetHomeView} aria-label="Shayyan Garments home">
          <span>SHAYYAN</span>
          <small>GARMENTS</small>
        </a>
        <nav className={menuOpen ? 'nav open' : 'nav'}>
          <button className="close-menu" onClick={() => setMenuOpen(false)} aria-label="Close menu"><X /></button>
          <a className="mobile-wishlist-link" href="#wishlist" onClick={() => setMenuOpen(false)}>Wishlist ({savedWishlistCount})</a>
          <a
            className={selectedSeason === 'Winter' ? 'season-nav-active' : ''}
            aria-current={selectedSeason === 'Winter' ? 'page' : undefined}
            href="#season-category-nav"
            onClick={(event) => selectSeason('Winter', event)}
          >Winter Collection</a>
          <a
            className={selectedSeason === 'Summer' ? 'season-nav-active' : ''}
            aria-current={selectedSeason === 'Summer' ? 'page' : undefined}
            href="#season-category-nav"
            onClick={(event) => selectSeason('Summer', event)}
          >Summer Collection</a>
          <a href="#shop" onClick={() => setMenuOpen(false)}>Shop all</a>
          {products.some(hasProductDiscount) && (
            <a
              className={selectedCategory === 'Discounted' ? 'season-nav-active' : ''}
              aria-current={selectedCategory === 'Discounted' ? 'page' : undefined}
              href="#discounted-section"
              onClick={() => {
                setSelectedSeason('All')
                setSelectedCategory('Discounted')
                setActiveCategoryMenu(null)
                setMenuOpen(false)
              }}
            >Discounted</a>
          )}
          {navCategoryOptions.length > 0 && (
            <div className={`nav-category${activeCategoryMenu === 'categories' ? ' open' : ''}`}>
              <button
                className="nav-category-toggle"
                type="button"
                aria-expanded={activeCategoryMenu === 'categories'}
                aria-controls="nav-category-menu-all"
                onClick={() => setActiveCategoryMenu(activeCategoryMenu === 'categories' ? null : 'categories')}
              >
                All Categories<ChevronDown size={14} />
              </button>
              <div className="nav-category-menu" id="nav-category-menu-all">
                <p>Browse every category</p>
                <div className="nav-category-items">
                  {navCategoryOptions.map((item) => (
                    <a href="#shop" key={item} onClick={() => {
                      setSelectedCategory(item)
                      setActiveCategoryMenu(null)
                      setMenuOpen(false)
                    }}>{item}</a>
                  ))}
                </div>
              </div>
            </div>
          )}
          <a href="#story" onClick={() => setMenuOpen(false)}>About Us</a>
          <a href="#contact" onClick={() => setMenuOpen(false)}>Contact</a>
          <div className="mobile-nav-spin">
            <StorefrontSpinLauncher inHeader onActivate={() => setMenuOpen(false)} />
          </div>
        </nav>
        {menuOpen && (
          <button
            className="nav-backdrop"
            type="button"
            aria-label="Close menu"
            onClick={() => setMenuOpen(false)}
          />
        )}
        <div className="header-actions">
          <StorefrontSpinLauncher inHeader />
          <button
            className="icon-button mobile-search-button"
            aria-label="Search products"
            onClick={() => {
              setMenuOpen(false)
              setSelectedCategory('All')
              window.location.hash = 'shop?search=1'
            }}
          ><Search size={20} /></button>
          <a className="account-link" href="#account" aria-label="My account and orders"><UserRound size={17} /><span>My account</span></a>
          <button className="icon-button account-button" type="button" aria-label={`Wishlist with ${savedWishlistCount} products`} onClick={() => { window.location.hash = 'wishlist' }}>
            <Heart size={20} />
            {savedWishlistCount > 0 && <span className="wishlist-count">{savedWishlistCount}</span>}
          </button>
          <button className="cart-button" onClick={() => setCartOpen(true)} aria-label={`Cart with ${cartCount} items`}>
            <ShoppingBag size={20} />
            <span>{cartCount}</span>
          </button>
        </div>
      </header>

      <main>
        <section className="hero-section">
          <div className="hero-copy">
            <p className="eyebrow">SHAYYAN GARMENTS <span /> SINCE 2026</p>
            <h1>
              {selectedSeason === 'Winter'
                ? <>WINTER<br />LAYERS<br /><em>IN STYLE.</em></>
                : selectedSeason === 'Summer'
                  ? <>SUMMER<br />ESSENTIALS<br /><em>ALL DAY.</em></>
                  : <>STYLE<br />BEYOND<br /><em>SEASONS.</em></>}
            </h1>
            <p className="hero-description">
              {selectedSeason === 'Winter'
                ? <>Warm layers for colder days.<br />Comfort made to last.</>
                : selectedSeason === 'Summer'
                  ? <>Light, easy pieces for sunny days.<br />Stay cool in your style.</>
                  : <>Premium quality. Timeless fashion.<br />For every season.</>}
            </p>
            <div className="hero-actions">
              <a className="primary-button" href="#shop">Shop collection <ArrowRight size={17} /></a>
              <a
                className="hero-secondary-button"
                href="#shop"
              >Browse products</a>
            </div>
            <div className="hero-promises">
              <span><Gem size={23} strokeWidth={1.4} />Premium<br />Quality</span>
              <span><ShieldCheck size={23} strokeWidth={1.4} />Trusted<br />Brand</span>
              <span><Shirt size={23} strokeWidth={1.4} />Trendy<br />Styles</span>
              <span><Zap size={23} strokeWidth={1.4} />All-Season<br />Comfort</span>
            </div>
            <p className="hero-signature">Wear the Difference</p>
          </div>
          <div className="hero-image-wrap">
            <img
              className="hero-image"
              src="/shayyan-hero.webp"
              width="821"
              height="768"
              fetchPriority="high"
              decoding="async"
              alt="Shayyan Garments boutique display with winter and summer collections"
            />
            <a className="hero-image-link hero-image-winter-link" href="#season-category-nav" onClick={(event) => selectSeason('Winter', event)} aria-label="Shop winter collection" />
            <a className="hero-image-link hero-image-summer-link" href="#season-category-nav" onClick={(event) => selectSeason('Summer', event)} aria-label="Shop summer collection" />
          </div>
        </section>

        <ProductDiscountTicker products={seasonProducts} />

        {selectedSeason === 'All' && categories.length > 0 && (
          <section className="home-category-section" aria-label="Shop by main category">
            <div className="home-category-heading">
              <p className="eyebrow">SHOP BY CATEGORY</p>
              <h2>Find your fit</h2>
            </div>
            <div className="home-category-grid">
              {categories.map((category) => {
                const categoryProducts = products.filter((product) => product.main_category === category.name)
                return (
                  <button
                    className="home-category-card"
                    type="button"
                    key={category.id}
                    onClick={() => {
                      setSelectedCategory(category.name)
                      window.location.hash = 'shop'
                    }}
                  >
                    <img
                      src={category.image_url || categoryProducts[0]?.image || categoryImageFallbacks[category.name] || categoryImageFallbacks.Shirts}
                      alt=""
                    />
                    <span><strong>{category.name}</strong><small>{category.items?.length || 0} subcategories</small></span>
                    <ArrowRight size={17} />
                  </button>
                )
              })}
            </div>
          </section>
        )}

        <div id="shop" className="shop-catalog-anchor">
          {visibleProducts.length ? (
            <AllProductsRunningBar
              products={visibleProducts}
              renderProductCard={renderProductCard}
              title={selectedCategory === 'New arrivals'
                ? 'NEW ARRIVALS'
                : selectedCategory === 'All' && selectedSeason !== 'All'
                  ? `${selectedSeason.toUpperCase()} COLLECTION`
                  : selectedCategory === 'All' ? 'ALL PRODUCTS' : selectedCategory.toUpperCase()}
              eyebrow={selectedCategory === 'All' ? 'BROWSE THE FULL RANGE' : 'BROWSE THE COLLECTION'}
            />
          ) : catalogLoading ? (
            <p className="catalog-state">Loading available products…</p>
          ) : catalogError ? (
            <p className="catalog-state error" role="alert">{catalogError}</p>
          ) : (
            <p className="catalog-state">No products are available in this collection yet.</p>
          )}
        </div>

        {visibleDiscountedProducts.length > 0 && (
          <section className="discounted-section" id="discounted-section">
            <div className="discounted-section-heading">
              <div>
                <p className="eyebrow">{selectedSeason === 'All' ? 'SPECIAL PRICES' : `${selectedSeason.toUpperCase()} SPECIAL PRICES`}</p>
                <h2>{selectedSeason === 'All' ? 'DISCOUNTED PRODUCTS' : `${selectedSeason.toUpperCase()} DISCOUNTED PRODUCTS`}</h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedSeason('All')
                  setSelectedCategory('Discounted')
                  window.requestAnimationFrame(() => {
                    document.getElementById('shop')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                  })
                }}
              >
                View all discounted <ArrowRight size={16} />
              </button>
            </div>
            {selectedSeason === 'All' ? (
              discountedProductsBySeason.map((group) => (
                <div className="discounted-season-group" key={group.season}>
                  <div className="discounted-season-heading">
                    <h3>{group.season} Collection</h3>
                    <span>{group.products.length} {group.products.length === 1 ? 'style' : 'styles'}</span>
                  </div>
                  <div className="discounted-product-grid">
                    {group.products.map(renderProductCard)}
                  </div>
                </div>
              ))
            ) : (
              <div className="discounted-product-grid">
                {visibleDiscountedProducts.map(renderProductCard)}
              </div>
            )}
          </section>
        )}

        <div
          id="season-category-nav"
          className={`season-category-nav-anchor${selectedSeason === 'All' ? ' is-empty' : ''}`}
        >
          {selectedSeason !== 'All' && (
            <nav className="season-category-nav" aria-label={`${selectedSeason} product categories`}>
              <button
                type="button"
                aria-pressed={selectedCategory === 'All'}
                onClick={() => setSelectedCategory('All')}
              >All {selectedSeason}</button>
              {seasonProducts.some(hasProductDiscount) && (
                <button
                  type="button"
                  aria-pressed={selectedCategory === 'Discounted'}
                  onClick={() => setSelectedCategory('Discounted')}
                >Discounted</button>
              )}
              {seasonalCategoryOptions.map((category) => (
                <button
                  type="button"
                  key={category}
                  aria-pressed={selectedCategory === category}
                  onClick={() => setSelectedCategory(category)}
                >{category}</button>
              ))}
            </nav>
          )}
        </div>

        {(selectedSeason !== 'All' || selectedCategory === 'Discounted') && (
          <section className="shop-section">
            <div className="section-heading">
              <div>
                <p className="eyebrow">{selectedCategory === 'Discounted'
                  ? 'LIMITED-TIME OFFERS'
                  : `THE ${selectedSeason.toUpperCase()} EDIT`}</p>
                <h2>{selectedCategory === 'Discounted'
                  ? 'DISCOUNTED COLLECTION'
                  : `${selectedSeason.toUpperCase()} COLLECTION`}</h2>
              </div>
            </div>
            {selectedCategory === 'Discounted' ? (
              <div className="product-grid">
                {visibleProducts.map(renderProductCard)}
                {!catalogLoading && !catalogError && visibleProducts.length === 0 && (
                  <p className="catalog-state">No discounted products are available right now.</p>
                )}
              </div>
            ) : (
              <div className="product-grid">
                {visibleProducts.map(renderProductCard)}
                {!catalogLoading && !catalogError && visibleProducts.length === 0 && (
                  <p className="catalog-state">
                    No {selectedSeason.toLowerCase()} products are tagged yet. Assign products to this season in the admin CRM.
                  </p>
                )}
              </div>
            )}
            {catalogLoading && <p className="catalog-state">Loading available products…</p>}
            {catalogError && <p className="catalog-state error" role="alert">{catalogError}</p>}
          </section>
        )}

        <section className="brand-banner" id="story">
          <div className="brand-banner-image">
            <img src="/shayyan-edit.jpg" alt="Shayyan jackets and shirts on a rack, with the words thoughtfully made and wear it on repeat" />
          </div>
          <div className="brand-banner-copy">
            <p className="eyebrow">THE SHAYYAN EDIT <span>— 01</span></p>
            <h2>Less noise.<br /><em>More substance.</em></h2>
            <p>Everyday staples with easy fits, thoughtful details, and comfort you can count on.</p>
            <div className="brand-banner-values">
              <div><span>01</span><strong>Comfort First</strong></div>
              <div><span>02</span><strong>Made to Last</strong></div>
            </div>
            <a className="primary-button brand-banner-link" href="#shop">Discover our story <ArrowRight size={16} /></a>
          </div>
        </section>

        <section className="journal-section" id="journal">
          <div className="journal-copy">
            <p className="eyebrow">THE SHAYYAN JOURNAL · 01</p>
            <h2>Build a wardrobe you reach for.</h2>
            <p>Start with comfortable essentials, choose versatile pieces, and wear what feels like you—every day.</p>
            <a className="primary-button" href="#shop">Explore the collection <ArrowRight size={16} /></a>
          </div>
          <a className="journal-image" href="#shop" aria-label="Explore winter and summer clothing">
            <img src="/footer-journal.jpg" alt="Shayyan hoodies and sweatshirts arranged on a clothing rack" />
          </a>
          <div className="journal-side-label">WINTER &amp;<br />SUMMER<br />COLLECTION<span /></div>
        </section>

        <section className="feedback-section" id="feedback">
          <div className="feedback-copy">
            <p className="eyebrow">YOUR FEEDBACK</p>
            <h2>Help us make every visit better.</h2>
            <p>Tell us what you think about your Shayyan experience. Your note goes directly to our team.</p>
          </div>
          <form className="feedback-form" onSubmit={submitFeedback}>
            <div className="feedback-rating" role="group" aria-label="Rate your experience">
              {[1, 2, 3, 4, 5].map((rating) => (
                <button
                  type="button"
                  key={rating}
                  className={rating <= feedbackRating ? 'selected' : ''}
                  aria-label={`${rating} star${rating === 1 ? '' : 's'}`}
                  aria-pressed={feedbackRating === rating}
                  onClick={() => setFeedbackRating(rating)}
                >
                  <Star size={18} fill="currentColor" />
                </button>
              ))}
              <span>{feedbackRating} out of 5</span>
            </div>
            <label className="feedback-message-label">
              Your feedback
              <textarea
                value={feedbackMessage}
                onChange={(event) => setFeedbackMessage(event.target.value)}
                placeholder="Share a thought or suggestion…"
                minLength={5}
                maxLength={2000}
                required
                aria-label="Your feedback"
              />
            </label>
            <div className="feedback-submit-row">
              <small>Saved privately in our admin CRM.</small>
              <button className="primary-button" type="submit" disabled={feedbackSending}>
                {feedbackSending ? 'Sending…' : 'Send feedback'} <ArrowRight size={15} />
              </button>
            </div>
            {feedbackNotice && <p className="feedback-message success" role="status">{feedbackNotice}</p>}
            {feedbackError && <p className="feedback-message error" role="alert">{feedbackError}</p>}
          </form>
        </section>

        <section className="shipping-info-section" id="shipping">
          <div className="shipping-info-heading">
            <p className="eyebrow">DELIVERY &amp; PAYMENT</p>
            <h2>Clear details, from checkout to delivery.</h2>
            <p className="shipping-policy">Rs. 399 delivery below Rs. 5,000; free delivery above. Orders require 50% advance via JazzCash or Meezan Bank, verified before processing. Remaining balance is due on delivery.</p>
          </div>
          <div className="shipping-benefits">
            <div><Truck size={26} strokeWidth={1.5} /><span>Fast Delivery<br />Across Pakistan</span></div>
            <div><ShieldCheck size={26} strokeWidth={1.5} /><span>Secure Payments<br />&amp; Easy Checkout</span></div>
            <div><Headset size={26} strokeWidth={1.5} /><span>Dedicated Support<br />Always Here</span></div>
          </div>
          <a className="shipping-track" href="#account">Track your order <ArrowRight size={15} /></a>
        </section>
      </main>

      <footer>
        <div className="footer-main">
          <a className="logo footer-logo" href="#home"><span>SHAYYAN</span><small>GARMENTS</small></a>
          <div className="footer-links">
            <div>
              <h3>Shop</h3>
              <a href="#shop" onClick={() => selectFooterCategory('New arrivals')}>New arrivals</a>
              <a href="#shop" onClick={() => selectFooterCategory('Hoodies & Sweatshirts')}>Hoodies</a>
              <a href="#shop" onClick={() => selectFooterCategory('Sweatshirts')}>Sweatshirts</a>
              <a href="#shop" onClick={() => selectFooterCategory('Jackets')}>Jackets</a>
              <a href="#shop" onClick={() => selectFooterCategory('Pants')}>Pants</a>
              <a href="#shop" onClick={() => selectFooterCategory('Trousers')}>Trousers</a>
            </div>
            <div>
              <h3>Help</h3>
              <a href="#wishlist">Wishlist</a>
              <a href="#contact">Contact us</a>
              <a href="#shipping">Shipping</a>
              <a href="#feedback">Share feedback</a>
              <a href={`mailto:${contactEmail}?subject=${encodeURIComponent('Returns and exchanges')}`}>Returns</a>
              <a href="#account">Track order</a>
            </div>
            <div>
              <h3>Company</h3>
              <a href="#story">Our story</a>
              <a href="#journal">Journal</a>
              <a href={`mailto:${contactEmail}?subject=${encodeURIComponent('Privacy enquiry')}`}>Privacy</a>
            </div>
            <div className="footer-contact" id="contact">
              <h3>Visit &amp; contact</h3>
              <a className="footer-contact-item" href={shopLocationUrl} target="_blank" rel="noreferrer">
                <MapPin size={15} /><span>{shopAddress}</span>
              </a>
              <a className="footer-contact-item" href={`tel:${contactPhoneLink}`}>
                <Phone size={15} /><span>{contactPhone}</span>
              </a>
              <a className="footer-contact-item" href={`mailto:${contactEmail}`}>
                <Mail size={15} /><span>{contactEmail}</span>
              </a>
              <div className="footer-contact-socials">
                <a href={instagramUrl} target="_blank" rel="noreferrer" aria-label="Visit Shayyan Garments on Instagram"><InstagramLogo />Instagram</a>
                <a href={facebookUrl} target="_blank" rel="noreferrer" aria-label="Visit Shayyan Garments on Facebook"><FacebookLogo />Facebook</a>
              </div>
            </div>
          </div>
        </div>
        <div className="footer-bottom">
          <p>© 2026 Shayyan Garments</p>
          <div className="socials">
            <a href={instagramUrl} target="_blank" rel="noreferrer" aria-label="Instagram"><InstagramLogo size={18} /></a>
            <a href={facebookUrl} target="_blank" rel="noreferrer" aria-label="Facebook"><FacebookLogo size={18} /></a>
          </div>
        </div>
      </footer>

      {cartOpen && <button className="cart-backdrop" onClick={() => setCartOpen(false)} aria-label="Close cart" />}
      <aside className={cartOpen ? 'cart-drawer open' : 'cart-drawer'} aria-hidden={!cartOpen}>
        <div className="cart-header">
          <h2>YOUR CART <span>({cartCount})</span></h2>
          <button className="icon-button" onClick={() => setCartOpen(false)} aria-label="Close cart"><X size={21} /></button>
        </div>
        <div className="cart-items">
          {cart.length === 0 ? (
            <div className="empty-cart"><ShoppingBag size={38} /><p>Your cart is empty</p><button onClick={() => setCartOpen(false)}>Continue shopping</button></div>
          ) : cart.map((item) => (
            <div className="cart-item" key={item.lineId}>
              <img src={optimizedImageUrl(item.image, 200)} alt={item.name} />
              <div className="cart-item-info">
                <h3>{item.name}</h3>
                <p className="cart-item-price">
                  {formatPrice(item.price)}
                  {Number(item.discount_percent) > 0 && Number(item.original_price) > Number(item.price)
                    && <del>{formatPrice(item.original_price)}</del>}
                </p>
                <p className="cart-item-options">Size {item.size} · {item.color}</p>
                <div className="quantity">
                  <button onClick={() => updateQty(item.lineId, -1)} aria-label="Decrease quantity"><Minus size={13} /></button>
                  <span>{item.qty}</span>
                  <button onClick={() => updateQty(item.lineId, 1)} disabled={cart.filter((cartItem) => cartItem.id === item.id).reduce((sum, cartItem) => sum + cartItem.qty, 0) >= item.stock} aria-label="Increase quantity"><Plus size={13} /></button>
                </div>
              </div>
            </div>
          ))}
        </div>
        {cart.length > 0 && (
          <div className="cart-footer">
            <div><span>Subtotal</span><strong>{formatPrice(subtotal)}</strong></div>
            <div><span>Delivery</span><strong>{shipping ? formatPrice(shipping) : 'Free'}</strong></div>
            <div><span>Estimated total</span><strong>{formatPrice(cartTotal)}</strong></div>
            <p>{shipping ? 'Rs. 399 delivery applies to orders below Rs. 5,000.' : 'Free delivery on orders of Rs. 5,000 or more.'}</p>
            {checkoutError && <p className="checkout-error" role="alert">{checkoutError}</p>}
            <button className="checkout-button" onClick={beginCheckout}>Checkout</button>
          </div>
        )}
      </aside>
      {configuringProduct && (
        <ProductOptionsDialog
          key={configuringProduct.id}
          product={configuringProduct}
          stockAvailable={Math.max(0, configuringProduct.stock - cart.filter((item) => item.id === configuringProduct.id).reduce((sum, item) => sum + item.qty, 0))}
          onClose={() => setConfiguringProduct(null)}
          onConfirm={(selection) => addToCart(configuringProduct, selection)}
        />
      )}
      <CustomerSupportAgent />
    </div>
  )
}
