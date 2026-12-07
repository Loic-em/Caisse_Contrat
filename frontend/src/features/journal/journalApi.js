import { apiRequest } from '../api/http'

export async function fetchJournal() {
  return apiRequest('/api/journal')
}

export async function recordPageVisit(pageId) {
  return apiRequest('/api/journal/navigation', {
    method: 'POST',
    body: JSON.stringify({ pageId }),
  })
}
