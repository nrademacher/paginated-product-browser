import type { Product } from "../types"
import { useCallback, useRef, useState } from "react"

type ProductsResponse = {
  products: Product[]
  total: number
}

type UseProductsReturn = {
  fetchData: () => Promise<void>
  data: Product[]
  total: number | null
  isError: boolean
  isLoading: boolean
}

export function useProducts(): UseProductsReturn {
  const [products, setProducts] = useState<Product[]>([])
  const [isError, setIsError] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const nextSkip = useRef(0)
  const total = useRef<number | null>(null)
  const inFlight = useRef(false)

  const fetchData = useCallback(async () => {
    // A ref guards calls made before React has rendered the loading state.
    if (inFlight.current || (total.current !== null && nextSkip.current >= total.current)) {
      return
    }
    inFlight.current = true
    setIsError(false)
    setIsLoading(true)
    try {
      const response = await fetch(`https://dummyjson.com/products?limit=10&skip=${nextSkip.current}`)
      if (!response.ok) {
        throw new Error(`Request failed: ${response.status}`)
      }
      const data = (await response.json()) as ProductsResponse
      total.current = data.total
      // Failed requests leave the offset unchanged, including the first page.
      nextSkip.current += data.products.length
      setProducts((prevProducts) => [...prevProducts, ...data.products])
    } catch {
      setIsError(true)
    } finally {
      inFlight.current = false
      setIsLoading(false)
    }
  }, [])

  return {
    fetchData,
    data: products,
    total: total.current,
    isError,
    isLoading,
  }
}
