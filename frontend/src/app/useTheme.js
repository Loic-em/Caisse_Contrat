import { useEffect, useState } from 'react'

const THEME_STORAGE_KEY = 'digin-factory-theme'
const THEME_OPTIONS = ['light', 'dark', 'system']

function readSavedTheme() {
  try {
    const savedTheme = window.localStorage.getItem(THEME_STORAGE_KEY)
    return THEME_OPTIONS.includes(savedTheme) ? savedTheme : 'light'
  } catch (error) {
    console.error('Impossible de lire la préférence de thème enregistrée.', error)
    return 'light'
  }
}

export function useTheme() {
  const [theme, setTheme] = useState(readSavedTheme)

  useEffect(() => {
    const systemPreference = window.matchMedia('(prefers-color-scheme: dark)')
    const applyTheme = () => {
      const resolvedTheme = theme === 'system'
        ? (systemPreference.matches ? 'dark' : 'light')
        : theme
      document.documentElement.dataset.theme = resolvedTheme
      document.documentElement.style.colorScheme = resolvedTheme
      document.querySelector('meta[name="theme-color"]')?.setAttribute(
        'content',
        resolvedTheme === 'dark' ? '#0c1725' : '#f4f7fb',
      )
    }

    applyTheme()
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme)
    } catch (error) {
      console.error('Impossible de mémoriser la préférence de thème.', error)
    }

    systemPreference.addEventListener('change', applyTheme)
    return () => systemPreference.removeEventListener('change', applyTheme)
  }, [theme])

  return [theme, setTheme]
}
