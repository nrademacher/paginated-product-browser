// @vitest-environment jsdom
import { StrictMode } from "react"
import { act, cleanup, fireEvent, render, renderHook, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import App from "./App"
import { useProducts } from "./hooks/useProducts"
import type { Product } from "./types"

const products = (start: number, count: number): Product[] =>
  Array.from({ length: count }, (_, index) => ({
    id: start + index,
    title: `Product ${start + index}`,
    price: 12.5,
    description: "A sample product",
    thumbnail: "/product.png",
    category: "Sample",
  }))

const page = (start: number, count: number, total = 25) =>
  new Response(JSON.stringify({ products: products(start, count), total, skip: start - 1, limit: 10 }))

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => { resolve = done })
  return { promise, resolve }
}

const mockFetch = () => {
  const fetch = vi.fn<typeof globalThis.fetch>()
  vi.stubGlobal("fetch", fetch)
  return fetch
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe("product pagination", () => {
  it("loads the first page once under StrictMode, then appends the next page", async () => {
    const fetch = mockFetch().mockResolvedValueOnce(page(1, 10)).mockResolvedValueOnce(page(11, 10))
    render(<StrictMode><App /></StrictMode>)

    expect((screen.getByRole("button") as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByRole("status").textContent).toBe("Loading...")
    await screen.findByRole("heading", { name: "Product 10" })
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(fetch).toHaveBeenNthCalledWith(1, "https://dummyjson.com/products?limit=10&skip=0")

    fireEvent.click(screen.getByRole("button", { name: "Load More" }))
    await screen.findByRole("heading", { name: "Product 20" })
    expect(screen.getAllByRole("heading", { level: 2 })).toHaveLength(20)
    expect(screen.getByRole("heading", { name: "Product 1" })).toBeTruthy()
    expect(fetch).toHaveBeenNthCalledWith(2, "https://dummyjson.com/products?limit=10&skip=10")
    expect((screen.getByRole("button") as HTMLButtonElement).disabled).toBe(false)
  })

  it.each(["http", "network"])("retries skip=0 after an initial %s failure", async (failure) => {
    const fetch = mockFetch()
    if (failure === "http") fetch.mockResolvedValueOnce(new Response(null, { status: 500 }))
    else fetch.mockRejectedValueOnce(new TypeError("Network unavailable"))
    const retry = deferred<Response>()
    fetch.mockReturnValueOnce(retry.promise)
    render(<App />)

    await screen.findByRole("alert")
    const button = screen.getByRole("button", { name: "Retry" }) as HTMLButtonElement
    expect(button.disabled).toBe(false)
    fireEvent.click(button)
    fireEvent.click(button)
    expect(button.disabled).toBe(true)
    expect(screen.queryByRole("alert")).toBeNull()
    expect(fetch).toHaveBeenCalledTimes(2)
    expect(fetch).toHaveBeenNthCalledWith(2, "https://dummyjson.com/products?limit=10&skip=0")

    await act(async () => { retry.resolve(page(1, 10)) })
    expect(screen.getAllByRole("heading", { level: 2 })).toHaveLength(10)
    expect(button.textContent).toBe("Load More")
    expect(button.disabled).toBe(false)
  })

  it("retains products and retries the same later page without duplicates", async () => {
    const fetch = mockFetch()
      .mockResolvedValueOnce(page(1, 10))
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(page(11, 10))
    render(<App />)
    await screen.findByRole("heading", { name: "Product 10" })
    fireEvent.click(screen.getByRole("button", { name: "Load More" }))
    await screen.findByRole("alert")
    expect(screen.getAllByRole("heading", { level: 2 })).toHaveLength(10)

    fireEvent.click(screen.getByRole("button", { name: "Retry" }))
    await screen.findByRole("heading", { name: "Product 20" })
    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      "https://dummyjson.com/products?limit=10&skip=0",
      "https://dummyjson.com/products?limit=10&skip=10",
      "https://dummyjson.com/products?limit=10&skip=10",
    ])
    expect(screen.getAllByRole("heading", { level: 2 })).toHaveLength(20)
    expect(screen.queryByRole("alert")).toBeNull()
  })

  it("guards overlapping hook calls, including while the response body is pending", async () => {
    const body = deferred<{ products: Product[], total: number }>()
    const fetch = mockFetch().mockResolvedValue({ ok: true, json: () => body.promise } as Response)
    const { result } = renderHook(() => useProducts())
    let request!: Promise<void>
    act(() => {
      request = result.current.fetchData()
      void result.current.fetchData()
      void result.current.fetchData()
    })
    await act(async () => { await result.current.fetchData() })
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(result.current.isLoading).toBe(true)

    await act(async () => {
      body.resolve({ products: products(1, 10), total: 10 })
      await request
    })
    expect(result.current.data).toHaveLength(10)
    expect(result.current.isLoading).toBe(false)
    await act(async () => { await result.current.fetchData() })
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it("disables loading more after a partial final page", async () => {
    const fetch = mockFetch().mockResolvedValueOnce(page(1, 10, 12)).mockResolvedValueOnce(page(11, 2, 12))
    render(<App />)
    await screen.findByRole("heading", { name: "Product 10" })
    fireEvent.click(screen.getByRole("button", { name: "Load More" }))
    await screen.findByRole("heading", { name: "Product 12" })
    const button = screen.getByRole("button", { name: "All products loaded" }) as HTMLButtonElement
    expect(button.disabled).toBe(true)
    fireEvent.click(button)
    expect(fetch).toHaveBeenCalledTimes(2)
    expect(screen.getAllByRole("heading", { level: 2 })).toHaveLength(12)
    expect(screen.queryByRole("status")).toBeNull()
  })

  it("treats an empty first page as the end of results", async () => {
    const fetch = mockFetch().mockResolvedValueOnce(page(1, 0, 0))
    render(<App />)
    const button = await screen.findByRole("button", { name: "All products loaded" }) as HTMLButtonElement
    expect(button.disabled).toBe(true)
    expect(screen.queryAllByRole("heading", { level: 2 })).toHaveLength(0)
    expect(fetch).toHaveBeenCalledTimes(1)
  })
})
