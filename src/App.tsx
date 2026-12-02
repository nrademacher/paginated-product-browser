import { useProducts } from "./hooks/useProducts"
import { useEffect } from "react"
import { ProductList } from "./components/ProductList"
import "./App.css"

function App() {
  const { fetchData, data, isLoading, isError, total } = useProducts()
  useEffect(() => {
    void fetchData()
  }, [fetchData])

  const hasReachedEnd = total !== null && data.length >= total
  const isLoadMoreDisabled = isLoading || hasReachedEnd

  return (
    <main className="container">
      <h1>Products</h1>
      <ProductList products={data} />
      {isLoading && <p className="loading" role="status">Loading...</p>}
      {isError && <p className="error" role="alert">Something went wrong.</p>}
      <button className="load-more-button" onClick={fetchData} disabled={isLoadMoreDisabled}>
        {isLoading ? "Loading..." : isError ? "Retry" : hasReachedEnd ? "All products loaded" : "Load More"}
      </button>
    </main>
  )
}

export default App
