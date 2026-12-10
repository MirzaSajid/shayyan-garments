import { useEffect, useRef, useState } from 'react'
import { ArrowRight, Check, X } from 'lucide-react'
import './BagToast.css'

export default function BagToast() {
  const [item, setItem] = useState(null)
  const timer = useRef(null)

  useEffect(() => {
    const onAdded = (event) => {
      setItem({ ...event.detail, key: Date.now() })
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => setItem(null), 4500)
    }
    window.addEventListener('bag-item-added', onAdded)
    return () => {
      window.removeEventListener('bag-item-added', onAdded)
      window.clearTimeout(timer.current)
    }
  }, [])

  if (!item) return null

  const close = () => setItem(null)
  const viewBag = () => {
    close()
    window.location.hash = 'home'
    window.dispatchEvent(new Event('open-bag-request'))
  }

  return (
    <div className="bag-toast" role="status" aria-live="polite" key={item.key}>
      <span className="bag-toast-check"><Check size={18} strokeWidth={3} /></span>
      {item.image && <img src={item.image} alt="" />}
      <div className="bag-toast-text">
        <strong>Item added to bag</strong>
        <span>{item.name}</span>
        <small>{[item.size && `Size ${item.size}`, item.color, item.quantity > 1 && `Qty ${item.quantity}`].filter(Boolean).join(' · ')}</small>
      </div>
      <button type="button" className="bag-toast-view" onClick={viewBag}>View bag <ArrowRight size={14} /></button>
      <button type="button" className="bag-toast-close" onClick={close} aria-label="Close"><X size={15} /></button>
      <i className="bag-toast-progress" />
    </div>
  )
}
