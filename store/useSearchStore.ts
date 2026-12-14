'use client'

import { create } from 'zustand'
import { searchEngine } from '@/lib/search/engine'
import type { Topic, Category, Difficulty } from '@/data/schema/topic.schema'

interface SearchFilters {
  category: Category | ''
  difficulty: Difficulty | ''
}

interface SearchState {
  query: string
  results: string[]
  filters: SearchFilters

  setQuery: (q: string) => void
  setFilter: <K extends keyof SearchFilters>(key: K, value: SearchFilters[K]) => void
  clearFilters: () => void

  getFilteredTopics: (topics: Topic[]) => Topic[]
}

export const useSearchStore = create<SearchState>()((set, get) => ({
  query: '',
  results: [],
  filters: { category: '', difficulty: '' },

  setQuery: (q) => {
    const results = searchEngine.search(q).map((r) => r.id)
    set({ query: q, results })
  },

  setFilter: (key, value) => {
    set((state) => ({
      filters: { ...state.filters, [key]: value },
    }))
  },

  clearFilters: () => {
    set({ filters: { category: '', difficulty: '' }, query: '', results: [] })
  },

  getFilteredTopics: (topics) => {
    const { query, results, filters } = get()

    // `results` is already ranked by MiniSearch relevance score — rebuild the list by walking
    // `results` (not `topics`, which is alphabetical) so the best match stays first instead of
    // getting re-sorted back to alphabetical order.
    let filtered = topics
    if (query.trim()) {
      const byId = new Map(topics.map((t) => [t.id, t]))
      filtered = results.map((id) => byId.get(id)).filter((t): t is Topic => !!t)
    }

    // Apply category filter
    if (filters.category) {
      filtered = filtered.filter((t) => t.category === filters.category)
    }

    // Apply difficulty filter
    if (filters.difficulty) {
      filtered = filtered.filter((t) => t.difficulty === filters.difficulty)
    }

    return filtered
  },
}))
