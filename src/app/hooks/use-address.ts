import { useEffect, useState } from 'react'

import { type Address, readAddress, writeAddress } from '../lib/address'

/** Where the owner is, kept in the address bar. */
export function useAddress() {
  const [address, setAddress] = useState<Address>({ place: 'bots', tab: 'chat' })

  useEffect(() => {
    const read = () => setAddress(readAddress(window.location.search))
    read()
    window.addEventListener('popstate', read)
    return () => window.removeEventListener('popstate', read)
  }, [])

  function visit(next: Address) {
    const written = writeAddress(next)
    if (written !== window.location.pathname + window.location.search) {
      window.history.pushState(null, '', written)
    }
    setAddress(next)
  }
  return { address, visit }
}
